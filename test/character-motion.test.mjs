// skills/character-motion repairs a rigged character that moves wrongly. It must be found from the fault a maker
// describes, and be named at each step where a 3D character is loaded or finished. It also gives the numbers for a new clip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { probeClip } from '../skills/character-motion/skin-probe.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const skill = read('skills/character-motion/SKILL.md');

test('the description names the faults a maker reports', () => {
  const [, description] = /^---\nname: character-motion\ndescription: (.+)\n---\n/.exec(skill);
  for (const word of ['Before you write', 'knee', 'collapses', 'twists', 'feet slide', 'prop']) assert.ok(description.includes(word), word);
});

test('the steps that load, check and finish a 3D character name the skill', () => {
  for (const file of ['commands/make-game.md', 'skills/forge-assets/SKILL.md', 'skills/phases/assets/SKILL.md',
    'skills/phases/polish/SKILL.md']) {
    assert.ok(read(file).includes('skills/character-motion/SKILL.md'), file);
  }
});

test('the probe refuses a speed or a length it cannot play, before it plays anything', () => {
  let played = 0;
  const THREE = { AnimationMixer: class { constructor() { played++; throw new Error('played'); } } };
  const probe = (options) => () => probeClip({ THREE, clip: { name: 'walk', duration: 1 }, ...options });
  for (const bad of [{ timeScale: 0 }, { timeScale: -1 }, { timeScale: NaN }, { timeScale: Infinity }, { timeScale: 1e-6 },
    { fps: 0 }, { fps: Infinity }, { clip: { name: 'pose', duration: 0 } }, { feet: ['LeftFoot'] }]) {
    assert.throws(probe(bad), RangeError, JSON.stringify(bad));
  }
  assert.equal(played, 0);
  assert.throws(probe({}), /played/); // control: a normal walk does reach playback
});

// One foot with one skin point, 1 unit tall body: `path(t)` is where that point is, `turn(t)` the bone's angle
// in radians. Enough of three.js for the checks.
function probeFoot(path, turn) {
  let now = 0;
  const point = ([x, y, z]) => ({ x, y, z, toArray: () => [x, y, z] });
  const quaternion = { toArray: () => [Math.sin(turn(now) / 2), 0, 0, Math.cos(turn(now) / 2)], invert() { return this; } };
  const bone = { isBone: true, quaternion };
  const mesh = {
    isSkinnedMesh: true, skeleton: { bones: [bone] }, getVertexPosition: () => point(path(now)), localToWorld: (p) => p,
    geometry: { attributes: { position: { count: 1 }, skinIndex: { itemSize: 1, getComponent: () => 0 }, skinWeight: { getComponent: () => 1 } } },
  };
  const still = () => ({ clone: () => ({}), copy() {} });
  const root = { position: still(), quaternion: still(), scale: still(), traverse: (see) => see(mesh), getObjectByName: () => bone, updateMatrixWorld() {}, getWorldQuaternion: () => quaternion };
  const THREE = {
    Vector3: class { setFromMatrixPosition() { return this; } sub() { return this; } applyQuaternion() { return this; } toArray() { return [0, 0, 0]; } },
    Quaternion: class {},
    AnimationMixer: class { clipAction() { return { setLoop() { return this; }, play() { return this; } }; } setTime(t) { now = t; } stopAllAction() {} },
  };
  return probeClip({ THREE, root, clip: { name: 'walk', duration: 1 }, feet: ['LeftFoot'], bones: turn ? ['LeftFoot'] : [], height: 1 }).track;
}

const wave = (t) => (1 - Math.cos(2 * Math.PI * t)) / 2; // 0 to 1 and back

function withCheck(run) {
  const python = ['python3', 'python'].find((bin) => spawnSync(bin, ['-c', 'import sys; assert sys.version_info[0] == 3']).status === 0);
  assert.ok(python, 'python 3 is available to run motion.py');
  const dir = mkdtempSync(join(tmpdir(), 'character-motion-'));
  const check = (track, ...flags) => {
    const file = join(dir, 'track.json');
    writeFileSync(file, JSON.stringify(track));
    const { status, stdout } = spawnSync(python, [fileURLToPath(new URL('../skills/juice/motion.py', import.meta.url)), file, ...flags], { encoding: 'utf8' });
    return { status, stdout };
  };
  try {
    run(check);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('the foot check passes a planted foot that only lowers or lifts, and fails one that slides', () => {
  withCheck((check) => {
    const lift = check(probeFoot((t) => [0, 0.015 * wave(t), 0]));
    assert.equal(lift.status, 0, lift.stdout);
    assert.match(lift.stdout, /contact LeftFoot .*: ok, drift 0 /);
    for (const slide of [(t) => [0.015 * wave(t), 0, 0], (t) => [0, 0.015 * wave(t), 0.015 * wave(t)]]) {
      const { status, stdout } = check(probeFoot(slide));
      assert.equal(status, 1, stdout);
      assert.match(stdout, /contact LeftFoot .*: FAIL, drift 0\.015 /);
    }
    // A track that names no up axis is judged in every direction, as before. An axis that is not y or z is refused.
    const { up, ...plain } = probeFoot((t) => [0, 0.015 * wave(t), 0]);
    assert.equal(up, 1);
    assert.equal(check(plain).status, 1);
    assert.match(check({ ...plain, up: 'y' }).stdout, /FAIL invalid up axis: y/);
  });
});

test('the joint check passes a smooth loop, and fails a joint that snaps or a loop that stays open', () => {
  withCheck((check) => {
    const down = () => [0, 0, 0];
    const good = check(probeFoot(down, wave), '--loop');
    assert.equal(good.status, 0, good.stdout);
    assert.match(good.stdout, /LeftFoot turn: top speed 1[78]\d\/s/); // 1 radian swing: degrees, not quaternion units
    const spin = check(probeFoot(down, (t) => 2 * Math.PI * t), '--loop'); // a full turn ends in the pose it starts in
    assert.equal(spin.status, 0, spin.stdout);
    const snap = check(probeFoot(down, (t) => wave(t) + (t > 0.5 ? 0.5 : 0)));
    assert.equal(snap.status, 1);
    assert.match(snap.stdout, /FAIL sudden speed change: 0\.5/);
    const open = check(probeFoot(down, (t) => 0.1 * t), '--loop'); // even speed, ends 6 degrees off
    assert.equal(open.status, 1);
    assert.match(open.stdout, /FAIL loop seam: gap 5\.7/);
    const flip = probeFoot(down, wave); // an engine may write the same pose as q or -q
    flip.tracks['LeftFoot turn'] = flip.tracks['LeftFoot turn'].map((q, n) => (n % 2 ? q.map((x) => -x) : q));
    assert.equal(check(flip, '--loop').status, 0);
    assert.equal(check(probeFoot(down, () => 0), '--loop', '--size', '0').stdout.includes('does not move'), true);
    const short = check(probeFoot(down, (t) => (2 * Math.PI - 0.1) * t), '--loop'); // a full turn that stops 6 degrees early
    assert.equal(short.status, 1);
    assert.match(short.stdout, /FAIL loop seam: gap 5\.7/);
  });
});
