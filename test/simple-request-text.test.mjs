// These are instruction-contract checks, not a substitute for an agent replay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const intake = read('skills/intake/SKILL.md');
const command = read('commands/make-game.md');
const start = intake.indexOf('## Match effort to the request');
const route = intake.slice(start, intake.indexOf('## Judge whether a question helps'));

test('active intake judges simple requests before clarification and retained phase intake', () => {
  assert.ok(start > -1 && start < intake.indexOf('## Judge whether a question helps'));
  assert.ok(start < intake.indexOf('## Retained phase intake reference'));
  assert.match(route, /meaning of the whole request/);
  assert.match(route, /not a keyword list/);
});

test('simple Tetris and Snake examples select code work without research or storyboard', () => {
  for (const prompt of ['basit bir tetris', 'a basic Snake game', 'make Tetris']) assert.ok(route.includes(prompt), prompt);
  for (const decision of ['simple template build', 'research', 'storyboard', 'concept review']) assert.ok(route.includes(decision), decision);
  const i = command.indexOf('## Build simple requests directly');
  const j = command.indexOf('## Play the closest template first');
  assert.ok(i > -1 && i < j, 'effort is selected before template setup');
  const block = command.slice(i, j);
  assert.ok(block.includes('plan.path: "prototype"'));
  assert.ok(block.includes('plan.target: "playable"'));
  assert.ok(block.includes('plan.phases: ["code"]'));
  assert.match(block, /Skip research, deep analysis, storyboard, concept screens and concept review/);
  assert.match(block, /falling pieces, movement, rotation, line clearing, game over and restart/);
  assert.match(block, /unchanged maze or merge preview is not Tetris/);
  assert.match(block, /play_gate/);
});

test('detailed classics and explicit research requests do not take the simple shortcut', () => {
  for (const prompt of ['Tetris with a branching campaign, new mechanics and a custom cast', 'research a simple Tetris concept']) {
    assert.ok(route.includes(prompt), prompt);
  }
  assert.match(route, /keep the existing detailed or explicitly requested mode/);
  assert.match(command, /For detailed or novel requests, keep the existing research and concept flow/);
});

test('template reuse and later concept rules cannot undo the simple decision', () => {
  assert.match(command, /Preserve an existing game's identity and stored path, including a template opened by Desktop/);
  assert.match(command, /For the simple template build, customize it directly and finish after verification/);
  assert.match(command, /The simple template build above is an explicit exception to this default/);
  for (const file of ['skills/game-concept/SKILL.md', 'skills/storyboard/SKILL.md', 'skills/reference/SKILL.md']) {
    const text = read(file);
    assert.match(text, /skills\/intake\/SKILL.md/);
    assert.match(text, /simple template build/);
    assert.match(text, /existing menu or result screen/);
  }
});

test('missing template access does not trigger paid reconstruction or unrequested research', () => {
  const block = command.slice(command.indexOf('## Build simple requests directly'), command.indexOf('## Play the closest template first'));
  assert.match(block, /gated, limited or unavailable/);
  assert.match(block, /never reconstruct withheld template code/);
  assert.match(block, /do not replace it with research or claim a finished game/);
});
