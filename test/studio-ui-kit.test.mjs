// The opt-in Royal Blue and Gold studio UI kit ships in skills/studio-ui-kit/.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as nodeModule from 'node:module';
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
  assert.match(screens, /const stars = this\.options\.stars \?\? 0;/);
  assert.match(popups, /\['music', 'sound', 'vibration'\]/);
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
  assert.match(popups, /studioCloseButton\(22,/);
  assert.match(popups, /row\.hit\.hitArea = new PIXI\.Rectangle\(-half, -ROW_H \/ 2, cw, ROW_H\)/);

  // Lobby vs in-game modes and plug-and-play module factory
  assert.match(popups, /export type StudioSettingsMode = 'lobby' \| 'ingame';/);
  assert.match(popups, /public setMode\(mode: StudioSettingsMode\): void/);
  assert.match(popups, /export function localStorageStudioSettingsStore/);
  assert.match(popups, /export function createStudioSettingsModule/);
  assert.match(popups, /setMusicEnabled\(values\.music\)/);
  assert.match(popups, /setSoundEnabled\(values\.sound\)/);

  // Copy keys and skill documentation
  for (const key of ["quit: 'Quit'", "support: 'Support'", "privacy: 'Privacy'"]) {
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
  'moveTo', 'lineTo', 'quadraticCurveTo', 'closePath', 'fill', 'stroke',
]);
export class Rectangle {
  constructor(x = 0, y = 0, width = 0, height = 0) { this.x = x; this.y = y; this.width = width; this.height = height; }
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
  for (const name of ['studioKitTheme', 'studioCelebration', 'studioNavSkin', 'studioScreens']) {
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
  return { theme, celeb, navSkin, screens };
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
  assert.equal(theme.getStudioTheme().palette.panelTop, theme.BEAD_BAY_KIT.panelTop);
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

