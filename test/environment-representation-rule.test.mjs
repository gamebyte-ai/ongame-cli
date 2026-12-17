import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rule = 'concept-first-environment-representation';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('environment representation is active before asset preparation, not just during polish', () => {
  const command = read('commands/make-game.md');
  assert.match(command, new RegExp(`Before preparing environment assets[\\s\\S]*?visual-quality\\.md#${rule}`));
  assert.ok(command.indexOf(`visual-quality.md#${rule}`) < command.indexOf('## Current working mode'));
  assert.ok(read('skills/game-design/game-rules.md').includes(`visual-quality.md#${rule}`));
  assert.ok(read('skills/art-direction/SKILL.md').includes(`visual-quality.md#${rule}`));
});

test('concept outcome, all reachable views, behavior and measured cost determine the choice', () => {
  const guidance = read('skills/game-design/visual-quality.md');
  const section = guidance.split('## Concept-first environment representation')[1]?.split('## ')[0] ?? '';
  for (const expected of [
    'Match the concept in the playable game',
    'element\'s job',
    'visual-only scenery with a stable viewpoint',
    'collision',
    'A moving camera does not automatically require full simulation',
    'Compare fixed, equally framed captures',
    'representative target device',
    'equal FPS at the refresh cap',
    'Never change the gameplay camera or default',
  ]) assert.ok(section.includes(expected), expected);
});
