// Every bottom-menu icon moves part by part, by default. onGame's paid template:shell-bottom-nav serves the part
// player, the role clips and the driver for its BottomNav; skills/menu-icons/apply.mjs writes them into a game from a
// template_get result, and check.mjs fails a game whose bottom menu icons do not move part by part. This repo holds no
// copy of the three files. /make-game, phone-layout and the polish phase point every bottom menu at the skill.
// The player's own tests load it from a saved paid template_get result named by MENU_ICONS_TEMPLATE, and are skipped
// without one. The apply.mjs and check.mjs tests use a stand-in result with no player code in it.
// The served TypeScript is loaded with Node's own type stripping; Pixi is a small stand-in here.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as nodeModule from 'node:module';
import { REASONS, blocksOf } from '../skills/menu-icons/apply.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const scratch = mkdtempSync(join(tmpdir(), 'menu-icons-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

// ---------------------------------------------------------------------------------------------------------------
// Load the served TypeScript: strip the types, point the imports at the stripped copies and at a Pixi stand-in.

const PIXI_FAKE = `
export class ObservablePoint { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y = x) { this.x = x; this.y = y; } }
export class Container {
  constructor() { this.position = new ObservablePoint(); this.scale = new ObservablePoint(1, 1); this.pivot = new ObservablePoint();
    this.rotation = 0; this.alpha = 1; this.label = ''; this.children = []; this.parent = null; this.listeners = {}; }
  get x() { return this.position.x; } get y() { return this.position.y; }
  addChild(...cs) { for (const c of cs) { c.parent = this; this.children.push(c); } return cs[0]; }
  getChildByLabel(label) { return this.children.find((c) => c.label === label) ?? null; }
  on(type, fn) { (this.listeners[type] ??= []).push(fn); return this; }
  off(type, fn) { this.listeners[type] = (this.listeners[type] ?? []).filter((f) => f !== fn); return this; }
  emit(type) { for (const fn of [...(this.listeners[type] ?? [])]) fn(); }
}
`;
const strip = nodeModule.stripTypeScriptTypes;
assert.equal(typeof strip, 'function', `Node ${process.version} has no module.stripTypeScriptTypes (Node 22.13 or later)`);
// A saved template_get result for template:shell-bottom-nav, read with a paid session, e.g.
//   echo '{"key":"template:shell-bottom-nav"}' | ongame-cli tool-call template_get - > bottom-nav.json
const SAVED = process.env.MENU_ICONS_TEMPLATE;
const servedFiles = SAVED ? blocksOf(readFileSync(SAVED, 'utf8')) : null;
if (SAVED) assert.ok(servedFiles.blocks, `MENU_ICONS_TEMPLATE ${SAVED}: ${servedFiles.reason}: ${servedFiles.detail}`);
const SKIP = SAVED ? false
  : 'the player is served only by the paid template: set MENU_ICONS_TEMPLATE to a saved template_get result';
/** A test of the served player, run only when MENU_ICONS_TEMPLATE names one. */
const motion = (name, fn) => test(name, { skip: SKIP }, fn);
let M, R, D, PIXI;
if (SAVED) {
  const lib = join(scratch, 'lib');
  mkdirSync(lib);
  writeFileSync(join(lib, 'pixi.mjs'), PIXI_FAKE);
  for (const name of ['partMotion', 'partRoles', 'tabIconMotion']) {
    const js = strip(servedFiles.blocks.get(`${name}.ts`).toString('utf8'))
      .replace(/from '\.\/(\w+)\.js'/g, "from './$1.mjs'").replace(/from 'pixi\.js'/g, "from './pixi.mjs'");
    writeFileSync(join(lib, `${name}.mjs`), js);
  }
  const load = (name) => import(pathToFileURL(join(lib, `${name}.mjs`)).href);
  M = await load('partMotion');
  R = await load('partRoles');
  D = await load('tabIconMotion');
  PIXI = await load('pixi');
}

const FRAME = 1 / 60;
const full = (p) => ({ ...M.PART_REST, ...p });
const ROLE_RIG = (role, body = 'none') => R.rigFromRoles(`only-${role}-${body}`, { body, parts: { a: role, b: role, c: role } });
const RIGS = !SAVED ? [] : [
  ...R.PART_ROLES.map((role) => ROLE_RIG(role)),
  ...['hop', 'wobble', 'spin'].map((body) => ROLE_RIG('pop', body)),
  R.rigFromRoles('stall', { body: 'wobble', parts: { awning: 'flap', wheel: 'spin', red: 'pop', yellow: 'pop', blue: 'pop', pink: 'pop' } }),
  R.rigFromRoles('house', { body: 'hop', parts: { roof: 'hop', door: 'swing', light: 'glow', bushL: 'pop', bushR: 'pop' } }),
  R.rigFromRoles('coin', { body: 'spin', parts: { gear: 'spin', sparkle: 'glow' } }),
];

// ---------------------------------------------------------------------------------------------------------------
// The role clips

motion('every role and body clip starts and ends at rest, every idle loop closes, and no clip is too long', () => {
  for (const rig of RIGS) {
    assert.ok(rig.selectSeconds <= M.MAX_PART_CLIP_SECONDS && rig.tapSeconds <= M.MAX_PART_CLIP_SECONDS, rig.name);
    assert.ok(rig.idleSeconds >= 2, rig.name);
    for (const [part, track] of Object.entries(rig.parts)) {
      for (const clip of ['tap', 'select']) {
        const f = track[clip];
        if (!f) continue;
        assert.ok(M.poseStep(full(f(1e-6)), M.PART_REST) < 0.01, `${rig.name}.${part}.${clip} starts at rest`);
        assert.ok(M.poseStep(full(f(1 - 1e-6)), M.PART_REST) < 0.01, `${rig.name}.${part}.${clip} ends at rest`);
      }
      if (track.idle) assert.ok(M.poseStep(full(track.idle(1e-6)), full(track.idle(1 - 1e-6))) < 0.01, `${rig.name}.${part} idle loop`);
    }
  }
});

motion('every role moves its part in a pick, and in idle when it has an idle loop; only a swing and the body have none', () => {
  for (const role of R.PART_ROLES) assert.equal(!!ROLE_RIG(role).parts.a.idle, role !== 'swing', `${role} idle loop`);
  for (const rig of RIGS) {
    for (const [part, track] of Object.entries(rig.parts)) {
      if (!track.select) { assert.equal(part, R.BODY_PART, `${rig.name}.${part} has a pick`); continue; }
      let pick = 0, idle = 0;
      for (let i = 1; i < 200; i++) {
        pick = Math.max(pick, M.poseStep(full(track.select(i / 200)), M.PART_REST));
        if (track.idle) idle = Math.max(idle, M.poseStep(full(track.idle(i / 200)), full(track.idle(0))));
      }
      assert.ok(pick > 0.05, `${rig.name}.${part} pick moves (${pick})`);
      if (track.idle) assert.ok(idle > 0.02, `${rig.name}.${part} idle moves (${idle})`);
    }
  }
});

motion('a pick plays the listed parts one after another, inside the sequence', () => {
  const rig = RIGS.find((r) => r.name === 'stall');
  const peaks = ['red', 'yellow', 'blue', 'pink'].map((part) => {
    let best = 0, at = 0;
    for (let i = 1; i < 400; i++) { const d = M.poseStep(full(rig.parts[part].select(i / 400)), M.PART_REST); if (d > best) { best = d; at = i; } }
    return at;
  });
  for (let i = 1; i < peaks.length; i++) assert.ok(peaks[i] > peaks[i - 1], `peaks in list order: ${peaks}`);
  // the spin turns once round and comes back to its start angle
  let most = 0;
  for (let i = 1; i < 400; i++) most = Math.max(most, rig.parts.wheel.select(i / 400).rotation);
  assert.ok(most > 6 && most < 2 * Math.PI + 0.2, `one full turn (${most})`);
});

motion('every part moves softly from frame to frame at 60 fps through idle, presses, picks and cut-off picks', () => {
  for (const rig of RIGS) {
    const player = new M.PartPlayer(rig);
    player.setSelected(true);
    const names = Object.keys(rig.parts);
    let last = names.map((p) => player.pose(p));
    let worst = 0;
    for (let f = 0; f < 600; f++) {
      if (f === 30) player.tap();
      if (f === 34) player.select();
      if (f === 50) player.select(); // picked again mid-sequence
      if (f === 60) player.cancelSelect();
      if (f === 90) { player.select(); player.tap(); }
      if (f === 95) player.tap(); // pressed again mid-press
      player.update(FRAME);
      const now = names.map((p) => player.pose(p));
      now.forEach((p, i) => { worst = Math.max(worst, M.poseStep(last[i], p)); });
      last = now;
    }
    assert.ok(worst < 0.4, `${rig.name}: largest step between frames ${worst}`);
  }
});

motion('a role clip reuses one pose, so the frame loop makes no new object', () => {
  const rig = RIGS.find((r) => r.name === 'house');
  for (const [part, track] of Object.entries(rig.parts)) {
    for (const clip of ['idle', 'tap', 'select']) {
      if (!track[clip]) continue;
      assert.equal(track[clip](0.3), track[clip](0.6), `${part}.${clip} returns the same object`);
    }
  }
});

