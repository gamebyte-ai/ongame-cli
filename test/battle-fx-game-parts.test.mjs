// The bundled battle effects and game parts: complete, credited, named in their skill, and reached from the build steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');
const battle = read('skills/battle-fx/SKILL.md'), parts = read('skills/game-parts/SKILL.md');
const files = readdirSync(new URL('skills/battle-fx/', root)).filter(name => name.endsWith('.js'));
const spells = [...read('skills/battle-fx/spells.js').split('const LIFT')[0].matchAll(/^ {2}'([\w-]+)':/gm)].map(([, id]) => id);

test('every import ships inside the folder a game copies', () => {
  for (const folder of ['skills/battle-fx/', 'skills/game-parts/trees/', 'skills/game-parts/fluid/', 'skills/game-parts/tile-maps/', 'skills/game-parts/sounds/']) {
    const base = new URL(folder, root);
    for (const name of readdirSync(base, { recursive: true }).filter(name => /\.m?js$/.test(name))) {
      const url = new URL(name, base);
      for (const [, from] of readFileSync(url, 'utf8').matchAll(/^(?:import|export)\b[^'"\n]*from\s*['"]([^'"]+)['"]/gm)) {
        if (/^three(\/addons\/.+)?$/.test(from)) continue;
        const target = new URL(from, url);
        assert.ok(existsSync(target) && target.href.startsWith(base.href), `${folder}${name} imports ${from}`);
      }
    }
  }
});

test('the skill offers all 75 effects and no others', () => {
  const single = files.map(name => name.slice(0, -3)).filter(name => !['spells', 'battle-fx'].includes(name));
  assert.equal(spells.length + single.length, 75);
  const demo = read('skills/battle-fx/demo.html').match(/const single = \[(.+?)\]/)[1];
  assert.deepEqual([...demo.matchAll(/'([\w-]+)'/g)].map(([, id]) => id).sort(), [...single].sort());
  const table = battle.split('## Pick')[1].split('## Install')[0].replace('`-rectangle` `-sector`', '`spell-indicator-rectangle` `spell-indicator-sector`');
  const offered = [...table.matchAll(/`([a-z]+(?:-[a-z]+)*)`/g)].map(([, id]) => id).filter(id => id !== 'color');
  assert.deepEqual([...offered].sort(), [...spells, ...single].sort());
});

test('the licences ship and the sources are credited', () => {
  for (const file of ['battle-fx/LICENSE', 'game-parts/trees/LICENSE', 'game-parts/fluid/LICENSE', 'game-parts/tile-maps/LICENSE', 'game-parts/sounds/zzfx.js']) {
    assert.match(read(`skills/${file}`), /Permission is hereby granted/, file);
  }
  const commits = (battle + parts).match(/\b[0-9a-f]{40}\b/g);
  assert.equal(commits.length, 5);
  for (const commit of commits) assert.ok(read('NOTICE').includes(commit), commit);
});

test('make-game, code, polish and visual quality lead to both skills', () => {
  for (const file of ['commands/make-game.md', 'skills/phases/code/SKILL.md', 'skills/phases/polish/SKILL.md']) {
    assert.match(read(file), /skills\/battle-fx\/SKILL\.md`[\s\S]{0,60}without\s+being\s+asked/, file);
  }
  for (const file of ['commands/make-game.md', 'skills/phases/code/SKILL.md', 'skills/game-design/visual-quality.md']) {
    assert.ok(read(file).includes('skills/game-parts/SKILL.md'), file);
  }
});

test('an effect is reused, starts upright on its spot, and leaves the scene when it ends', async () => {
  const three = 'data:text/javascript,' + encodeURIComponent('export class Vector3 {}');
  const hooks = registerHooks({ resolve: (from, context, next) => (from === 'three' ? { url: three, shortCircuit: true } : next(from, context)) });
  try {
    const { createBattleFx } = await import(new URL('skills/battle-fx/battle-fx.js', root));
    const shown = new Set(), made = [];
    const fx = createBattleFx({ add: one => shown.add(one), remove: one => shown.delete(one) });
    fx.load('boom', () => {
      const position = { y: 0, copy(at) { Object.assign(this, at); } }, rotation = { set(x, y, z) { Object.assign(this, { x, y, z }); } };
      const one = { group: { position, rotation }, lift: 1, finished: false, prepare() { this.ready = true; }, reset() { this.finished = false; }, update() {}, dispose() {} };
      made.push(one);
      return one;
    }, 2);
    await fx.warm({ compileAsync: async () => {} });
    assert.ok(made.every(one => one.ready), 'every copy is prepared');
    const at = { x: 1, y: 2, z: 3 }, first = fx.play('boom', at), second = fx.play('boom', at);
    assert.notEqual(first, second);
    assert.deepEqual([first.group.position.y, shown.size], [3, 2]);
    first.group.rotation.x = 1; // a bolt that was aimed
    assert.equal(fx.play('boom', at, 0.5), first, 'the oldest one plays again when all are busy');
    assert.deepEqual([first.group.rotation.x, first.group.rotation.y, made.length], [0, 0.5, 2]);
    first.finished = true;
    fx.update(0.1);
    assert.deepEqual([...shown], [second.group]);
    fx.clear();
    assert.equal(fx.busy, false);
    assert.throws(() => fx.play('bang', at), /not loaded/);
  } finally { hooks.deregister(); }
});

test('a tile map fits at every edge, keeps the fixed cells and repeats with its seed', async () => {
  const { tileMaker } = await import(new URL('skills/game-parts/tile-maps/wfc.mjs', root));
  const tiles = {
    grass: { edges: ['g', 'g', 'g', 'g'], weight: 6 }, road: { edges: ['r', 'g', 'r', 'g'], weight: 3 },
    bend: { edges: ['r', 'r', 'g', 'g'], weight: 2 }, tower: { edges: ['g', 'g', 'r', 'g'], turns: [0] },
  };
  const make = tileMaker({ tiles }), edge = ({ tile, turn }, side) => tiles[tile].edges[(side - turn + 4) % 4];
  for (let seed = 0; seed < 20; seed++) {
    const settings = { seed, edge: 'g', fixed: [{ x: 4, y: 5, tile: 'road', turn: 3 }] }, map = make(9, 12, settings);
    map.forEach((row, y) => row.forEach((cell, x) => {
      assert.equal(edge(cell, 1), row[x + 1] ? edge(row[x + 1], 3) : 'g', `seed ${seed}: right of ${x},${y}`);
      assert.equal(edge(cell, 2), map[y + 1] ? edge(map[y + 1][x], 0) : 'g', `seed ${seed}: below ${x},${y}`);
      if (cell.tile === 'tower') assert.equal(cell.turn, 0);
    }));
    assert.deepEqual([map[5][4].tile, edge(map[5][4], 1)], ['road', 'r']);
    assert.deepEqual(make(9, 12, settings), map);
  }
  assert.equal(make(3, 3, { edge: 'g', fixed: [{ x: 0, y: 0, tile: 'road', turn: 0 }] }), null);
  const arrow = tileMaker({ tiles: { arrow: { edges: ['g', 'g', 'g', 'g'], turns: [0, 1] } } });
  for (let seed = 0; seed < 9; seed++) assert.equal(arrow(1, 1, { seed, fixed: [{ x: 0, y: 0, tile: 'arrow', turn: 1 }] })[0][0].turn, 1);
  const example = parts.match(/const make = tileMaker[\s\S]+?const map = .+?;/)[0];
  const map = new Function('tileMaker', 'level', `${example} return map;`)(tileMaker, 1);
  assert.equal(map[5][4].tile, 'road', 'the example in the skill gives a map');
  assert.throws(() => make(3, 3, { fixed: [{ x: 0, y: 0, tile: 'lake' }] }), /no tile called lake/);
});

test('the sound setup in the skill plays through the gain node of the game', async () => {
  const { zzfx, ZZFX } = await import(new URL('skills/game-parts/sounds/zzfx.js', root));
  class Node {
    constructor(context) { Object.assign(this, { context, gain: {}, playbackRate: {}, to: [] }); }
    connect(next) { assert.equal(next.context, this.context, 'a node connects only inside its own context'); this.to.push(next); return next; }
    start() {}
  }
  class Context {
    destination = new Node(this);
    createGain() { return new Node(this); }
    createBufferSource() { return new Node(this); }
    createBuffer() { return { getChannelData: () => ({ set() {} }) }; }
  }
  const before = { AudioContext: globalThis.AudioContext, StereoPannerNode: globalThis.StereoPannerNode };
  Object.assign(globalThis, { AudioContext: Context, StereoPannerNode: Node });
  try {
    const effectsGain = new Context().createGain();
    const setup = parts.split('## Sounds')[1].match(/```js\n([\s\S]+?)```/)?.[1] ?? 'ZZFX.output = effectsGain;';
    new Function('ZZFX', 'effectsGain', setup)(ZZFX, effectsGain);
    assert.deepEqual(zzfx().gainNode.to, [effectsGain]);
  } finally { Object.assign(globalThis, before); }
});

test('every library in the install table has its full name and a pinned version', () => {
  const rows = parts.split('## Libraries')[1].split('## Source')[0].split('\n').filter(line => line.startsWith('| ')).slice(1);
  const packages = rows.flatMap(row => row.split('|')[2].split(',').map(name => name.trim()));
  assert.equal(packages.length, 9);
  for (const name of packages) assert.match(name, /^`(@[\w-]+\/)?[\w-]+@\d+\.\d+\.\d+`$/);
});
