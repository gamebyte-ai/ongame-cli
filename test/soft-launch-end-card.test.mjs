// Standard soft-launch end-card choreography (from com.pg.slice) and game-specific pre-end-card logo transition.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as nodeModule from 'node:module';
import { applyTo, MARKER, CUSTOM_OPT_OUT_MARKER, FILES } from '../skills/soft-launch-end-card/apply.mjs';
import { checkGame } from '../skills/soft-launch-end-card/check.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const scratch = mkdtempSync(join(tmpdir(), 'soft-launch-end-card-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

const PIXI_FAKE = `
export class ObservablePoint {
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }
  set(x, y = x) { this.x = x; this.y = y; }
}
export class Container {
  constructor() {
    this.position = new ObservablePoint();
    this.scale = new ObservablePoint(1, 1);
    this.children = [];
    this.alpha = 1;
    this.rotation = 0;
    this.visible = true;
    this.destroyed = false;
    this.eventMode = 'passive';
    this.cursor = 'default';
    this.label = '';
    this._listeners = new Map();
  }
  get x() { return this.position.x; }
  set x(v) { this.position.x = v; }
  get y() { return this.position.y; }
  set y(v) { this.position.y = v; }
  addChild(...items) { this.children.push(...items); return items[0]; }
  removeChild(item) { this.children = this.children.filter((c) => c !== item); return item; }
  removeChildren() { const out = this.children; this.children = []; return out; }
  getLocalBounds() { return { x: -50, y: -50, width: 100, height: 100 }; }
  on(ev, fn) {
    const arr = this._listeners.get(ev) || [];
    arr.push(fn);
    this._listeners.set(ev, arr);
    return this;
  }
  emit(ev, ...args) {
    for (const fn of this._listeners.get(ev) || []) fn(...args);
  }
  removeAllListeners() { this._listeners.clear(); return this; }
  destroy() { this.destroyed = true; }
}
const chain = (cls, names) => {
  for (const n of names) cls.prototype[n] = function () { return this; };
};
export class FillGradient {
  constructor(opts = {}) { this.opts = opts; this.stops = []; }
  addColorStop(offset, color) { this.stops.push([offset, color]); return this; }
  destroy() {}
}
export class Graphics extends Container {}
chain(Graphics, [
  'clear', 'rect', 'roundRect', 'circle', 'ellipse', 'poly', 'arc', 'star',
  'moveTo', 'lineTo', 'closePath', 'fill', 'stroke',
]);
export class Sprite extends Container {
  constructor(texture) {
    super();
    this.texture = texture;
    this.anchor = new ObservablePoint();
  }
}
export class Rectangle {
  constructor(x = 0, y = 0, width = 0, height = 0) {
    this.x = x; this.y = y; this.width = width; this.height = height;
  }
}
export class Text extends Container {
  constructor({ text = '', style = {} } = {}) {
    super();
    this.text = String(text);
    this.style = style;
    this.anchor = new ObservablePoint();
  }
  get width() { return Math.max(10, this.text.length * ((this.style.fontSize || 24) * 0.56)); }
  get height() { return (this.style.fontSize || 24) * 1.15; }
}
`;

async function loadShell(dir, main, ...deps) {
  const lib = join(scratch, dir);
  mkdirSync(lib, { recursive: true });
  writeFileSync(join(lib, 'pixi.mjs'), PIXI_FAKE);
  for (const name of [main, ...deps]) {
    const js = nodeModule
      .stripTypeScriptTypes(read(`skills/soft-launch-end-card/shell/${name}.ts`))
      .replace(/from 'pixi\.js'/g, "from './pixi.mjs'")
      .replace(/from '\.\/(\w+)\.js'/g, "from './$1.mjs'");
    writeFileSync(join(lib, `${name}.mjs`), js);
  }
  return import(pathToFileURL(join(lib, `${main}.mjs`)).href);
}

const GAMELABS_APP = { 'src/views/App.ts': "import '@gamebyte/gamelabsjs/core';\n" };