motion('a rig needs two named parts, known roles and known body motions', () => {
  assert.throws(() => R.rigFromRoles('one', { parts: { roof: 'hop' } }), /at least two parts/);
  assert.throws(() => R.rigFromRoles('empty', { parts: { roof: {}, door: {} } }), /at least two parts/, 'a track with no clip never moves');
  assert.throws(() => R.rigFromRoles('half', { parts: { roof: {}, door: 'swing' } }), /at least two parts/);
  assert.throws(() => R.rigFromRoles('body', { parts: { body: 'hop', door: 'swing' } }), /whole icon/);
  assert.throws(() => R.rigFromRoles('odd', { parts: { a: 'bounce', b: 'pop' } }), /unknown role 'bounce'/);
  assert.throws(() => R.rigFromRoles('odd', { body: 'turn', parts: { a: 'pop', b: 'pop' } }), /unknown body motion/);
  assert.throws(() => R.rigFromRoles('centre', { parts: { 'body-centre': 'spin', a: 'pop' } }), /whole icon/);
  const own = { select: (t) => ({ y: -2 * Math.sin(Math.PI * t) }) };
  assert.equal(R.rigFromRoles('mixed', { parts: { a: own, b: 'pop' } }).parts.a, own, "a game's own track is kept");
  assert.ok('body' in R.rigFromRoles('default', { parts: { a: 'pop', b: 'pop' } }).parts, 'the body hops by default');
  assert.ok(!('body' in R.rigFromRoles('still', { body: 'none', parts: { a: 'pop', b: 'pop' } }).parts));
});

motion('a cut-off spin finishes its turn forward and the player keeps every part still under reduced motion', () => {
  const rig = M.definePartRig({ name: 'test', idleSeconds: 3, tapSeconds: 0.3, selectSeconds: 0.6, idleWhenInactive: 0,
    parts: { p: { select: (t) => ({ rotation: 2 * Math.PI * t, y: -2 * Math.sin(Math.PI * t) }) } } });
  const player = new M.PartPlayer(rig);
  player.select();
  for (let f = 0; f < 12; f++) player.update(FRAME);
  const before = { ...player.pose('p') };
  player.cancelSelect();
  assert.ok(M.poseStep(before, player.pose('p')) < 1e-9, 'the ease starts at the drawn pose');
  let frames = 0, back = 0, last = before.rotation;
  while (player.settling && frames < 90) {
    player.update(FRAME); frames++;
    const r = player.pose('p').rotation;
    const d = r - last - 2 * Math.PI * Math.round((r - last) / (2 * Math.PI));
    back = Math.max(back, -d); last = r;
  }
  assert.ok(frames > M.PART_SETTLE_SECONDS / FRAME && frames < 60, `settled in ${frames} frames`);
  assert.equal(back, 0, 'never turns back');
  assert.ok(M.poseStep(player.pose('p'), M.PART_REST) < 1e-9);

  for (const r of RIGS) {
    const calm = new M.PartPlayer(r, 0.4);
    calm.setSelected(true);
    calm.setReducedMotion(true);
    calm.tap(); calm.select();
    for (let f = 0; f < 120; f++) {
      calm.update(FRAME);
      for (const p of Object.keys(r.parts)) assert.deepEqual(calm.pose(p), M.PART_REST);
    }
  }
});

motion('a press cut off at its peak eases back to rest; only a cut-off pick finishes a turn', () => {
  const rig = R.rigFromRoles('wheel', { body: 'none', parts: { wheel: 'spin', rose: 'pop' } });
  const player = new M.PartPlayer(rig);
  player.tap();
  for (let f = 0; f < 9; f++) player.update(FRAME); // the kick is at its peak, about 0.6 rad
  player.tap(); // pressed again
  let most = 0, frames = 0;
  while ((player.tapping || player.settling) && frames < 120) {
    player.update(FRAME); frames++;
    most = Math.max(most, Math.abs(player.pose('wheel').rotation));
  }
  assert.ok(most < 1, `a double press never spins the wheel round (most ${most.toFixed(2)} rad)`);
  assert.ok(frames <= 0.5 * 60, `it rests within 0.5 s (${frames} frames)`);
});

motion('a stock spin cut off past its full turn settles on that turn; cut off mid-turn it still finishes forward', () => {
  // The review's rig and sequence: Settings is picked, Home is picked a moment later, the gear is cut off.
  const stock = R.rigFromRoles('coin', { body: 'wobble', parts: { gear: 'spin', sparkle: 'glow' } });
  const rig = M.definePartRig({ ...stock, idleWhenInactive: 0 }); // no idle, so only the pick and its ease move the gear
  const turn = 2 * Math.PI;
  const cutAt = (frames) => {
    const player = new M.PartPlayer(rig);
    player.select();
    for (let f = 0; f < frames; f++) player.update(FRAME);
    const from = player.pose('gear').rotation;
    player.cancelSelect();
    let last = from, travel = 0, back = 0, n = 0, rests = 0;
    while (player.settling && n < 120) {
      player.update(FRAME); n++;
      const r = player.pose('gear').rotation;
      const d = r - last - turn * Math.round((r - last) / turn); // the same angle at 2 pi and at 0
      travel += Math.abs(d); back = Math.max(back, -d); last = r;
      if (!rests && M.poseStep(player.pose('gear'), M.PART_REST) < 1e-9) rests = n; // the sparkle may still be fading
    }
    return { from, travel, back, n: rests, end: player.pose('gear') };
  };
  let past = 0, mid = 0;
  for (let frames = 1; frames < rig.selectSeconds / FRAME; frames++) {
    const c = cutAt(frames);
    assert.ok(M.poseStep(c.end, M.PART_REST) < 1e-9, `cut at frame ${frames}: the gear rests`);
    if (c.from > turn) { // the overshoot after the full turn
      past++;
      assert.ok(c.travel < c.from - turn + 1e-9, `cut at frame ${frames} (${c.from.toFixed(3)} rad): turns ${c.travel.toFixed(3)} rad more`);
      assert.ok(c.n <= Math.ceil(M.PART_SETTLE_SECONDS / FRAME) + 1, `cut at frame ${frames}: rests in ${c.n} frames`);
    } else if (c.from > 1 && c.from < turn - 1) { // mid-turn
      mid++;
      assert.equal(c.back, 0, `cut at frame ${frames} (${c.from.toFixed(3)} rad): never turns back`);
      assert.ok(Math.abs(c.from + c.travel - turn) < 1e-6, `cut at frame ${frames}: finishes the turn forward`);
    }
  }
  assert.ok(past >= 3 && mid >= 10, `the sweep reached the overshoot (${past} frames) and mid-turn (${mid} frames)`);
  const review = cutAt(Math.round(0.6 / FRAME)); // the review's case: 6.44 rad at the cut, then 6.12 rad more
  assert.ok(review.from > turn && review.travel < 0.2, `cut at 0.60 s: ${review.from.toFixed(3)} rad, then ${review.travel.toFixed(3)} rad more`);
});

