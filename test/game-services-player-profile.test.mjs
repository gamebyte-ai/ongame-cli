import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { stripTypeScriptTypes } from 'node:module';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const settings = {
  gameId: 'lettergrove-fixture',
  storageNamespace: 'lg-save',
  playerProfile: { windowSize: 20, moveWindowSize: 100, minSamples: 3, emitEvents: true, maxDelta: 0.35, tutorialLevels: 3 },
};

const memoryStorage = () => {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, String(v)); },
  };
};

let tempDir;
let createPlayerProfiler;

before(async () => {
  tempDir = await mkdtemp(join(tmpdir(), 'game-services-player-profile-'));
  await writeFile(join(tempDir, 'config.mjs'), `export default ${JSON.stringify(settings)};\n`);
  const code = (await readFile(new URL('../skills/game-services/packages/player-profile/index.ts', import.meta.url), 'utf8'))
    .replaceAll("'./ongame-services/config'", "'./config.mjs'");
  await writeFile(join(tempDir, 'player-profile.mjs'), stripTypeScriptTypes(code));
  ({ createPlayerProfiler } = await import(pathToFileURL(join(tempDir, 'player-profile.mjs'))));
});

after(async () => {
  if (tempDir) await rm(tempDir, { recursive: true, force: true });
});

test('cold start is neutral and tutorial levels keep a safe floor with starter assistance', () => {
  const profiler = createPlayerProfiler(settings, { storage: memoryStorage(), track: () => {} });
  const profile = profiler.getPlayerProfile();
  assert.deepEqual(profile.tags, ['newcomer']);
  assert.equal(profile.segments.archetype, 'newcomer');
  assert.equal(profile.confidence, 0);

  const neutral = profiler.getDifficultyAdjustment({ level: 5, baseDifficulty: 0.5 });
  assert.equal(neutral.delta, 0);
  assert.equal(neutral.multiplier, 1);
  assert.equal(neutral.band, 'normal');
  assert.equal(neutral.starterAssists, 0);
  assert.deepEqual(neutral.reasons, ['cold_start']);

  const tutorial = profiler.getDifficultyAdjustment({ level: 1, baseDifficulty: 0.3 });
  assert.equal(tutorial.delta, 0);
  assert.equal(tutorial.starterAssists, 1);
  assert.equal(tutorial.preferredFamiliarity, 'basic_heavy');
  assert.deepEqual(tutorial.reasons, ['tutorial_floor']);
});

test('fast accurate streaking players with rare words and bonuses get high-skill tags and harder adaptive difficulty', () => {
  const events = [];
  let clock = 1_700_000_000_000;
  const profiler = createPlayerProfiler(settings, {
    storage: memoryStorage(),
    now: () => clock,
    localHour: () => 20,
    track: (name, meta) => events.push([name, meta]),
  });

  profiler.recordSessionStart({ at: clock, localHour: 20 });
  const tiers = ['common', 'uncommon', 'rare', 'advanced'];
  for (let lvl = 1; lvl <= 4; lvl++) {
    for (let i = 0; i < 4; i++) {
      profiler.recordMove({
        correct: true,
        solveMs: 1800,
        familiarity: tiers[i],
        bonus: i === 3,
      });
    }
    profiler.recordLevelAttempt({ level: lvl, result: 'complete', durationMs: 22000 });
  }
  profiler.recordSessionEnd(1_000_000);

  const profile = profiler.getPlayerProfile();
  assert.equal(profile.metrics.levelsPlayed, 4);
  assert.equal(profile.metrics.winRate, 1);
  assert.equal(profile.metrics.mistakeRate, 0);
  assert.equal(profile.metrics.maxStreak, 16);
  assert.equal(profile.metrics.currentStreak, 16);
  assert.equal(profile.metrics.bonusCount, 4);
  assert.equal(profile.metrics.advancedRatio, 0.5);
  assert.equal(profile.segments.skillTier, 'expert');
  assert.equal(profile.segments.proficiencyTier, 'advanced');
  assert.equal(profile.segments.pace, 'fast');
  assert.equal(profile.segments.sessionStyle, 'deep');
  assert.equal(profile.segments.playWindow, 'evening');
  assert.equal(profile.segments.assistAffinity, 'independent');
  assert.equal(profile.segments.archetype, 'power_player');
  for (const tag of ['high-skill', 'fast-solver', 'streak-master', 'self-reliant', 'explorer', 'vocabulary-rich', 'binge-player']) {
    assert.ok(profile.tags.includes(tag), `expected tag ${tag}, got ${profile.tags.join(', ')}`);
  }

  const adj = profiler.getDifficultyAdjustment({ level: 10, baseDifficulty: 0.5 });
  assert.ok(adj.delta >= 0.2, `expected strong positive delta, got ${adj.delta}`);
  assert.equal(adj.band, 'much_harder');
  assert.equal(adj.preferredFamiliarity, 'challenge_mix');
  assert.equal(adj.starterAssists, 0);
  assert.ok(adj.targetDifficulty > 0.7);
  assert.ok(adj.reasons.includes('high_win_rate'));
  assert.ok(adj.reasons.includes('strong_streak'));
  assert.ok(adj.reasons.includes('advanced_knowledge'));

  // Tutorial floor still caps difficulty at <= 0 even for an expert player.
  const tutorialAdj = profiler.getDifficultyAdjustment({ level: 2, baseDifficulty: 0.25 });
  assert.ok(tutorialAdj.delta <= 0);
  assert.equal(tutorialAdj.starterAssists, 1);
  assert.ok(tutorialAdj.reasons.includes('tutorial_floor'));

  // Emitted telemetry uses design:* events with <= 8 primitive keys and no PII.
  const profileEvents = events.filter(([n]) => n === 'design:player_profile');
  const knowledgeEvents = events.filter(([n]) => n === 'design:player_knowledge');
  assert.ok(profileEvents.length >= 4);
  assert.ok(knowledgeEvents.length >= 4);
  for (const [, meta] of events) {
    assert.ok(Object.keys(meta).length <= 8, `exceeded 8 keys: ${Object.keys(meta).join(', ')}`);
    for (const v of Object.values(meta)) {
      assert.ok(['string', 'number', 'boolean'].includes(typeof v), `non-primitive meta value: ${typeof v}`);
    }
  }
});

