import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('planning and levels phase share the level design calculation', () => {
  for (const path of [
    'commands/make-game.md', 'skills/game-design/game-rules.md', 'skills/game-design/SKILL.md',
    'skills/game-design/economy.md', 'skills/game-design/shop-bundles.md',
    'skills/difficulty-curve/SKILL.md', 'skills/phases/levels/SKILL.md',
  ]) {
    assert.match(read(path), /skills\/level-design\/SKILL\.md.{0,80}Step 6/s, path);
  }
});

test('small price edits still count, games without levels skip the calculation', () => {
  const fast = read('commands/make-game.md').split('## Small edits')[1].split('\n## ')[0];
  assert.match(fast, /price-only.*Step 6/);
  const skill = read('skills/level-design/SKILL.md');
  assert.match(skill, /pattern:level-design.*Step 6/s);
  for (const trigger of ['price', 'reward', 'unlock', 'booster']) {
    assert.ok(skill.split('**Skip it**')[0].includes(trigger), trigger);
  }
  assert.match(skill, /Skip it.*without a level sequence/);
  assert.doesNotMatch(skill, /touches no level, booster or reward/);
});
