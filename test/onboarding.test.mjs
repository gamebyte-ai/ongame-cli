import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertOnboarding, unlockSchedule, playOnboarding } from '../skills/game-verify/onboarding.mjs';

export const model = () => ({ schemaVersion: 1, tutorialLevels: 4,
  measurement: { driver: 'test/onboarding-player.mjs', profile: 'scripted normal input', clock: 'browser-monotonic' },
  levels: Array.from({ length: 6 }, (_, i) => ({ level: i + 1, seconds: 10, samples: 1 })),
  features: [{ id: 'shop', targetSeconds: 45, afterLevel: 5 }, { id: 'league', targetSeconds: 60, afterLevel: 6 }] });
export const trace = () => {
  const events = [{ type: 'screen', screen: 'credit', interactive: false, at: 0 },
    { type: 'screen', screen: 'tutorial', level: 1, at: 10 },
    { type: 'inventory', locked: ['shop', 'league'], unlocked: [], at: 10 }];
  for (let level = 1; level <= 6; level++) {
    events.push({ type: 'start', level, at: level * 10000 },
      { type: 'guidance', level, step: 'tap-piece', at: level * 10000 + 1 },
      { type: 'complete', level, at: (level + 1) * 10000 });
    if (level >= 5) events.push({ type: 'unlock', feature: level === 5 ? 'shop' : 'league', at: (level + 1) * 10000 });
  }
  return events;
};

test('control: guided play yields measured seconds and staggered unlocks', () => {
  const result = assertOnboarding(model(), trace());
  assert.equal(result.completedLevels, 6);
  assert.deepEqual(result.levels.map(l => l.seconds), [10, 10, 10, 10, 10, 10]);
  assert.deepEqual(result.schedule.map(f => f.afterLevel), [5, 6]);
});

test('menu first, an intermediate menu and even a transient offer fail', () => {
  const first = trace(); first[1].screen = 'menu';
  assert.throws(() => assertOnboarding(model(), first), /first game screen/);
  for (const screen of ['menu', 'offer', 'credit', 'loading']) {
    const events = trace(); events.splice(6, 0, { type: 'screen', screen, at: 20000 });
    assert.throws(() => assertOnboarding(model(), events), /before tutorial completion/);
  }
});

test('missing, malformed and incomplete traces cannot pass', () => {
  for (const events of [[], trace().filter(e => e.type !== 'screen'), trace().slice(0, 7),
    trace().filter(e => e.type !== 'guidance'), trace().filter(e => e.type !== 'inventory')]) {
    assert.throws(() => assertOnboarding(model(), events), /onboarding:/);
  }
  for (const change of [e => { e[4].type = 'unknown'; }, e => { e[5].level = 2; },
    e => { e[4].at = -1; }, e => { e[4].at = NaN; }, e => { e[3].level = 2; },
    e => { e[0].interactive = true; }, e => { e[1].screen = 'guess'; },
    e => { e[2].unlocked = ['shop']; }, e => { e[2].locked = ['shop']; }]) {
    const events = trace(); change(events);
    assert.throws(() => assertOnboarding(model(), events), /onboarding:/);
  }
});

test('observed early, absent, unlisted and duplicate unlocks fail', () => {
  const events = trace();
  events.splice(6, 0, { type: 'unlock', feature: 'shop', at: 20000 });
  for (const bad of [events, trace().filter(e => e.type !== 'unlock'),
    [...trace(), { type: 'unlock', feature: 'other', at: 70000 }],
    [...trace(), { type: 'unlock', feature: 'shop', at: 70000 }]]) {
    assert.throws(() => assertOnboarding(model(), bad), /onboarding:/);
  }
});

test('model rejects guesses, uncovered time, invalid numbers and colliding milestones', () => {
  for (const change of [m => { m.schemaVersion = 2; }, m => { m.tutorialLevels = 2; },
    m => { m.measurement.driver = ''; }, m => { m.measurement.clock = 'wall'; },
    m => { m.levels[0].seconds = 0; }, m => { m.levels[0].seconds = Infinity; },
    m => { m.levels[0].samples = 0; }, m => { m.levels[1].level = 3; },
    m => { m.features[0].afterLevel = 4; }, m => { m.features[1].targetSeconds = 61; },
    m => { m.features[1].targetSeconds = 49; m.features[1].afterLevel = 5; },
    m => { m.features[1].id = 'shop'; }, m => { m.features = []; }]) {
    const data = model(); change(data);
    assert.throws(() => unlockSchedule(data), /onboarding:/);
  }
  const tuned = model(); tuned.tutorialLevels = 3; tuned.tutorialReason = 'Three long guided rounds';
  tuned.features = []; tuned.noFeaturesReason = 'Only the core puzzle';
  assert.deepEqual(unlockSchedule(tuned), []);
});

 test('a fast run cannot pass a stale measured unlock model', () => {
  const events = trace().map(event => ({...event, at:event.at / 1000}));
  assert.throws(() => assertOnboarding(model(), events), /timing drift/);
});

 test('context creation is inside the deadline and a late context is closed', async () => {
  let finish, closed = false;
  const created = new Promise(resolve => { finish = resolve; });
  const pending = playOnboarding({browser:{newContext:() => created}, url:'http://unused', model:model(),
    play:async () => {}, timeoutMs:5});
  await assert.rejects(pending, /deadline/);
  finish({close:async () => {closed = true;}});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(closed,true);
  await assert.rejects(playOnboarding({browser:{newContext:async () => {throw Error('creation failed');}},
    url:'http://unused',model:model(),play:async () => {},timeoutMs:1000}), /creation failed/);
});
