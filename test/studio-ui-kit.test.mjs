// The opt-in Royal Blue and Gold studio UI kit ships in skills/studio-ui-kit/.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as nodeModule from 'node:module';
import { applyTo, MARKER, FILES, FONT_DIR, FONT_FILES } from '../skills/studio-ui-kit/apply.mjs';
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
  assert.match(theme, /STUDIO_FONT = '"onGame Curve", "OnGame Play", "Lilita One"/);
  assert.match(theme, /win: 'Perfect!'/);
  assert.match(theme, /watchAdDouble: 'Watch ad: x2'/);
});

test('kit paints clean surfaces: no gloss bands and no divider lines', () => {
  const theme = read('skills/studio-ui-kit/shell/studioKitTheme.ts');
  const popups = read('skills/studio-ui-kit/shell/studioPopups.ts');
  assert.doesNotMatch(theme, /headerDivider|panelInnerStrokeAlpha|ribbonGloss/, 'removed spec fields stay removed');
  assert.doesNotMatch(theme, /alpha: 0\.28\}/, 'button gloss band stays removed');
  assert.doesNotMatch(theme, /alpha: 0\.24\}/, 'ribbon gloss band stays removed');
  assert.doesNotMatch(theme, /alpha: 0\.65\}/, 'popup header divider line stays removed');
  assert.doesNotMatch(popups, /knobR \* 0\.42/, 'toggle knob dot stays removed');
  assert.doesNotMatch(popups, /0\.22 : 0\.1/, 'toggle track gloss band stays removed');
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