function makeGame(name, files) {
  const game = join(scratch, name);
  for (const [rel, text] of Object.entries({ 'package.json': '{"name":"x"}', ...files })) {
    mkdirSync(dirname(join(game, rel)), { recursive: true });
    writeFileSync(join(game, rel), text);
  }
  return game;
}

test('maker entry points and skills wire soft-launch-end-card', () => {
  assert.ok(read('commands/make-game.md').includes('skills/soft-launch-end-card/SKILL.md'));
  assert.ok(read('commands/make-game.md').includes('soft-launch-end-card/check.mjs'));
  assert.ok(read('skills/game-design/game-rules.md').includes('skills/soft-launch-end-card/SKILL.md'));
  assert.ok(read('skills/game-code/SKILL.md').includes('skills/soft-launch-end-card/SKILL.md'));
  assert.ok(read('skills/phases/code/SKILL.md').includes('skills/soft-launch-end-card/apply.mjs'));
  assert.ok(read('skills/phases/polish/SKILL.md').includes('skills/soft-launch-end-card/SKILL.md'));
  assert.ok(read('skills/scene-transitions/SKILL.md').includes('skills/soft-launch-end-card/SKILL.md'));
});

test('apply installs shell modules, check passes, and gradient check passes', () => {
  const game = makeGame('game-ok', GAMELABS_APP);
  assert.equal(applyTo(game).ok, true);
  for (const f of FILES) {
    const p = join(game, 'src', 'shell', f);
    assert.ok(readFileSync(p, 'utf8').includes(MARKER), f);
  }
  assert.equal(checkGame(game).status, 0);
  // Shell modules must use PixiJS FillGradient rather than stacked alpha shapes.
  const grad = spawnSync(process.execPath, [join(root, 'skills/gradients/check.mjs'), game], { encoding: 'utf8' });
  assert.equal(grad.status, 0, grad.stdout + grad.stderr);
});

test('apply refuses game-owned file without marker and writes nothing', () => {
  const game = makeGame('game-blocked', {
    ...GAMELABS_APP,
    'src/shell/softLaunchEndCard.ts': 'export const custom = true;\n',
  });
  const res = applyTo(game);
  assert.equal(res.reason, 'game-file');
  assert.ok(!existsSync(join(game, 'src', 'shell', 'endCardChoreography.ts')));
});

test('check fails missing or stale files, skips non-gamelabs and opted-out games', () => {
  const missing = makeGame('game-missing', GAMELABS_APP);
  const rMissing = checkGame(missing);
  assert.equal(rMissing.status, 1);
  assert.ok(rMissing.fails.some((f) => f.includes('softLaunchEndCard.ts')));

  const stale = makeGame('game-stale', GAMELABS_APP);
  applyTo(stale);
  writeFileSync(join(stale, 'src', 'shell', 'endCardChoreography.ts'), `${MARKER}\nexport const old = 1;\n`);
  const rStale = checkGame(stale);
  assert.equal(rStale.status, 1);
  assert.ok(rStale.fails.some((f) => f.includes('differs from plugin')));

  const nonGamelabs = makeGame('game-plain', { 'src/main.ts': 'console.log(1);\n' });
  assert.equal(checkGame(nonGamelabs).status, 0);

  const optedOut = makeGame('game-custom', {
    ...GAMELABS_APP,
    'src/views/WinView.ts': `${CUSTOM_OPT_OUT_MARKER}\nexport class WinView {}\n`,
  });
  assert.equal(checkGame(optedOut).status, 0);

  const studioKit = makeGame('game-studio-kit', {
    ...GAMELABS_APP,
    'src/shell/uiKitScreens.ts': '// ongame:studio-ui-kit\nexport class WinScreen {}\n',
  });
  assert.equal(checkGame(studioKit).status, 0);

  const pkgGamelabs = makeGame('game-pkg-only', {
    'package.json': '{"name":"x","dependencies":{"@gamebyte/gamelabsjs":"^1.0.0"}}',
    'src/main.ts': 'console.log(1);\n',
  });
  assert.equal(checkGame(pkgGamelabs).status, 1);
});

