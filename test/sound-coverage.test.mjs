// Sound coverage: every interactive object has at least 2 sounds, every listed action has one, and menu and play
// each have a music track. The rule is in make-game.md (always read) and skills/game-design/sound.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkSoundCoverage } from '../skills/game-design/sound-coverage.mjs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8').replace(/\s+/g, ' ');
const rows = (...ids) => ids.map((id) => ({ id }));
const full = {
  objects: [{ name: 'burger', sounds: ['burger-pick', 'burger-place'] }],
  actions: [{ name: 'walk', sound: 'step' }, { name: 'level transition', sound: 'door' }],
  music: { menu: 'music-menu', play: 'music-play' },
};
const allRows = rows('burger-pick', 'burger-place', 'step', 'door', 'music-menu', 'music-play');

test('a fully covered game passes with 0 uncovered', () => {
  const r = checkSoundCoverage(full, allRows);
  assert.deepEqual([r.ok, r.uncovered, r.objects, r.actions], [true, 0, 1, 2]);
});

test('an object with one sound, a silent action and a missing track are each counted', () => {
  const manifest = rows('burger-pick', 'music-menu').concat([{ id: 'step', silent: true }]);
  const r = checkSoundCoverage(full, manifest);
  assert.equal(r.ok, false);
  assert.deepEqual(r.problems, ['burger has 1 of 2 sounds', 'walk has no sound', 'level transition has no sound', 'no play music']);
  assert.equal(r.uncovered, 4);
});

test('one sound listed twice still counts once, and one track for both screens fails', () => {
  const twice = { ...full, objects: [{ name: 'crate', sounds: ['knock', 'knock'] }], music: { menu: 'm', play: 'm' } };
  const r = checkSoundCoverage(twice, rows('knock', 'step', 'door', 'm'));
  assert.deepEqual(r.problems, ['crate has 1 of 2 sounds', 'menu and play use the same track']);
});

test('music may be left out only with a stated reason', () => {
  assert.equal(checkSoundCoverage({ ...full, music: { none: 'the design is silent by choice' } }, allRows).ok, true);
  assert.equal(checkSoundCoverage({ ...full, music: { none: ' ' } }, allRows).uncovered, 2);
  assert.throws(() => checkSoundCoverage({ ...full, objects: [] }, allRows), /list every object/);
});

test('the command reads the game folder and exits 1 on a gap', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sound-coverage-'));
  try {
    mkdirSync(join(dir, 'audio'));
    writeFileSync(join(dir, 'audio', 'coverage.json'), JSON.stringify(full));
    writeFileSync(join(dir, 'audio', 'manifest.json'), JSON.stringify(rows('burger-pick')));
    const script = fileURLToPath(new URL('../skills/game-design/sound-coverage.mjs', import.meta.url));
    const run = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stdout, /FAIL sound coverage: 5 uncovered, 1 objects and 2 actions checked/);
    writeFileSync(join(dir, 'audio', 'manifest.json'), JSON.stringify(allRows));
    const pass = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
    assert.equal(pass.status, 0);
    assert.match(pass.stdout, /PASS sound coverage: 0 uncovered/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('make-game, the game rules and the audio phase carry the rule', () => {
  assert.ok(read('commands/make-game.md').includes('`skills/game-design/sound.md`'));
  assert.ok(read('skills/game-design/game-rules.md').includes('[Sound coverage and music](sound.md)'));
  const rule = read('skills/game-design/sound.md');
  for (const needle of ['at least 2 sounds of its own', 'Walking gets footsteps', 'Every level transition gets a sound',
    'Report the uncovered count before and after', 'one for the menu and one for play']) {
    assert.ok(rule.includes(needle), needle);
  }
  assert.ok(read('skills/phases/audio/SKILL.md').includes('`skills/game-design/sound.md`'));
  assert.ok(read('skills/game-verify/SKILL.md').includes('`skills/game-design/sound-coverage.mjs <gameDir>`'));
});
