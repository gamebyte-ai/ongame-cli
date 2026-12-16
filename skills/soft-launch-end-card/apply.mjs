#!/usr/bin/env node
/**
 * Copies the soft-launch standard end-card choreography and PixiJS module into a web game:
 * src/shell/endCardChoreography.ts and src/shell/softLaunchEndCard.ts
 *
 *   node apply.mjs <gameDir>
 *
 * Exit 0 = written or already current. Exit 2 = refused; line `soft-launch-end-card: nothing written (<reason>)`.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MARKER = '// ongame:soft-launch-end-card';
export const CUSTOM_OPT_OUT_MARKER = '// ongame:custom-end-card';
export const FILES = Object.freeze(['endCardChoreography.ts', 'softLaunchEndCard.ts']);
export const SHELL_DIR = join('src', 'shell');
export const SKILL_SHELL = join(fileURLToPath(new URL('.', import.meta.url)), 'shell');

const shown = (dir, path) => relative(dir, path).split(sep).join('/');

function gameRoot(arg) {
  if (!arg) return { reason: 'usage', detail: 'node apply.mjs <gameDir>' };
  const root = resolve(arg);
  if (!existsSync(root)) return { reason: 'not-a-game', detail: `missing ${shown(process.cwd(), root)}` };
  if (!existsSync(join(root, 'package.json'))) {
    return { reason: 'not-a-game', detail: `no package.json in ${shown(process.cwd(), root)}` };
  }
  return { root };
}

/** Checks every destination before writing any, so a refusal leaves the game untouched. */
export function applyTo(gameDir) {
  const g = gameRoot(gameDir);
  if (g.reason) return g;
  const dir = join(g.root, SHELL_DIR);
  const writes = [];
  for (const name of FILES) {
    const bytes = readFileSync(join(SKILL_SHELL, name));
    const dest = join(dir, name);
    const cur = existsSync(dest) ? readFileSync(dest) : null;
    if (cur?.equals(bytes)) continue;
    if (cur && !cur.includes(MARKER)) {
      return { reason: 'game-file', detail: `${shown(g.root, dest)} is not from soft-launch-end-card; rename it first` };
    }
    writes.push([dest, bytes]);
  }
  if (writes.length) mkdirSync(dir, { recursive: true });
  for (const [dest, bytes] of writes) writeFileSync(dest, bytes);
  return { ok: true };
}

function main() {
  const r = applyTo(process.argv[2]);
  if (!r.reason) return;
  const why = `soft-launch-end-card: nothing written (${r.reason}) ${r.detail}`;
  console.error(r.reason === 'usage' ? `usage: ${r.detail}` : why);
  process.exit(2);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) main();
