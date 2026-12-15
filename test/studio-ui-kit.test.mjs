// The opt-in Royal Blue and Gold studio UI kit ships in skills/studio-ui-kit/.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyTo, MARKER, FILES, ASSET_FILES, ASSETS_DIR } from '../skills/studio-ui-kit/apply.mjs';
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

test('win title is Perfect!, ads are labelled, and shared screens exist', () => {
  const theme = read('skills/studio-ui-kit/shell/studioKitTheme.ts');
  const screens = read('skills/studio-ui-kit/shell/studioScreens.ts');
  assert.match(theme, /win: 'Perfect!'/);
  assert.match(theme, /watchAdDouble: 'Watch ad: x2'/);
  assert.match(theme, /watchAdContinue: 'Watch ad: \+3'/);
  const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.ok(!/['"]FREE['"]/.test(stripComments(theme)) && !/['"]FREE['"]/.test(stripComments(screens)), 'rewarded ads must never be labelled FREE');
  for (const cls of ['class StudioSplash', 'class StudioLobby', 'class StudioShop', 'class StudioResultCard', 'class StudioNoAdsModal']) {
    assert.ok(screens.includes(cls), `missing ${cls}`);
  }
  assert.ok(screens.includes('playCoinFlyTo'), 'Win screen must expose coin-fly animation');
  const failSection = screens.slice(screens.indexOf('private buildFail()'), screens.indexOf('private buildHoldToSeeBoard()'));
  assert.ok(failSection.includes('this.onWatchAdContinue()'), 'Fail rewarded-ad button must call onWatchAdContinue');
  assert.ok(!failSection.includes('this.onDouble()'), 'Fail rewarded-ad button must not call Win onDouble');
  assert.match(screens, /this\.livesPill\?\.scale\.set\(hudScale\)[\s\S]*this\.coinsPill\?\.scale\.set\(hudScale\)/, 'Lobby HUD pills must scale together on narrow viewports');
});

test('every declared asset in studioKitAssets.ts exists in skills/studio-ui-kit/assets', () => {
  const manifest = read('skills/studio-ui-kit/shell/studioKitAssets.ts');
  const listed = [...manifest.matchAll(/:\s*'([^']+\.png)'/g)].map((m) => m[1]).sort();
  assert.ok(listed.length >= 30, `expected >= 30 studio PNG assets, found ${listed.length}`);
  assert.deepEqual(listed, [...ASSET_FILES]);
});

test('check passes a game without the kit', () => {
  assert.equal(checkGame(makeGame('no-kit')).status, 0);
});

test('apply writes shell modules and all studio art assets, and check passes', () => {
  const game = makeGame('kit-ok');
  const res = applyTo(game);
  assert.equal(res.ok, true);
  for (const f of FILES) assert.ok(readFileSync(join(game, 'src', 'shell', f), 'utf8').startsWith(MARKER), f);
  for (const a of ASSET_FILES) assert.ok(existsSync(join(game, ASSETS_DIR, a)), `missing asset ${a}`);
  assert.equal(checkGame(game).status, 0);
});

test('check fails a stale shell file, missing shell file, or missing/tampered asset', () => {
  const game = makeGame('kit-stale');
  applyTo(game);
  writeFileSync(join(game, 'src', 'shell', FILES[0]), `${MARKER}\nold\n`);
  rmSync(join(game, 'src', 'shell', FILES[1]));
  rmSync(join(game, ASSETS_DIR, ASSET_FILES[0]));
  writeFileSync(join(game, ASSETS_DIR, ASSET_FILES[1]), Buffer.from('tampered'));
  const r = checkGame(game);
  assert.equal(r.status, 1);
  assert.ok(r.fails.some((f) => f.includes('differs')));
  assert.ok(r.fails.some((f) => f.includes(`missing src/shell/${FILES[1]}`)));
  assert.ok(r.fails.some((f) => f.includes(`missing ${ASSETS_DIR}/${ASSET_FILES[0]}`)));
  assert.ok(r.fails.some((f) => f.includes(`${ASSETS_DIR}/${ASSET_FILES[1]} differs`)));
});

test('apply refuses a game-owned file without the marker and writes nothing', () => {
  const game = makeGame('kit-blocked', { 'src/shell/studioScreens.ts': 'export const x = 1;\n' });
  assert.equal(applyTo(game).reason, 'game-file');
  assert.ok(!existsSync(join(game, 'src', 'shell', 'studioKitTheme.ts')));
  assert.ok(!existsSync(join(game, ASSETS_DIR)));
});