test('everyday-word casual commuter derives everyday-solver, casual tags, cadence and common_mix', () => {
  const hourMs = 3600_000;
  let clock = 1_700_000_000_000;
  const profiler = createPlayerProfiler(settings, {
    storage: memoryStorage(),
    now: () => clock,
    localHour: () => 8,
    track: () => {},
  });

  // Three short morning sessions ~24h apart with relaxed solve speed and everyday words.
  for (let s = 0; s < 3; s++) {
    profiler.recordSessionStart({ at: clock, localHour: 8 });
    for (let i = 0; i < 4; i++) {
      profiler.recordMove({
        correct: i !== 3,
        solveMs: 9500,
        familiarity: i % 2 === 0 ? 'basic' : 'common',
      });
    }
    profiler.recordLevelAttempt({ level: s + 1, result: 'complete', durationMs: 75000 });
    profiler.recordSessionEnd(120_000);
    clock += 24 * hourMs;
  }

  const profile = profiler.getPlayerProfile();
  assert.equal(profile.segments.proficiencyTier, 'everyday');
  assert.equal(profile.segments.pace, 'relaxed');
  assert.equal(profile.segments.sessionStyle, 'snack');
  assert.equal(profile.segments.playWindow, 'morning');
  assert.equal(profile.segments.cadence, 'daily');
  assert.equal(profile.segments.archetype, 'casual_commuter');
  assert.ok(profile.tags.includes('everyday-solver'));
  assert.ok(profile.tags.includes('casual'));

  const adj = profiler.getDifficultyAdjustment({ level: 6, baseDifficulty: 0.5 });
  assert.ok(adj.delta <= 0);
  assert.ok(['basic_heavy', 'common_mix'].includes(adj.preferredFamiliarity));
});

test('struggling hint-reliant player gets immediate mercy relief and starter assistance', () => {
  const profiler = createPlayerProfiler(settings, { storage: memoryStorage(), track: () => {} });

  for (let attempt = 1; attempt <= 2; attempt++) {
    profiler.recordMove({ correct: false, solveMs: 6000 });
    profiler.recordMove({ correct: false, solveMs: 7000 });
    profiler.recordHint('hint');
    profiler.recordHint('booster');
    profiler.recordMove({ correct: true, solveMs: 5500, familiarity: 'common', assisted: true });
    profiler.recordLevelAttempt({ level: 5, result: 'fail', durationMs: 65000, retries: attempt });
  }

  const profile = profiler.getPlayerProfile();
  assert.equal(profile.metrics.consecutiveFails, 2);
  assert.equal(profile.segments.assistAffinity, 'reliant');
  assert.equal(profile.segments.archetype, 'at_risk');
  assert.ok(profile.tags.includes('struggling'));
  assert.ok(profile.tags.includes('hint-reliant'));

  const adj = profiler.getDifficultyAdjustment({ level: 5, baseDifficulty: 0.6 });
  assert.ok(adj.delta <= -0.2, `expected strong mercy relief, got ${adj.delta}`);
  assert.equal(adj.band, 'much_easier');
  assert.equal(adj.starterAssists, 1);
  assert.equal(adj.preferredFamiliarity, 'basic_heavy');
  assert.ok(adj.hintSupport >= 0.8);
  assert.ok(adj.reasons.includes('consecutive_fails'));
  assert.ok(adj.reasons.includes('hint_reliant'));
});

