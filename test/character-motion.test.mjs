// skills/character-motion repairs a rigged character that moves wrongly. It must be found from the fault a maker
// describes, and be named at each step where a 3D character is loaded or finished.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../skills/character-motion/skin-probe.mjs'; // fails here if the shipped script does not parse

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
