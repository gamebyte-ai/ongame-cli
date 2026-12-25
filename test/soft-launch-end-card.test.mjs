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
  getLocalBounds() {
    const w = this.texture?.width ?? 100;
    const h = this.texture?.height ?? 100;
    return { x: -w * this.anchor.x, y: -h * this.anchor.y, width: w, height: h };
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

test('shell defines no layout() method that would shadow @pixi/layout on a Container', () => {
  assert.doesNotMatch(read('skills/soft-launch-end-card/shell/softLaunchEndCard.ts'), /^\s*(public |private |protected )?layout\s*\(/m);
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

  // Short reward label; the video icon says that an ad plays
  assert.equal(normalizeWatchAdLabel({ label: ' FREE ', onWatchAd() {} }), 'FREE');
  assert.equal(normalizeWatchAdLabel({ onWatchAd() {} }), 'CLAIM 2X');
  assert.equal(normalizeWatchAdLabel({ multiplier: 3, onWatchAd() {} }), 'CLAIM 3X');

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
    watchAdOffer: { label: 'CLAIM Double All Bonus Coins', onWatchAd() {} },
  });
  texturedCard.skipToSettled();
  const tLayer = texturedCard.children[3];
  const firstCoin = tLayer.children[3].children[0];
  assert.ok(firstCoin.scale.x < 0.6, `fitted coin scale preserved (got ${firstCoin.scale.x})`);
  const longWatchBtn = tLayer.children[7];
  const caption = longWatchBtn.children[1];
  assert.ok(caption.scale.x < 1, `long watch-ad label refit inside button (got scale ${caption.scale.x})`);
  const adIcon = longWatchBtn.children[2];
  assert.ok(adIcon, 'the rewarded-ad button carries the video icon');
  assert.ok(adIcon.x < caption.x - caption.width / 2, 'the video icon sits left of the label');
  assert.equal(tLayer.children[6].children.length, 2, 'Continue plays no ad and carries no icon');
  texturedCard.resize(320, 640);
  assert.ok(tLayer.children[0].scale.x < 1, `open title rescaled on narrower viewport (got ${tLayer.children[0].scale.x})`);
  texturedCard.destroy();
});

