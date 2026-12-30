import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { loadMatsynth } from '../skills/caldera/matsynth/matsynth.mjs';

const dir = new URL('../skills/caldera/matsynth/', import.meta.url);
const cli = fileURLToPath(new URL('grow.mjs', dir));
const matsynth = await loadMatsynth(readFileSync(new URL('matsynth.wasm', dir)));

test('every preset the skill names exists', () => {
  const names = new Set(matsynth.list().map((p) => p.name));
  assert.equal(names.size, 123);
  const table = readFileSync(new URL('../SKILL.md', dir), 'utf8').split('\n').filter((l) => /^\| (Good|Avoid)/.test(l)).join();
  const named = [...table.matchAll(/`([a-z_0-9]+)`/g)].map((m) => m[1]);
  assert.ok(named.length > 10);
  for (const name of named) assert.ok(names.has(name), name);
});

for (const name of ['cobblestone_square', 'cracked_playa', 'gravel_alluvium', 'fissured_basalt']) {
  test(`${name} repeats exactly, changes with the seed and wraps without a seam`, () => {
    const size = 128;
    const a = matsynth.grow(name, size);
    assert.deepEqual(matsynth.grow(name, size), a);
    assert.notDeepEqual(matsynth.grow(name, size, 11).color, a.color);
    // Cobble rows are straight, so its edge may be as sharp as its sharpest row. The others must look like a usual row.
    const cobble = name === 'cobblestone_square';
    for (const map of [a.color, a.normal]) for (const [line, along] of [[size * 3, 3], [3, size * 3]]) { // rows, then columns
      const step = (y, z) => {
        let d = 0;
        for (let i = 0; i < size; i++) for (let c = 0; c < 3; c++) d += Math.abs(map[y * line + i * along + c] - map[z * line + i * along + c]);
        return d;
      };
      const inside = Array.from({ length: size - 1 }, (_, y) => step(y, y + 1)).sort((p, q) => p - q);
      assert.ok(step(size - 1, 0) <= (cobble ? inside.at(-1) * 1.25 : inside[size / 2] * 1.3));
    }
  });
}

test('the command writes real PNGs and refuses an unknown preset', () => {
  const out = mkdtempSync(join(tmpdir(), 'matsynth-'));
  try {
    execFileSync(process.execPath, [cli, 'bark_brown_02', '--out', out, '--size', '64']);
    assert.deepEqual(readdirSync(out).sort(), ['color', 'normal', 'orm'].map((m) => `bark_brown_02-${m}.png`));
    const png = readFileSync(join(out, 'bark_brown_02-color.png'));
    assert.equal(png.readUInt32BE(16), 64);
    const at = png.indexOf('IDAT');
    assert.equal(inflateSync(png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4))).length, 64 * (64 * 3 + 1));
    const bad = spawnSync(process.execPath, [cli, 'nope', '--out', out], { encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /unknown preset "nope"/);
    assert.equal(readdirSync(out).length, 3);
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test('a rebuild that fails keeps the shipped wasm and leaves no folder behind', { skip: process.platform === 'win32' }, () => {
  const tmp = mkdtempSync(join(tmpdir(), 'matsynth-build-'));
  const wasm = readFileSync(new URL('matsynth.wasm', dir));
  try {
    writeFileSync(join(tmp, 'git'), '#!/bin/sh\nexit 7\n', { mode: 0o755 });
    const run = spawnSync('sh', [fileURLToPath(new URL('source/build.sh', dir))], { env: { PATH: `${tmp}:${process.env.PATH}`, HOME: tmp, TMPDIR: tmp } });
    assert.equal(run.status, 7);
    assert.deepEqual(readdirSync(tmp), ['git']);
    assert.deepEqual(readFileSync(new URL('matsynth.wasm', dir)), wasm);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
