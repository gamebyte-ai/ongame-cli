#!/usr/bin/env node
/**
 * Grow a tileable surface with Matsynth. Needs only Node 20.15 or later.
 *
 *   node grow.mjs list [bark|rock|ground|masonry]
 *   node grow.mjs <preset> --out <dir> [--size 512] [--seed 11] [--height]
 *
 * Writes <preset>-color.png, -normal.png (OpenGL +Y) and -orm.png (R occlusion, G roughness, B metalness 0).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { crc32, deflateSync } from 'node:zlib';
import { loadMatsynth } from './matsynth.mjs';

const usage = 'usage: grow.mjs list [engine] | grow.mjs <preset> --out <dir> [--size 512] [--seed 11] [--height]';

function chunk(type, data) {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length);
  out.write(type, 4, 'latin1');
  out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8);
  return out;
}

function png(pixels, size) {
  const row = pixels.length / size, raw = Buffer.alloc((row + 1) * size), head = Buffer.alloc(13);
  for (let y = 0; y < size; y++) raw.set(pixels.subarray(y * row, (y + 1) * row), y * (row + 1) + 1);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head[8] = 8;
  head[9] = row === size ? 0 : 2; // grey or RGB
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

async function main() {
  const { values: o, positionals: [name, engine] } = parseArgs({
    allowPositionals: true,
    options: { out: { type: 'string' }, size: { type: 'string', default: '512' }, seed: { type: 'string', default: '0' }, height: { type: 'boolean' } },
  });
  const matsynth = await loadMatsynth(readFileSync(new URL('./matsynth.wasm', import.meta.url)));
  if (name === 'list') {
    for (const p of matsynth.list()) if (!engine || p.engine === engine) console.log(`${p.name}  ${p.engine}  ${p.meters} m`);
    return;
  }
  if (!name || !o.out) throw new Error(usage);
  const set = matsynth.grow(name, Number(o.size), Number(o.seed));
  mkdirSync(o.out, { recursive: true });
  for (const map of ['color', 'normal', 'orm', ...(o.height ? ['height'] : [])]) {
    const file = join(o.out, `${name}-${map}.png`);
    writeFileSync(file, png(set[map], set.size));
    console.log(file);
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