test('non-overlapping logo kerning, slap/exit FX, multi-bounce coin physics, and forged asset slots', async () => {
  const choreo = await loadShell('choreo-juice', 'endCardChoreography');
  const mod = await loadShell('card-juice', 'softLaunchEndCard', 'endCardChoreography');
  const { Container } = await import(pathToFileURL(join(scratch, 'card-juice', 'pixi.mjs')).href);

  // 1. Non-overlapping kerning + narrow viewport uniform fitScale + two-line clearance
  const widths = [34, 30, 18, 30, 38, 32, 30]; // "DRIPWAY"
  const layoutWide = choreo.computeLetterLineLayout('DRIPWAY', widths, 44, 7, 420);
  assert.equal(layoutWide.fitScale, 1);
  for (let i = 0; i < widths.length - 1; i += 1) {
    const centerGap = layoutWide.offsets[i + 1] - layoutWide.offsets[i];
    const minNonOverlap = (widths[i] + widths[i + 1]) * 0.5;
    assert.ok(centerGap >= minNonOverlap, `glyph ${i} and ${i + 1} do not overlap (${centerGap} >= ${minNonOverlap})`);
  }
  const layoutNarrow = choreo.computeLetterLineLayout('DRIPWAY', widths, 44, 7, 180);
  assert.ok(layoutNarrow.fitScale < 1 && layoutNarrow.fitScale > 0, 'narrow maxWidth scales uniformly instead of overlapping');
  assert.ok(layoutNarrow.totalWidth * layoutNarrow.fitScale <= 180.01);

  const unicodeLayout = choreo.computeLetterLineLayout('A🔥B', [30, 36, 30], 44, 7, 420);
  assert.equal(unicodeLayout.offsets.length, 3, 'supplementary Unicode characters count as one glyph slot');
  assert.ok(Math.abs(unicodeLayout.offsets[0] + unicodeLayout.offsets[2]) < 1e-6, 'symmetric Unicode line stays centered');

  const twoLine = choreo.computeTwoLineLogoMetrics(46, true, 128);
  assert.ok(
    twoLine.bottomY - twoLine.topY >= (twoLine.topFontSize + twoLine.bottomFontSize) * 0.45,
    'two logo lines maintain vertical clearance',
  );

  // 2. Slap impact + deliberate exit burst states
  const atSlap = choreo.evaluateLogoIntro(55, false);
  assert.equal(atSlap.active, true);
  assert.ok(atSlap.impactProgress > 0 && atSlap.splashSpread > 0, 'slap impact & splash spread fire immediately');
  assert.ok(atSlap.impactSquashX > 1 && atSlap.impactSquashY < 1, 'slap squashes horizontally and compresses vertically');

  const atAnticipation = choreo.evaluateLogoIntro(1700, false);
  assert.ok(atAnticipation.rootScale > 1 && atAnticipation.exitRotation !== 0, 'anticipation swell + counter-tilt');
  assert.equal(atAnticipation.exitBurstProgress, 0);

  const atExit = choreo.evaluateLogoIntro(1790, false);
  assert.ok(atExit.exitBurstProgress > 0, 'exit burst fires during collapse');
  assert.ok(atExit.exitOffsetY < 0 && atExit.rootAlpha < 1, 'deliberate upward whip exit');
  assert.equal(choreo.evaluateLogoIntro(1833, false).active, false);

  // 3. Multi-bounce stacking coin drop physics + live reward tally
  const rest = choreo.COIN_STACK_LAYOUT[0];
  const inAir = choreo.evaluateCoinDrop(1860, 0, false);
  assert.equal(inAir.visible, true);
  assert.ok(inAir.y < rest.y - 40, 'coin drops in from above');

  let sawBounce1 = false;
  let sawBounce2 = false;
  let sawSquash = false;
  let sawFlash = false;
  for (let ms = 1833; ms <= 2560; ms += 10) {
    const c = choreo.evaluateCoinDrop(ms, 0, false);
    if (c.bounceCount >= 1) sawBounce1 = true;
    if (c.bounceCount >= 2) sawBounce2 = true;
    if (c.scaleX > 1.05 && c.scaleY < 0.95) sawSquash = true;
    if (c.impactFlash > 0.2) sawFlash = true;
  }
  assert.ok(sawBounce1 && sawBounce2, 'coin performs multiple bounces');
  assert.ok(sawSquash && sawFlash, 'coin squashes and flashes glint on bounce impact');

  const settledCoin = choreo.evaluateCoinDrop(3500, 0, false);
  assert.equal(settledCoin.x, rest.x);
  assert.equal(settledCoin.y, rest.y);
  assert.equal(settledCoin.scaleX, 1);
  assert.equal(settledCoin.scaleY, 1);

  assert.equal(choreo.evaluateRewardTally(1800, 50, false), 0);
  const midTally = choreo.evaluateRewardTally(2250, 50, false);
  assert.ok(midTally > 0 && midTally <= 50, `live tally climbs during coin drops (got ${midTally})`);
  assert.equal(choreo.evaluateRewardTally(3000, 50, false), 50);
  assert.equal(choreo.evaluateRewardTally(1850, 50, true), 50);

  // 4. Forged asset slots, custom NB3 font, all vfxThemes, and exit mechanicVfx phase
  const fakeTex = { width: 128, height: 128 };
  const fakeEmptyStar = { width: 512, height: 512 };
  const fakeHiResParticle = { width: 1024, height: 1024 };
  const fakeFrame = new Container();
  const seenPhases = new Set();
  const skinnedCard = new mod.SoftLaunchEndCard({
    fontFamily: '"CustomNB3Font", sans-serif',
    palette: { scrim: 0x091426, goldTop: 0xfff066 },
    cardFrame: fakeFrame,
    coinTexture: fakeTex,
    starTexture: fakeTex,
    emptyStarTexture: fakeEmptyStar,
    continueButtonTexture: fakeTex,
    watchAdButtonTexture: fakeTex,
  });
  skinnedCard.resize(1280, 720);
  skinnedCard.show({
    level: 3,
    rewardCoins: 40,
    stars: 2,
    watchAdOffer: { label: '2x', onWatchAd() {} },
    logo: {
      topWord: 'DRIP',
      bottomWord: 'WAY',
      vfxTheme: 'splash',
      backplateTexture: fakeTex,
      splashTexture: fakeTex,
      particleTexture: fakeHiResParticle,
      mechanicVfx: (ev) => seenPhases.add(ev.phase),
    },
  });
  skinnedCard.update(1 / 60);
  const logoIntroView = skinnedCard.children[2].children[0];
  const vfxLayer = logoIntroView.children[1];
  const sampleParticle = vfxLayer.children[0];
  assert.ok(sampleParticle.scale.x < 0.04, `hi-res particle keeps fitted scale below 0.04 (got ${sampleParticle.scale.x})`);
  for (let i = 0; i < 120; i += 1) skinnedCard.update(1 / 60);
  assert.ok(seenPhases.has('exit'), 'mechanicVfx receives exit phase');
  skinnedCard.skipToSettled();
  const layer = skinnedCard.children[3];
  const starsLayer = layer.children[2];
  assert.equal(starsLayer.children.length, 3, 'win end card always renders 3 bright stars');
  assert.ok(Math.abs(starsLayer.children[0].scale.x - 56 / 128) < 1e-4, 'first earned star fits 56px box');
  assert.ok(Math.abs(starsLayer.children[2].scale.x - 56 / 128) < 1e-4, 'third star is also earned (always 3 stars on win)');
  assert.equal(layer.children[8].zIndex, -10, 'forged cardFrame mounts behind cardLayer contents');
  assert.equal(layer.children[4].style.fontFamily, '"CustomNB3Font", sans-serif');
  skinnedCard.destroy();

  // Verify every vfxTheme preset runs cleanly on mobile viewport
  for (const theme of ['splash', 'slash', 'shatter', 'pop', 'drift']) {
    const intro = new mod.DimensionalLogoIntro({ topWord: 'TEST', bottomWord: 'GAME', vfxTheme: theme });
    intro.resize(390, 844);
    intro.reset();
    intro.update(60, 1 / 60, false);
    intro.update(1780, 1 / 60, false);
    intro.destroy();
  }

  // 5. Skill docs encode motion-baseline-not-visual-target & Dripway FX/kerning/coin rules
  const skillDoc = read('skills/soft-launch-end-card/SKILL.md');
  assert.match(skillDoc, /motion baseline/i);
  assert.match(skillDoc, /NEVER ship with primitive/i);
  assert.match(skillDoc, /NB3/);
  assert.match(skillDoc, /vfxTheme/);
  assert.match(skillDoc, /3-bounce/);
});