// A pick, another tab, then the same tab again while the gear still finishes the turn its cut-off pick left: with more
// than 1 rad of it to go, that turn is the new pick's turn. A second whole turn on top stepped the spin 0.444 rad in one
// frame (select at frame 0, cancel at 15, select at 22; ongame board item i_booxfciu). Swept: every cancel in the first
// 46 frames of a pick and every switch back in the 70 frames after it, and a pick restarted mid-sequence, on every stock
// rig with a spin. Each run ends with a fresh pick, which must turn the spin once round again. Presses during a pick are
// swept in the tests below (ongame board item i_ujl6j63j).
motion('switching back to a tab at any moment moves no part more than 0.4 in one frame; its spin still turns and rests', () => {
  const turn = 2 * Math.PI;
  const turns = (rig, p) => { let most = 0; for (let i = 1; i < 200; i++) most = Math.max(most, Math.abs(rig.parts[p].select?.(i / 200)?.rotation ?? 0)); return most > 6; };
  const card = R.rigFromRoles('icon', { body: 'hop', parts: { a: 'flap', b: 'spin', c: 'pop', d: 'glow', e: 'swing' } });
  const rigs = [card, ...RIGS.filter((r) => Object.keys(r.parts).some((p) => turns(r, p)))];
  const play = (rig, events, frames, each) => {
    const player = new M.PartPlayer(rig);
    player.setSelected(true);
    for (let f = 0; f < frames; f++) {
      for (const e of events[f] ?? []) { if (e === 'select') player.select(); else player.cancelSelect(); }
      player.update(FRAME);
      each(player, f);
    }
    return player;
  };
  const worstStep = (rig, events, frames) => {
    const names = Object.keys(rig.parts);
    let last = names.map((p) => M.PART_REST), worst = 0;
    play(rig, events, frames, (player) => {
      const now = names.map((p) => player.pose(p));
      now.forEach((p, i) => { worst = Math.max(worst, M.poseStep(last[i], p)); });
      last = now;
    });
    return worst;
  };
  const found = worstStep(card, { 0: ['select'], 15: ['cancel'], 22: ['select'] }, 120);
  assert.ok(found < 0.4, `the case found: largest step ${found}`);
  const runs = [];
  for (let cut = 1; cut < 46; cut++) for (let back = cut + 1; back < cut + 70; back++) runs.push({ 0: ['select'], [cut]: ['cancel'], [back]: ['select'] });
  for (let again = 1; again < 46; again++) runs.push({ 0: ['select'], [again]: ['select'] });
  let worst = 0, least = Infinity, backMost = 0;
  for (const rig of rigs) {
    const still = M.definePartRig({ ...rig, idleWhenInactive: 0, // no idle: only the picks and their eases turn the spins
      parts: Object.fromEntries(Object.entries(rig.parts).map(([p, track]) => [p, { ...track, idle: undefined }])) });
    for (const events of runs) {
      const lastEvent = Math.max(...Object.keys(events).map(Number));
      worst = Math.max(worst, worstStep(rig, events, lastEvent + 120));
      for (const part of Object.keys(rig.parts).filter((p) => turns(rig, p))) {
        let r = 0, drawn = 0, travel = 0, back = 0;
        const player = play(still, events, lastEvent + 120, (player, f) => {
          const now = player.pose(part).rotation;
          const d = now - r - turn * Math.round((now - r) / turn); // the same angle at 2 pi and at 0
          if (f === lastEvent) drawn = r;
          if (f >= lastEvent) { travel += d; back += Math.max(0, -d); }
          r = now;
        });
        const label = `${rig.name}.${part} ${JSON.stringify(events)}`;
        assert.ok(Math.abs(r - turn * Math.round(r / turn)) < 1e-9, `${label}: rests on a whole turn (${r})`);
        player.select(); // a fresh pick once everything rests: nothing from the switch back may leave its turn out
        let fresh = 0;
        for (let f = 0; f < 50; f++) {
          player.update(FRAME);
          const now = player.pose(part).rotation;
          fresh += now - r - turn * Math.round((now - r) / turn);
          r = now;
        }
        assert.ok(fresh > 6, `${label}: a later pick turns it once round (${fresh})`);
        least = Math.min(least, travel);
        // a part leaning less than 0.5 rad from a whole turn settles back on it, by design; past that it goes on
        const lean = drawn - turn * Math.floor(drawn / turn);
        if (lean > 0.5 && lean < turn - 0.5) backMost = Math.max(backMost, back);
      }
    }
  }
  assert.ok(worst < 0.4, `largest step between frames ${worst}`);
  assert.ok(least > 1, `the switch back still turns the spin, by more than the 1 rad it may finish instead (${least})`);
  assert.ok(backMost < 0.16 + 1e-6, `turns back no further than a pick's own 0.16 rad overshoot (${backMost})`);
  // a press cut off by a second press at its 0.6 rad kick eases back to rest: only a cut-off pick's turn is finished
  // forward, so a pick right after a double press still turns the spin once round
  for (const rig of rigs) {
    const part = Object.keys(rig.parts).find((p) => turns(rig, p));
    const player = new M.PartPlayer(rig);
    let most = 0;
    for (let f = 0; f < 60; f++) {
      if (f === 0 || f === 9) player.tap();
      if (f === 12) player.select();
      player.update(FRAME);
      if (f >= 12) most = Math.max(most, player.pose(part).rotation);
    }
    assert.ok(most > 6, `${rig.name}.${part}: a pick after a double press turns it once round (${most})`);
  }
});

// The idle, a press, a pick and the eases each add to a part's pose, and the sum could step past 0.4 rad in one frame:
// a press during the stall's pick stepped 0.458 (tap at frame 22), a game's own spin that turns fast from its start
// 0.447 (select 0, cancel 26, select 27). The player now limits each channel's step once the pose is added up, and
// carries what is left, signed, into later frames (ongame board item i_ujl6j63j; the same cases as onGame's
// core/test/menu-icons-template.test.ts).
/** Plays a rig at 60 fps through `events` (frame -> 'tap', 'select' or 'cancel') and returns the largest step of any part. */
function largestStep(rig, events, frames) {
  const player = new M.PartPlayer(rig);
  player.setSelected(true);
  const names = Object.keys(rig.parts);
  let last = names.map((p) => full(player.pose(p))), worst = 0;
  for (let f = 0; f < frames; f++) {
    for (const e of events[f] ?? []) { if (e === 'tap') player.tap(); else if (e === 'select') player.select(); else player.cancelSelect(); }
    player.update(FRAME);
    const now = names.map((p) => full(player.pose(p)));
    now.forEach((p, i) => { worst = Math.max(worst, M.poseStep(last[i], p)); });
    last = now;
  }
  return worst;
}

motion('a press at every frame of a stock pick moves no part more than 0.4 in one frame', () => {
  const rigs = [
    R.rigFromRoles('stall', { body: 'wobble', parts: { awning: 'flap', wheel: 'spin', rose: 'pop' } }),
    R.rigFromRoles('coin', { body: 'spin', parts: { gear: 'spin', sparkle: 'glow' } }),
    ...['hop', 'wobble', 'spin'].map((body) => R.rigFromRoles(`all-${body}`, { body, parts: { a: 'flap', b: 'spin', c: 'pop', d: 'glow', e: 'swing' } })),
    ...RIGS,
  ];
  for (const rig of rigs) {
    const alone = largestStep(rig, { 0: ['select'] }, 180);
    assert.ok(alone < 0.4, `${rig.name}: the pick alone steps ${alone}`);
    for (let press = 0; press < Math.ceil(rig.selectSeconds / FRAME); press++) {
      const events = press === 0 ? { 0: ['select', 'tap'] } : { 0: ['select'], [press]: ['tap'] };
      const worst = largestStep(rig, events, 180);
      assert.ok(worst < 0.4, `${rig.name}: a press at frame ${press} of the pick steps ${worst}`);
    }
  }
});

motion("a game's own spin that turns fast from its start, picked again near the end of its ease, moves no part more than 0.4 in one frame", () => {
  const rig = R.rigFromRoles('fast', { body: 'none', parts: {
    sparkle: 'glow',
    gear: { select: R.poseClip((p, t) => { p.rotation = 2 * Math.PI * (1 - (1 - t) ** 2); }) },
  } });
  const alone = largestStep(rig, { 0: ['select'] }, 180);
  assert.ok(alone < 0.4, `the pick alone steps ${alone}`);
  const again = largestStep(rig, { 0: ['select'], 26: ['cancel'], 27: ['select'] }, 180);
  assert.ok(again < 0.4, `select 0, cancel 26, select 27 steps ${again}`);
});

motion('motion held back drains after its clip, in both directions, with every turn kept; reading a pose moves nothing', () => {
  const turn = 2 * Math.PI;
  for (const direction of [1, -1]) {
    // four turns in 0.8 s, with a move, a swell and a fade on top: far more than one frame may draw
    const rig = M.definePartRig({ name: 'four turns', idleSeconds: 3, idleWhenInactive: 0, tapSeconds: 0.2, selectSeconds: 0.8,
      parts: { gear: { select: R.poseClip((p, t) => {
        p.rotation = direction * 4 * turn * t;
        p.x = 12 * Math.sin(Math.PI * t); p.y = -12 * Math.sin(Math.PI * t);
        p.scaleX = p.scaleY = 1 + 2 * Math.sin(Math.PI * t);
        p.alpha = Math.sin(Math.PI * t);
      }) } } });
    const player = new M.PartPlayer(rig);
    player.select();
    let previous = full(player.pose('gear')), travel = 0, sawTail = false;
    for (let f = 0; f < 180; f++) {
      const label = `direction ${direction}, frame ${f}`;
      player.setReducedMotion(false); // a repeated preference update must not drop the motion held back
      player.update(FRAME);
      const now = full(player.pose('gear'));
      assert.deepEqual(player.pose('gear'), now, `${label}: a second read draws the same pose`);
      assert.deepEqual(player.pose('gear', full({})), now, `${label}: a read into a given pose draws the same pose`);
      player.update(0);
      assert.deepEqual(player.pose('gear'), now, `${label}: an update of 0 s moves nothing`);
      const stepped = M.poseStep(previous, now);
      assert.ok(stepped < 0.4, `${label}: steps ${stepped}`);
      const change = now.rotation - previous.rotation;
      const delta = change - turn * Math.round(change / turn); // the same angle at 2 pi and at 0
      assert.ok(direction * delta >= -1e-9, `${label}: never turns back (${delta})`);
      travel += delta;
      if (!player.selecting && player.settling) sawTail = true;
      previous = now;
    }
    assert.ok(sawTail, `direction ${direction}: motion is still held back after the clip ends`);
    assert.ok(Math.abs(travel - direction * 4 * turn) < 5e-10,
      `direction ${direction}: a backlog over half a turn keeps its direction and all four turns (${travel})`);
    assert.equal(player.settling, false, `direction ${direction}: it drains`);
    assert.ok(M.poseStep(previous, M.PART_REST) < 1e-9, `direction ${direction}: it rests`);
    // Calm mid-pick drops the motion held back too, so turning it off again starts from rest
    player.select();
    for (let f = 0; f < 20; f++) player.update(FRAME);
    player.setReducedMotion(true);
    assert.deepEqual(player.pose('gear'), M.PART_REST, `direction ${direction}: Calm rests at once`);
    assert.equal(player.settling, false, `direction ${direction}: Calm leaves nothing held back`);
    player.setReducedMotion(false);
    player.update(FRAME);
    assert.deepEqual(player.pose('gear'), M.PART_REST, `direction ${direction}: Calm off starts from rest`);
  }
});

