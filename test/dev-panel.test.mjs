// Standard in-game DEV panel ships in skills/dev-panel/ for every gamelabs web game.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as nodeModule from 'node:module';
import { applyTo, MARKER, FILES } from '../skills/dev-panel/apply.mjs';
import { checkGame } from '../skills/dev-panel/check.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const scratch = mkdtempSync(join(tmpdir(), 'dev-panel-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

const GAMELABS_APP = { 'src/views/App.ts': "import '@gamebyte/gamelabsjs/core';\n" };

function makeGame(name, files) {
  const game = join(scratch, name);
  for (const [rel, text] of Object.entries({ 'package.json': '{"name":"x"}', ...files })) {
    mkdirSync(dirname(join(game, rel)), { recursive: true });
    writeFileSync(join(game, rel), text);
  }
  return game;
}

/** Loads skills/dev-panel/dev/DevPanel.ts as plain ESM in Node. */
async function loadDevPanel() {
  const lib = join(scratch, 'panel-lib');
  mkdirSync(lib, { recursive: true });
  const js = nodeModule.stripTypeScriptTypes(read('skills/dev-panel/dev/DevPanel.ts'));
  const file = join(lib, 'DevPanel.mjs');
  writeFileSync(file, js);
  return import(pathToFileURL(file).href);
}

/** Minimal DOM + Storage harness sufficient to mount and drive DevPanel.ts in Node. */
function makeDomEnv({ hostWidth = 390, hostHeight = 844 } = {}) {
  class FakeClassList {
    constructor() { this.set = new Set(); }
    add(...cls) { for (const c of cls) this.set.add(c); }
    toggle(c, force) {
      const on = force === undefined ? !this.set.has(c) : Boolean(force);
      if (on) this.set.add(c); else this.set.delete(c);
      return on;
    }
    contains(c) { return this.set.has(c); }
  }

  class FakeElement {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.attrs = new Map();
      this.listeners = new Map();
      this.style = {};
      this.hidden = false;
      this.textContent = '';
      this.value = '';
      this.type = '';
      this.min = '';
      this.max = '';
      this.step = '';
      this.inputMode = '';
      this.classList = new FakeClassList();
      this.clientWidth = 0;
      this.clientHeight = 0;
      this.offsetWidth = tag === 'button' ? 48 : 0;
      this.offsetHeight = tag === 'button' ? 28 : 0;
    }
    get className() { return [...this.classList.set].join(' '); }
    set className(v) {
      this.classList.set = new Set(String(v).split(/\s+/).filter(Boolean));
    }
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    append(...nodes) { for (const n of nodes) this.appendChild(n); }
    replaceChildren(...nodes) {
      for (const c of this.children) c.parentNode = null;
      this.children = [];
      this.append(...nodes);
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    dispatch(type, event = {}) {
      let stopped = false;
      const ev = { ...event, stopPropagation() { stopped = true; } };
      for (const fn of this.listeners.get(type) ?? []) fn(ev);
      return { stopped };
    }
    getBoundingClientRect() {
      const left = Number.parseFloat(this.style.left) || 0;
      const top = Number.parseFloat(this.style.top) || 0;
      return { left, top, width: this.clientWidth || this.offsetWidth, height: this.clientHeight || this.offsetHeight };
    }
    findAll(pred, out = []) {
      if (pred(this)) out.push(this);
      for (const c of this.children) c.findAll(pred, out);
      return out;
    }
  }

  const head = new FakeElement('head');
  const host = new FakeElement('div');
  host.clientWidth = hostWidth;
  host.clientHeight = hostHeight;
  const store = new Map();
  const winListeners = new Map();

  const fakeDocument = { head, createElement: (tag) => new FakeElement(tag) };
  const fakeWindow = {
    location: { search: '' },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = winListeners.get(type);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    listenerCount(type) { return (winListeners.get(type) ?? []).length; },
  };
  const fakeStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };

  const prev = { document: globalThis.document, window: globalThis.window, localStorage: globalThis.localStorage };
  globalThis.document = fakeDocument;
  globalThis.window = fakeWindow;
  globalThis.localStorage = fakeStorage;

  return {
    head,
    host,
    store,
    window: fakeWindow,
    restore() {
      globalThis.document = prev.document;
      globalThis.window = prev.window;
      globalThis.localStorage = prev.localStorage;
    },
  };
}

test('make-game, game-rules, game-code, phases/code and store-build name dev-panel', () => {
  const make = read('commands/make-game.md');
  for (const needle of ['skills/dev-panel/SKILL.md', 'dev-panel/apply.mjs', 'dev-panel/check.mjs']) {
    assert.ok(make.includes(needle), needle);
  }
  assert.ok(read('skills/game-design/game-rules.md').includes('skills/dev-panel/SKILL.md'));
  assert.ok(read('skills/game-code/SKILL.md').includes('skills/dev-panel/SKILL.md'));
  assert.ok(read('skills/phases/code/SKILL.md').includes('skills/dev-panel/SKILL.md'));
  assert.ok(read('skills/store-build/SKILL.md').includes('skills/dev-panel/SKILL.md'));
});

