import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('caldera skill documents triggers, non-triggers, both paths, 6-map wiring, and phone budget', () => {
  const skill = read('skills/caldera/SKILL.md');
  assert.match(skill, /^---\nname: caldera\ndescription: \S.{40,}\n---\n/);
  for (const phrase of [
    'https://github.com/gokayfem/caldera',
    'Caldera-Materials.zip',
    'scripts/atlas.txt',
    'scripts/sample.py',
    'scripts/forms.glsl',
    'scripts/bake.py',
    'scripts/check.py',
    'BaseColor.png',
    'Normal.png',
    'Height.png',
    'Roughness.png',
    'Metallic.png',
    'AO.png',
    'SRGBColorSpace',
    'displacementBias',
    '1 - Roughness',
    'MIT',
  ]) {
    assert.ok(skill.includes(phrase), `missing in skills/caldera/SKILL.md: ${phrase}`);
  }
  assert.match(skill, /when not to use caldera/i);
});

test('shader-skills skill documents triggers, non-triggers, glsl_tools.py CLI, and phone budget', () => {
  const skill = read('skills/shader-skills/SKILL.md');
  assert.match(skill, /^---\nname: shader-skills\ndescription: \S.{40,}\n---\n/);
  for (const phrase of [
    'https://github.com/gokayfem/shader-skills',
    'shader-art-coding',
    'glsl_tools.py" search',
    'glsl_tools.py" examples',
    'glsl_tools.py" bundle',
    'glsl_tools.py" check --standalone',
    'references/subject-routing.md',
    'references/frame-budgets.md',
    'DPR 1',
    '55 fps',
    '390×844',
    'MIT',
  ]) {
    assert.ok(skill.includes(phrase), `missing in skills/shader-skills/SKILL.md: ${phrase}`);
  }
  assert.match(skill, /never use `shader-skills` to bypass a gated `template_get`/i);
  assert.match(skill, /GLSL ES 3\.00 \/ WebGL2 only/i);
});

test('make-game, visual-quality, terrain, and owning phases route cleanly to caldera and shader-skills', () => {
  const makeGame = read('commands/make-game.md');
  assert.ok(makeGame.includes('skills/caldera/SKILL.md'));
  assert.ok(makeGame.includes('skills/shader-skills/SKILL.md'));
  assert.match(makeGame, /never use\s+`shader-skills`\s+to bypass a gated\s+`template_get`/i);

  for (const file of [
    'skills/game-design/visual-quality.md',
    'skills/phases/code/SKILL.md',
    'skills/phases/polish/SKILL.md',
  ]) {
    const text = read(file);
    assert.ok(text.includes('skills/caldera/SKILL.md'), `${file} should reference caldera`);
    assert.ok(text.includes('skills/shader-skills/SKILL.md'), `${file} should reference shader-skills`);
  }

  for (const file of ['skills/terrain/SKILL.md', 'skills/phases/assets/SKILL.md']) {
    assert.ok(read(file).includes('skills/caldera/SKILL.md'), `${file} should reference caldera`);
  }
});

test('SKILLS.lock.json indexes caldera and shader-skills', () => {
  const lock = JSON.parse(read('skills/SKILLS.lock.json'));
  assert.ok(lock.skills.caldera, 'caldera missing from SKILLS.lock.json');
  assert.ok(lock.skills['shader-skills'], 'shader-skills missing from SKILLS.lock.json');
});