motion('the whole icon spins about its centre, and hops or wobbles from its base', () => {
  const spin = R.rigFromRoles('coin', { body: 'spin', parts: { gear: 'spin', sparkle: 'glow' } });
  assert.ok(spin.parts[R.BODY_CENTRE_PART]?.select, 'a spin body plays on body-centre');
  assert.ok(!spin.parts[R.BODY_PART].select && spin.parts[R.BODY_PART].tap, 'and only presses from the base');
  let most = 0;
  for (let i = 1; i < 400; i++) most = Math.max(most, spin.parts[R.BODY_CENTRE_PART].select(i / 400).rotation);
  assert.ok(most > 6 && most < 2 * Math.PI + 1e-9, `one full turn (${most})`);
  for (const body of ['hop', 'wobble']) {
    const rig = R.rigFromRoles(body, { body, parts: { a: 'pop', b: 'pop' } });
    assert.ok(rig.parts[R.BODY_PART].select && !(R.BODY_CENTRE_PART in rig.parts), body);
  }
});

motion('an unselected icon idles at 35 % of the selected one, as drawn', () => {
  const rig = R.rigFromRoles('flowers', { body: 'none', parts: { a: 'pop', b: 'pop' } });
  const drawn = (selected) => {
    const player = new M.PartPlayer(rig);
    player.setSelected(selected);
    for (let f = 0; f < 60; f++) player.update(FRAME); // the strength settles
    let most = 0;
    for (let f = 0; f < 4 * 60; f++) { player.update(FRAME); most = Math.max(most, Math.abs(player.pose('a').rotation)); }
    return most;
  };
  const ratio = drawn(false) / drawn(true);
  assert.ok(Math.abs(ratio - R.IDLE_WHEN_INACTIVE) < 0.02, `ratio ${ratio}`);
});

motion('Calm turned on mid-pick drops the pick, so turning it off again starts from rest', () => {
  const rig = R.rigFromRoles('stall', { body: 'wobble', parts: { awning: 'flap', wheel: 'spin' } });
  const player = new M.PartPlayer(rig);
  player.setSelected(true);
  player.select(); player.tap();
  for (let f = 0; f < 10; f++) player.update(FRAME);
  player.setReducedMotion(true);
  player.setReducedMotion(false);
  assert.equal(player.selecting || player.tapping || player.settling, false);
  player.update(FRAME);
  for (const p of Object.keys(rig.parts)) assert.ok(M.poseStep(player.pose(p), M.PART_REST) < 0.4, p);
});

// ---------------------------------------------------------------------------------------------------------------
// The driver, on a stand-in for the template's BottomNav

/** The template BottomNav as the driver reads it: `active`, `model.ids`, a `tab-<id>` node holding the icon view. */
function fakeNav(defs, active) {
  const nav = new PIXI.Container();
  nav.active = active;
  nav.model = { ids: defs.map((d) => d.id) };
  for (const d of defs) {
    const node = new PIXI.Container();
    node.label = `tab-${d.id}`;
    node.addChild(d.icon());
    nav.addChild(node);
  }
  return nav;
}
/** An icon drawn in code: an art container scaled to the 36 box, with part nodes at their joints. */
function makeIcon(names, restAlpha = {}) {
  const art = new PIXI.Container();
  art.scale.set(36 / 120);
  const parts = {};
  names.forEach((name, i) => {
    const n = new PIXI.Container(); n.position.set(20 * i, 10); n.alpha = restAlpha[name] ?? 1; art.addChild(n); parts[name] = n;
  });
  return D.partedIcon(art, parts);
}
const SHOP = ['awning', 'wheel', 'rose'];
const HOME = ['roof', 'door', 'light'];
const shopRig = R?.rigFromRoles('stall', { body: 'wobble', parts: { awning: 'flap', wheel: 'spin', rose: 'pop' } });
const homeRig = R?.rigFromRoles('house', { parts: { roof: 'hop', door: 'swing', light: 'glow' } });
function setup() {
  const shop = makeIcon(SHOP), home = makeIcon(HOME, { light: 0 });
  const nav = fakeNav([{ id: 'shop', icon: () => shop.view }, { id: 'home', icon: () => home.view }], 'home');
  const motion = new D.TabIconMotion(nav, { shop: { icon: shop, rig: shopRig }, home: { icon: home, rig: homeRig } });
  return { nav, motion, shop, home };
}
const moved = (probe) => Math.max(...Object.values(probe.parts).map((p) => M.poseStep(full({ ...p, alpha: 0 }), M.PART_REST)));