test('Juicy Sort climbing-rocket fireworks, standalone Phase 1 Amazing! interstitial, 6-coin fly-to-HUD, and Claim-to-Home flow', async () => {
  const choreo = await loadShell('choreo-juicy-celeb', 'endCardChoreography');
  const mod = await loadShell('card-juicy-celeb', 'softLaunchEndCard', 'endCardChoreography');

  assert.equal(mod.SOFT_LAUNCH_PALETTE.fireworks.length, 8, '8 vivid Juicy Sort firework tones');
  assert.equal(mod.SOFT_LAUNCH_PRAISE_WORDS[0], 'Amazing!');
  assert.equal(mod.pickSoftLaunchPraise(1), 'Amazing!');
  assert.equal(mod.pickSoftLaunchPraise(2), 'Awesome!');
  assert.equal(choreo.COIN_STACK_LAYOUT.length, 6, 'balanced 6-coin pile');
  assert.equal(choreo.resolveSoftLaunchWinFlow(1), 'direct-next');
  assert.equal(choreo.resolveSoftLaunchWinFlow(11), 'direct-next');
  assert.equal(choreo.resolveSoftLaunchWinFlow(12), 'claim-to-home');
  assert.equal(choreo.defaultSoftLaunchCtaLabel(2), 'Continue');
  assert.equal(choreo.defaultSoftLaunchCtaLabel(12), 'Claim');

  const sfxCues = [];
  const hudImpacts = [];
  let flyDone = false;
  const card = new mod.SoftLaunchEndCard();
  card.resize(390, 844);
  card.show({
    level: 4,
    rewardCoins: 40,
    hudCoinTarget: { x: 96, y: 42 },
    onCoinFlySfx: (cue) => sfxCues.push(cue),
    onHudCoinImpact: (idx, total) => hudImpacts.push([idx, total]),
  });

  // Child indices 0..3 stay intact; standalone celebration shout mounts at index 4
  assert.equal(card.children[1].label, 'soft-launch-fireworks');
  const cardLayer = card.children[3];
  const shout = card.children[4];
  assert.equal(shout.label, 'soft-launch-celebration-shout');

  // Tick into Phase 1 (~0.5 s): standalone Amazing! interstitial is visible before cardLayer opens
  for (let i = 0; i < 30; i += 1) card.update(1 / 60);
  assert.equal(shout.visible, true, 'standalone Amazing! interstitial plays during Phase 1');
  assert.equal(cardLayer.visible, false, 'end-card layer stays hidden during Phase 1 interstitial');
  const wordLayer = shout.children[1];
  const visibleChars = wordLayer.children.filter((c) => c.visible).map((c) => c.text).join('');
  assert.equal(visibleChars, 'Amazing!', 'default celebration interstitial displays Amazing!');

  // Tick into Phase 2 settled (~3.6 s): Amazing! interstitial exited, cardLayer visible
  for (let i = 0; i < 190; i += 1) card.update(1 / 60);
  assert.equal(shout.visible, false, 'celebration interstitial hides once end-card opens (never crammed into header)');
  assert.equal(cardLayer.visible, true, 'end-card opens cleanly in Phase 2');

  // Pooled coin-to-HUD-pill flight delivers pitir-pitir SFX + HUD impact feedback and completes
  card.flyCoinsToHud({ x: 96, y: 42 }, () => { flyDone = true; });
  for (let i = 0; i < 90; i += 1) card.update(1 / 60);
  assert.ok(hudImpacts.length >= 6, `coin-to-HUD flight triggers HUD impact feedback (got ${hudImpacts.length})`);
  assert.ok(sfxCues.includes('coin-hit-hud'), 'coin-to-HUD flight triggers coin-hit-hud SFX cue');
  assert.equal(flyDone, true, 'coin-to-HUD flight completes cleanly');

  // Custom praise word and opt-out (false) work cleanly
  card.show({ level: 2, rewardCoins: 50, celebrationShout: mod.pickSoftLaunchPraise(2) });
  for (let i = 0; i < 30; i += 1) card.update(1 / 60);
  const customChars = wordLayer.children.filter((c) => c.visible).map((c) => c.text).join('');
  assert.equal(customChars, 'Awesome!');

  card.show({ level: 3, rewardCoins: 50, celebrationShout: false });
  for (let i = 0; i < 30; i += 1) card.update(1 / 60);
  assert.equal(shout.visible, false, 'celebrationShout: false hides the shout interstitial');

  // stars: 0 explicitly hides the star row
  card.show({ level: 3, rewardCoins: 50, stars: 0 });
  card.skipToSettled();
  assert.equal(cardLayer.children[2].visible, false, 'stars: 0 hides stars cleanly');

  // Reduced motion freezes fireworks cleanly
  card.show({ level: 4, rewardCoins: 50, reducedMotion: true });
  card.skipToSettled();
  assert.equal(card.children[1].visible, false, 'fireworks hide under reducedMotion');

  card.destroy();
  assert.equal(card.destroyed, true);
});


