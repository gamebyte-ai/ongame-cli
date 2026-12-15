// Studio tutorial finger and tile-shatter defaults ship in skills/studio-effects/ for every gamelabs web game.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as nodeModule from 'node:module';
import { applyTo, MARKER, FILES } from '../skills/studio-effects/apply.mjs';
import { checkGame } from '../skills/studio-effects/check.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const scratch = mkdtempSync(join(tmpdir(), 'studio-effects-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

const PIXI_FAKE = `
export class ObservablePoint { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y = x) { this.x = x; this.y = y; } }
export class Container {
  constructor() { this.position = new ObservablePoint(); this.scale = new ObservablePoint(1, 1); this.children = []; this.eventMode = 'auto'; }
  get x() { return this.position.x; } get y() { return this.position.y; }
  addChild(...c) { this.children.push(...c); return c[0]; }
}
export class Graphics {
  constructor() { this.scale = new ObservablePoint(1, 1); }
  clear() {} setStrokeStyle() {} circle() {} roundRect() {} fill() {} stroke() {} moveTo() {} lineTo() {}
}
`;

test('make-game and game-rules name studio-effects and the patterns', () => {
  const make = read('commands/make-game.md');
  for (const needle of [
    'skills/studio-effects/SKILL.md',
    'pattern:studio-tutorial-finger',
    'pattern:studio-tile-shatter',
    'studio-effects/check.mjs',
  ]) assert.ok(make.includes(needle), needle);
  const rules = read('skills/game-design/game-rules.md');
  assert.ok(rules.includes('skills/studio-effects/SKILL.md'));
});

test('onboarding requires the studio finger for guidance', () => {
  const text = read('skills/game-design/onboarding.md');
  assert.ok(text.includes('StudioTutorialFinger'));
  assert.ok(text.includes('pattern:studio-tutorial-finger'));
});

test('apply writes both shell files and check passes', () => {
  const game = join(scratch, 'game-ok');
  mkdirSync(join(game, 'src', 'views'), { recursive: true });
  writeFileSync(join(game, 'package.json'), JSON.stringify({ name: 'x' }));
  writeFileSync(join(game, 'src', 'views', 'App.ts'), "import '@gamebyte/gamelabsjs/core';\n");
  const r = applyTo(game);
  assert.equal(r.ok, true);
  for (const f of FILES) {
    const p = join(game, 'src', 'shell', f);
    assert.ok(readFileSync(p, 'utf8').includes(MARKER), f);
  }
  assert.equal(checkGame(game).status, 0);
});

test('apply refuses a game-owned tutorialFinger.ts without the marker', () => {
  const game = join(scratch, 'game-blocked');
  mkdirSync(join(game, 'src', 'shell'), { recursive: true });
  writeFileSync(join(game, 'package.json'), JSON.stringify({ name: 'x' }));
  writeFileSync(join(game, 'src', 'shell', 'tutorialFinger.ts'), 'export const x = 1;\n');
  const r = applyTo(game);
  assert.equal(r.reason, 'game-file');
  assert.ok(!existsSync(join(game, 'src', 'shell', 'tileShatterFeel.ts')));
});

test('check fails when shell files are missing', () => {
  const game = join(scratch, 'game-missing');
  mkdirSync(join(game, 'src', 'views'), { recursive: true });
  writeFileSync(join(game, 'package.json'), JSON.stringify({ name: 'x' }));
  writeFileSync(join(game, 'src', 'views', 'App.ts'), "import '@gamebyte/gamelabsjs/core';\n");
  const r = checkGame(game);
  assert.equal(r.status, 1);
  assert.ok(r.fails.some((f) => f.includes('tutorialFinger.ts')));
});

test('studio finger bobs while aiming', async () => {
  const strip = nodeModule.stripTypeScriptTypes;
  const lib = join(scratch, 'finger-lib');
  mkdirSync(lib);
  writeFileSync(join(lib, 'pixi.mjs'), PIXI_FAKE);
  const js = strip(read('skills/studio-effects/shell/tutorialFinger.ts'))
    .replace(/from 'pixi\.js'/g, "from './pixi.mjs'");
  writeFileSync(join(lib, 'tutorialFinger.mjs'), js);
  const { StudioTutorialFinger } = await import(pathToFileURL(join(lib, 'tutorialFinger.mjs')).href);
  const finger = new StudioTutorialFinger({ scale: 1 });
  finger.aimAt(100, 200, 0);
  const s0 = finger.ticks.scale.x;
  finger.aimAt(100, 200, 0.26);
  assert.notEqual(finger.ticks.scale.x, s0);
});

test('tile shatter recipe spawns all layer kinds', async () => {
  const strip = nodeModule.stripTypeScriptTypes;
  const lib = join(scratch, 'shatter-lib');
  mkdirSync(lib);
  const js = strip(read('skills/studio-effects/shell/tileShatterFeel.ts'));
  writeFileSync(join(lib, 'tileShatterFeel.mjs'), js);
  const { defaultStudioTileShatterRecipe, spawnStudioTileShatter, STUDIO_TILE_SHATTER_FEEL_ID } =
    await import(pathToFileURL(join(lib, 'tileShatterFeel.mjs')).href);
  assert.equal(STUDIO_TILE_SHATTER_FEEL_ID, 'feel:studio-tile-shatter');
  const kinds = new Set();
  spawnStudioTileShatter((kind) => kinds.add(kind), defaultStudioTileShatterRecipe(0x14b8a6), 10, 20, true);
  assert.ok(kinds.has('fragment'));
  assert.ok(kinds.has('droplet'));
  assert.ok(kinds.has('smoke'));
  assert.ok(kinds.has('streak'));
});