motion('partedIcon keeps each part\'s rest pose and its scale to the 36 box, and adds the whole icon as body', () => {
  const icon = makeIcon(SHOP);
  assert.deepEqual(icon.parts.map((p) => p.name), ['body', 'body-centre', ...SHOP]);
  const wheel = icon.parts.find((p) => p.name === 'wheel');
  assert.equal(wheel.restX, 20);
  assert.ok(Math.abs(wheel.unitX - 0.3) < 1e-9 && Math.abs(wheel.unitY - 0.3) < 1e-9, `unit ${wheel.unitX}, ${wheel.unitY}`);
  assert.equal(icon.parts[0].node.parent, icon.view);
  assert.equal(icon.parts[1].node.parent, icon.parts[0].node);
  const art = new PIXI.Container();
  assert.throws(() => D.partedIcon(art, { stray: new PIXI.Container() }), /not inside the icon's art/);
  assert.throws(() => D.partedIcon(art, { body: new PIXI.Container() }), /whole icon/);
  const turned = new PIXI.Container(), held = new PIXI.Container();
  turned.rotation = 0.3; turned.addChild(held);
  const art2 = new PIXI.Container(); art2.addChild(turned);
  assert.throws(() => D.partedIcon(art2, { held }), /rotated container/);
});

motion('the driver idles the parts, fuller on the selected tab, and plays a press and a pick', () => {
  const { nav, motion } = setup();
  for (let f = 0; f < 60; f++) motion.update(FRAME);
  const home = motion.probe('home'), shop = motion.probe('shop');
  assert.ok(home.idle > shop.idle && Math.abs(shop.idle - R.IDLE_WHEN_INACTIVE) < 1e-9, `idle ${home.idle} vs ${shop.idle}`);
  assert.ok(moved(home) > 0.001, 'the selected icon idles part by part');

  nav.getChildByLabel('tab-shop').emit('pointerdown');
  assert.equal(motion.probe('shop').tapping, true, 'a press starts when the finger lands');
  for (let f = 0; f < 6; f++) motion.update(FRAME);
  assert.ok(moved(motion.probe('shop')) > 0.02, 'a press moves the parts');

  nav.active = 'shop'; // the game's routing accepted the tab and called setActive
  motion.update(FRAME);
  assert.equal(motion.probe('shop').selecting, true, 'the pick plays on the new tab');
  for (let f = 0; f < 12; f++) motion.update(FRAME);
  const body = motion.probe('shop').parts.body;
  assert.ok(Math.abs(body.rotation) > 0.01, `the whole icon wobbles (${body.rotation})`);
  for (let f = 0; f < 30; f++) motion.update(FRAME);
  assert.equal(motion.probe('shop').idle, 1, 'the newly selected tab idles at full strength');
  assert.ok(Math.abs(motion.probe('home').idle - R.IDLE_WHEN_INACTIVE) < 1e-9, 'the tab it left drops to 35 %');
  nav.active = 'home';
  motion.update(FRAME);
  assert.equal(motion.probe('shop').selecting, false, 'leaving a tab ends its pick');
  assert.equal(motion.probe('shop').settling, true, 'and eases it back from where it is drawn');
  for (let f = 0; f < 120; f++) motion.update(FRAME);
  assert.equal(motion.probe('shop').settling, false);
});

// The driver presses a tab on every pointerdown, the selected tab too, so a second press lands on its own pick
// (ongame board item i_ujl6j63j: the stall's pick with a press at frame 22 stepped 0.458).
motion('a second press on the selected tab, through the driver, moves no part more than 0.4 in one frame', () => {
  const { nav, motion } = setup();
  nav.getChildByLabel('tab-shop').emit('pointerdown');
  nav.active = 'shop'; // the game's routing accepted the tab and called setActive
  let previous = motion.probe('shop').parts;
  for (let f = 0; f < 120; f++) {
    if (f === 22) nav.getChildByLabel('tab-shop').emit('pointerdown');
    motion.update(FRAME);
    const now = motion.probe('shop').parts;
    for (const part of Object.keys(now)) {
      const stepped = M.poseStep(previous[part], now[part]);
      assert.ok(stepped < 0.4, `frame ${f}: ${part} steps ${stepped}`);
    }
    previous = now;
  }
  assert.equal(motion.probe('shop').settling, false, 'it rests');
  motion.destroy();
});

// The phone check (test/browser/menu-icons-phone.mjs) times a pick with pick-clock.mjs. A game passes its engine's frame
// time to icons.update, and on a stalled host those frames were 0.25, 0.2667 and 0.2667 s (ongame board item i_booxfciu):
// timed by the page's frames, each capped at 100 ms, the 0.76 s pick read as 0.2 s and failed. Timed by the seconds the
// game passed, with the update that ended it, the pick is placed between 0.5167 and 0.7833 s.
motion('the phone check times a pick in the seconds the game passes to icons.update, even when frames stall', async () => {
  const { clockPicks, pickFits } = await import(pathToFileURL(join(root, 'test/browser/pick-clock.mjs')).href);
  for (const steps of [[0.25, 0.2667, 0.2667], Array.from({ length: 50 }, () => FRAME)]) {
    const { nav, motion } = setup();
    for (let f = 0; f < 10; f++) motion.update(FRAME);
    const stopClock = clockPicks(motion, nav.model.ids);
    nav.active = 'shop';
    for (const s of steps) motion.update(s);
    assert.equal(motion.probe('shop').selecting, false, 'the pick is over');
    const { shop, home } = stopClock();
    const label = `${steps.length} frames: ${JSON.stringify(shop)}`;
    assert.ok(shop.from < shopRig.selectSeconds && shopRig.selectSeconds <= shop.to + 1e-9, `${label} holds the ${shopRig.selectSeconds} s pick`);
    assert.ok(shop.to - shop.from <= steps.at(-1) + 1e-9, `${label}: the range is the one update that ended the pick`);
    assert.equal(shop.ended, 1, `${label}: the update that ended the pick is seen`);
    assert.equal(pickFits(shop), true, `${label}: the phone check passes`);
    assert.deepEqual(home, { from: 0, to: 0, updates: 0, ended: 0 }, 'the tab it left played no pick');
    assert.equal(Object.hasOwn(motion, 'update'), false, 'stopping puts icons.update back');
  }
  // a game clock capped at 0.1 s a frame, read for 4 frames: the pick still plays, so the check cannot pass
  const { nav, motion } = setup();
  const stopClock = clockPicks(motion, nav.model.ids);
  nav.active = 'shop';
  for (let f = 0; f < 4; f++) motion.update(0.1);
  const { shop } = stopClock();
  assert.equal(motion.probe('shop').selecting, true, 'the pick is still playing');
  assert.equal(shop.ended, 0);
  assert.equal(pickFits(shop), false, `${JSON.stringify(shop)}: an unfinished pick fails the phone check`);
});

motion('the driver keeps every part at rest under Calm, and stops listening when destroyed', () => {
  const { nav, motion } = setup();
  motion.setReducedMotion(true);
  nav.getChildByLabel('tab-home').emit('pointerdown');
  nav.active = 'shop';
  for (let f = 0; f < 120; f++) {
    motion.update(FRAME);
    for (const id of ['shop', 'home']) {
      for (const [name, p] of Object.entries(motion.probe(id).parts)) {
        assert.ok(M.poseStep(full({ ...p, alpha: 0 }), M.PART_REST) < 1e-9, `${id}.${name} rests`);
      }
    }
  }
  motion.setReducedMotion(false);
  motion.destroy();
  assert.equal(nav.getChildByLabel('tab-home').listeners.pointerdown.length, 0, 'its pointerdown listener is gone');
});

motion('the driver moves each node by the pose over its unit, and lights a glow from alpha 0', () => {
  const own = { idle: (t) => ({ x: 2 * Math.sin(2 * Math.PI * t), y: -3 * Math.sin(2 * Math.PI * t) }) };
  const rig = M.definePartRig({ name: 'own', idleSeconds: 3, tapSeconds: 0.3, selectSeconds: 0.6, idleWhenInactive: 0.35,
    parts: { a: own, b: own } });
  // stretched art: a box unit is 0.3 of the art's x pixels and 0.6 of its y pixels
  const art = new PIXI.Container(), pa = new PIXI.Container(), pb = new PIXI.Container();
  art.scale.set(0.3, 0.6); pa.position.set(0, 10); pb.position.set(20, 10); art.addChild(pa, pb);
  const remade = D.partedIcon(art, { a: pa, b: pb }), two = makeIcon(['a', 'b']);
  const nav = fakeNav([{ id: 'one', icon: () => remade.view }, { id: 'two', icon: () => two.view }], 'one');
  const motion = new D.TabIconMotion(nav, { one: { icon: remade, rig }, two: { icon: two, rig } });
  const twin = new M.PartPlayer(rig, 0); // the first tab's phase
  twin.setSelected(true);
  for (let f = 0; f < 20; f++) { motion.update(FRAME); twin.update(FRAME); }
  const a = remade.parts.find((p) => p.name === 'a'), want = twin.pose('a');
  assert.ok(Math.abs(want.y) > 0.5, 'the part is away from rest');
  assert.ok(Math.abs(a.node.position.x - (a.restX + want.x / 0.3)) < 1e-9, 'x is the pose over the x unit');
  assert.ok(Math.abs(a.node.position.y - (a.restY + want.y / 0.6)) < 1e-9, 'y is the pose over the y unit');

  const { nav: nav2, motion: motion2, home } = setup();
  const light = home.parts.find((p) => p.name === 'light').node;
  assert.equal(light.alpha, 0, 'a glow rests at alpha 0');
  nav2.active = 'shop'; motion2.update(FRAME);
  nav2.active = 'home';
  let brightest = 0;
  for (let f = 0; f < 50; f++) { motion2.update(FRAME); brightest = Math.max(brightest, light.alpha); }
  assert.ok(brightest > 0.5, `the pick lights it (${brightest})`);
  motion2.setReducedMotion(true);
  for (let f = 0; f < 30; f++) motion2.update(FRAME);
  assert.equal(light.alpha, 0, 'Calm puts it out');
  assert.equal(motion2.probe('home').idle, 0);
  motion2.setReducedMotion(false);
  for (let f = 0; f < 60; f++) motion2.update(FRAME);
  assert.equal(motion2.probe('home').idle, 1, 'the selected tab idles at full strength');
  assert.ok(Math.abs(motion2.probe('shop').idle - R.IDLE_WHEN_INACTIVE) < 1e-9, 'the tab left idles at 35 %');
});

motion('the driver refuses a tab left still, a part the icon lacks, a one-part icon and a view the nav does not hold', () => {
  const shop = makeIcon(SHOP), home = makeIcon(HOME);
  const nav = fakeNav([{ id: 'shop', icon: () => shop.view }, { id: 'home', icon: () => home.view }], 'home');
  assert.throws(() => new D.TabIconMotion(nav, { shop: { icon: shop, rig: shopRig } }), /home: every bottom-menu tab needs a parted icon/);
  assert.throws(() => new D.TabIconMotion(nav, { shop: { icon: shop, rig: shopRig }, home: { icon: home, rig: homeRig }, x: { icon: home, rig: homeRig } }), /Unknown tab: x/);
  assert.throws(() => new D.TabIconMotion(nav, { shop: { icon: shop, rig: homeRig }, home: { icon: home, rig: homeRig } }), /shop: the icon has no part roof, door, light/);
  const lone = M.definePartRig({ name: 'lone', idleSeconds: 3, tapSeconds: 0.3, selectSeconds: 0.6, idleWhenInactive: 0.35,
    parts: { body: { select: (t) => ({ y: -Math.sin(Math.PI * t) }) }, roof: { select: (t) => ({ y: -Math.sin(Math.PI * t) }) } } });
  assert.throws(() => new D.TabIconMotion(nav, { shop: { icon: shop, rig: shopRig }, home: { icon: home, rig: lone } }), /home: an icon needs at least two parts/);
  const still = M.definePartRig({ ...lone, name: 'still', parts: { ...lone.parts, door: {}, light: {} } }); // two tracks with no clip
  assert.throws(() => new D.TabIconMotion(nav, { shop: { icon: shop, rig: shopRig }, home: { icon: home, rig: still } }), /home: an icon needs at least two parts/);
  assert.throws(() => new D.TabIconMotion(nav, { shop: { icon: home, rig: homeRig }, home: { icon: home, rig: homeRig } }), /shop: give icon.view/);
});

// ---------------------------------------------------------------------------------------------------------------
// apply.mjs and check.mjs on fixture games

// A stand-in for what template_get answers for template:shell-bottom-nav: the bar's blocks, then the three motion
// blocks (small marked modules, no player code), then the server's trailing per-tenant marker.
const STAND_IN = {
  'partMotion.ts': 'export class PartPlayer {}\n',
  'partRoles.ts': 'export const SELECT_SECONDS = 0.76;\nexport const rigFromRoles = () => ({});\n',
  'tabIconMotion.ts': 'export class TabIconMotion {}\nexport const partedIcon = () => ({});\n',
};
const MARKED = (body) => `// ongame:menu-icons\n${body}`;
/** The template_get answer (its JSON text) whose motion blocks hold `bodies`, each given its marker by `mark`. */
function served(bodies = STAND_IN, { key = 'template:shell-bottom-nav', mark = MARKED } = {}) {
  const blocks = Object.entries(bodies).map(([file, body]) => `## src/shell/${file}\n\n\`\`\`ts\n${mark(body)}\`\`\`\n`);
  const content = '# Bottom screen navigation\n\n## src/shell/BottomNav.ts\n\n```ts\nexport class BottomNav {}\n```\n\n'
    + `${blocks.join('\n')}\n# Integration\n\n<!-- ref:0123456789abcdef -->`;
  return JSON.stringify({ template: { key, name: 'Bottom Nav', description: 'A bar.', language: 'typescript', content } });
}
const TEMPLATE = join(scratch, 'bottom-nav.json');
writeFileSync(TEMPLATE, served());
const spawn = (script, args, input) => {
  const r = spawnSync(process.execPath, [join(root, 'skills/menu-icons', script), ...args], { encoding: 'utf8', input });
  return { code: r.status, out: r.stdout + r.stderr };
};
/** Runs apply.mjs or check.mjs with the stand-in template result. */
const run = (script, ...args) => spawn(script, [...args, '--template', TEMPLATE]);
/** Runs it with no template result. */
const bare = (script, ...args) => spawn(script, args);
/** Runs it with `input` piped in as the template result. */
const piped = (script, input, ...args) => spawn(script, [...args, '--template', '-'], input);
const shellFiles = (dir) => (existsSync(join(dir, 'src/shell')) ? readdirSync(join(dir, 'src/shell')).sort() : []);
let games = 0;
/** A game folder with the given files under src/. */
function game(files) {
  const dir = join(scratch, `game-${++games}`);
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(join(dir, 'src', rel, '..'), { recursive: true });
    writeFileSync(join(dir, 'src', rel), text);
  }
  mkdirSync(join(dir, 'src'), { recursive: true });
  return dir;
}
const NAV_ONLY = `import { BottomNav } from './shell/BottomNav.js';
export function makeNav(icons) {
  const nav = new BottomNav([
    { id: 'shop', label: 'Shop', icon: () => icons.shop },
    { id: 'home', label: 'Home', icon: () => icons.home },
  ], 'home');
  return nav;
}
`;
const NAV_DRIVEN = `import { BottomNav } from './shell/BottomNav.js';
import { TabIconMotion, partedIcon } from './shell/tabIconMotion.js';
export class Lobby {
  private nav = new BottomNav([{ id: 'shop', label: 'Shop', icon: () => shop.view }, { id: 'home', label: 'Home', icon: () => home.view }]);
  private icons = new TabIconMotion(this.nav!, { shop: { icon: shop, rig: shopRig }, home: { icon: home, rig: homeRig } });
}
`;
const TEMPLATE_NAV = `import { BottomTabs } from './BottomTabs.js';
export class BottomNav { constructor(defs) { this.model = new BottomTabs(defs.map((d) => d.id)); } }
`;

