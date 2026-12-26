// skills/character-motion repairs a rigged character that moves wrongly. It must be found from the fault a maker
// describes, and be named at each step where a 3D character is loaded or finished.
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
  for (const word of ['knee', 'collapses', 'lands', 'twists', 'feet slide', 'prop']) assert.ok(description.includes(word), word);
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

// One foot with one skin point, 1 unit tall body: `path(t)` is where that point is. Enough of three.js for the foot check.
function probeFoot(path) {
  let now = 0;
  const point = ([x, y, z]) => ({ x, y, z, toArray: () => [x, y, z] });
  const bone = { isBone: true };
  const mesh = {
    isSkinnedMesh: true, skeleton: { bones: [bone] }, getVertexPosition: () => point(path(now)), localToWorld: (p) => p,
    geometry: { attributes: { position: { count: 1 }, skinIndex: { itemSize: 1, getComponent: () => 0 }, skinWeight: { getComponent: () => 1 } } },
  };
  const still = () => ({ clone: () => ({}), copy() {} });
  const root = { position: still(), quaternion: still(), scale: still(), traverse: (see) => see(mesh), getObjectByName: () => bone, updateMatrixWorld() {} };
  const THREE = {
    Vector3: class {},
    AnimationMixer: class { clipAction() { return { play() { return this; } }; } setTime(t) { now = t; } stopAllAction() {} },
  };
  return probeClip({ THREE, root, clip: { name: 'walk', duration: 1 }, feet: ['LeftFoot'], height: 1 }).track;
}

test('the foot check passes a planted foot that only lowers or lifts, and fails one that slides', () => {
  const python = ['python3', 'python'].find((bin) => spawnSync(bin, ['-c', 'import sys; assert sys.version_info[0] == 3']).status === 0);
  assert.ok(python, 'python 3 is available to run motion.py');
  const dir = mkdtempSync(join(tmpdir(), 'character-motion-'));
  const check = (track) => {
    const file = join(dir, 'track.json');
    writeFileSync(file, JSON.stringify(track));
    const { status, stdout } = spawnSync(python, [fileURLToPath(new URL('../skills/juice/motion.py', import.meta.url)), file], { encoding: 'utf8' });
    return { status, stdout };
  };
  const wave = (t) => (1 - Math.cos(2 * Math.PI * t)) / 2; // 0 to 1 and back
  try {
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
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