test('apply writes src/dev/DevPanel.ts with marker and check passes', () => {
  const game = makeGame('game-ok', GAMELABS_APP);
  assert.equal(applyTo(game).ok, true);
  for (const f of FILES) {
    const p = join(game, 'src', 'dev', f);
    assert.ok(readFileSync(p, 'utf8').includes(MARKER), f);
  }
  assert.equal(checkGame(game).status, 0);
});

test('apply refuses an unmarked game-owned DevPanel.ts and leaves it untouched', () => {
  const custom = 'export const customPanel = true;\n';
  const game = makeGame('game-blocked', { ...GAMELABS_APP, 'src/dev/DevPanel.ts': custom });
  assert.equal(applyTo(game).reason, 'game-file');
  assert.equal(readFileSync(join(game, 'src', 'dev', 'DevPanel.ts'), 'utf8'), custom);
});

test('check fails when DevPanel.ts is missing or stale, and passes on non-gamelabs projects', () => {
  const missing = checkGame(makeGame('game-missing', GAMELABS_APP));
  assert.equal(missing.status, 1);
  assert.ok(missing.fails.some((f) => f.includes('DevPanel.ts')));

  const staleDir = makeGame('game-stale', GAMELABS_APP);
  applyTo(staleDir);
  writeFileSync(join(staleDir, 'src', 'dev', 'DevPanel.ts'), `${MARKER}\nexport const stale = true;\n`);
  const stale = checkGame(staleDir);
  assert.equal(stale.status, 1);
  assert.ok(stale.fails.some((f) => f.includes('differs from plugin')));

  assert.equal(checkGame(makeGame('not-gamelabs', { 'src/main.ts': 'export const a = 1;\n' })).status, 0);
});