test('apply.mjs writes the three files from the template result, changes nothing on a second run and updates an older copy', () => {
  const dir = game({ 'main.ts': NAV_ONLY });
  let r = run('apply.mjs', dir);
  assert.equal(r.code, 0, r.out);
  for (const f of ['partMotion.ts', 'partRoles.ts', 'tabIconMotion.ts']) {
    assert.equal(readFileSync(join(dir, 'src/shell', f), 'utf8'), MARKED(STAND_IN[f]), `${f} is the text between its fence lines`);
    assert.match(r.out, new RegExp(`src/shell/${f} written`));
  }
  r = run('apply.mjs', dir);
  assert.equal(r.code, 0, r.out);
  assert.equal((r.out.match(/already current/g) ?? []).length, 3, r.out);
  writeFileSync(join(dir, 'src/shell/partRoles.ts'), '// ongame:menu-icons - an older copy\nexport {};\n');
  r = run('apply.mjs', dir);
  assert.match(r.out, /src\/shell\/partRoles\.ts updated/);
  assert.equal(readFileSync(join(dir, 'src/shell/partRoles.ts'), 'utf8'), MARKED(STAND_IN['partRoles.ts']));
});

test('skills/menu-icons ships no motion code: no TypeScript file, and no marked copy anywhere in the plugin skills', () => {
  const walk = (dir) => readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
  const skill = walk(join(root, 'skills/menu-icons')).map((f) => f.slice(root.length).split('\\').join('/'));
  assert.deepEqual(skill.filter((f) => /\.[cm]?tsx?$/.test(f)), [], 'no .ts file in the skill');
  assert.equal(existsSync(join(root, 'skills/menu-icons/shell')), false, 'no shell/ folder');
  const marked = walk(join(root, 'skills')).filter((f) => readFileSync(f).subarray(0, 20).toString('latin1') === '// ongame:menu-icons');
  assert.deepEqual(marked, [], 'no file under skills/ is a copy apply.mjs would write');
});

test('apply.mjs refuses every result it cannot use, says why in one fixed word, and writes nothing', () => {
  const blocks = (omit) => Object.fromEntries(Object.entries(STAND_IN).filter(([f]) => f !== omit));
  const cases = [
    ['gated', JSON.stringify({ template: null, gated: true, upgrade: { message: 'This is a Pro capability.' } }), /This is a Pro capability\./],
    ['rate-limited', JSON.stringify({ template: null, gated: true, rateLimited: true }), /rate limited/],
    ['unknown-template', JSON.stringify({ template: null }), /no template:shell-bottom-nav/],
    ['wrong-template', served(STAND_IN, { key: 'template:shell-settings' }), /template:shell-settings/],
    ['no-blocks', served(blocks('tabIconMotion.ts')), /src\/shell\/tabIconMotion\.ts/],
    ['no-blocks', served(STAND_IN, { mark: (body) => body }), /does not start with "\/\/ ongame:menu-icons"/],
    ['bad-template', 'not json {', /not JSON/],
    ['bad-template', '[]', /not a template_get result/],
    ['bad-template', JSON.stringify({ template: { key: 'template:shell-bottom-nav' } }), /not a template_get result/],
    ['no-template', '', /empty/],
  ];
  for (const [reason, input, why] of cases) {
    assert.ok(REASONS.includes(reason), `${reason} is one of the fixed reasons`);
    // a game that has an older copy, so a refusal is seen to leave it as it was
    const dir = game({ 'main.ts': NAV_ONLY, 'shell/partRoles.ts': '// ongame:menu-icons - an older copy\n' });
    const r = piped('apply.mjs', input, dir);
    assert.equal(r.code, 2, `${reason}: ${r.out}`);
    assert.match(r.out, new RegExp(`menu-icons: nothing written \\(${reason}\\)`), r.out);
    assert.match(r.out, why, r.out);
    assert.deepEqual(shellFiles(dir), ['partRoles.ts'], `${reason}: no file written`);
    assert.equal(readFileSync(join(dir, 'src/shell/partRoles.ts'), 'utf8'), '// ongame:menu-icons - an older copy\n');
  }
  const dir = game({ 'main.ts': NAV_ONLY });
  let r = bare('apply.mjs', dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /nothing written \(no-template\)/);
  r = spawn('apply.mjs', [dir, '--template', join(scratch, 'no-such-result.json')]);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /nothing written \(no-template\): cannot read /);
  r = spawn('apply.mjs', [dir, '--template']);
  assert.equal(r.code, 2, 'a --template with nothing after it is a usage error');
  assert.deepEqual(shellFiles(dir), [], 'nothing written');
});

test('apply.mjs and check.mjs read the result from a pipe, as the CLI prints it', () => {
  const dir = game({ 'lobby.ts': NAV_DRIVEN, 'shell/BottomNav.ts': TEMPLATE_NAV });
  let r = piped('apply.mjs', served(), dir);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(shellFiles(dir), ['BottomNav.ts', 'partMotion.ts', 'partRoles.ts', 'tabIconMotion.ts']);
  r = piped('check.mjs', served(), dir);
  assert.equal(r.code, 0, r.out);
  // the record the server sends under the bare key's longer name is the same template
  r = piped('apply.mjs', served(STAND_IN, { key: 'template:gamelabs-shell-bottom-nav' }), dir);
  assert.equal(r.code, 0, r.out);
  assert.equal((r.out.match(/already current/g) ?? []).length, 3, r.out);
  // an answer saved by an editor that starts the file with a byte-order mark
  const withMark = join(scratch, 'bottom-nav-bom.json');
  writeFileSync(withMark, `﻿${served()}`);
  r = spawn('check.mjs', [dir, '--template', withMark]);
  assert.equal(r.code, 0, r.out);
});

