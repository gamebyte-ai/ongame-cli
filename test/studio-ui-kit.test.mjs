// The opt-in Royal Blue and Gold studio UI kit ships in skills/studio-ui-kit/.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyTo, MARKER, FILES } from '../skills/studio-ui-kit/apply.mjs';
import { checkGame } from '../skills/studio-ui-kit/check.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const scratch = mkdtempSync(join(tmpdir(), 'studio-ui-kit-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

function makeGame(name, files = {}) {
  const dir = join(scratch, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), '{}\n');
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(join(dir, rel, '..'), { recursive: true });
    writeFileSync(join(dir, rel), body);
  }
  return dir;
}

test('make-game names the kit and its check', () => {
  const make = read('commands/make-game.md');
  for (const needle of ['skills/studio-ui-kit/SKILL.md', 'studio-ui-kit/check.mjs']) assert.ok(make.includes(needle), needle);
});

test('win title is Perfect! and ads are labelled', () => {
  const theme = read('skills/studio-ui-kit/shell/studioKitTheme.ts');
  assert.match(theme, /win: 'Perfect!'/);
  assert.match(theme, /watchAdDouble: 'Watch ad: x2'/);
});

test('check passes a game without the kit', () => {
  assert.equal(checkGame(makeGame('no-kit')).status, 0);
});

test('apply writes the kit and check passes', () => {
  const game = makeGame('kit-ok');
  assert.equal(applyTo(game).ok, true);
  for (const f of FILES) assert.ok(readFileSync(join(game, 'src', 'shell', f), 'utf8').startsWith(MARKER), f);
  assert.equal(checkGame(game).status, 0);
});

test('check fails a stale or partial kit', () => {
  const game = makeGame('kit-stale');
  applyTo(game);
  writeFileSync(join(game, 'src', 'shell', FILES[0]), `${MARKER}\nold\n`);
  rmSync(join(game, 'src', 'shell', FILES[1]));
  const r = checkGame(game);
  assert.equal(r.status, 1);
  assert.ok(r.fails.some((f) => f.includes('differs')));
  assert.ok(r.fails.some((f) => f.replaceAll('\\', '/').includes(`missing src/shell/${FILES[1]}`)));
});

test('apply refuses a game-owned file without the marker and writes nothing', () => {
  const game = makeGame('kit-blocked', { 'src/shell/studioScreens.ts': 'export const x = 1;\n' });
  assert.equal(applyTo(game).reason, 'game-file');
  assert.ok(!existsSync(join(game, 'src', 'shell', 'studioKitTheme.ts')));
});