test('DevPanel mounts, stops input propagation, opens level-only by default, and drives all hooks', async () => {
  const { mountDevPanel } = await loadDevPanel();
  const env = makeDomEnv();
  try {
    const state = { level: 3, coins: 100, lives: 2, maxLives: 5, phase: 'play', testMode: false, speed: 1 };
    const log = [];
    const unmount = mountDevPanel(
      {
        state: () => ({ ...state }),
        scenes: () => [{ name: 'Meadow', level: 1 }, { name: 'Harbor', level: 5 }],
        setLevel: (n) => { state.level = n; return true; },
        winRound: () => { log.push('win'); return true; },
        loseRound: () => { log.push('lose'); return true; },
        setTestMode: (on) => { state.testMode = on; },
        speed: () => state.speed,
        setSpeed: (sp) => { state.speed = sp; },
        addCoins: (n) => { state.coins += n; },
        addBoosters: (n) => { log.push(`boost:${n}`); },
        setLives: (n) => { state.lives = n; },
        resetTutorial: () => { log.push('resetTutorial'); },
        resetSave: () => { log.push('resetSave'); },
        sections: () => [{
          key: 'board',
          title: 'Board',
          rows: [[{ label: 'Spawn Bomb', onClick: () => { log.push('bomb'); return 'Bomb queued'; } }]],
        }],
      },
      env.host,
      { storagePrefix: 'testgame', wipeConfirmMs: 5000 },
    );

    const toggle = env.host.children[0];
    const sheet = env.host.children[1];
    assert.equal(toggle.getAttribute('data-ongame-dev-panel'), 'toggle');
    assert.equal(sheet.getAttribute('data-ongame-dev-panel'), 'sheet');
    assert.equal(sheet.hidden, true);
    assert.equal(env.head.children.length, 1);

    // Input isolation: pointer/mouse/click/touch/wheel/key events never leak past the panel.
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'wheel', 'keydown', 'keyup']) {
      assert.equal(toggle.dispatch(type).stopped, true, `toggle stops ${type}`);
      assert.equal(sheet.dispatch(type).stopped, true, `sheet stops ${type}`);
    }

    // Open sheet: click is stopped at the toggle boundary, and only "level" section is open by default.
    assert.equal(toggle.dispatch('click').stopped, true, 'toggle stops click');
    assert.equal(sheet.dispatch('click').stopped, true, 'sheet stops click');
    assert.equal(sheet.hidden, false);
    const sections = sheet.findAll((el) => el.tagName === 'SECTION');
    assert.equal(sections.find((s) => s.getAttribute('data-dev-section') === 'level').classList.contains('dev-shut'), false);
    assert.equal(sections.find((s) => s.getAttribute('data-dev-section') === 'speed').classList.contains('dev-shut'), true);
    assert.equal(sections.find((s) => s.getAttribute('data-dev-section') === 'resources').classList.contains('dev-shut'), true);
    assert.equal(sections.find((s) => s.getAttribute('data-dev-section') === 'reset').classList.contains('dev-shut'), true);

    const btn = (label) => sheet.findAll((el) => el.tagName === 'BUTTON' && el.textContent === label)[0];

    // Level jump + scene + round shortcuts.
    btn('+1').dispatch('click');
    assert.equal(state.level, 4);
    btn('Harbor').dispatch('click');
    assert.equal(state.level, 5);
    btn('Win').dispatch('click');
    btn('Lose').dispatch('click');
    btn('Test Mode').dispatch('click');
    assert.deepEqual(log.slice(0, 2), ['win', 'lose']);
    assert.equal(state.testMode, true);

    // Expand Speed, Resources, Board, Reset sections and verify persistence.
    for (const key of ['speed', 'resources', 'board', 'reset']) {
      const sec = sheet.findAll((el) => el.getAttribute('data-dev-section') === key)[0];
      sec.children[0].dispatch('click');
    }
    assert.deepEqual(JSON.parse(env.store.get('testgame.dev.sections')).sort(), ['board', 'level', 'reset', 'resources', 'speed']);

    // Speed slider moves to stop index 4 (= 4x).
    const slider = sheet.findAll((el) => el.tagName === 'INPUT' && el.type === 'range')[0];
    slider.value = '4';
    slider.dispatch('input');
    assert.equal(state.speed, 4);

    // Resources & custom section.
    btn('+1000 Coins').dispatch('click');
    btn('+5 Boosters').dispatch('click');
    btn('Full Lives').dispatch('click');
    assert.equal(state.coins, 1100);
    assert.equal(state.lives, 5);
    btn('Spawn Bomb').dispatch('click');
    assert.ok(log.includes('boost:5'));
    assert.ok(log.includes('bomb'));
    const statusLine = sheet.findAll((el) => el.classList.contains('dev-note')).at(-1);
    assert.equal(statusLine.textContent, 'Bomb queued');

    // Two-tap Wipe Save confirmation.
    btn('Wipe Save').dispatch('click');
    assert.ok(!log.includes('resetSave'), 'first tap only arms confirmation');
    assert.ok(btn('Confirm? Tap again'), 'button prompts for second tap');
    btn('Confirm? Tap again').dispatch('click');
    assert.ok(log.includes('resetSave'), 'second tap wipes save');

    // Drag toggle near the bottom -> saves fractional position, suppresses click, opens sheet above toggle.
    toggle.dispatch('pointerdown', { pointerId: 1, clientX: 10, clientY: 200 });
    toggle.dispatch('pointermove', { pointerId: 1, clientX: 120, clientY: 760 });
    toggle.dispatch('pointerup', { pointerId: 1 });
    assert.equal(toggle.classList.contains('dev-free'), true);
    const savedPos = JSON.parse(env.store.get('testgame.dev.pos'));
    assert.ok(savedPos.x > 0 && savedPos.y > 0.7);
    assert.equal(sheet.style.top, 'auto', 'sheet flips above toggle when near bottom');
    // Click right after drag is swallowed (sheet stays open rather than toggling).
    toggle.dispatch('click');
    assert.equal(sheet.hidden, false);

    // Clean unmount removes DOM nodes, style tag and resize listener.
    unmount();
    assert.equal(env.host.children.length, 0);
    assert.equal(env.head.children.length, 0);
    assert.equal(env.window.listenerCount('resize'), 0);
  } finally {
    env.restore();
  }
});

test('DevPanel sets lang="en" on toggle and sheet so lang="tr" pages do not uppercase i to dotted İ', async () => {
  const { mountDevPanel } = await loadDevPanel();
  const env = makeDomEnv();
  try {
    const unmount = mountDevPanel({ state: () => ({ level: 1 }) }, env.host);
    const toggle = env.host.children[0];
    const sheet = env.host.children[1];
    assert.equal(toggle.getAttribute('lang'), 'en');
    assert.equal(sheet.getAttribute('lang'), 'en');
    unmount();
  } finally {
    env.restore();
  }
});

test('onGame+ skips the entire panel while web previews retain it', async () => {
  const { mountDevPanel } = await loadDevPanel();
  const env = makeDomEnv();
  try {
    const hooks = { state: () => ({ level: 1 }) };
    env.window.location.search = '?lang=en&ongameplus=1';
    const unmount = mountDevPanel(hooks, env.host);
    assert.equal(env.host.children.length, 0);
    assert.equal(env.head.children.length, 0);
    assert.equal(env.window.listenerCount('resize'), 0);
    unmount();

    env.window.location.search = '?ongameplus=0';
    const close = mountDevPanel(hooks, env.host);
    assert.equal(env.host.children[0].textContent, 'DEV');
    close();
  } finally {
    env.restore();
  }
});
