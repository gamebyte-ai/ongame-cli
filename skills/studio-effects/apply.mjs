#!/usr/bin/env node
/**
 * Copies studio-standard tutorial finger and tile-shatter feel modules into a web game:
 * src/shell/tutorialFinger.ts and src/shell/tileShatterFeel.ts
 *
 *   node apply.mjs <gameDir>
 *
 * Exit 0 = written or already current. Exit 2 = refused; line `studio-effects: nothing written (<reason>)`.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MARKER = '// ongame:studio-effects';
export const FILES = Object.freeze(['tutorialFinger.ts', 'tileShatterFeel.ts']);
export const SHELL_DIR = join('src', 'shell');
const SKILL_SHELL = join(fileURLToPath(new URL('.', import.meta.url)), 'shell');

export const shown = (dir, path) => relative(dir, path).split(sep).join('/');

function gameRoot(arg) {
  if (!arg) return { reason: 'usage', detail: 'node apply.mjs <gameDir>' };
  const root = resolve(arg);
  if (!existsSync(root)) return { reason: 'not-a-game', detail: `missing ${shown(process.cwd(), root)}` };
  const pkg = join(root, 'package.json');
  if (!existsSync(pkg)) return { reason: 'not-a-game', detail: `no package.json in ${shown(process.cwd(), root)}` };
  return { root };
}

function readSkillFile(name) {
  const path = join(SKILL_SHELL, name);
  return readFileSync(path);
}

function writeIfNeeded(gameDir, name, bytes) {
  const dir = join(gameDir, SHELL_DIR);
  mkdirSync(dir, { recursive: true });
  const dest = join(dir, name);
  if (existsSync(dest)) {
    const cur = readFileSync(dest, 'utf8');
    const next = bytes.toString('utf8');
    if (!cur.includes(MARKER) && cur !== next) {
      return { reason: 'game-file', detail: `${shown(gameDir, dest)} is not from studio-effects; rename it first` };
    }
    if (cur === next) return { ok: 'current', dest };
  }
  writeFileSync(dest, bytes);
  return { ok: 'written', dest };
}

export function applyTo(gameDir) {
  const g = gameRoot(gameDir);
  if (g.reason) return g;
  const blocks = new Map(FILES.map((f) => [f, readSkillFile(f)]));
  for (const name of FILES) {
    const r = writeIfNeeded(g.root, name, blocks.get(name));
    if (r.reason) return r;
  }
  return { ok: true, root: g.root };
}

function main() {
  const gameDir = process.argv[2];
  const r = applyTo(gameDir);
  if (r.reason === 'usage') {
    console.error(r.detail);
    process.exit(2);
  }
  if (r.reason) {
    console.error(`studio-effects: nothing written (${r.reason}) ${r.detail}`);
    process.exit(2);
  }
  process.exit(0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) main();