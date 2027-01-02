// The bundled effects: complete, credited, and reached from every step that builds a scene.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');
const folder = 'skills/shader-skills/wobble-fx/';
const skill = read('skills/shader-skills/SKILL.md');

test('every module an effect imports ships with it', () => {
  for (const effect of ['water', 'snow', 'fireworks', 'damage']) {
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
  for (const file of ['LICENSE', 'water/HASH-LICENSE.txt', 'snow/PCG3D-LICENSE.txt', 'damage/SPRING-LICENSE.txt']) assert.match(read(folder + file), /Permission is hereby granted/);
  for (const commit of ['e0d4f9c363c3f3f4b617d8ed5cc71d0ea4950ecf', '95181f0c740e040d5098ba4bd544576ea6c3b387']) {
    assert.ok(skill.includes(commit) && read('NOTICE').includes(commit), commit);
  }
});

test('make-game, code, polish and visual quality lead to the effects unasked', () => {
  for (const file of ['commands/make-game.md', 'skills/phases/code/SKILL.md', 'skills/phases/polish/SKILL.md']) {
    assert.match(read(file), /wobble-fx\/`[\s\S]{0,250}without\s+being\s+asked/, file);
  }
  assert.ok(read('skills/game-design/visual-quality.md').includes('wobble-fx/'));
  assert.match(read('commands/make-game.md'), /takes `damage\/`[\s\S]{0,60}without\s+being\s+asked/);
  assert.match(read('skills/phases/code/SKILL.md'), /wobble-fx\/damage\/`[\s\S]{0,60}without\s+being\s+asked/);
});

test('a loose limb shows that limb only', () => {
  // A bare Vector4 ends in 1, which made every loose limb carry the fourth limb along.
  const source = read(`${folder}damage/damage.mjs`);
  assert.match(source, /mask = .*new T\.Vector4\(0, 0, 0, 0\)/);
  for (const name of ['goneA', 'goneB', 'onlyA', 'onlyB']) assert.ok(source.includes(`${name}: mask()`), name);
});

test('bursts start at no more than three moments in any second', async () => {
  // Three.js is not a dependency here, and the launch schedule only needs its names to exist.
  const three = 'data:text/javascript,' + encodeURIComponent('export class Color {} export class Vector3 {}');
  const hooks = registerHooks({ resolve: (from, context, next) => (from === 'three' ? { url: three, shortCircuit: true } : next(from, context)) });
  try {
    const { Launches } = await import(new URL(`${folder}fireworks/fire/launches.mjs`, root));
    const tap = (sky, clock) => sky.add(clock, [{ burst: sky.soonest(clock, clock + 2.4), climb: 2.4 }]);
    const calm = (sky, clock, what) => {
      const moments = [...new Set(sky.at(clock).map(({ burst }) => +burst.toFixed(2)))].sort((a, b) => a - b);
      assert.ok(moments.length > 3, what);
      moments.forEach((moment, i) => assert.ok(!(moments[i + 3] - moment < 0.99), `${what}: ${moments}`));
    };
    for (const auto of [false, true]) for (const taps of [[0, 0.1, 0.2], [0, 0.1, 0.2, 0.25, 0.28, 0.29]]) {
      const sky = new Launches();
      if (!auto) sky.clear(0, Infinity);
      for (const clock of taps) tap(sky, clock);
      assert.ok(sky.finale(0.3, 1) >= 3.2);
      calm(sky, 0.3, 'finale after launches');
      tap(sky, 1);
      sky.finale(1.5, 1);
      calm(sky, 1.5, 'second finale');
    }
    for (let from = 0; from < 20; from += 0.25) {
      const sky = new Launches();
      sky.clear(from, Infinity);
      for (const wait of [0, 0.1, 0.2]) tap(sky, from + wait);
      sky.resume(from + 0.3);
      calm(sky, from + 2.6, 'show after launches');
    }
  } finally { hooks.deregister(); }
});
