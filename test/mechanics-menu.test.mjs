// The mechanics menu only helps if the design step reads it, and it must not override the studio's own rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const menu = read('skills/game-design/mechanics.md');

test('the concept, game rules and level design steps point at the menu', () => {
  assert.ok(read('skills/game-concept/SKILL.md').split('## Shape the concept')[1].split('\n## ')[0]
    .includes('`skills/game-design/mechanics.md`'));
  assert.ok(read('skills/game-design/game-rules.md').includes('](mechanics.md)'));
  assert.ok(read('skills/level-design/SKILL.md').includes('](../game-design/mechanics.md), number 13'));
  assert.match(menu, /^### 13\. Tension and rest$/m);
});

test('every mechanic says when it fits, how to build it, a starting number and its mistake', () => {
  const mechanics = menu.split('\n## Mechanics that rarely fit')[0].split(/^### /m).slice(1);
  assert.equal(mechanics.length, 15);
  mechanics.forEach((text, i) => {
    assert.ok(text.startsWith(`${i + 1}. `), text.split('\n')[0]);
    const at = ['Fits', 'Build', 'Start with', 'Avoid'].map((field) => text.indexOf(`- **${field}:**`));
    assert.ok(at.every((pos, n) => pos > (at[n - 1] ?? 0)), `${text.split('\n')[0]}: four fields in order`);
    assert.match(text.slice(at[2], at[3]), /\d/, `${text.split('\n')[0]}: a starting number`);
  });
});

test("the studio's own rules win over the menu", () => {
  for (const needle of [
    'For a faithful remake, add no mechanic without asking first.',
    'Every number here is a **starting guess**',
    'The fail card, the rescue offer and the life cost all stay.',
    'Read it from the real game state',
    'Never charge real money for a surprise',
    'must also pass the economy check',
  ]) assert.ok(menu.includes(needle), needle);
});