test('persistent methodical solver and coarse recordLevelAttempt-only usage work without double-counting', () => {
  const profiler = createPlayerProfiler(settings, { storage: memoryStorage(), track: () => {} });
  // Coarse level-only recording (no recordMove calls) still tracks mistake rate and retries.
  profiler.recordLevelAttempt({ level: 1, result: 'complete', durationMs: 95000, moves: 10, mistakes: 1, retries: 1 });
  profiler.recordLevelAttempt({ level: 2, result: 'complete', durationMs: 98000, moves: 10, mistakes: 1, retries: 2 });
  profiler.recordLevelAttempt({ level: 3, result: 'complete', durationMs: 96000, moves: 10, mistakes: 0, retries: 1 });

  const profile = profiler.getPlayerProfile();
  assert.equal(profile.metrics.levelsPlayed, 3);
  assert.equal(profile.metrics.mistakeRate, 0.07);
  assert.equal(profile.metrics.retryRate, 1.33);
  assert.ok(profile.tags.includes('persistent'));

  // Fine-grained recordMove + matching recordLevelAttempt does not double-count moves or hints.
  profiler.recordMove({ correct: true, solveMs: 9000, familiarity: 'uncommon' });
  profiler.recordMove({ correct: true, solveMs: 8500, familiarity: 'common' });
  profiler.recordHint('hint');
  profiler.recordLevelAttempt({ level: 4, result: 'complete', durationMs: 90000, moves: 2, mistakes: 0, hintsUsed: 1 });

  const after = profiler.getPlayerProfile();
  assert.equal(after.metrics.levelsPlayed, 4);
  assert.equal(after.metrics.hintsPerLevel, 0.25);
  assert.ok(after.tags.includes('methodical'));
});

