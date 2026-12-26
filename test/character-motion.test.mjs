// skills/character-motion repairs a rigged character that moves wrongly. It must be found from the fault a maker
// describes, and be named at each step where a 3D character is loaded or finished.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { probeClip } from '../skills/character-motion/skin-probe.mjs';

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

test('the probe refuses a speed or a length it cannot play, before it plays anything', () => {
  let played = 0;
  const THREE = { AnimationMixer: class { constructor() { played++; throw new Error('played'); } } };
  const probe = (options) => () => probeClip({ THREE, clip: { name: 'walk', duration: 1 }, ...options });
  for (const bad of [{ timeScale: 0 }, { timeScale: -1 }, { timeScale: NaN }, { timeScale: Infinity }, { timeScale: 1e-6 },
    { fps: 0 }, { fps: Infinity }, { clip: { name: 'pose', duration: 0 } }, { feet: ['LeftFoot'] }]) {
    assert.throws(probe(bad), RangeError, JSON.stringify(bad));
  }
  assert.equal(played, 0);
  assert.throws(probe({}), /played/); // control: a normal walk does reach playback
});
