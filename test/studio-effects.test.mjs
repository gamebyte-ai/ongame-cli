// Studio tutorial finger and tile-shatter defaults ship in skills/studio-effects/ for every gamelabs web game.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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
  constructor() {
    this.position = new ObservablePoint(); this.scale = new ObservablePoint(1, 1); this.children = [];
    this.alpha = 1; this.rotation = 0; this.visible = true; this.destroyed = false;
  }
  get x() { return this.position.x; } get y() { return this.position.y; }
  addChild(...c) { this.children.push(...c); return c[0]; }
  destroy() { this.destroyed = true; }
}
const chain = (cls, names) => { for (const n of names) cls.prototype[n] = function () { return this; }; };
export class GraphicsContext {}
chain(GraphicsContext, ['moveTo', 'lineTo', 'stroke', 'fill', 'poly', 'circle', 'ellipse', 'arc', 'bezierCurveTo',
  'quadraticCurveTo', 'closePath', 'destroy']);
export class Graphics extends Container { constructor(context = new GraphicsContext()) { super(); this.context = context; } }
chain(Graphics, ['moveTo', 'lineTo', 'stroke']);
export const Texture = { EMPTY: { height: 1 } };
export class Sprite extends Container { constructor(texture) { super(); this.texture = texture; this.anchor = new ObservablePoint(); } }
export const Assets = { load: async () => ({ height: 256 }) };
`;

/** Loads shell modules as plain JS against PIXI_FAKE; returns main's exports. */
async function loadShell(dir, main, ...deps) {
  const lib = join(scratch, dir);
  mkdirSync(lib);
  writeFileSync(join(lib, 'pixi.mjs'), PIXI_FAKE);
  for (const name of [main, ...deps]) {
    const js = nodeModule.stripTypeScriptTypes(read(`skills/studio-effects/shell/${name}.ts`))
      .replace(/from 'pixi\.js'/g, "from './pixi.mjs'")
      .replace(/from '\.\/(\w+)\.js'/g, "from './$1.mjs'");
    writeFileSync(join(lib, `${name}.mjs`), js);
  }
  return import(pathToFileURL(join(lib, `${main}.mjs`)).href);
}

const GAMELABS_APP = { 'src/views/App.ts': "import '@gamebyte/gamelabsjs/core';\n" };

/** A scratch game with a package.json plus `files` (game-relative path: text). */
function makeGame(name, files) {
  const game = join(scratch, name);
  for (const [rel, text] of Object.entries({ 'package.json': '{"name":"x"}', ...files })) {
    mkdirSync(dirname(join(game, rel)), { recursive: true });
    writeFileSync(join(game, rel), text);
  }
  return game;
}

test('make-game and game-rules name studio-effects', () => {
  const make = read('commands/make-game.md');
  for (const needle of ['skills/studio-effects/SKILL.md', 'studio-effects/check.mjs']) {
    assert.ok(make.includes(needle), needle);
  }
  const rules = read('skills/game-design/game-rules.md');
  assert.ok(rules.includes('skills/studio-effects/SKILL.md'));
});

test('onboarding requires the studio finger for guidance', () => {
  const text = read('skills/game-design/onboarding.md');
  assert.ok(text.includes('StudioTutorialFinger'));
});

test('the finger shows the bundled game hand, and the rules forbid code-drawn hands', () => {
  const art = read('skills/studio-effects/shell/tutorialFingerArt.ts');
  const b64 = art.match(/data:image\/webp;base64,([A-Za-z0-9+/=]+)'/)[1];
  const file = readFileSync(join(root, 'skills/studio-effects/assets/tutorial-hand.webp'));
  assert.ok(Buffer.from(b64, 'base64').equals(file), 'tutorialFingerArt.ts embeds assets/tutorial-hand.webp');
  assert.ok(read('skills/studio-effects/SKILL.md').includes('Never draw a hand in code'));
});

test('apply writes the shell files and check passes', () => {
  const game = makeGame('game-ok', GAMELABS_APP);
  assert.equal(applyTo(game).ok, true);
  for (const f of FILES) {
    const p = join(game, 'src', 'shell', f);
    assert.ok(readFileSync(p, 'utf8').includes(MARKER), f);
  }
  assert.equal(checkGame(game).status, 0);
});

test('apply refuses a game-owned shell file without the marker and writes nothing', () => {
  const game = makeGame('game-blocked', { 'src/shell/tileShatterFeel.ts': 'export const x = 1;\n' });
  assert.equal(applyTo(game).reason, 'game-file');
  assert.ok(!existsSync(join(game, 'src', 'shell', 'tutorialFinger.ts')));
});

test('check fails when shell files are missing', () => {
  const r = checkGame(makeGame('game-missing', GAMELABS_APP));
  assert.equal(r.status, 1);
  assert.ok(r.fails.some((f) => f.includes('tutorialFinger.ts')));
});

test('studio finger taps on its target and pulls back', async () => {
  const { StudioTutorialFinger } = await loadShell('finger-lib', 'tutorialFinger', 'tutorialFingerArt');
  const finger = new StudioTutorialFinger({ scale: 1 });
  finger.aimAt(100, 200, 0);
  assert.deepEqual([finger.x, finger.y], [100, 200]);
  const { glove } = finger;
  const pressed = { y: glove.position.y, alpha: finger.ticks.alpha };
  finger.aimAt(100, 200, 0.4); // half the 0.8 s tap: full pull-back
  assert.ok(glove.position.y > pressed.y, 'glove pulls back down the finger');
  assert.ok(finger.ticks.alpha < pressed.alpha, 'ticks dim while pulled back');
});

test('tile shatter burst shows every layer, then clears', async () => {
  const { StudioTileShatter, STUDIO_TILE_SHATTER_FEEL_ID } = await loadShell('shatter-lib', 'tileShatterFeel');
  assert.equal(STUDIO_TILE_SHATTER_FEEL_ID, 'feel:studio-tile-shatter');
  const fx = new StudioTileShatter({ tileSize: 64, maxBursts: 1 });
  fx.burst(100, 100, 0x33cabe, { x: 1, y: 0 });
  fx.update(0.1);
  const shown = fx.children.map((layer) => layer.children.filter((g) => g.visible).length);
  assert.ok(shown.every((n) => n > 0), `visible per layer: ${shown}`);
  fx.update(1);
  assert.ok(fx.children.every((layer) => layer.children.every((g) => !g.visible)));
  fx.burst(100, 100, 0x33cabe, { x: 1, y: 0 });
  fx.update(0.01);
  fx.burst(300, 300, 0x33cabe); // reuses the only slot, with no direction
  fx.update(0.01);
  assert.ok(fx.children[4].children.every((g) => !g.visible), 'the replaced burst leaves no streaks');
});
test('reward sparkles twinkle at random places and sizes, and stop for reduced motion', async () => {
  const { StudioRewardSparkle, STUDIO_REWARD_SPARKLE_FEEL_ID } = await loadShell('sparkle-lib', 'rewardSparkle');
  assert.equal(STUDIO_REWARD_SPARKLE_FEEL_ID, 'feel:studio-reward-sparkle');
  const fx = new StudioRewardSparkle({ size: 80, count: 3 });
  const places = new Set();
  let peak = 0;
  for (let i = 0; i < 600; i++) { // 10 s at 60 fps
    fx.update(1 / 60);
    for (const g of fx.children) {
      if (!g.visible) continue;
      places.add(`${g.x.toFixed(1)},${g.y.toFixed(1)}`);
      peak = Math.max(peak, g.scale.x);
      assert.ok(Math.hypot(g.x, g.y) <= 32 + 1e-9, 'stays on the target');
    }
  }
  assert.ok(places.size >= 9, `glints moved to ${places.size} places`);
  assert.ok(peak > 80 * 0.14 * 0.9 && peak <= 80 * 0.3, `peak size ${peak}`);
  fx.setReducedMotion(true);
  fx.update(0.5);
  assert.ok(fx.children.every((g) => !g.visible));
});
