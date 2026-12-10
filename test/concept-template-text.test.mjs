// Can, 2026-12-10: concepts must follow our ongame-cli templates, not come out as independent art.
// The concept anchor takes the chosen template's screenshots as references and is checked against them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const flat = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8').replace(/\s+/g, ' ');

test('the concept anchor is forged from the template screenshots and checked against them', () => {
  const text = flat('skills/phases/concept/SKILL.md');
  const i = text.indexOf('**Follow our template, not a blank page.**');
  const j = text.indexOf('2. Generate EVERY other set member');
  assert.ok(i > -1 && i < j, 'the template rule comes before the set is generated');
  const block = text.slice(i, j);
  assert.ok(block.includes('`{gameDir}/assets/reference/template/`'), 'template screenshots are saved');
  assert.ok(block.includes('editOf=[<template screenshot ids>, <source game ids>]'), 'anchor uses them as editOf');
  assert.ok(block.includes('A prompt-only anchor is not accepted.'));
  assert.ok(block.includes('re-forge once with the same `editOf`'), 'a clear deviation is re-forged');
  assert.ok(block.includes('Never show the maker a concept screen that does not follow the template.'));
});

test('game-concept points to the template rule', () => {
  assert.ok(flat('skills/game-concept/SKILL.md').includes('"Follow our template, not a blank page"'));
});
