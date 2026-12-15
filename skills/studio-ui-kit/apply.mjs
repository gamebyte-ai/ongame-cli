#!/usr/bin/env node
/**
 * Copies the Royal Blue and Gold studio UI kit into a web game:
 * - src/shell/studioKitAssets.ts, studioKitTheme.ts, studioNavSkin.ts, studioScreens.ts
 * - public/assets/studio-ui-kit/*.png (32 studio-grade glossy Royal Blue & Gold art assets)
 *
 *   node apply.mjs <gameDir>
 *
 * Exit 0 = written or already current. Exit 2 = refused; line `studio-ui-kit: nothing written (<reason>)`.
 */
import {
  copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync,
} from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MARKER = '// ongame:studio-ui-kit';
export const FILES = Object.freeze([
  'studioKitAssets.ts',
  'studioKitTheme.ts',
  'studioNavSkin.ts',
  'studioScreens.ts',
]);
export const SHELL_DIR = join('src', 'shell');
export const ASSETS_DIR = join('public', 'assets', 'studio-ui-kit');
const SKILL_ROOT = fileURLToPath(new URL('.', import.meta.url));
export const SKILL_SHELL = join(SKILL_ROOT, 'shell');
export const SKILL_ASSETS = join(SKILL_ROOT, 'assets');
export const ASSET_FILES = Object.freeze(
  readdirSync(SKILL_ASSETS).filter((n) => n.endsWith('.png')).sort(),
);

const shown = (dir, path) => relative(dir, path).split(sep).join('/');

/** Returns true when `dest` exists with identical bytes to `src` (size-checked before reading). */
export function filesMatch(src, dest) {
  if (!existsSync(dest)) return false;
  if (statSync(src).size !== statSync(dest).size) return false;
  return readFileSync(dest).equals(readFileSync(src));
}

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
  const shellDir = join(g.root, SHELL_DIR);
  const assetsDir = join(g.root, ASSETS_DIR);
  const shellWrites = [];
  for (const name of FILES) {
    const src = join(SKILL_SHELL, name);
    const dest = join(shellDir, name);
    if (filesMatch(src, dest)) continue;
    if (existsSync(dest) && !readFileSync(dest, 'utf8').includes(MARKER)) {
      return { reason: 'game-file', detail: `${shown(g.root, dest)} is not from studio-ui-kit; rename it first` };
    }
    shellWrites.push([dest, readFileSync(src)]);
  }
  const assetCopies = [];
  for (const name of ASSET_FILES) {
    const src = join(SKILL_ASSETS, name);
    const dest = join(assetsDir, name);
    if (!filesMatch(src, dest)) assetCopies.push([src, dest]);
  }
  if (shellWrites.length) mkdirSync(shellDir, { recursive: true });
  for (const [dest, bytes] of shellWrites) writeFileSync(dest, bytes);
  if (assetCopies.length) mkdirSync(assetsDir, { recursive: true });
  for (const [src, dest] of assetCopies) copyFileSync(src, dest);
  return { ok: true, shellCount: FILES.length, assetCount: ASSET_FILES.length };
}

function main() {
  const r = applyTo(process.argv[2]);
  if (!r.reason) return;
  const why = `studio-ui-kit: nothing written (${r.reason}) ${r.detail}`;
  console.error(r.reason === 'usage' ? `usage: ${r.detail}` : why);
  process.exit(2);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) main();