test('persistence isolates games, survives corrupt storage, notifies listeners, resets cleanly and respects telemetry consent', () => {
  const storage = memoryStorage();
  const savedGlobals = ['ongameTelemetry', '__ongameConsent'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  try {
    const sent = [];
    let consentState = 'granted';
    globalThis.ongameTelemetry = {
      track: (n, m) => sent.push([n, m]),
      consent: () => consentState,
    };
    delete globalThis.__ongameConsent;

    const a = createPlayerProfiler(settings, { storage });
    let changes = 0;
    const stop = a.onChange(() => { changes += 1; });
    a.recordMove({ correct: true, solveMs: 2000, familiarity: 'rare' });
    a.recordLevelAttempt({ level: 1, result: 'complete', durationMs: 20000 });
    assert.equal(changes, 2);
    assert.ok(sent.some(([n]) => n === 'design:player_profile'));
    assert.ok(sent.some(([n]) => n === 'design:player_knowledge'));

    // Reloading on the same storage restores state; another gameId is isolated.
    const reloaded = createPlayerProfiler(settings, { storage });
    assert.equal(reloaded.getPlayerProfile().metrics.levelsPlayed, 1);
    assert.equal(reloaded.getPlayerProfile().metrics.maxStreak, 1);
    const other = createPlayerProfiler({ ...settings, gameId: 'other-game' }, { storage });
    assert.equal(other.getPlayerProfile().metrics.levelsPlayed, 0);

    // Denied consent blocks emission without breaking local profiling.
    const countBeforeDeny = sent.length;
    consentState = 'denied';
    a.recordLevelAttempt({ level: 2, result: 'complete', durationMs: 25000 });
    assert.equal(sent.length, countBeforeDeny);
    assert.equal(a.getPlayerProfile().metrics.levelsPlayed, 2);

    // Pre-start __ongameConsent = false blocks emission when handle has no consent() method.
    globalThis.ongameTelemetry = { track: (n, m) => sent.push([n, m]) };
    globalThis.__ongameConsent = false;
    a.emitProfileSnapshot(2);
    assert.equal(sent.length, countBeforeDeny);

    // Corrupt storage falls back safely and invalid numeric inputs never produce NaN.
    storage.setItem(`ongame:${settings.gameId}:${settings.storageNamespace}:player-profile`, '{broken');
    a.recordMove({ correct: true, solveMs: NaN, familiarity: 'not-a-tier' });
    a.recordLevelAttempt({ level: NaN, result: 'complete', durationMs: -50, retries: -2 });
    const recovered = a.getPlayerProfile();
    assert.equal(Number.isNaN(recovered.metrics.avgSolveMs), false);
    assert.equal(Number.isNaN(recovered.metrics.avgLevelDurationMs), false);

    // Reset clears profile and unsubscribed listeners stop firing.
    stop();
    const beforeResetChanges = changes;
    a.resetProfile();
    assert.equal(changes, beforeResetChanges);
    assert.equal(a.getPlayerProfile().metrics.levelsPlayed, 0);
  } finally {
    for (const [key, descriptor] of savedGlobals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

test('handles storage quota failures, malformed saved entries, mixed move reporting, strong-player mercy and quit streak reset', () => {
  // 1. Storage failure falls back consistently to in-memory state across reads/writes.
  const quotaStorage = {
    getItem: () => null,
    setItem: () => { throw new Error('QuotaExceededError'); },
  };
  const inMem = createPlayerProfiler(settings, { storage: quotaStorage, track: () => {} });
  inMem.recordLevelAttempt({ level: 1, result: 'complete', durationMs: 20000 });
  inMem.recordLevelAttempt({ level: 2, result: 'complete', durationMs: 22000 });
  assert.equal(inMem.getPlayerProfile().metrics.levelsPlayed, 2);

  // 2. Malformed elements in persisted arrays are discarded instead of throwing.
  const malformed = memoryStorage();
  malformed.setItem(`ongame:${settings.gameId}:${settings.storageNamespace}:player-profile`, JSON.stringify({
    v: 1,
    gameId: settings.gameId,
    levels: [null, { result: 'bogus' }, { result: 'complete', durationMs: 15000, hints: 0, boosters: 0, retries: 0, bonus: 0 }],
    moves: [null, { ok: 'yes' }, { ok: true, ms: 2000 }],
    sessions: [null, { durationMs: -5 }, { durationMs: 60000 }],
    completedStreaks: [null, -2, 4],
  }));
  const sanitized = createPlayerProfiler(settings, { storage: malformed, track: () => {} }).getPlayerProfile();
  assert.equal(sanitized.metrics.winRate, 1);
  assert.equal(sanitized.metrics.avgSolveMs, 2000);
  assert.equal(sanitized.metrics.avgSessionDurationMs, 60000);

  // 3. Mixed recordMove + coarse attempt reporting includes unrecorded mistakes in mistakeRate.
  const mixed = createPlayerProfiler(settings, { storage: memoryStorage(), track: () => {} });
  mixed.recordMove({ correct: true, solveMs: 2000 });
  mixed.recordLevelAttempt({ level: 1, result: 'fail', durationMs: 30000, moves: 10, mistakes: 9 });
  assert.equal(mixed.getPlayerProfile().metrics.mistakeRate, 0.9);

  // 4. Previously strong player hitting 2 consecutive fails gets strictly negative mercy relief.
  const mercy = createPlayerProfiler(settings, { storage: memoryStorage(), track: () => {} });
  for (let i = 1; i <= 5; i++) {
    for (let m = 0; m < 3; m++) mercy.recordMove({ correct: true, solveMs: 1400, familiarity: 'advanced' });
    mercy.recordLevelAttempt({ level: i, result: 'complete', durationMs: 18000 });
  }
  mercy.recordLevelAttempt({ level: 6, result: 'fail', durationMs: 40000 });
  mercy.recordLevelAttempt({ level: 6, result: 'fail', durationMs: 45000 });
  const mercyAdj = mercy.getDifficultyAdjustment({ level: 6, baseDifficulty: 0.7 });
  assert.ok(mercyAdj.delta < 0, `expected negative mercy delta for strong player after 2 fails, got ${mercyAdj.delta}`);
  assert.ok(mercyAdj.band === 'easier' || mercyAdj.band === 'much_easier');
  assert.ok(mercyAdj.reasons.includes('consecutive_fails'));

  // 5. Quit resets consecutiveFails so fail -> quit -> fail is not 2 consecutive failures.
  const quitCheck = createPlayerProfiler(settings, { storage: memoryStorage(), track: () => {} });
  quitCheck.recordLevelAttempt({ level: 4, result: 'fail', durationMs: 30000 });
  quitCheck.recordLevelAttempt({ level: 4, result: 'quit', durationMs: 10000 });
  quitCheck.recordLevelAttempt({ level: 4, result: 'fail', durationMs: 30000 });
  assert.equal(quitCheck.getPlayerProfile().metrics.consecutiveFails, 1);
});
