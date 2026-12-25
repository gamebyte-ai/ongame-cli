import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('planning and feature entry points lead to the shared selection rules', () => {
  for (const path of ['commands/make-game.md', 'skills/game-design/SKILL.md',
    'skills/phases/concept/SKILL.md', 'skills/phases/docs/SKILL.md', 'skills/phases/code/SKILL.md', 'codex/README.md']) {
    const link = read(path).match(/\]\(([^)]+#choose-game-systems)\)/);
    assert.ok(link, path);
    assert.equal(new URL(link[1], new URL('../' + path, import.meta.url)).pathname,
      new URL('../skills/game-design/game-rules.md', import.meta.url).pathname);
  }
});

test('the public rules include the lookup and a usable starter set', () => {
  const rules = read('skills/game-design/game-rules.md');
  assert.ok(rules.includes('## Choose game systems'));
  assert.ok(rules.includes('knowledge_get({ key: "pattern:module-selection" })'));
  for (const key of ['core-save', 'shell-settings', 'puzzle-newcomer-guide', 'meta-daily-rewards'])
    assert.ok(rules.includes('template:' + key), key);
});

test('selection covers ranking, defaults, optional extras and existing systems', () => {
  const rules = read('skills/game-design/game-rules.md').split('## Choose game systems')[1]
    .replace(/\s+/g, ' ');
  for (const instruction of [
    'highest-ranked compatible active template',
    'include every applicable must-have',
    'one short sentence',
    'leave it out unless requested',
    'keep the existing system',
    'Reuse it automatically',
    'template_get({ key })',
  ]) assert.ok(rules.includes(instruction), instruction);
});