test('choreography timings and evaluators match measured com.pg.slice phases', async () => {
  const choreo = await loadShell('choreo-lib', 'endCardChoreography');
  const T = choreo.SOFT_LAUNCH_TIMING;

  // Reference timings measured from v_332x520b / v_wro3lhza
  assert.equal(T.scrimFadeMs, 233);
  assert.equal(T.logoExitAnticipationStartMs, 1667);
  assert.equal(T.logoEndMs, 1833);
  assert.equal(T.coinsStartMs, 1833);
  assert.equal(T.rewardCountPopStartMs, 2300);
  assert.equal(T.milestoneIconStartMs, 2500);
  assert.equal(T.milestoneBarStartMs, 2700);
  assert.equal(T.ctaPopStartMs, 2833);
  assert.equal(T.milestoneFillStartMs, 3333);

  // Letter pop overshoots then settles
  assert.equal(choreo.evaluateLetterPop(90, 100, 0, 38, 140).visible, false);
  const peak = choreo.evaluateLetterPop(180, 100, 0, 38, 140);
  assert.equal(peak.visible, true);
  assert.ok(peak.scale > 1.0, `expected overshoot scale > 1, got ${peak.scale}`);
  const settled = choreo.evaluateLetterPop(300, 100, 0, 38, 140);
  assert.equal(settled.scale, 1);
  assert.equal(settled.offsetY, 0);

  // Logo intro: hold -> anticipation (> 1.05) -> collapse (done at 1833 ms)
  const hold = choreo.evaluateLogoIntro(1200);
  assert.equal(hold.phase, 'hold');
  assert.equal(hold.rootScale, 1);
  const ant = choreo.evaluateLogoIntro(1700);
  assert.equal(ant.phase, 'exit');
  assert.ok(ant.rootScale > 1.05, `expected exit anticipation > 1.05, got ${ant.rootScale}`);
  const done = choreo.evaluateLogoIntro(1833);
  assert.equal(done.phase, 'done');
  assert.equal(done.active, false);

  // End-card phase ordering: coins -> title -> count pop -> crate -> bar reveal -> CTA -> bar increment
  const atCoins = choreo.evaluateEndCard(1900, { milestoneFrom: 8, milestoneTo: 9, milestoneTotal: 10 });
  assert.equal(atCoins.active, true);
  assert.ok(atCoins.coinProgress > 0);
  assert.equal(atCoins.rewardScale, 0);
  assert.equal(atCoins.ctaInteractive, false);

  const atCountPop = choreo.evaluateEndCard(2340, { milestoneFrom: 8, milestoneTo: 9, milestoneTotal: 10 });
  assert.ok(atCountPop.rewardScale > 0.5);
  assert.equal(atCountPop.milestoneIconScale, 0);

  const atCta = choreo.evaluateEndCard(2967, {
    milestoneFrom: 8, milestoneTo: 9, milestoneTotal: 10, hasSecondaryCta: true,
  });
  assert.equal(atCta.ctaInteractive, true);
  assert.ok(Math.abs(atCta.milestoneFillFraction - 0.8) < 1e-6);
  assert.equal(atCta.milestoneShownValue, 8);

  const afterIncrement = choreo.evaluateEndCard(3500, {
    milestoneFrom: 8, milestoneTo: 9, milestoneTotal: 10, hasSecondaryCta: true,
  });
  assert.ok(Math.abs(afterIncrement.milestoneFillFraction - 0.9) < 1e-6);
  assert.equal(afterIncrement.milestoneShownValue, 9);
  assert.equal(afterIncrement.secondaryCtaInteractive, true);

  // Phone-safe layout guarantees >= 44 px tap targets
  const layout = choreo.computeEndCardLayout(390, 844, { top: 44, bottom: 34 });
  assert.ok(layout.ctaHeight >= 44);
  assert.ok(layout.secondaryCtaHeight >= 44);
});

