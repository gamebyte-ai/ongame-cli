// The bundled effects: complete, credited, and reached from every step that builds a scene.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');
const folder = 'skills/shader-skills/wobble-fx/';
const skill = read('skills/shader-skills/SKILL.md');

test('every module an effect imports ships with it', () => {
  for (const effect of ['water', 'snow', 'fireworks']) {
    const files = readdirSync(new URL(folder + effect, root), { recursive: true }).filter(name => /\.m?js$/.test(name));
    assert.ok(files.includes(`${effect}.mjs`), `${effect} has no entry file`);
    for (const name of files) {
      const url = new URL(`${folder}${effect}/${name}`, root);
      for (const [, from] of readFileSync(url, 'utf8').matchAll(/^(?:import|export)\b[^'"\n]*from\s*['"]([^'"]+)['"]/gm)) {
        if (from === 'three') continue;
        const target = new URL(from, url);
        assert.ok(existsSync(target), `${name} imports missing ${from}`);
        // A game copies one folder, so nothing may reach outside it.
        assert.ok(target.pathname.includes(`/wobble-fx/${effect}/`), `${name} reaches outside: ${from}`);
      }
    }
  }
});

test('the skill names every look and light, and the licences ship', () => {
  for (const [, name] of read(`${folder}water/looks.mjs`).matchAll(/\bname:\s*'([^']+)'/g)) {
    assert.ok(skill.includes(`'${name}'`), `look ${name} is not in the skill`);
  }
  for (const file of ['LICENSE', 'water/HASH-LICENSE.txt', 'snow/PCG3D-LICENSE.txt']) assert.match(read(folder + file), /Permission is hereby granted/);
  const commit = 'e0d4f9c363c3f3f4b617d8ed5cc71d0ea4950ecf';
  assert.ok(skill.includes(commit) && read('NOTICE').includes(commit));
});

test('make-game, code, polish and visual quality lead to the effects unasked', () => {
  for (const file of ['commands/make-game.md', 'skills/phases/code/SKILL.md', 'skills/phases/polish/SKILL.md']) {
    assert.match(read(file), /wobble-fx\/`[\s\S]{0,250}without\s+being\s+asked/, file);
  }
  assert.ok(read('skills/game-design/visual-quality.md').includes('wobble-fx/'));
});