test('font assets are installed and checked without overwriting a conflicting asset', () => {
  const game = makeGame('font');
  assert.equal(applyTo(game).ok, true);
  const font = join(game, FONT_DIR, FONT_FILES[0]);
  assert.equal(readFileSync(font).readUInt32BE(), 0x00010000);
  const curve = join(game, FONT_DIR, 'onGameCurve-Regular.woff2');
  assert.ok(readFileSync(curve).equals(readFileSync(join(root, 'skills/game-font/onGameCurve-Regular.woff2'))));
  rmSync(curve);
  assert.equal(checkGame(game).status, 1);
  assert.equal(applyTo(game).ok, true);
  assert.equal(applyTo(game).ok, true);
  rmSync(font);
  assert.equal(checkGame(game).status, 1);
  writeFileSync(font, 'game-owned');
  assert.equal(applyTo(game).reason, 'game-file');
  assert.equal(readFileSync(font, 'utf8'), 'game-owned');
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

test('kit carries the measured Cube Land behaviour', () => {
  assert.ok(FILES.includes('studioPopups.ts'));
  const theme = read('skills/studio-ui-kit/shell/studioKitTheme.ts');
  const screens = read('skills/studio-ui-kit/shell/studioScreens.ts');
  const popups = read('skills/studio-ui-kit/shell/studioPopups.ts');
  assert.match(theme, /PRESS_SHADE = 0\.784, PRESS_SECONDS = 0\.1/);
  assert.doesNotMatch(theme, /scale\.set\(0\.94\)/, 'buttons tint on press, never shrink');
  assert.match(theme, /\[900, 1900, 2900\]/);
  assert.match(theme, /popup: \{ color: 0x112648, alpha: 0\.98 \}/);
  assert.match(screens, /GLOW_ALPHA = \[\[0, 0\], \[0\.067, 1\], \[0\.217, 0\.4\], \[1, 0\]\]/);
  assert.match(screens, /LETTER_GAP = 0\.03, LETTER_SECONDS = 0\.3, CONFETTI_AT = 1, CONFETTI_PER_SIDE = 100/);
  assert.match(screens, /const showStars = this\.options\.stars !== 0;/);
  assert.match(popups, /\['music', 'sound', 'vibration'\]/);
  assert.match(popups, /const innerW = Math\.max\(120, cw - 16\);/, 'Settings buttons stay cleanly inset inside panel');
  assert.doesNotMatch(popups, /Credits/, 'Settings omits Credits button');
});

test('Cube Land Settings modal exposes 96x48 toggles, 70px full-row tap targets, lobby/ingame modes, and plug-in wiring', () => {
  const popups = read('skills/studio-ui-kit/shell/studioPopups.ts');
  const theme = read('skills/studio-ui-kit/shell/studioKitTheme.ts');
  const skill = read('skills/studio-ui-kit/SKILL.md');
  const polish = read('skills/phases/polish/SKILL.md');

  // Toggle dimensions and hit area
  assert.match(popups, /public static readonly W = 96;/);
  assert.match(popups, /public static readonly H = 48;/);
  assert.match(popups, /new PIXI\.Rectangle\(-W \/ 2 - 8, -H \/ 2 - 4, W \+ 16, H \+ 8\)/);
  assert.match(popups, /const KNOB_SECONDS = 0\.15;/);

  // Generous full-row touch target, curved header, unclipped close button
  assert.match(popups, /const ROW_H = 70;/);
  assert.match(popups, /curvedTitle\?: boolean/);
  assert.match(popups, /function buildCurvedTitle/);
  assert.match(popups, /standard:\s*\{\s*radius:\s*22,/);
  assert.match(popups, /studioCloseButton\(CLOSE_STYLE\[style\]\.radius,/);
  assert.match(popups, /row\.hit\.hitArea = new PIXI\.Rectangle\(-half, -ROW_H \/ 2, cw, ROW_H\)/);

  // Lobby vs in-game modes and plug-and-play module factory
  assert.match(popups, /export type StudioSettingsMode = 'lobby' \| 'ingame' \| 'ingame-no-lobby';/);
  assert.match(popups, /public setMode\(mode: StudioSettingsMode\): void/);
  assert.match(popups, /export function localStorageStudioSettingsStore/);
  assert.match(popups, /export function createStudioSettingsModule/);
  assert.match(popups, /setMusicEnabled\(values\.music\)/);
  assert.match(popups, /setSoundEnabled\(values\.sound\)/);

  // Copy keys and skill documentation
  for (const key of ["quit: 'Quit'", "retry: 'Retry'", "support: 'Support'", "privacy: 'Privacy'"]) {
    assert.ok(theme.includes(key), `studioKitTheme.ts missing ${key}`);
  }
  assert.ok(skill.includes('createStudioSettingsModule'), 'studio-ui-kit SKILL.md should document createStudioSettingsModule');
  assert.ok(polish.includes('createStudioSettingsModule'), 'phases/polish SKILL.md should reference createStudioSettingsModule');
  assert.ok(polish.includes('template:shell-settings'), 'phases/polish SKILL.md should reference template:shell-settings');
});

test('Settings survives corrupt data and denied storage writes', () => {
  const source = read('skills/studio-ui-kit/shell/studioPopups.ts');
  const storeSource = source.slice(source.indexOf('export function localStorageStudioSettingsStore'), source.indexOf('function createUrlAudioDriver'));
  const storage = {
    getItem: () => '{',
    setItem() { throw new Error('QuotaExceededError'); },
  };
  const makeStore = new Function('globalThis', nodeModule.stripTypeScriptTypes(storeSource.replace('export ', '')) +
    '\nreturn localStorageStudioSettingsStore;')({ localStorage: storage });
  const store = makeStore();
  assert.equal(store.load(), null);
  assert.doesNotThrow(() => store.save({ music: false, sound: true }));
  storage.getItem = () => '{"music":false,"sound":true}';
  assert.deepEqual(store.load(), { music: false, sound: true, vibration: undefined });
});

const PIXI_KIT_FAKE = `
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
    this.tint = 0xffffff;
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
  addChildAt(item, idx) { this.children.splice(idx, 0, item); return item; }
  removeChild(item) { this.children = this.children.filter((c) => c !== item); return item; }
  removeChildren() { const out = this.children; this.children = []; return out; }
  getLocalBounds() { return { x: -40, y: -20, width: 80, height: 40 }; }
  on(ev, fn) { const arr = this._listeners.get(ev) || []; arr.push(fn); this._listeners.set(ev, arr); return this; }
  emit(ev, ...args) { for (const fn of this._listeners.get(ev) || []) fn(...args); }
  removeAllListeners() { this._listeners.clear(); return this; }
  destroy() { this.destroyed = true; }
}
const chain = (cls, names) => { for (const n of names) cls.prototype[n] = function () { return this; }; };
export class FillGradient {
  constructor(opts = {}) { this.opts = opts; this.stops = []; }
  addColorStop(offset, color) { this.stops.push([offset, color]); return this; }
  destroy() {}
}
export class Graphics extends Container {}
chain(Graphics, [
  'clear', 'rect', 'roundRect', 'circle', 'ellipse', 'poly', 'arc', 'star',
  'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'closePath', 'fill', 'stroke',
]);
export class Rectangle {
  constructor(x = 0, y = 0, width = 0, height = 0) { this.x = x; this.y = y; this.width = width; this.height = height; }
}
export class Circle {
  constructor(x = 0, y = 0, radius = 0) { this.x = x; this.y = y; this.radius = radius; }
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
export const Texture = { WHITE: {} };
export class Sprite extends Container {
  constructor(tex) {
    super();
    this.texture = tex;
    this.anchor = new ObservablePoint();
    this.tint = 0xffffff;
    this.width = 10;
    this.height = 10;
  }
}
export const Ticker = { shared: { add() {}, remove() {} } };
`;

async function loadKitRuntime(dir) {
  const lib = join(scratch, dir);
  mkdirSync(lib, { recursive: true });
  writeFileSync(join(lib, 'pixi.mjs'), PIXI_KIT_FAKE);
  writeFileSync(
    join(lib, 'rewardSparkle.mjs'),
    'import { Container } from "./pixi.mjs";\nexport class StudioRewardSparkle extends Container { attach() {} update() {} setReducedMotion() {} clear() {} }\n',
  );
  writeFileSync(
    join(lib, 'BottomNav.mjs'),
    'import { Container } from "./pixi.mjs";\nexport class BottomNav extends Container {}\n',
  );
  for (const name of ['studioKitTheme', 'studioCelebration', 'studioNavSkin', 'studioScreens', 'studioPopups']) {
    const js = nodeModule
      .stripTypeScriptTypes(read(`skills/studio-ui-kit/shell/${name}.ts`))
      .replace(/from 'pixi\.js'/g, "from './pixi.mjs'")
      .replace(/from '\.\/(\w+)\.js'/g, "from './$1.mjs'");
    writeFileSync(join(lib, `${name}.mjs`), js);
  }
  const theme = await import(pathToFileURL(join(lib, 'studioKitTheme.mjs')).href);
  const celeb = await import(pathToFileURL(join(lib, 'studioCelebration.mjs')).href);
  const navSkin = await import(pathToFileURL(join(lib, 'studioNavSkin.mjs')).href);
  const screens = await import(pathToFileURL(join(lib, 'studioScreens.mjs')).href);
  const popups = await import(pathToFileURL(join(lib, 'studioPopups.mjs')).href);
  return { theme, celeb, navSkin, screens, popups };
}

test('Bead Bay starter theme and Juicy Sort celebration VFX install cleanly and run', async () => {
  assert.ok(FILES.includes('studioCelebration.ts'));
  const grad = spawnSync(process.execPath, [join(root, 'skills/gradients/check.mjs'), join(root, 'skills/studio-ui-kit/shell')], { encoding: 'utf8' });
  assert.equal(grad.status, 0, grad.stdout + grad.stderr);

  const { theme, celeb, navSkin, screens } = await loadKitRuntime('kit-bead-juicy');

  // Theme switching: default royal-blue-gold -> bead-bay -> restore
  assert.equal(theme.getStudioThemeId(), 'royal-blue-gold');
  assert.equal(theme.getStudioTheme().palette.royal, theme.STUDIO_KIT.royal);
  assert.ok(theme.STUDIO_BUNDLE_THEMES['coastal-sand'], 'coastal-sand bundle theme exported');

  theme.setStudioTheme('bead-bay');
  assert.equal(theme.getStudioThemeId(), 'bead-bay');
  assert.equal(theme.getStudioTheme().palette.royal, theme.BEAD_BAY_KIT.royal);
  assert.equal(theme.getStudioTheme().palette.surface, theme.BEAD_BAY_KIT.surface);
  assert.match(theme.getStudioTheme().fontFamily, /^"onGame Curve", "OnGame Play"/);
  assert.equal(navSkin.studioNavPalette().bar, navSkin.BEAD_BAY_NAV_PALETTE.bar);

  // StudioFireworks climbs, detonates, respects reduced motion, and cleans up
  const fw = new celeb.StudioFireworks();
  fw.resize(390, 844);
  fw.start(390, 844);
  fw.launch(195, 220, true); // golden willow rocket
  for (let i = 0; i < 65; i += 1) fw.update(1 / 60);
  assert.ok(fw.activeParticleCount > 0, 'fireworks spawned active particles');
  fw.setReducedMotion(true);
  fw.update(1 / 60);
  fw.destroy();
  assert.equal(fw.destroyed, true);

  // StudioCelebrationShout arches "Amazing!", cycles praise words, and respects reduced motion
  assert.equal(celeb.STUDIO_PRAISE_WORDS[0], 'Amazing!');
  const shout = new celeb.StudioCelebrationShout({ word: 'Amazing!', palette: 'coastal-sky', fontSize: 44 });
  assert.equal(shout.currentWord, 'Amazing!');
  assert.equal(shout.letterCount, 'Amazing!'.length);
  for (let i = 0; i < 35; i += 1) shout.update(1 / 60);
  const nextWord = shout.pickPraise(1);
  assert.equal(nextWord, celeb.STUDIO_PRAISE_WORDS[1]);
  assert.equal(shout.currentWord, celeb.STUDIO_PRAISE_WORDS[1]);
  shout.show('Wonderful!');
  assert.equal(shout.currentWord, 'Wonderful!');
  shout.setReducedMotion(true);
  shout.update(1 / 60);
  shout.destroy();
  assert.equal(shout.destroyed, true);

  // StudioResultCard('win') mounts fireworks & celebration shout by default in bead-bay theme
  const win = new screens.StudioResultCard('win', {}, { reward: 50, theme: 'bead-bay' });
  win.resize(390, 844);
  for (let i = 0; i < 70; i += 1) win.update(1 / 60);
  assert.ok(win.children.some((c) => c.label === 'studio-fireworks'), 'win card mounts StudioFireworks');
  assert.ok(win.children.some((c) => c.label === 'studio-celebration-shout'), 'win card mounts StudioCelebrationShout');
  win.setReducedMotion(true);
  win.update(1 / 60);
  win.destroy();

  // Opt-out flags suppress celebration widgets cleanly
  const plainWin = new screens.StudioResultCard('win', {}, { fireworks: false, celebrationShout: false });
  assert.ok(!plainWin.children.some((c) => c.label === 'studio-fireworks'));
  assert.ok(!plainWin.children.some((c) => c.label === 'studio-celebration-shout'));
  plainWin.destroy();

  theme.setStudioTheme('royal-blue-gold');
});

test('studio-ui-kit defaults: separate Amazing interstitial, always 3 stars, StudioCoinFly, Claim-to-Home, broken-heart fail, and Dev tab', async () => {
  const { theme, celeb, navSkin, screens } = await loadKitRuntime('kit-ux-defaults');

  // Early direct-next (levels 1..11) -> Claim-to-Home (level 12+)
  assert.equal(screens.STUDIO_DIRECT_NEXT_UNTIL_LEVEL, 11);
  assert.equal(screens.resolveStudioWinFlow(1), 'direct-next');
  assert.equal(screens.resolveStudioWinFlow(11), 'direct-next');
  assert.equal(screens.resolveStudioWinFlow(12), 'claim-to-home');
  assert.equal(screens.studioWinCtaLabel('direct-next'), theme.STUDIO_COPY.continue);
  assert.equal(screens.studioWinCtaLabel('claim-to-home'), theme.STUDIO_COPY.claim);

  // Separate Amazing! interstitial plays before end-card layer opens
  const win = new screens.StudioResultCard('win', {}, { level: 12, reward: 60, stars: 1 });
  win.resize(390, 844);
  const shout = win.children.find((c) => c.label === 'studio-celebration-shout');
  const cardLayer = win.children.find((c) => c.label === 'studio-result-card-layer');
  assert.ok(shout, 'Amazing! interstitial mounts on win card');
  assert.ok(cardLayer, 'card layer mounts separately from interstitial');
  win.update(0.2);
  assert.equal(shout.visible, true, 'Amazing! interstitial is visible first');
  assert.equal(cardLayer.visible, false, 'end card waits until Amazing! interstitial finishes');
  for (let i = 0; i < 100; i += 1) win.update(1 / 60);
  assert.equal(shout.visible, false, 'Amazing! interstitial exits before end card opens');
  assert.equal(cardLayer.visible, true, 'end card opens after interstitial');
  // Always 3 bright stars on win even when stars: 1 was passed, plus balanced 6-coin pile
  const body = cardLayer.children[4];
  const stars = body.children.filter((c) => c.label.startsWith('star-'));
  const pile = body.children.find((c) => c.label === 'coin-pile');
  assert.equal(stars.length, 3, 'win card always builds 3 bright stars');
  assert.ok(pile && pile.children.length === 6, 'win card builds balanced 6-coin pile');
  win.destroy();

  // StudioCoinFly launches curved coins to HUD pill with pitir-pitir SFX hooks
  const cues = [];
  let hits = 0;
  let completed = false;
  const fly = new celeb.StudioCoinFly();
  fly.launch({
    fromX: 195,
    fromY: 420,
    toX: 90,
    toY: 44,
    count: 6,
    onPlaySfx: (cue) => cues.push(cue),
    onArrive: () => { hits += 1; },
    onComplete: () => { completed = true; },
  });
  for (let i = 0; i < 120; i += 1) fly.update(1 / 60);
  assert.equal(hits, 6, 'all 6 coins hit the HUD pill');
  assert.equal(completed, true, 'StudioCoinFly invokes onComplete');
  assert.ok(cues.includes('coin-hit-hud'), 'StudioCoinFly emits coin-hit-hud SFX cue');
  fly.destroy();

  // Broken-heart default on Fail card when no custom loss slot is supplied
  const fail = new screens.StudioResultCard('fail', {}, { lives: true });
  fail.resize(390, 844);
  const failBody = fail.children.find((c) => c.label === 'studio-result-card-layer').children[4];
  assert.ok(failBody.children.length >= 1, 'Fail card renders default broken heart in body');
  fail.destroy();

  // Studio bottom tabs expose optional Dev tab for non-store builds
  const baseTabs = [{ id: 'shop' }, { id: 'home' }, { id: 'settings' }];
  const storeTabs = navSkin.studioBottomTabs(baseTabs, { id: navSkin.STUDIO_DEV_TAB.id }, false);
  const devTabs = navSkin.studioBottomTabs(baseTabs, { id: navSkin.STUDIO_DEV_TAB.id }, true);
  assert.deepEqual(storeTabs.map((t) => t.id), ['shop', 'home', 'settings']);
  assert.deepEqual(devTabs.map((t) => t.id), ['shop', 'home', 'settings', 'dev']);
});

test('while the lobby is closed, Settings offers Retry instead of Quit and the Fail card has no way out to Home', async () => {
  const { screens, popups } = await loadKitRuntime('kit-no-lobby');
  assert.equal(screens.isStudioLobbyOpen(11), false);
  assert.equal(screens.isStudioLobbyOpen(12), true);
  assert.equal(screens.isStudioLobbyOpen(5, 4), true, 'a game can set its own level');

  const taps = [];
  const s = new popups.StudioSettings({ music: true, sound: true, vibration: true }, {}, {
    mode: 'ingame-no-lobby', version: 'v1',
    onRetry: () => taps.push('retry'), onQuit: () => taps.push('quit'), onSupport: () => taps.push('support'),
  });
  const heights = {};
  for (const mode of ['ingame-no-lobby', 'ingame', 'lobby']) {
    s.setMode(mode);
    s.resize(360, 640);
    heights[mode] = s.contentH;
    assert.equal(s.retryBtn.visible, mode === 'ingame-no-lobby', `Retry in ${mode}`);
    assert.equal(s.quitBtn.visible, mode === 'ingame', `Quit in ${mode}`);
    assert.equal(s.ingameActions.visible, mode !== 'lobby');
    assert.equal(s.lobbyActions.visible, mode !== 'ingame', `Support in ${mode}`);
    assert.ok(s.footer.y < heights[mode], `footer inside the panel in ${mode}`);
  }
  assert.equal(heights['ingame-no-lobby'] - heights.ingame, 66, 'Support gets its own row under Retry');
  assert.equal(heights.ingame, heights.lobby);
  s.setMode('ingame-no-lobby');
  assert.ok(s.lobbyActions.y > s.ingameActions.y, 'Support never overlaps Continue + Retry');
  s.retryBtn.onPress();
  assert.deepEqual(taps, ['retry']);
  s.destroy();

  const failCard = (options) => {
    const card = new screens.StudioResultCard('fail', {}, options);
    card.resize(360, 640);
    return card;
  };
  const early = failCard({ level: 11 }), late = failCard({ level: 12 }), noLevel = failCard({});
  assert.equal(early.close, undefined, 'no close button before the lobby opens');
  assert.ok(late.close && noLevel.close, 'close button stays once the lobby is open, or with no level given');
  assert.equal(late.body.children.length - early.body.children.length, 1, 'the life warning is gone too');
  assert.equal(noLevel.body.children.length, late.body.children.length);
});

test('StudioRateUsPopup animates 5 stars sequentially 1-to-5 with sole CTA, subtle top-right X, and no Not Now button', async () => {
  const { theme, popups } = await loadKitRuntime('kit-rate-us');
  assert.equal(theme.STUDIO_COPY.rateUs, 'Rate Us');
  assert.equal(theme.STUDIO_COPY.rateUsPrompt, 'Enjoying the Game?');

  const events = [];
  const starSteps = [];
  const popup = new popups.StudioRateUsPopup({
    gameName: 'Sunny Match',
    subtitle: 'Tap to leave a quick rating!',
    onStarStep: (n) => starSteps.push(n),
    onRate: () => events.push('rate'),
    onClose: () => events.push('close'),
  });
  popup.resize(360, 640);
  // Efficiency: CTA breathing stays inactive while popup is closed
  assert.equal(popup.rateBtn.breathing, false, 'CTA does not subscribe to ticker while closed');

  popup.open();
  assert.equal(popup.rateBtn.breathing, true, 'CTA breathes while open');
  assert.equal(popup.litStarCount, 0, 'stars start unlit before sequential cadence');

  // Advance frame-by-frame to verify sequential 1 -> 2 -> 3 -> 4 -> 5 fill + sparkle glints
  let sawMidSequence = false;
  let sawSparkle = false;
  for (let i = 0; i < 90; i += 1) {
    popup.update(1 / 60);
    if (popup.litStarCount >= 1 && popup.litStarCount <= 4) sawMidSequence = true;
    const starsRow = popup.content.children.find((c) => c.label === 'rate-us-stars');
    if (starsRow.children.some((slot) => slot.children[1]?.visible)) sawSparkle = true;
  }
  assert.equal(popup.isOpen, true);
  assert.equal(sawMidSequence, true, 'stars light up sequentially rather than all at once');
  assert.equal(sawSparkle, true, 'sparkle glint appears as each star fills');
  assert.equal(popup.litStarCount, 5, 'all 5 stars finish lit');
  assert.deepEqual(starSteps, [1, 2, 3, 4, 5], 'onStarStep fires 1..5 in order');

  // Subtle top-right close button (not the overhanging standard disc) with >= 44 px circular hit target
  assert.ok(popup.closeButton, 'mounts subtle top-right close button');
  assert.equal(popup.closeButton.label, 'close-subtle');
  assert.ok(popup.closeButton.hitArea.radius >= 22, 'subtle close button keeps >= 44 px touch target');

  // 5 gold stars rendered
  const starsRow = popup.content.children.find((c) => c.label === 'rate-us-stars');
  assert.ok(starsRow && starsRow.children.length === 5, 'renders 5 stars');

  // Sole primary CTA is 'Rate Us'; zero competing 'Not Now' / 'Later' / 'No Thanks' buttons
  const buttons = popup.content.children.filter((c) => c instanceof theme.StudioButton);
  assert.equal(buttons.length, 1, 'Rate Us popup has only one CTA button in content');
  assert.equal(buttons[0], popup.rateBtn);
  assert.equal(popup.rateBtn.label, 'button-Rate Us');
  for (const child of popup.content.children) {
    assert.doesNotMatch(child.label.toLowerCase(), /not now|later|no thanks/, 'no competing dismiss button');
  }

  // Primary CTA fires onRate; subtle top-right X closes popup, stops CTA breathing, and fires onClose
  popup.rateBtn.emit('pointertap');
  assert.deepEqual(events, ['rate']);
  popup.closeButton.emit('pointertap');
  assert.equal(popup.rateBtn.breathing, false, 'CTA stops breathing on close');
  for (let i = 0; i < 20; i += 1) popup.update(1 / 60);
  assert.equal(popup.isOpen, false);
  assert.deepEqual(events, ['rate', 'close']);

  // Reduced motion snaps all 5 stars immediately on open and keeps CTA breathing off
  popup.setReducedMotion(true);
  popup.open();
  assert.equal(popup.litStarCount, 5);
  assert.equal(popup.rateBtn.breathing, false);
  popup.destroy();

  // StudioPopup closeStyle: 'subtle' uses theme tokens cleanly across both starter themes
  const offer = new popups.StudioPopup('Starter Offer', {
    contentHeight: 120,
    closeStyle: 'subtle',
    theme: 'bead-bay',
  });
  offer.resize(390, 844);
  assert.equal(offer.closeButton.label, 'close-subtle');
  assert.ok(offer.closeButton.hitArea.radius >= 22);
  offer.destroy();
});

test('OnGame Play binary covers the Turkish alphabet and in-game numeric labels', () => {
  const font = readFileSync(join(root, 'skills', 'studio-ui-kit', 'fonts', FONT_FILES[0]));
  const u16 = (p) => font.readUInt16BE(p);
  const u32 = (p) => font.readUInt32BE(p);
  const tables = Array.from({ length: u16(4) }, (_, i) => 12 + 16 * i);
  const dir = tables.find((p) => font.toString('ascii', p, p + 4) === 'cmap');
  assert.notEqual(dir, undefined);
  const cmap = u32(dir + 8);
  const offsets = Array.from({ length: u16(cmap + 2) }, (_, i) => cmap + 4 + 8 * i)
    .filter((p) => u16(p) === 0 || (u16(p) === 3 && u16(p + 2) === 1))
    .map((p) => cmap + u32(p + 4)).filter((p) => u16(p) === 4);
  assert.ok(offsets.length);
  const has = (start, cp) => {
    const n = u16(start + 6) / 2;
    for (let i = 0; i < n; i++) {
      const min = u16(start + 16 + 2 * (n + i));
      const max = u16(start + 14 + 2 * i);
      if (cp < min || cp > max) continue;
      const delta = u16(start + 16 + 2 * (2 * n + i));
      const p = start + 16 + 2 * (3 * n + i);
      const offset = u16(p);
      if (!offset) return ((cp + delta) & 65535) !== 0;
      const glyph = u16(p + offset + 2 * (cp - min));
      return glyph !== 0 && ((glyph + delta) & 65535) !== 0;
    }
    return false;
  };
  for (const c of 'ABCxyzÇçĞğİıÖöŞşÜü0123456789₺€$%×!?') {
    assert.ok(offsets.every(p => has(p, c.codePointAt(0))), `missing glyph: ${c}`);
  }
});

test('nested web build loads font and missing or slow font cannot block boot', async () => {
  const { runInNewContext } = await import('node:vm');
  const { stripTypeScriptTypes } = await import('node:module');
  // Isolate the real loader from the Pixi-only display code.
  const theme = read('skills/studio-ui-kit/shell/studioKitTheme.ts');
  const piece = theme.slice(theme.indexOf('let loadedStudioFont'), theme.indexOf('/** Default words.'));
  const code = stripTypeScriptTypes(piece).replace('export function', 'function');
  const run = async (response) => {
    const added = [], called = [];
    const simulated = {
      document: { baseURI: 'https://test.invalid/rack/build/42/index.html', fonts: { add: face => added.push(face) } },
      FontFace: class {
        constructor(name, source) { this.family = name; called.push([name, source]); }
        load() { return response(this); }
      },
      URL, setTimeout, clearTimeout,
    };
    const wait = runInNewContext(code + '\nloadStudioFont(undefined, 15);', simulated);
    await wait;
    return { added, called };
  };
  const worked = await run(async face => face);
  assert.equal(worked.added.length, 2);
  assert.deepEqual(worked.called, [
    ['onGame Curve', 'url("https://test.invalid/rack/build/42/fonts/onGameCurve-Regular.woff2")'],
    ['OnGame Play', 'url("https://test.invalid/rack/build/42/fonts/ongame-play-v1.ttf")'],
  ]);
  const fallback = await run(async face => {
    if (face.family === 'onGame Curve') throw new Error('404');
    return face;
  });
  assert.deepEqual(fallback.added.map(face => face.family), ['OnGame Play']);
  assert.equal((await run(async () => { throw new Error('404'); })).added.length, 0);
  const late = await run(face => new Promise(resolve => setTimeout(() => resolve(face), 40)));
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(late.added.length, 0, 'a late font must not change previously measured text');
});