test('check.mjs compares each copy with the template it is given, and never passes a copy it could not compare', () => {
  const dir = game({ 'lobby.ts': NAV_DRIVEN, 'shell/BottomNav.ts': TEMPLATE_NAV });
  assert.equal(run('apply.mjs', dir).code, 0);
  // the server's player changed after this game took it: the copy is older, and only that file fails
  const newer = served({ ...STAND_IN, 'partRoles.ts': 'export const SELECT_SECONDS = 0.7;\nexport const rigFromRoles = () => ({});\n' });
  let r = piped('check.mjs', newer, dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL src\/shell\/partRoles\.ts: an older or edited copy/);
  assert.equal((r.out.match(/FAIL/g) ?? []).length, 1, r.out);
  assert.equal(piped('apply.mjs', newer, dir).code, 0);
  assert.equal(piped('check.mjs', newer, dir).code, 0, 'current again after apply.mjs with the newer result');
  // no result, or one it cannot use: the copies are not compared, and that is not a pass
  r = bare('check.mjs', dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /3 copied file\(s\) not compared with the template/);
  r = piped('check.mjs', JSON.stringify({ template: null, gated: true }), dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /not compared with the template \(gated\)/);
  // a failing menu still exits 1 when the copies could not be compared
  writeFileSync(join(dir, 'src/main.ts'), NAV_ONLY);
  assert.equal(bare('check.mjs', dir).code, 1);
  // a game with no copy needs no template: its menu is checked as before
  r = bare('check.mjs', game({ 'main.ts': NAV_ONLY, 'shell/BottomNav.ts': TEMPLATE_NAV }));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL src\/main\.ts:3 new BottomNav/);
  r = bare('check.mjs', game({ 'main.ts': 'export const x = 1;\n' }));
  assert.equal(r.code, 0, r.out);
});

test("apply.mjs never overwrites the game's own file, and then writes nothing", () => {
  const dir = game({ 'shell/partRoles.ts': 'export const mine = 1;\n' });
  const r = run('apply.mjs', dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /src\/shell\/partRoles\.ts is the game's own file; not overwritten/);
  assert.equal(readFileSync(join(dir, 'src/shell/partRoles.ts'), 'utf8'), 'export const mine = 1;\n');
  assert.equal(existsSync(join(dir, 'src/shell/partMotion.ts')), false, 'no other file written');
  assert.equal(run('apply.mjs', join(scratch, 'no-such-game')).code, 2);
});

test('check.mjs fails a bottom menu whose icons do not move part by part, and names its line', () => {
  const dir = game({ 'main.ts': NAV_ONLY, 'shell/BottomNav.ts': TEMPLATE_NAV });
  const r = run('check.mjs', dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL src\/main\.ts:3 new BottomNav\(\.\.\.\): its icons do not move part by part/);
  assert.doesNotMatch(r.out, /BottomNav\.ts.*BottomTabs/, "the template's own BottomTabs is not a second menu");
});

test('check.mjs passes a driven nav once apply.mjs wrote the files, and fails a missing or edited copy', () => {
  const dir = game({ 'lobby.ts': NAV_DRIVEN, 'shell/BottomNav.ts': TEMPLATE_NAV });
  let r = run('check.mjs', dir);
  assert.equal(r.code, 1, r.out);
  assert.equal((r.out.match(/is missing: run apply\.mjs/g) ?? []).length, 3, r.out);
  assert.equal(run('apply.mjs', dir).code, 0);
  r = run('check.mjs', dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /1 bottom menu\(s\), every icon moves part by part/);
  const file = join(dir, 'src/shell/partRoles.ts');
  writeFileSync(file, readFileSync(file, 'utf8').replace('0.76', '1.5'));
  r = run('check.mjs', dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL src\/shell\/partRoles\.ts: an older or edited copy/);
  writeFileSync(file, readFileSync(file, 'utf8').replace('1.5', '0.76').replace(/\n/g, '\r\n'));
  assert.equal(run('check.mjs', dir).code, 0, 'a copy checked out with CRLF is still current');
});

test('check.mjs matches each nav to its own driver', () => {
  const two = `import { BottomNav } from './shell/BottomNav.js';
const shopNav = new BottomNav(defs);
const mapNav = new BottomNav(defs);
const icons = new TabIconMotion(shopNav as BottomNav, specs);
`;
  const dir = game({ 'two.ts': two });
  run('apply.mjs', dir);
  const r = run('check.mjs', dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL src\/two\.ts:3 /);
  assert.doesNotMatch(r.out, /two\.ts:2 /);
  const inline = game({ 'inline.ts': 'export const icons = new TabIconMotion(new BottomNav(defs), specs);\n' });
  run('apply.mjs', inline);
  assert.equal(run('check.mjs', inline).code, 0);
});

test('check.mjs credits a driver only to the nav in its own class, scope or import, never to another nav of that name', () => {
  const screen = (driven) => `import { BottomNav } from '../shell/BottomNav.js';
export class Screen {
  private nav = new BottomNav(defs);
${driven ? '  private icons = new TabIconMotion(this.nav, specs);\n' : ''}}
`;
  const classes = game({ 'views/Shop.ts': screen(true), 'views/Map.ts': screen(false) });
  run('apply.mjs', classes);
  let r = run('check.mjs', classes);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL src\/views\/Map\.ts:3 /);
  assert.doesNotMatch(r.out, /Shop\.ts/);

  const functions = game({ 'menus.ts': `export function shop() {
  const nav = new BottomNav(defs);
  return new TabIconMotion(nav, specs);
}
export function map() {
  const nav = new BottomNav(defs);
  return nav;
}
` });
  run('apply.mjs', functions);
  r = run('check.mjs', functions);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL src\/menus\.ts:6 /);
  assert.doesNotMatch(r.out, /menus\.ts:2 /);

  const imported = game({ 'nav.ts': 'export const nav = new BottomNav(defs);\n',
    'motion.ts': "import { nav } from './nav.js';\nexport const icons = new TabIconMotion(nav, specs);\n" });
  run('apply.mjs', imported);
  assert.equal(run('check.mjs', imported).code, 0, 'an exported nav driven where it is imported passes');
  const unimported = game({ 'nav.ts': 'export const nav = new BottomNav(defs);\n',
    'motion.ts': 'const nav = make();\nexport const icons = new TabIconMotion(nav, specs);\n' });
  run('apply.mjs', unimported);
  assert.equal(run('check.mjs', unimported).code, 1, 'another file\'s own `nav` does not drive it');
});

test('check.mjs follows private fields, imports by their source and name, and navs returned from a factory', () => {
  const ok = (files) => { const dir = game(files); run('apply.mjs', dir); return run('check.mjs', dir); };
  let r = ok({ 'Lobby.ts': 'export class Lobby {\n  #nav = new BottomNav(defs);\n  #icons = new TabIconMotion(this.#nav, specs);\n}\n' });
  assert.equal(r.code, 0, r.out);
  r = ok({ 'a/nav.ts': 'export const nav = new BottomNav(defs);\n', 'b/nav.ts': 'export const nav = new BottomNav(defs);\n',
    'motion.ts': "import { nav } from './a/nav.js';\nexport const icons = new TabIconMotion(nav, specs);\n" });
  assert.equal(r.code, 1, 'a driver of a/nav does not move b/nav');
  assert.match(r.out, /FAIL src\/b\/nav\.ts:1 /);
  assert.doesNotMatch(r.out, /a\/nav\.ts/);
  r = ok({ 'nav.ts': 'const nav = new BottomNav(defs);\nexport { nav as menu };\n',
    'motion.ts': "import { menu as shopNav } from './nav';\nexport const icons = new TabIconMotion(shopNav, specs);\n" });
  assert.equal(r.code, 0, `an export and an import under other names pass: ${r.out}`);
  r = ok({ 'nav.ts': 'export const nav = new BottomNav(defs);\n',
    'motion.ts': "import * as menus from './nav.ts';\nexport const icons = new TabIconMotion(menus.nav, specs);\n" });
  assert.equal(r.code, 0, `a namespace import passes: ${r.out}`);
  r = ok({ 'menu.ts': 'export function makeNav() { return new BottomNav(defs); }\n',
    'screen.ts': "import { makeNav } from './menu.js';\nconst nav = makeNav();\nexport const icons = new TabIconMotion(nav, specs);\n" });
  assert.equal(r.code, 0, `a nav from a factory passes with a driver left over: ${r.out}`);
  r = ok({ 'menu.ts': 'export function makeNav() { return new BottomNav(defs); }\n' });
  assert.equal(r.code, 1, 'and fails with none');
});

test('check.mjs resolves a driven name to its nearest declaration, so an inner nav never credits an outer one', () => {
  const ok = (text) => { const dir = game({ 'menus.ts': text }); run('apply.mjs', dir); return run('check.mjs', dir); };
  let r = ok(`const nav = new BottomNav(defs);
function makeOther() {
  const nav = new BottomNav(defs);
  return new TabIconMotion(nav, specs);
}
`);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL src\/menus\.ts:1 /);
  assert.doesNotMatch(r.out, /menus\.ts:3 /);
  r = ok(`const nav = new BottomNav(defs);
function wire(other) {
  return new TabIconMotion(nav, specs);
}
`);
  assert.equal(r.code, 0, `an outer nav driven from an inner function passes: ${r.out}`);
  r = ok(`const nav = new BottomNav(defs);
function wire(nav) {
  return new TabIconMotion(nav, specs);
}
`);
  assert.equal(r.code, 1, 'a parameter of the same name is another nav');
  r = ok('const nav = new BottomNav(defs);\nexport const wire = () => new TabIconMotion(nav, specs);\n');
  assert.equal(r.code, 0, `a driver in an arrow's expression body passes: ${r.out}`);
});

