#!/usr/bin/env node
/**
 * Fails a game whose studio UI kit copies (shell modules or art assets) are incomplete or stale.
 * The kit is opt-in: a game with no kit file in src/shell/ passes.
 *
 *   node check.mjs <gameDir>   # 0 pass or kit absent; 1 missing or stale kit files; 2 usage
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ASSET_FILES, ASSETS_DIR, FILES, MARKER, SHELL_DIR, SKILL_ASSETS, SKILL_SHELL, filesMatch,
} from './apply.mjs';

function compareFile(gameDir, dir, srcDir, name, requireMarker) {
  const rel = `${dir}/${name}`;
  const dest = join(gameDir, rel);
  if (!existsSync(dest)) return `missing ${rel}`;
  if (requireMarker && !readFileSync(dest, 'utf8').includes(MARKER)) {
    return `${rel} lacks studio-ui-kit marker`;
  }
  if (!filesMatch(join(srcDir, name), dest)) return `${rel} differs from plugin; re-run apply.mjs`;
  return null;
}

export function checkGame(gameDir) {
  const root = resolve(gameDir);
  const used = FILES.some((name) => {
    const path = join(root, SHELL_DIR, name);
    return existsSync(path) && readFileSync(path, 'utf8').includes(MARKER);
  });
  if (!used) return { status: 0 };
  const fails = [
    ...FILES.map((name) => compareFile(root, SHELL_DIR, SKILL_SHELL, name, true)),
    ...ASSET_FILES.map((name) => compareFile(root, ASSETS_DIR, SKILL_ASSETS, name, false)),
  ].filter(Boolean);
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
