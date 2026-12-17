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

test('Settings survives corrupt data and denied storage writes', async () => {
  const { stripTypeScriptTypes } = await import('node:module');
  const source = read('skills/studio-ui-kit/shell/studioPopups.ts');
  const storeSource = source.slice(source.indexOf('export function localStorageStudioSettingsStore'), source.indexOf('function createUrlAudioDriver'));
  const storage = {
    getItem: () => '{',
    setItem() { throw new Error('QuotaExceededError'); },
  };
  const makeStore = new Function('globalThis', stripTypeScriptTypes(storeSource.replace('export ', '')) +
    '\nreturn localStorageStudioSettingsStore;')({ localStorage: storage });
  const store = makeStore();
  assert.equal(store.load(), null);
  assert.doesNotThrow(() => store.save({ music: false, sound: true }));
  storage.getItem = () => '{"music":false,"sound":true}';
  assert.deepEqual(store.load(), { music: false, sound: true, vibration: undefined });
});