test('check.mjs follows a nav exported as the default', () => {
  const dir = game({ 'nav.ts': 'const nav = new BottomNav(defs);\nexport default nav;\n',
    'wire.ts': "import menu from './nav.js';\nexport const icons = new TabIconMotion(menu, specs);\n" });
  run('apply.mjs', dir);
  const r = run('check.mjs', dir);
  assert.equal(r.code, 0, r.out);
});

test('check.mjs reads constructors imported under another name, and a parameter never stands for an imported nav', () => {
  const ok = (files) => { const dir = game(files); run('apply.mjs', dir); return run('check.mjs', dir); };
  let r = ok({ 'menu.ts': "import { BottomNav as Nav } from './shell/BottomNav.js';\nexport const nav = new Nav(defs);\n" });
  assert.equal(r.code, 1, `an aliased BottomNav is still a menu: ${r.out}`);
  assert.match(r.out, /FAIL src\/menu\.ts:2 /);
  r = ok({ 'menu.ts': "import { BottomNav } from './shell/BottomNav.js';\nimport { TabIconMotion as Icons } from './shell/tabIconMotion.js';\n"
    + 'const nav = new BottomNav(defs);\nexport const icons = new Icons(nav, specs);\n' });
  assert.equal(r.code, 0, `an aliased TabIconMotion still drives it: ${r.out}`);
  r = ok({ 'nav.ts': 'export const nav = new BottomNav(defs);\n',
    'wire.ts': "import { nav } from './nav.js';\nexport function wire(nav) { return new TabIconMotion(nav, specs); }\n" });
  assert.equal(r.code, 1, `a parameter named nav is not the imported nav: ${r.out}`);
  r = ok({ 'nav.ts': 'export const nav = new BottomNav(defs);\n',
    'wire.ts': "import * as menus from './nav.js';\nexport function wire(menus) { return new TabIconMotion(menus.nav, specs); }\n" });
  assert.equal(r.code, 1, 'nor is a parameter named like the namespace');
});

test('check.mjs reads a build/ folder inside src/, and skips build output in a game with no src/', () => {
  const dir = game({ 'build/BuildMenu.ts': 'export const nav = new BottomNav(defs);\n' });
  const r = run('check.mjs', dir);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL src\/build\/BuildMenu\.ts:1 /);
  const flat = join(scratch, 'flat-game');
  for (const [rel, text] of Object.entries({ 'main.js': 'export const x = 1;\n', 'dist/assets/index.js': 'const n = new BottomNav(d);\n',
    'android/app/public/index.js': 'const n = new BottomNav(d);\n', 'node_modules/ui/nav.js': 'const n = new BottomNav(d);\n' })) {
    mkdirSync(join(flat, rel, '..'), { recursive: true });
    writeFileSync(join(flat, rel), text);
  }
  const f = run('check.mjs', flat);
  assert.equal(f.code, 0, f.out);
  assert.match(f.out, /no bottom menu/);
});

test('check.mjs exits 1 when a menu fails beside an unreadable file, 2 on a missing folder or no argument; apply.mjs needs src/', () => {
  const dir = game({ 'nav.ts': 'export const nav = new BottomNav(defs);\n', 'broken.ts': 'const n = new BottomNav(;\n' });
  assert.equal(run('check.mjs', dir).code, 1);
  assert.equal(run('check.mjs', join(scratch, 'no-such-game')).code, 2);
  assert.equal(run('check.mjs').code, 2);
  const empty = join(scratch, 'empty-folder');
  mkdirSync(empty);
  assert.equal(run('apply.mjs', empty).code, 2);
  assert.equal(existsSync(join(empty, 'src')), false, 'nothing written');
});

test('the browser fixture: its one-piece menu fails the check, and the menu an agent built from SKILL.md passes', () => {
  const fixture = join(root, 'test/browser/menu-icons-fixture');
  const before = game({});
  cpSync(join(fixture, 'before/src'), join(before, 'src'), { recursive: true });
  const r = run('check.mjs', before);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL src\/views\/GameScreenView\.pixi\.ts:\d+ new BottomNav/);
  const after = game({});
  cpSync(join(fixture, 'after/src'), join(after, 'src'), { recursive: true });
  assert.equal(run('apply.mjs', after).code, 0);
  const a = run('check.mjs', after);
  assert.equal(a.code, 0, a.out);
});

test('check.mjs passes a nav whose every tab has a rig, a renderer with its own PartPlayer, and a game with no menu', () => {
  const rigged = game({ 'nav.ts': `const nav = new BottomNav([
  { id: 'shop', label: 'Shop', icon, rig: RIGS.stall }, { id: 'home', label: 'Home', icon, rig: RIGS.house }]);
` });
  assert.equal(run('check.mjs', rigged).code, 0);
  const half = game({ 'nav.ts': "const nav = new BottomNav([{ id: 'shop', label: 'Shop', icon, rig }, { id: 'home', label: 'Home', icon }]);\n" });
  assert.equal(run('check.mjs', half).code, 1, 'one tab without a rig fails');
  const svg = game({ 'svgNav.ts': 'const tabs = new BottomTabs(ids, "home");\n' });
  let r = run('check.mjs', svg);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /FAIL src\/svgNav\.ts:1 new BottomTabs\(\.\.\.\)/);
  const svgMoving = game({ 'svgNav.ts': 'const tabs = new BottomTabs(ids, "home");\nconst shop = new PartPlayer(rig);\n' });
  assert.equal(run('check.mjs', svgMoving).code, 0);
  const elsewhere = game({ 'svgNav.ts': 'const tabs = new BottomTabs(ids, "home");\n', 'fx.ts': 'const p = new PartPlayer(rig);\n' });
  assert.equal(run('check.mjs', elsewhere).code, 1, 'a PartPlayer in another file does not move this menu');
  r = run('check.mjs', game({ 'main.ts': 'export const x = 1;\n', 'shell/BottomTabs.test.ts': 'new BottomTabs(["a", "b"]);\n' }));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /no bottom menu in this game/);
});

test('check.mjs never passes a file it cannot read that names a menu, and does not parse a file that names none', () => {
  const dir = game({ 'main.ts': 'export const x = 1;\n', 'broken.ts': 'const nav = new BottomNav(;\n' });
  const r = run('check.mjs', dir);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /cannot read src\/broken\.ts/);
  assert.match(r.out, /not a pass/);
  const levels = game({ 'main.ts': 'export const x = 1;\n', 'levels.ts': 'const = ;\n' });
  assert.equal(run('check.mjs', levels).code, 0, 'a file with no menu name cannot hold a menu');
});

// ---------------------------------------------------------------------------------------------------------------
// /make-game reaches it

test('make-game, phone-layout and the polish phase make part-by-part icons the default for every bottom menu', () => {
  const make = read('commands/make-game.md');
  const FETCH = `echo '{"key":"template:shell-bottom-nav"}' | <pluginRoot>/bin/ongame-launcher tool-call template_get -`;
  assert.ok(make.includes('skills/menu-icons/SKILL.md'), 'make-game names the skill');
  assert.ok(make.includes(`${FETCH} | node <pluginRoot>/skills/menu-icons/check.mjs {gameDir} --template -`),
    'make-game runs the check before done, against the template');
  assert.match(make, /skills\/menu-icons\/SKILL\.md`[^]{0,300}paid\s+`template:shell-bottom-nav`/,
    'make-game says the motion code comes from the paid template');
  assert.ok(read('skills/phone-layout/SKILL.md').includes('skills/menu-icons/SKILL.md'), 'phone-layout points the tab bar there');
  const polish = read('skills/phases/polish/SKILL.md');
  assert.ok(polish.includes('skills/menu-icons/SKILL.md'), 'the polish phase points the bottom nav there');
  assert.ok(polish.includes('menu-icons/check.mjs {gameDir} --template -'), 'the polish phase runs the check before the play gate');
  const skill = read('skills/menu-icons/SKILL.md');
  assert.match(skill, /^---\nname: menu-icons\ndescription: \S.{40,}\n---\n/);
  assert.ok(skill.includes('tool-call template_get - | node <this skill\'s dir>/apply.mjs <gameDir> --template -'),
    'the skill writes the files from template_get');
  assert.match(skill, /paid/, 'the skill says the files come with a paid plan');
  assert.doesNotMatch(skill + read('skills/menu-icons/apply.mjs') + read('skills/menu-icons/check.mjs'),
    /\bfleet\b|\bi_[a-z0-9]{8}\b|\/home\/|\/Users\/|gamebyte-ai\//i, 'ships nothing internal');
});
