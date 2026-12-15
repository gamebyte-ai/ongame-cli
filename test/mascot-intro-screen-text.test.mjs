// Every game with a character shows it big and waving on its intro or home screen. make-game and the
// visual-quality rules must point to the staging section in the mascot-video skill.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('the intro-screen mascot standard exists and is reachable', () => {
  assert.ok(read('skills/mascot-video/SKILL.md').includes('## The intro screen (studio standard)'));
  for (const rel of ['commands/make-game.md', 'skills/game-design/visual-quality.md']) {
    assert.ok(read(rel).includes('"The intro screen" in'), `${rel} points to the intro-screen standard`);
  }
});
