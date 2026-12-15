#!/usr/bin/env node
/**
 * Fails a gamelabs web game that is missing the studio tutorial finger or tile-shatter modules.
 *
 *   node check.mjs <gameDir>   # 0 pass or not a web game; 1 missing modules; 2 unreadable
 */
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILES, MARKER, SHELL_DIR } from './apply.mjs';

const EXTS = new Set(['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs', '.cjs']);
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'android', 'ios', 'www']);

function isWebGame(root) {
  if (!existsSync(join(root, 'package.json'))) return false;
  const src = join(root, 'src');
  if (!existsSync(src)) return false;
  let gamelabs = false;
  const stack = [src];
  while (stack.length) {
    const dir = stack.pop();
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        if (!SKIP.has(ent.name)) stack.push(join(dir, ent.name));
        continue;
      }
      if (!EXTS.has(extname(ent.name))) continue;
      const text = readFileSync(join(dir, ent.name), 'utf8');
      if (text.includes('@gamebyte/gamelabsjs')) gamelabs = true;
    }
  }
  return gamelabs;
}

function compareFile(gameDir, name, expected) {
  const path = join(gameDir, SHELL_DIR, name);
  if (!existsSync(path)) return `missing ${SHELL_DIR}/${name}`;
  const cur = readFileSync(path, 'utf8');
  if (!cur.includes(MARKER)) return `${SHELL_DIR}/${name} lacks studio-effects marker`;
  if (cur !== expected) return `${SHELL_DIR}/${name} differs from plugin; re-run apply.mjs`;
  return null;
}

export function checkGame(gameDir) {
  const root = resolve(gameDir);
  if (!isWebGame(root)) return { status: 0, note: 'not a gamelabs web game' };
  const skillDir = fileURLToPath(new URL('.', import.meta.url));
  const fails = [];
  for (const name of FILES) {
    const expected = readFileSync(join(skillDir, 'shell', name), 'utf8');
    const err = compareFile(root, name, expected);
    if (err) fails.push(err);
  }
  if (fails.length) return { status: 1, fails };
  return { status: 0 };
}

function main() {
  const gameDir = process.argv[2];
  if (!gameDir) {
    console.error('usage: node check.mjs <gameDir>');
    process.exit(2);
  }
  const r = checkGame(gameDir);
  if (r.status === 1) {
    for (const f of r.fails) console.error(`FAIL ${f}`);
    process.exit(1);
  }
  process.exit(0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) main();