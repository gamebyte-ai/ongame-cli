/**
 * skills/terrain/terrain.three.ts heightGrid on synthetic height maps: heights span 0..1, a stepped ramp (forge's
 * ~35 grey levels) comes out smooth, and row 0 of the image is row 0 of the grid (the far side).
 * Run: node --test test/terrain.test.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodeModule from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, test } from 'node:test';

const { stripTypeScriptTypes } = nodeModule; // not a named import: older nodes lack it, and the tests skip
const skip = typeof stripTypeScriptTypes === 'function' ? false : 'needs a node with module.stripTypeScriptTypes';

let loaded;
function load() {
  return (loaded ??= compile());
}
async function compile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'terrain-'));
  after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const stub = path.join(dir, 'three.mjs');
  fs.writeFileSync(stub, 'export {};\n');
  const ts = fs.readFileSync(path.resolve(import.meta.dirname, '../skills/terrain/terrain.three.ts'), 'utf8');
  const out = path.join(dir, 'terrain.mjs');
  fs.writeFileSync(out, stripTypeScriptTypes(ts).replace("from 'three'", `from '${pathToFileURL(stub)}'`));
  return import(pathToFileURL(out));
}

// A w x w grey image whose value is f(x, y) in 0..255.
function image(w, f) {
  const px = new Uint8ClampedArray(w * w * 4);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const v = f(x, y), k = (y * w + x) * 4;
    px[k] = px[k + 1] = px[k + 2] = v; px[k + 3] = 255;
  }
  return px;
}

test('heights span 0..1 and the top row of the image is grid row 0', { skip }, async () => {
  const { heightGrid } = await load();
  const w = 128, grid = 64;
  const h = heightGrid(image(w, (x, y) => 40 + Math.round((y / (w - 1)) * 160)), w, w, grid);
  assert.equal(h.length, grid * grid);
  assert.equal(Math.min(...h), 0);
  assert.equal(Math.max(...h), 1);
  assert.ok(h[0] < 0.05 && h[(grid - 1) * grid] > 0.95, 'dark top row → low row 0, bright bottom → high last row');
});

test('a ramp of 35 grey steps comes out without steps', { skip }, async () => {
  const { heightGrid } = await load();
  const w = 256, grid = 128;
  const stepped = image(w, (x) => Math.floor((x / w) * 35) * Math.floor(255 / 34));
  const row = (h) => Array.from(h.slice(64 * grid, 65 * grid));
  const flats = (r) => r.slice(1).filter((v, i) => Math.abs(v - r[i]) < 1e-6).length;
  assert.ok(flats(row(heightGrid(stepped, w, w, grid, 2, 0))) > 40, 'unsmoothed: many flat cells between steps');
  const smooth = row(heightGrid(stepped, w, w, grid));
  for (let i = 8; i < grid - 8; i++) assert.ok(smooth[i] > smooth[i - 1], `smoothed ramp rises at cell ${i}`);
});
