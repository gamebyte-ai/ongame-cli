#!/usr/bin/env node
/**
 * Fails a gamelabs web game that is missing the studio tutorial finger, tile-shatter or reward-sparkle modules.
 *
 *   node check.mjs <gameDir>   # 0 pass or not a web game; 1 missing modules; 2 usage
 */
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILES, MARKER, SHELL_DIR, SKILL_SHELL } from './apply.mjs';

const EXTS = new Set(['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs', '.cjs']);
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'android', 'ios', 'www']);

/** True at the first source file under src/ that imports gamelabs. */
function isWebGame(root) {
  const src = join(root, 'src');
  if (!existsSync(join(root, 'package.json')) || !existsSync(src)) return false;
  const stack = [src];
  while (stack.length) {
    const dir = stack.pop();
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, ent.name);
      if (ent.isDirectory()) {
        if (!SKIP.has(ent.name)) stack.push(path);
      } else if (EXTS.has(extname(ent.name)) && readFileSync(path, 'utf8').includes('@gamebyte/gamelabsjs')) {
        return true;
      }
    }
  }
  return false;
}

function compareFile(gameDir, name) {
  const rel = `${SHELL_DIR}/${name}`;
  const path = join(gameDir, rel);
  if (!existsSync(path)) return `missing ${rel}`;
  const cur = readFileSync(path, 'utf8');
  if (!cur.includes(MARKER)) return `${rel} lacks studio-effects marker`;
  if (cur !== readFileSync(join(SKILL_SHELL, name), 'utf8')) return `${rel} differs from plugin; re-run apply.mjs`;
  return null;
}

export function checkGame(gameDir) {
  const root = resolve(gameDir);
  if (!isWebGame(root)) return { status: 0 };
  const fails = FILES.map((name) => compareFile(root, name)).filter(Boolean);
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