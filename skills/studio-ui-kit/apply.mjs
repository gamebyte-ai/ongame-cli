#!/usr/bin/env node
/**
 * Copies the studio UI kit (Royal Blue & Gold + Bead Bay starter themes, plus Juicy Sort celebration VFX) into a web game:
 * src/shell/studioKitTheme.ts, studioNavSkin.ts, studioCelebration.ts, studioScreens.ts and studioPopups.ts
 *
 *   node apply.mjs <gameDir>
 *
 * Exit 0 = written or already current. Exit 2 = refused; line `studio-ui-kit: nothing written (<reason>)`.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MARKER = '// ongame:studio-ui-kit';
export const FILES = Object.freeze(['studioKitTheme.ts', 'studioNavSkin.ts', 'studioCelebration.ts', 'studioScreens.ts', 'studioPopups.ts']);
export const SHELL_DIR = join('src', 'shell');
export const FONT_DIR = join('public', 'fonts');
export const FONT_FILES = Object.freeze(['ongame-play-v1.ttf', 'ongame-play-v1-NOTICE.txt', 'onGameCurve-Regular.woff2']);
export const SKILL_FONTS = join(fileURLToPath(new URL('.', import.meta.url)), 'fonts');
export const bundledFont = (name) => name === 'onGameCurve-Regular.woff2'
  ? fileURLToPath(new URL('../game-font/onGameCurve-Regular.woff2', import.meta.url))
  : join(SKILL_FONTS, name);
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
      return { reason: 'game-file', detail: `${shown(g.root, dest)} is not from studio-ui-kit; rename it first` };
    }
    writes.push([dest, bytes]);
  }
  for (const name of FONT_FILES) {
    const bytes = readFileSync(bundledFont(name));
    const dest = join(g.root, FONT_DIR, name);
    if (existsSync(dest)) {
      if (readFileSync(dest).equals(bytes)) continue;
      return { reason: 'game-file', detail: `${shown(g.root, dest)} conflicts with the bundled font` };
    }
    writes.push([dest, bytes]);
  }
  for (const [dest, bytes] of writes) {
    mkdirSync(join(dest, '..'), { recursive: true });
    writeFileSync(dest, bytes);
  }
  return { ok: true };
}

function main() {
  const r = applyTo(process.argv[2]);
  if (!r.reason) return;
  const why = `studio-ui-kit: nothing written (${r.reason}) ${r.detail}`;
  console.error(r.reason === 'usage' ? `usage: ${r.detail}` : why);
  process.exit(2);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) main();