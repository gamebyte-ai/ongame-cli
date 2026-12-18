#!/usr/bin/env node
/**
 * Fails a game whose studio UI kit copies are incomplete or stale. The kit is opt-in:
 * a game with no kit file in src/shell/ passes.
 *
 *   node check.mjs <gameDir>   # 0 pass or kit absent; 1 missing or stale kit files; 2 usage
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FILES, MARKER, SHELL_DIR, SKILL_SHELL, FONT_FILES, FONT_DIR, SKILL_FONTS } from './apply.mjs';

function compareFile(gameDir, name) {
  const rel = `${SHELL_DIR}/${name}`;
  const path = join(gameDir, rel);
  if (!existsSync(path)) return `missing ${rel}`;
  const cur = readFileSync(path, 'utf8');
  if (!cur.includes(MARKER)) return `${rel} lacks studio-ui-kit marker`;
  if (cur !== readFileSync(join(SKILL_SHELL, name), 'utf8')) return `${rel} differs from plugin; re-run apply.mjs`;
  return null;
}

export function checkGame(gameDir) {
  const root = resolve(gameDir);
  const used = FILES.some((name) => {
    const path = join(root, SHELL_DIR, name);
    return existsSync(path) && readFileSync(path, 'utf8').includes(MARKER);
  });
  if (!used) return { status: 0 };
  const fails = FILES.map((name) => compareFile(root, name)).filter(Boolean);
  for (const name of FONT_FILES) {
    const rel = join(FONT_DIR, name);
    const dest = join(root, rel);
    if (!existsSync(dest) || !readFileSync(dest).equals(readFileSync(join(SKILL_FONTS, name)))) {
      fails.push(`${rel} missing or differs from plugin; re-run apply.mjs`);
    }
  }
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
