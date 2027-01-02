// The bundled effects: complete, credited, and reached from every step that builds a scene.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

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

// Three.js is not a dependency here, so an effect that imports it gets `url` instead.
async function withThree(url, run) {
  const hooks = registerHooks({ resolve: (from, context, next) => (from === 'three' ? { url, shortCircuit: true } : next(from, context)) });
  try { await run(); } finally { hooks.deregister(); }
}

test('a shot hits the enemy as it is drawn now: moved, bent, without hidden parts', () => {
  const three = process.env.THREE_MODULE ? pathToFileURL(process.env.THREE_MODULE).href : new URL('fixtures/three-shift.mjs', import.meta.url).href;
  return withThree(three, async () => {
    const T = await import(three);
    const { createDamage } = await import(new URL(`${folder}damage/damage.mjs`, root));
    // Triangles on the body around y = 1, on the neck around y = 1.3 and on the head around y = 1.5. Both bones hold
    // the neck. A wagon can carry the enemy.
    const enemy = () => {
      const scene = new T.Group(), wagon = new T.Group(), model = new T.Group(), gear = new T.Group(), body = new T.Bone(), head = new T.Bone();
      head.name = 'head';
      head.position.set(0, 1.4, 0);
      body.add(head);
      const geometry = new T.BufferGeometry()
        .setAttribute('position', new T.BufferAttribute(new Float32Array([-0.2, 0.8, 0, 0.2, 0.8, 0, 0, 1.2, 0, -0.1, 1.25, 0, 0.1, 1.25, 0, 0, 1.4, 0, -0.1, 1.45, 0, 0.1, 1.45, 0, 0, 1.6, 0]), 3))
        .setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(Array(9).fill([0, 1, 0, 0]).flat()), 4))
        .setAttribute('skinWeight', new T.BufferAttribute(new Float32Array([0, 0, 0, 0.5, 0.5, 0.5, 1, 1, 1].flatMap(w => [1 - w, w, 0, 0])), 4));
      const mesh = new T.SkinnedMesh(geometry, new T.MeshBasicMaterial());
      gear.add(mesh);
      model.add(body, gear);
      wagon.add(model);
      scene.add(wagon);
      scene.updateMatrixWorld(true);
      mesh.bind(new T.Skeleton([body, head]));
      const floor = [];
      const damage = createDamage(model, { scene, limbs: { head: 'head' }, floor: x => (floor.push(x), 0) });
      const shoot = (x, y = 1.5) => damage.hit(new T.Ray(new T.Vector3(x, y, 3), new T.Vector3(0, 0, -1)));
      return { scene, wagon, model, gear, head, damage, floor, shoot };
    };
    assert.equal(enemy().shoot(0)?.part, 'head', 'control: an enemy that did not move');
    for (const mover of ['model', 'wagon']) {
      const shot = enemy();
      for (const x of [2, 5]) {
        shot[mover].position.set(x, 0, 0);
        assert.equal(shot.shoot(x)?.part, 'head', `${mover} at ${x}: a shot at the head`);
        assert.equal(shot.shoot(2 * x), null, `${mover} at ${x}: a shot at empty space`);
      }
      const cut = enemy();
      cut[mover].position.set(2, 0, 0);
      cut.damage.sever('head');
      cut.damage.step(1 / 60);
      assert.ok(cut.floor.length > 0);
      for (const x of cut.floor) assert.ok(Math.abs(x - 2) < 0.2, `${mover} at 2: part of the lost head falls at ${x}`);
    }

    // The head leans 1 to the side, so the neck between both bones is drawn at half of that.
    const bent = enemy();
    bent.head.position.x = 1;
    assert.ok(bent.shoot(0.5, 1.3), 'a shot at the bent neck');
    for (const x of [0, 1]) assert.equal(bent.shoot(x, 1.3), null, `a shot at ${x}, where one bone alone would put the neck`);

    const hidden = enemy();
    hidden.gear.visible = false;
    assert.equal(hidden.shoot(0), null, 'a shot at a mesh in a hidden group');
    const before = hidden.scene.children.length;
    hidden.damage.sever('head');
    assert.equal(hidden.scene.children.length, before, 'a hidden mesh does not fall with the limb');
  });
});

test('bursts start at no more than three moments in any second', async () => {
  // The launch schedule only needs these names to exist.
  const three = 'data:text/javascript,' + encodeURIComponent('export class Color {} export class Vector3 {}');
  await withThree(three, async () => {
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
  });
});
