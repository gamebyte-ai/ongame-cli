#!/usr/bin/env node
/**
 * Fails a soft-launch gamelabs web game that is missing or has stale soft-launch end-card modules.
 * Games with an explicitly requested custom end-card design opt out by placing `// ongame:custom-end-card`
 * in their source, or by installing `studio-ui-kit` (`// ongame:studio-ui-kit`). If soft-launch-end-card
 * is installed, its copies must always match the plugin.
 *
 *   node check.mjs <gameDir>   # 0 pass / non-gamelabs / opted out; 1 missing or stale; 2 usage
 */
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CUSTOM_OPT_OUT_MARKER, FILES, MARKER, SHELL_DIR, SKILL_SHELL } from './apply.mjs';

const EXTS = new Set(['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs', '.cjs']);
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'android', 'ios', 'www']);
const STUDIO_UI_KIT_MARKER = '// ongame:studio-ui-kit';

/** Scans package.json and src/ once for gamelabs usage and explicit end-card opt-out. */
function scanGameSource(root) {
  const pkgPath = join(root, 'package.json');
  const src = join(root, 'src');
  if (!existsSync(pkgPath) || !existsSync(src)) {
    return { isWebGame: false, hasCustomOptOut: false };
  }
  let isWebGame = readFileSync(pkgPath, 'utf8').includes('@gamebyte/gamelabsjs');
  let hasCustomOptOut = false;
  const stack = [src];
  while (stack.length) {
    const dir = stack.pop();
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, ent.name);
      if (ent.isDirectory()) {
        if (!SKIP.has(ent.name)) stack.push(path);
      } else if (EXTS.has(extname(ent.name))) {
        const text = readFileSync(path, 'utf8');
        if (!isWebGame && text.includes('@gamebyte/gamelabsjs')) isWebGame = true;
        if (!hasCustomOptOut && (text.includes(CUSTOM_OPT_OUT_MARKER) || text.includes(STUDIO_UI_KIT_MARKER))) {
          hasCustomOptOut = true;
        }
        if (isWebGame && hasCustomOptOut) return { isWebGame, hasCustomOptOut };
      }
    }
  }
  return { isWebGame, hasCustomOptOut };
}

function compareFile(name, cur) {
  const rel = `src/shell/${name}`;
  if (cur === null) return `missing ${rel}`;
  if (!cur.includes(MARKER)) return `${rel} lacks soft-launch-end-card marker`;
  if (cur !== readFileSync(join(SKILL_SHELL, name), 'utf8')) return `${rel} differs from plugin; re-run apply.mjs`;
  return null;
}

export function checkGame(gameDir) {
  const root = resolve(gameDir);
  const currentFiles = FILES.map((name) => {
    const path = join(root, SHELL_DIR, name);
    return [name, existsSync(path) ? readFileSync(path, 'utf8') : null];
  });
  const installed = currentFiles.some(([, cur]) => cur?.includes(MARKER));
  if (!installed) {
    const { isWebGame, hasCustomOptOut } = scanGameSource(root);
    if (!isWebGame || hasCustomOptOut) return { status: 0 };
  }
  const fails = currentFiles.map(([name, cur]) => compareFile(name, cur)).filter(Boolean);
  return fails.length ? { status: 1, fails } : { status: 0 };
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
