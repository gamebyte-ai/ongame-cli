// Tests skills/game-design/scene-stack.ts (draw order, tap picking, blocking, floating) and that game-rules.md
// links the scene, physics, Forge and loop-sound lessons.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { stripTypeScriptTypes } from 'node:module';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const cache = new Map();
const read = (rel) => {
  if (!cache.has(rel)) cache.set(rel, readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'));
  return cache.get(rel);
};
const dir = mkdtempSync(join(tmpdir(), 'scene-stack-'));
after(() => rmSync(dir, { recursive: true, force: true }));

let S;
before(async () => {
  const file = join(dir, 'scene-stack.mjs');
  writeFileSync(file, stripTypeScriptTypes(read('skills/game-design/scene-stack.ts')));
  S = await import(pathToFileURL(file).href);
});

const box = { id: 'box', x: 0, y: 0, w: 100, h: 100, foot: { x: 50, y: 100 }, layer: 1 };
const glove = { id: 'glove', x: 20, y: 60, w: 60, h: 60, foot: { x: 50, y: 120 }, layer: 1 };
const hat = { id: 'hat', x: 30, y: -20, w: 40, h: 30, foot: { x: 50, y: 10 }, layer: 2, restsOn: 'box' };
const items = [hat, glove, box];

test('draw order: surface layer first, then lower on screen in front', () => {
  assert.deepEqual(S.drawOrder(items).map((i) => i.id), ['box', 'glove', 'hat']);
});

test('a tap takes the front-most item and never passes through it', () => {
  assert.deepEqual(S.pickAt(items, { x: 50, y: 80 }), { item: glove, blocked: false });
});

test('a covered or loaded item is blocked until what covers it is gone', () => {
  const hit = S.pickAt(items, { x: 5, y: 5 });
  assert.equal(hit.item, box);
  assert.equal(hit.blocked, true);
  assert.deepEqual(S.blockers(box, items).map((i) => i.id).sort(), ['glove', 'hat']);
  assert.equal(S.pickAt([box], { x: 5, y: 5 }).blocked, false);
  assert.equal(S.pickAt(items, { x: 500, y: 500 }), null);
});

test('floating lists items whose foot is on no surface, unless they rest on another item', () => {
  const table = [{ x: 0, y: 90 }, { x: 200, y: 90 }, { x: 200, y: 130 }, { x: 0, y: 130 }];
  const kite = { id: 'kite', x: 0, y: 0, w: 10, h: 10, foot: { x: 5, y: 40 } };
  assert.deepEqual(S.floating([...items, kite], [table]), ['kite']);
});

test('game rules link the scene, physics, Forge and loop-sound lessons', () => {
  const rules = read('skills/game-design/game-rules.md');
  for (const n of ['scene-composition.md', 'physics-feel.md', 'Forge by default', 'start-loop-stop']) assert.ok(rules.includes(n), n);
  assert.match(read('skills/game-design/scene-composition.md'), /Never skew, shear, squash or perspective-warp/);
  assert.match(read('skills/game-design/sound.md'), /## 7\. Continuous actions get one loop/);
});

test('every PR 253 lesson states when it applies and why in terms of the game goal', () => {
  const blocks = [];
  for (const file of ['skills/game-design/scene-composition.md', 'skills/game-design/physics-feel.md']) {
    const sections = read(file).split(/^## \d+\. /m).slice(1);
    assert.ok(sections.length >= 5, `${file} has its numbered sections`);
    sections.forEach((sec, i) => blocks.push([`${file} section ${i + 1}`, sec]));
  }
  blocks.push(
    ['sound.md section 7', read('skills/game-design/sound.md').split('## 7. Continuous actions get one loop')[1] ?? ''],
    ['game-rules.md Forge by default', read('skills/game-design/game-rules.md').split('**Forge by default, prototypes included:**')[1]?.split('\n- ')[0] ?? ''],
  );
  for (const [label, text] of blocks) {
    assert.match(text, /\*\*Applies when:\*\*/, `${label} states Applies when`);
    assert.match(text, /\*\*Why \(game goal\):\*\*/, `${label} states Why (game goal)`);
  }
});
