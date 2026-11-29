// The phone check (test/browser/menu-icons-phone.mjs) samples the selected icon's idle with idle-clock.mjs, in the
// seconds the game passes to icons.update. It sampled 1.5 s of wall time before. On a loaded host the headless page drew
// 7-8 frames in that time and the game capped each update at 0.1 s, so the sample saw 0.7-0.8 s of a 4 s idle loop:
// a Home icon whose roof alone idles (peak 0.03) read 0.0102, 0.0145 and 0.0205 on one build (ongame board item
// i_okwwndow). The icons here are a stand-in with the player's probe shape, so the test needs no player code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { clockIdle as moduleClock, IDLE_LOOP_SECONDS, idleFits } from './browser/idle-clock.mjs';

// the page gets the clock as source text, so compile it the same way: with no module scope around it
const clockIdle = runInNewContext(`(${moduleClock})`);
const REST = { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, alpha: 1 };

/** Home is selected; its roof idles as the hop role does (scaleY 1 + peak * sin over one 4 s loop) and its door has
 * no idle. Its idle strength rises from `amp` toward 1 by 1 per 0.35 s, as the player's does. Shop idles at 35 %.
 * `update` is a class method, as TabIconMotion's is. */
class StandInIcons {
  constructor({ peak = 0.03, phase = 0, amp = 0.35 } = {}) { this.peak = peak; this.t = phase * 4; this.amp = amp; }
  update(seconds) { this.t = (this.t + seconds) % 4; this.amp = Math.min(1, this.amp + seconds / 0.35); }
  probe(id) {
    if (id !== 'home') return { rig: id, idle: 0.35, tapping: false, selecting: false, settling: false, parts: { a: { ...REST } } };
    const roof = { ...REST, scaleY: 1 + this.peak * this.amp * Math.sin(2 * Math.PI * (this.t / 4)) };
    return { rig: 'house', idle: this.amp, tapping: false, selecting: false, settling: false, parts: { roof, door: { ...REST } } };
  }
}
const IDS = ['shop', 'home', 'settings'];
const PHASES = Array.from({ length: 40 }, (_, i) => i / 40);

/** What the phone check does: wrap update, let the game play frames of `frame` seconds until one idle loop passed. */
function sampleLoop(icons, frame) {
  const { clock, stop } = clockIdle(icons, IDS);
  while (clock.seconds < IDLE_LOOP_SECONDS) icons.update(frame);
  return stop();
}

test('an idle sampled over one loop of game time passes at every phase, in capped and in stalled frames', () => {
  // 0.1 s: a game capping each update on a loaded host; 0.25 s: frames a stalled host gave a game that does not cap
  for (const frame of [0.1, 0.25, 1 / 60]) {
    let least = Infinity;
    for (const phase of PHASES) {
      const clock = sampleLoop(new StandInIcons({ phase }), frame);
      least = Math.min(least, clock.tabs.home.most);
      assert.equal(idleFits(clock, 'home'), true, `${frame} s frames, phase ${phase}: ${JSON.stringify(clock.tabs.home)}`);
      assert.ok(Math.abs(clock.tabs.shop.idle - 0.35) < 1e-9, 'an unselected tab idles at 35 %');
    }
    assert.ok(least > 0.029, `${frame} s frames: the least sampled peak of 0.03 is ${least}`);
  }
});

test('the old sample, 8 updates of 0.1 s, missed the bar at some phases; the rule never passes so short a sample', () => {
  // the real check samples after the page has run a while, so the idle is already at full strength
  const short = PHASES.map((phase) => {
    const icons = new StandInIcons({ phase, amp: 1 }), { stop } = clockIdle(icons, IDS);
    for (let f = 0; f < 8; f++) icons.update(0.1);
    return stop();
  });
  const low = short.filter((c) => c.tabs.home.most <= 0.02).length;
  assert.ok(low > 0 && low < short.length, `${low} of ${short.length} phases read 0.02 or less over 0.8 s of game time`);
  assert.ok(short.every((c) => Math.abs(c.seconds - 0.8) < 1e-9 && c.updates === 8));
  assert.ok(short.every((c) => !idleFits(c, 'home')), 'under one idle loop of game time is never a pass');
});

test('a still icon fails the idle check, and so does an idle below full strength', () => {
  for (const phase of PHASES) {
    const still = sampleLoop(new StandInIcons({ peak: 0, phase }), 0.1);
    assert.equal(still.tabs.home.most, 0);
    assert.equal(still.tabs.home.idle, 1, 'the player says it idles, yet no part moves');
    assert.equal(idleFits(still, 'home'), false, `phase ${phase}: a still icon`);
  }
  const soft = sampleLoop(new StandInIcons(), 0.1);
  assert.equal(idleFits(soft, 'shop'), false, `an icon at ${soft.tabs.shop.idle} strength is not at full strength`);
});

test('stopping puts update back; updates that bypass window.__menu.icons.update pass no game time', () => {
  const icons = new StandInIcons();
  const { stop } = clockIdle(icons, IDS);
  assert.equal(Object.hasOwn(icons, 'update'), true, 'the clock wraps update on the object');
  icons.update(0.1);
  assert.equal(stop().updates, 1);
  assert.equal(Object.hasOwn(icons, 'update'), false, 'and stopping removes the wrapper');
  icons.update(0.1); // after stop, nothing is counted and nothing throws

  // a game that holds its own reference to update: the clock never sees a second, so the check can only fail
  const held = new StandInIcons(), tick = held.update.bind(held), { clock, stop: stopHeld } = clockIdle(held, IDS);
  for (let f = 0; f < 100; f++) tick(0.1);
  assert.deepEqual([clock.seconds, clock.updates], [0, 0]);
  assert.equal(idleFits(stopHeld(), 'home'), false);

  // an update that is the object's own property is put back as it was
  const own = new StandInIcons(), mine = (s) => StandInIcons.prototype.update.call(own, s);
  own.update = mine;
  clockIdle(own, IDS).stop();
  assert.equal(own.update, mine);
});