test('SoftLaunchEndCard runs logo intro, choreography, watch-ad labeling, and custom hook', async () => {
  const mod = await loadShell('card-lib', 'softLaunchEndCard', 'endCardChoreography');
  const { SoftLaunchEndCard, normalizeWatchAdLabel } = mod;

  // Ad button transparency rule
  assert.equal(normalizeWatchAdLabel({ label: '2x', onWatchAd() {} }), 'Watch ad: 2x');
  assert.equal(normalizeWatchAdLabel({ label: 'Watch ad: +50', onWatchAd() {} }), 'Watch ad: +50');
  assert.equal(normalizeWatchAdLabel({ multiplier: 3, onWatchAd() {} }), 'Watch ad: 3x');

  let mechanicCalls = 0;
  let continued = 0;
  let watchedAd = 0;

  const card = new SoftLaunchEndCard();
  card.resize(390, 844);
  card.onContinue = () => { continued += 1; };
  card.show({
    level: 4,
    rewardCoins: 50,
    stars: 3,
    milestone: { from: 8, to: 9, total: 10 },
    watchAdOffer: { label: '2x Coins', onWatchAd: () => { watchedAd += 1; } },
    logo: {
      topWord: 'CUBE',
      bottomWord: 'LAND',
      mechanicVfx: () => { mechanicCalls += 1; },
    },
  });

  // Run through Phase 1 (0 -> 1833 ms)
  for (let i = 0; i < 115; i += 1) card.update(1 / 60);
  assert.ok(mechanicCalls > 0, 'game-specific mechanicVfx hook invoked during Phase 1');

  // Run through Phase 2 settled (~3600 ms total)
  for (let i = 0; i < 110; i += 1) card.update(1 / 60);
  assert.equal(card.isRunning, true);

  // Fire Continue and Watch Ad pointertap on the rendered buttons
  const cardLayer = card.children[3];
  const continueBtn = cardLayer.children[6];
  const watchAdBtn = cardLayer.children[7];
  assert.equal(continueBtn.eventMode, 'static');
  assert.equal(watchAdBtn.eventMode, 'static');
  continueBtn.emit('pointertap');
  watchAdBtn.emit('pointertap');
  assert.equal(continued, 1);
  assert.equal(watchedAd, 1);

  card.hide();
  assert.equal(card.visible, false);
  card.destroy();
  assert.equal(card.destroyed, true);

  // Custom PreEndCardTransition hook replaces default logo intro
  const { Container } = await import(pathToFileURL(join(scratch, 'card-lib', 'pixi.mjs')).href);
  let customResets = 0;
  let customUpdates = 0;
  const customTransition = {
    view: new Container(),
    resize() {},
    reset() { customResets += 1; },
    update() { customUpdates += 1; },
  };
  const customCard = new SoftLaunchEndCard({ preEndCard: customTransition });
  customCard.resize(390, 844);
  customCard.show({ level: 2, rewardCoins: 25 });
  assert.equal(customResets, 1);
  customCard.update(1 / 60);
  assert.ok(customUpdates >= 2); // initial frame + update tick
  customCard.skipToSettled();
  assert.equal(customCard.elapsed, 3500);
  customCard.destroy();

  // Custom coinTexture preserves fitted scale, long labels refit after resize-before-show, and resize rescales open titles
  const texturedCard = new SoftLaunchEndCard({ coinTexture: { width: 100, height: 100 } });
  texturedCard.resize(900, 900);
  texturedCard.show({
    level: 7,
    rewardCoins: 100,
    watchAdOffer: { label: 'Watch ad: Double All Bonus Coins', onWatchAd() {} },
  });
  texturedCard.skipToSettled();
  const tLayer = texturedCard.children[3];
  const firstCoin = tLayer.children[3].children[0];
  assert.ok(firstCoin.scale.x < 0.6, `fitted coin scale preserved (got ${firstCoin.scale.x})`);
  const longWatchBtn = tLayer.children[7];
  const caption = longWatchBtn.children[1];
  assert.ok(caption.scale.x < 1, `long watch-ad label refit inside button (got scale ${caption.scale.x})`);
  texturedCard.resize(320, 640);
  assert.ok(tLayer.children[0].scale.x < 1, `open title rescaled on narrower viewport (got ${tLayer.children[0].scale.x})`);
  texturedCard.destroy();
});
