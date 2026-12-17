import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkSoundCoverage } from '../skills/game-design/sound-coverage.mjs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('sound.md codifies Cube Land BGM transitions, End-Card continuity, SFX tail preservation, and independent toggles', () => {
  const doc = read('skills/game-design/sound.md');
  for (const needle of [
    '400–500 ms',
    'music-menu',
    'music-play',
    'End Card',
    'setMusicVolume',
    'coin-flow-start',
    'coin-flow-arrive',
    'coin-collect',
    'pauseAll()',
    'SettingsBinding',
    'fade',
  ]) {
    assert.ok(doc.includes(needle), `sound.md missing ${needle}`);
  }
  assert.ok(
    !doc.includes('stopAllSfx'),
    'sound.md must not forbid non-existent AudioService stopAllSfx()',
  );
  assert.ok(
    !doc.includes('On the menu and result screens play'),
    'sound.md must not instruct jumping to menu music on the result/end-card screen',
  );
});

test('phases/audio/SKILL.md aligns music-menu, 3-beat reward SFX, SFX tail preservation, and independent toggles', () => {
  const doc = read('skills/phases/audio/SKILL.md');
  for (const needle of [
    'coin-flow-start',
    'coin-flow-arrive',
    'coin-collect',
    'pauseAll()',
    'never jump to `music-menu` while the End Card',
    'SettingsBinding',
  ]) {
    assert.ok(doc.includes(needle), `phases/audio/SKILL.md missing ${needle}`);
  }
  assert.ok(
    !doc.includes('stopAllSfx'),
    'phases/audio/SKILL.md must not reference non-existent stopAllSfx()',
  );
  assert.ok(
    !doc.includes('| `music-menu` | menu and result screens |'),
    'phases/audio/SKILL.md must not label music-menu as the result-screen track',
  );
});

test('sound-coverage rejects music tracks marked loop: false', () => {
  const coverage = {
    objects: [{ name: 'tile', sounds: ['tile-pick', 'tile-place'] }],
    actions: [{ name: 'transition', sound: 'door' }],
    music: { menu: 'music-menu', play: 'music-play' },
  };
  const manifest = [
    { id: 'tile-pick' },
    { id: 'tile-place' },
    { id: 'door' },
    { id: 'music-menu', loop: false },
    { id: 'music-play', loop: true },
  ];
  const res = checkSoundCoverage(coverage, manifest);
  assert.equal(res.ok, false);
  assert.deepEqual(res.problems, ['menu music is not loopable']);
});

test('audio transition rules are wired across shell, end-card, transition, code, and polish skills', () => {
  for (const rel of [
    'commands/make-game.md',
    'skills/game-code/SKILL.md',
    'skills/soft-launch-end-card/SKILL.md',
    'skills/scene-transitions/SKILL.md',
    'skills/phases/polish/SKILL.md',
  ]) {
    const text = read(rel);
    assert.ok(text.includes('sound.md'), `${rel} should reference sound.md`);
  }
});
