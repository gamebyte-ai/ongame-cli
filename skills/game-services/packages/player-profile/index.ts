/** Privacy-safe player behavior profiling, knowledge/proficiency tagging, and adaptive difficulty hooks.
 * Persists bounded rolling signals locally and emits compact `design:*` snapshots through the existing
 * onGame telemetry SDK (never PII, raw typed text, age, or gender).
 */
import config from './ongame-services/config';

export type FamiliarityTier = 'basic' | 'common' | 'uncommon' | 'rare' | 'advanced';

export type PlayerTag =
  | 'newcomer'
  | 'high-skill'
  | 'struggling'
  | 'fast-solver'
  | 'methodical'
  | 'streak-master'
  | 'hint-reliant'
  | 'self-reliant'
  | 'explorer'
  | 'vocabulary-rich'
  | 'everyday-solver'
  | 'persistent'
  | 'casual'
  | 'binge-player';

export type SkillTier = 'novice' | 'developing' | 'proficient' | 'expert';
export type ProficiencyTier = 'unknown' | 'everyday' | 'balanced' | 'broad' | 'advanced';
export type PaceSegment = 'unknown' | 'relaxed' | 'steady' | 'fast';
export type SessionStyle = 'unknown' | 'snack' | 'standard' | 'deep';
export type PlayWindow = 'unknown' | 'morning' | 'afternoon' | 'evening' | 'night';
export type CadenceSegment = 'new' | 'daily' | 'regular' | 'occasional' | 'returning';
export type AssistAffinity = 'independent' | 'moderate' | 'reliant';
export type PlayerArchetype =
  | 'newcomer'
  | 'casual_commuter'
  | 'focused_solver'
  | 'word_explorer'
  | 'power_player'
  | 'at_risk';

export type DifficultyBand = 'much_easier' | 'easier' | 'normal' | 'harder' | 'much_harder';
export type FamiliarityMix = 'basic_heavy' | 'common_mix' | 'balanced' | 'challenge_mix';
export type DifficultyReason =
  | 'cold_start'
  | 'tutorial_floor'
  | 'consecutive_fails'
  | 'high_mistake_rate'
  | 'hint_reliant'
  | 'high_win_rate'
  | 'strong_streak'
  | 'fast_accurate'
  | 'advanced_knowledge'
  | 'everyday_knowledge';

export interface SessionStartSignal {
  /** Override timestamp in ms (defaults to clock `now()`). */
  at?: number;
  /** Override local hour 0..23 for coarse play-window bucketing (never emitted as exact clock). */
  localHour?: number;
}

export interface MoveSignal {
  /** Whether the move/word/action succeeded (true) or was an error/miss (false). */
  correct: boolean;
  /** Time in ms taken to make this move or solve this item/word. */
  solveMs?: number;
  /** Familiarity/complexity tier of the item or word solved (never pass raw text or words). */
  familiarity?: FamiliarityTier;
  /** True when the player discovered an extra/bonus word or optional item. */
  bonus?: boolean;
  /** True when a hint or booster directly assisted this move. */
  assisted?: boolean;
}

export interface LevelAttemptSignal {
  level: number;
  result: 'complete' | 'fail' | 'quit';
  durationMs: number;
  moves?: number;
  mistakes?: number;
  hintsUsed?: number;
  boostersUsed?: number;
  retries?: number;
  /** Optional extra/bonus discoveries counted for this level. */
  bonusCount?: number;
}

export interface PlayerProfileSettings {
  windowSize?: number;
  moveWindowSize?: number;
  minSamples?: number;
  emitEvents?: boolean;
  maxDelta?: number;
  tutorialLevels?: number;
}

export interface PlayerProfileConfig {
  gameId: string;
  storageNamespace: string;
  playerProfile?: PlayerProfileSettings;
}

export interface PlayerMetrics {
  sessionsCount: number;
  levelsPlayed: number;
  winRate: number;
  failRate: number;
  quitRate: number;
  retryRate: number;
  mistakeRate: number;
  hintsPerLevel: number;
  assistedRate: number;
  avgLevelDurationMs: number;
  avgSolveMs: number;
  medianSolveMs: number;
  solveCadencePerMin: number;
  avgSessionDurationMs: number;
  avgSessionGapHours: number | null;
  currentStreak: number;
  maxStreak: number;
  recentStreakAvg: number;
  consecutiveWins: number;
  consecutiveFails: number;
  bonusCount: number;
  bonusPerLevel: number;
  bonusRate: number;
  familiaritySamples: number;
  commonRatio: number;
  advancedRatio: number;
  proficiencyScore: number;
}

export interface PlayerSegments {
  skillTier: SkillTier;
  proficiencyTier: ProficiencyTier;
  pace: PaceSegment;
  sessionStyle: SessionStyle;
  playWindow: PlayWindow;
  cadence: CadenceSegment;
  assistAffinity: AssistAffinity;
  archetype: PlayerArchetype;
}

export interface PlayerProfile {
  tags: PlayerTag[];
  segments: PlayerSegments;
  metrics: PlayerMetrics;
  sampleCount: number;
  confidence: number;
}

export interface DifficultyContext {
  /** Upcoming level number (used to enforce tutorial safety floor). */
  level?: number;
  /** Base target difficulty in [0, 1] (defaults to 0.5). */
  baseDifficulty?: number;
  /** Override intro/tutorial level count that should never be made harder. */
  tutorialLevels?: number;
}

export interface DifficultyAdjustment {
  /** Signed difficulty offset in [-maxDelta, +maxDelta]. Negative = easier, positive = harder. */
  delta: number;
  /** Scalar multiplier around 1.0 (0.65..1.35) for timers, targets, or complexity. */
  multiplier: number;
  /** Adjusted target difficulty clamped to [0.05, 0.98]. */
  targetDifficulty: number;
  /** Discrete recommendation bucket for simple switch/case branching. */
  band: DifficultyBand;
  /** Suggested starting assistance count (e.g. starter letter/tile reveal in tutorials or after struggle). */
  starterAssists: number;
  /** Suggested item/word familiarity mix for knowledge and word games. */
  preferredFamiliarity: FamiliarityMix;
  /** Hint/helpfulness bias in [0, 1]. Higher means offer nudges earlier. */
  hintSupport: number;
  /** Confidence in [0, 1] based on observed sample volume. */
  confidence: number;
  /** Machine-readable reason codes explaining the adjustment. */
  reasons: DifficultyReason[];
}

type TelemetryMeta = Record<string, string | number | boolean>;
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
type WindowBucket = 'morning' | 'afternoon' | 'evening' | 'night';

interface TelemetryHandle {
  track: (name: string, meta?: TelemetryMeta) => void;
  consent?: () => 'granted' | 'denied' | 'unknown';
}

interface StoredLevel {
  result: 'complete' | 'fail' | 'quit';
  durationMs: number;
  hints: number;
  boosters: number;
  retries: number;
  bonus: number;
  extraMoves?: number;
  extraMistakes?: number;
}

interface StoredMove {
  ok: boolean;
  ms?: number;
  assisted?: boolean;
}

interface StoredSession {
  durationMs: number;
  gapMs?: number;
}

interface PendingLevel {
  moves: number;
  mistakes: number;
  hints: number;
  boosters: number;
  bonus: number;
  familiarityMoves: number;
}

interface Save {
  v: 1;
  gameId: string;
  sessionsCount: number;
  lastSessionStartAt: number | null;
  playWindows: Record<WindowBucket, number>;
  sessions: StoredSession[];
  levels: StoredLevel[];
  moves: StoredMove[];
  totals: {
    levels: number;
    moves: number;
    correctMoves: number;
    mistakes: number;
    bonus: number;
    familiarity: Record<FamiliarityTier, number>;
  };
  currentStreak: number;
  maxStreak: number;
  completedStreaks: number[];
  consecutiveWins: number;
  consecutiveFails: number;
  pendingLevel: PendingLevel;
}

const FAMILIARITY_WEIGHTS: Record<FamiliarityTier, number> = {
  basic: 0.15,
  common: 0.35,
  uncommon: 0.65,
  rare: 0.85,
  advanced: 1.0,
};

const WINDOW_BUCKETS: WindowBucket[] = ['morning', 'afternoon', 'evening', 'night'];
const MAX_SESSIONS = 20;
const MAX_STREAKS = 20;
const MIN_KNOWLEDGE_SAMPLES = 5;
const FAST_SOLVE_MS = 3500;
const SLOW_SOLVE_MS = 8000;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const round2 = (value: number): number => Math.round(value * 100) / 100;
const cap = <T>(arr: T[], max: number): T[] => (arr.length > max ? arr.slice(-max) : arr);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const finiteNonNeg = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
const nonNegInt = (value: unknown, fallback = 0): number =>
  Math.floor(finiteNonNeg(value, fallback));

function windowFromHour(hour: number): WindowBucket {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 6 && h < 12) return 'morning';
  if (h >= 12 && h < 18) return 'afternoon';
  if (h >= 18 && h < 23) return 'evening';
  return 'night';
}

function emptyPending(): PendingLevel {
  return { moves: 0, mistakes: 0, hints: 0, boosters: 0, bonus: 0, familiarityMoves: 0 };
}

function freshSave(gameId: string): Save {
  return {
    v: 1,
    gameId,
    sessionsCount: 0,
    lastSessionStartAt: null,
    playWindows: { morning: 0, afternoon: 0, evening: 0, night: 0 },
    sessions: [],
    levels: [],
    moves: [],
    totals: {
      levels: 0,
      moves: 0,
      correctMoves: 0,
      mistakes: 0,
      bonus: 0,
      familiarity: { basic: 0, common: 0, uncommon: 0, rare: 0, advanced: 0 },
    },
    currentStreak: 0,
    maxStreak: 0,
    completedStreaks: [],
    consecutiveWins: 0,
    consecutiveFails: 0,
    pendingLevel: emptyPending(),
  };
}

function isValidFamiliarity(value: unknown): value is FamiliarityTier {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(FAMILIARITY_WEIGHTS, value);
}

function getTelemetryHandle(): TelemetryHandle | null {
  try {
    const g = globalThis as { ongameTelemetry?: TelemetryHandle; __ongameConsent?: false };
    const h = g.ongameTelemetry;
    if (!h) return null;
    if (h.consent ? h.consent() === 'denied' : g.__ongameConsent === false) return null;
    return h;
  } catch {
    return null;
  }
}

function defaultTrack(name: string, meta: TelemetryMeta): void {
  try {
    getTelemetryHandle()?.track(name, meta);
  } catch {
    /* analytics must never break the game */
  }
}

function medianInPlace(values: number[]): number {
  if (!values.length) return 0;
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return values.length % 2 === 0 ? (values[mid - 1] + values[mid]) / 2 : values[mid];
}

export function createPlayerProfiler(
  settings: PlayerProfileConfig,
  options: {
    storage?: Storage | null;
    now?: () => number;
    localHour?: () => number;
    track?: (name: string, meta: TelemetryMeta) => void;
  } = {},
) {
  const cfg = {
    windowSize: clamp(nonNegInt(settings.playerProfile?.windowSize, 20), 5, 100),
    moveWindowSize: clamp(nonNegInt(settings.playerProfile?.moveWindowSize, 100), 10, 200),
    minSamples: clamp(nonNegInt(settings.playerProfile?.minSamples, 3), 1, 20),
    emitEvents: settings.playerProfile?.emitEvents !== false,
    maxDelta: clamp(finiteNonNeg(settings.playerProfile?.maxDelta, 0.35), 0.05, 0.5),
    tutorialLevels: clamp(nonNegInt(settings.playerProfile?.tutorialLevels, 3), 0, 20),
  };

  const now = options.now ?? Date.now;
  const localHour = options.localHour ?? (() => new Date(now()).getHours());
  const track = options.track ?? defaultTrack;
  const key = `ongame:${settings.gameId}:${settings.storageNamespace}:player-profile`;
  const listeners = new Set<() => void>();
  let fallbackState: Save | null = null;
  let storageFailed = false;
  let pendingGapMs: number | undefined;

  function resolveStorage(): Storage | null {
    if (options.storage !== undefined) return options.storage;
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  }

  function sanitizeSessions(raw: unknown): StoredSession[] {
    if (!Array.isArray(raw)) return [];
    const out: StoredSession[] = [];
    for (const item of cap(raw, MAX_SESSIONS)) {
      if (!isRecord(item) || typeof item.durationMs !== 'number' || !Number.isFinite(item.durationMs) || item.durationMs < 0) continue;
      out.push({
        durationMs: item.durationMs,
        ...(typeof item.gapMs === 'number' && Number.isFinite(item.gapMs) && item.gapMs > 0 ? { gapMs: item.gapMs } : {}),
      });
    }
    return out;
  }

  function sanitizeLevels(raw: unknown): StoredLevel[] {
    if (!Array.isArray(raw)) return [];
    const out: StoredLevel[] = [];
    for (const item of cap(raw, cfg.windowSize)) {
      if (!isRecord(item) || (item.result !== 'complete' && item.result !== 'fail' && item.result !== 'quit')) continue;
      const extraMoves = nonNegInt(item.extraMoves, 0);
      const extraMistakes = nonNegInt(item.extraMistakes, 0);
      out.push({
        result: item.result,
        durationMs: Math.round(finiteNonNeg(item.durationMs, 0)),
        hints: nonNegInt(item.hints, 0),
        boosters: nonNegInt(item.boosters, 0),
        retries: nonNegInt(item.retries, 0),
        bonus: nonNegInt(item.bonus, 0),
        ...(extraMoves > 0 ? { extraMoves } : {}),
        ...(extraMistakes > 0 ? { extraMistakes } : {}),
      });
    }
    return out;
  }

  function sanitizeMoves(raw: unknown): StoredMove[] {
    if (!Array.isArray(raw)) return [];
    const out: StoredMove[] = [];
    for (const item of cap(raw, cfg.moveWindowSize)) {
      if (!isRecord(item) || typeof item.ok !== 'boolean') continue;
      out.push({
        ok: item.ok,
        ...(typeof item.ms === 'number' && Number.isFinite(item.ms) && item.ms > 0 ? { ms: Math.round(item.ms) } : {}),
        ...(item.assisted === true ? { assisted: true } : {}),
      });
    }
    return out;
  }

  function load(): Save {
    const storage = resolveStorage();
    if (!storage || storageFailed) {
      fallbackState ??= freshSave(settings.gameId);
      return fallbackState;
    }
    let raw: string | null;
    try {
      raw = storage.getItem(key);
    } catch {
      storageFailed = true;
      fallbackState ??= freshSave(settings.gameId);
      return fallbackState;
    }
    if (!raw) return freshSave(settings.gameId);
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!isRecord(parsed) || parsed.v !== 1 || parsed.gameId !== settings.gameId) return freshSave(settings.gameId);
      const base = freshSave(settings.gameId);
      const pw = isRecord(parsed.playWindows) ? parsed.playWindows : {};
      const totals = isRecord(parsed.totals) ? parsed.totals : {};
      const fam = isRecord(totals.familiarity) ? totals.familiarity : {};
      const pending = isRecord(parsed.pendingLevel) ? parsed.pendingLevel : {};
      return {
        ...base,
        sessionsCount: nonNegInt(parsed.sessionsCount, 0),
        lastSessionStartAt: typeof parsed.lastSessionStartAt === 'number' && Number.isFinite(parsed.lastSessionStartAt)
          ? parsed.lastSessionStartAt
          : null,
        playWindows: {
          morning: nonNegInt(pw.morning, 0),
          afternoon: nonNegInt(pw.afternoon, 0),
          evening: nonNegInt(pw.evening, 0),
          night: nonNegInt(pw.night, 0),
        },
        totals: {
          levels: nonNegInt(totals.levels, 0),
          moves: nonNegInt(totals.moves, 0),
          correctMoves: nonNegInt(totals.correctMoves, 0),
          mistakes: nonNegInt(totals.mistakes, 0),
          bonus: nonNegInt(totals.bonus, 0),
          familiarity: {
            basic: nonNegInt(fam.basic, 0),
            common: nonNegInt(fam.common, 0),
            uncommon: nonNegInt(fam.uncommon, 0),
            rare: nonNegInt(fam.rare, 0),
            advanced: nonNegInt(fam.advanced, 0),
          },
        },
        currentStreak: nonNegInt(parsed.currentStreak, 0),
        maxStreak: nonNegInt(parsed.maxStreak, 0),
        consecutiveWins: nonNegInt(parsed.consecutiveWins, 0),
        consecutiveFails: nonNegInt(parsed.consecutiveFails, 0),
        pendingLevel: {
          moves: nonNegInt(pending.moves, 0),
          mistakes: nonNegInt(pending.mistakes, 0),
          hints: nonNegInt(pending.hints, 0),
          boosters: nonNegInt(pending.boosters, 0),
          bonus: nonNegInt(pending.bonus, 0),
          familiarityMoves: nonNegInt(pending.familiarityMoves, 0),
        },
        sessions: sanitizeSessions(parsed.sessions),
        levels: sanitizeLevels(parsed.levels),
        moves: sanitizeMoves(parsed.moves),
        completedStreaks: Array.isArray(parsed.completedStreaks)
          ? cap(parsed.completedStreaks, MAX_STREAKS).filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0)
          : [],
      };
    } catch {
      return freshSave(settings.gameId);
    }
  }

  function persist(save: Save): void {
    save.sessions = cap(save.sessions, MAX_SESSIONS);
    save.levels = cap(save.levels, cfg.windowSize);
    save.moves = cap(save.moves, cfg.moveWindowSize);
    save.completedStreaks = cap(save.completedStreaks, MAX_STREAKS);
    const storage = resolveStorage();
    if (!storage || storageFailed) {
      fallbackState = save;
    } else {
      try {
        storage.setItem(key, JSON.stringify(save));
      } catch {
        storageFailed = true;
        fallbackState = save;
      }
    }
    for (const listener of listeners) listener();
  }

  function pushStreakEnd(save: Save): void {
    if (save.currentStreak > 0) {
      save.completedStreaks.push(save.currentStreak);
      save.currentStreak = 0;
    }
  }

  function computeMetrics(save: Save): PlayerMetrics {
    const levels = save.levels;
    const levelsInWindow = levels.length;
    let wins = 0;
    let fails = 0;
    let quits = 0;
    let retriesSum = 0;
    let assistsSum = 0;
    let levelDurSum = 0;
    let bonusSum = 0;
    let extraMovesSum = 0;
    let extraMistakesSum = 0;
    for (let i = 0; i < levelsInWindow; i++) {
      const l = levels[i];
      if (l.result === 'complete') wins += 1;
      else if (l.result === 'fail') fails += 1;
      else quits += 1;
      retriesSum += l.retries;
      assistsSum += l.hints + l.boosters;
      levelDurSum += l.durationMs;
      bonusSum += l.bonus;
      extraMovesSum += l.extraMoves ?? 0;
      extraMistakesSum += l.extraMistakes ?? 0;
    }

    const winRate = levelsInWindow ? wins / levelsInWindow : 0;
    const failRate = levelsInWindow ? fails / levelsInWindow : 0;
    const quitRate = levelsInWindow ? quits / levelsInWindow : 0;
    const retryRate = levelsInWindow ? retriesSum / levelsInWindow : 0;
    const hintsPerLevel = levelsInWindow ? assistsSum / levelsInWindow : 0;
    const avgLevelDurationMs = levelsInWindow ? levelDurSum / levelsInWindow : 0;
    const bonusPerLevel = levelsInWindow ? bonusSum / levelsInWindow : 0;

    // Combine fine-grained recent moves with unrecorded level-level move deltas without double-counting.
    const moves = save.moves;
    const recentMovesCount = moves.length;
    let recentMistakes = 0;
    let recentAssisted = 0;
    let solveSum = 0;
    const solveTimes: number[] = [];
    for (let i = 0; i < recentMovesCount; i++) {
      const mv = moves[i];
      if (!mv.ok) {
        recentMistakes += 1;
      } else {
        if (mv.assisted) recentAssisted += 1;
        if (typeof mv.ms === 'number' && mv.ms > 0) {
          solveSum += mv.ms;
          solveTimes.push(mv.ms);
        }
      }
    }
    const recentCorrect = recentMovesCount - recentMistakes;
    const windowMoves = recentMovesCount + extraMovesSum;
    const windowMistakes = recentMistakes + extraMistakesSum;
    const mistakeRate = windowMoves > 0
      ? clamp(windowMistakes / windowMoves, 0, 1)
      : save.totals.moves > 0
        ? clamp(save.totals.mistakes / save.totals.moves, 0, 1)
        : 0;
    const assistedRate = recentCorrect > 0 ? recentAssisted / recentCorrect : 0;
    const avgSolveMs = solveTimes.length ? solveSum / solveTimes.length : 0;
    const medianSolveMs = medianInPlace(solveTimes);
    const solveCadencePerMin = avgSolveMs > 0 ? round2(60000 / avgSolveMs) : 0;

    let sessionDurSum = 0;
    let gapSumHours = 0;
    let gapCount = 0;
    for (let i = 0; i < save.sessions.length; i++) {
      const s = save.sessions[i];
      sessionDurSum += s.durationMs;
      if (typeof s.gapMs === 'number' && s.gapMs > 0) {
        gapSumHours += s.gapMs / 3600000;
        gapCount += 1;
      }
    }
    const avgSessionDurationMs = save.sessions.length ? sessionDurSum / save.sessions.length : 0;
    const avgSessionGapHours = gapCount > 0 ? round2(gapSumHours / gapCount) : null;

    let streakSum = save.currentStreak;
    let streakCount = save.currentStreak > 0 ? 1 : 0;
    for (let i = 0; i < save.completedStreaks.length; i++) {
      streakSum += save.completedStreaks[i];
      streakCount += 1;
    }
    const recentStreakAvg = streakCount > 0 ? round2(streakSum / streakCount) : 0;

    const famCounts = save.totals.familiarity;
    let familiaritySamples = 0;
    let weightedSum = 0;
    for (const [tier, weight] of Object.entries(FAMILIARITY_WEIGHTS) as [FamiliarityTier, number][]) {
      const count = famCounts[tier] || 0;
      familiaritySamples += count;
      weightedSum += count * weight;
    }
    const commonRatio = familiaritySamples > 0 ? (famCounts.basic + famCounts.common) / familiaritySamples : 0;
    const advancedRatio = familiaritySamples > 0 ? (famCounts.rare + famCounts.advanced) / familiaritySamples : 0;
    const bonusRate = save.totals.correctMoves > 0
      ? clamp(save.totals.bonus / save.totals.correctMoves, 0, 1)
      : 0;

    let proficiencyScore = 0;
    if (familiaritySamples > 0) {
      const base = (weightedSum / familiaritySamples) * 75;
      const streakPts = Math.min(15, (save.maxStreak / 12) * 15);
      const bonusPts = Math.min(10, bonusRate * 40);
      proficiencyScore = Math.round(clamp(base + streakPts + bonusPts, 0, 100));
    }

    return {
      sessionsCount: save.sessionsCount,
      levelsPlayed: save.totals.levels,
      winRate: round2(winRate),
      failRate: round2(failRate),
      quitRate: round2(quitRate),
      retryRate: round2(retryRate),
      mistakeRate: round2(mistakeRate),
      hintsPerLevel: round2(hintsPerLevel),
      assistedRate: round2(assistedRate),
      avgLevelDurationMs: Math.round(avgLevelDurationMs),
      avgSolveMs: Math.round(avgSolveMs),
      medianSolveMs: Math.round(medianSolveMs),
      solveCadencePerMin,
      avgSessionDurationMs: Math.round(avgSessionDurationMs),
      avgSessionGapHours,
      currentStreak: save.currentStreak,
      maxStreak: save.maxStreak,
      recentStreakAvg,
      consecutiveWins: save.consecutiveWins,
      consecutiveFails: save.consecutiveFails,
      bonusCount: save.totals.bonus,
      bonusPerLevel: round2(bonusPerLevel),
      bonusRate: round2(bonusRate),
      familiaritySamples,
      commonRatio: round2(commonRatio),
      advancedRatio: round2(advancedRatio),
      proficiencyScore,
    };
  }

  function deriveSegments(save: Save, m: PlayerMetrics, sampleCount: number): PlayerSegments {
    const enoughLevels = save.levels.length >= cfg.minSamples;

    let skillTier: SkillTier = 'novice';
    if (enoughLevels || sampleCount >= cfg.minSamples) {
      if (m.winRate >= 0.85 && m.mistakeRate <= 0.15 && m.hintsPerLevel <= 0.4) skillTier = 'expert';
      else if (m.winRate >= 0.70 && m.mistakeRate <= 0.25) skillTier = 'proficient';
      else if (m.winRate >= 0.45) skillTier = 'developing';
    }

    let proficiencyTier: ProficiencyTier = 'unknown';
    if (m.familiaritySamples >= MIN_KNOWLEDGE_SAMPLES) {
      const fam = save.totals.familiarity;
      const nonBasicShare = (fam.uncommon + fam.rare + fam.advanced) / m.familiaritySamples;
      if (m.advancedRatio >= 0.30 || m.proficiencyScore >= 72) proficiencyTier = 'advanced';
      else if (nonBasicShare >= 0.35 || m.proficiencyScore >= 52) proficiencyTier = 'broad';
      else if (m.commonRatio >= 0.80 && m.proficiencyScore < 42) proficiencyTier = 'everyday';
      else proficiencyTier = 'balanced';
    }

    let pace: PaceSegment = 'unknown';
    if (m.medianSolveMs > 0) {
      if (m.medianSolveMs <= FAST_SOLVE_MS) pace = 'fast';
      else if (m.medianSolveMs >= SLOW_SOLVE_MS) pace = 'relaxed';
      else pace = 'steady';
    } else if (m.avgLevelDurationMs > 0) {
      if (m.avgLevelDurationMs <= 30000) pace = 'fast';
      else if (m.avgLevelDurationMs >= 90000) pace = 'relaxed';
      else pace = 'steady';
    }

    let sessionStyle: SessionStyle = 'unknown';
    if (m.avgSessionDurationMs > 0) {
      if (m.avgSessionDurationMs < 180000) sessionStyle = 'snack';
      else if (m.avgSessionDurationMs >= 900000) sessionStyle = 'deep';
      else sessionStyle = 'standard';
    }

    let playWindow: PlayWindow = 'unknown';
    let bestWindowCount = 0;
    for (let i = 0; i < WINDOW_BUCKETS.length; i++) {
      const bucket = WINDOW_BUCKETS[i];
      const count = save.playWindows[bucket] || 0;
      if (count > bestWindowCount) {
        bestWindowCount = count;
        playWindow = bucket;
      }
    }

    let cadence: CadenceSegment = 'new';
    if (m.avgSessionGapHours !== null) {
      if (m.avgSessionGapHours <= 28) cadence = 'daily';
      else if (m.avgSessionGapHours <= 72) cadence = 'regular';
      else if (m.avgSessionGapHours <= 168) cadence = 'occasional';
      else cadence = 'returning';
    } else if (m.sessionsCount >= 2) {
      cadence = 'daily';
    }

    let assistAffinity: AssistAffinity = 'moderate';
    if (m.hintsPerLevel >= 1.5 || m.assistedRate >= 0.35) assistAffinity = 'reliant';
    else if ((enoughLevels || save.moves.length >= 6) && m.hintsPerLevel <= 0.2 && m.assistedRate <= 0.08) {
      assistAffinity = 'independent';
    }

    let archetype: PlayerArchetype;
    if (sampleCount < cfg.minSamples && m.consecutiveFails < 2) {
      archetype = 'newcomer';
    } else if (m.consecutiveFails >= 2 || (enoughLevels && m.winRate < 0.45) || m.quitRate >= 0.35) {
      archetype = 'at_risk';
    } else if (skillTier === 'expert' && (pace === 'fast' || sessionStyle === 'deep' || m.maxStreak >= 10)) {
      archetype = 'power_player';
    } else if (m.bonusRate >= 0.2 || m.bonusPerLevel >= 1.5 || proficiencyTier === 'advanced') {
      archetype = 'word_explorer';
    } else if (sessionStyle === 'snack' || pace === 'relaxed') {
      archetype = 'casual_commuter';
    } else {
      archetype = 'focused_solver';
    }

    return { skillTier, proficiencyTier, pace, sessionStyle, playWindow, cadence, assistAffinity, archetype };
  }

  function deriveTags(save: Save, m: PlayerMetrics, segments: PlayerSegments, sampleCount: number): PlayerTag[] {
    const tags: PlayerTag[] = [];
    const enoughLevels = save.levels.length >= cfg.minSamples;

    if (sampleCount < cfg.minSamples) tags.push('newcomer');
    if (enoughLevels && segments.skillTier === 'expert') tags.push('high-skill');
    if (segments.archetype === 'at_risk' || (save.moves.length >= 6 && m.mistakeRate >= 0.4)) {
      tags.push('struggling');
    }
    if (m.medianSolveMs > 0 && segments.pace === 'fast' && m.mistakeRate <= 0.25) {
      tags.push('fast-solver');
    }
    if (m.medianSolveMs >= SLOW_SOLVE_MS && m.mistakeRate <= 0.2) {
      tags.push('methodical');
    }
    if (m.maxStreak >= 8 || m.recentStreakAvg >= 5) {
      tags.push('streak-master');
    }
    if (segments.assistAffinity === 'reliant') {
      tags.push('hint-reliant');
    } else if (enoughLevels && segments.assistAffinity === 'independent') {
      tags.push('self-reliant');
    }
    if ((m.bonusCount >= 3 && m.bonusRate >= 0.2) || (enoughLevels && m.bonusPerLevel >= 1.5)) {
      tags.push('explorer');
    }
    if (segments.proficiencyTier === 'advanced') {
      tags.push('vocabulary-rich');
    } else if (segments.proficiencyTier === 'everyday') {
      tags.push('everyday-solver');
    }
    if (enoughLevels && m.retryRate >= 1.0 && m.quitRate <= 0.15) {
      tags.push('persistent');
    }
    if (segments.sessionStyle === 'deep' || (m.sessionsCount >= 3 && m.avgSessionGapHours !== null && m.avgSessionGapHours <= 8)) {
      tags.push('binge-player');
    }
    if (
      sampleCount >= cfg.minSamples &&
      !tags.includes('high-skill') &&
      !tags.includes('binge-player') &&
      (segments.pace === 'relaxed' || segments.sessionStyle === 'snack' || segments.cadence === 'occasional')
    ) {
      tags.push('casual');
    }

    return tags;
  }

  function buildProfile(save: Save): PlayerProfile {
    const metrics = computeMetrics(save);
    const sampleCount = save.totals.levels + Math.floor(save.moves.length / 5);
    const confidence = round2(clamp(sampleCount / (cfg.minSamples * 2), 0, 1));
    const segments = deriveSegments(save, metrics, sampleCount);
    const tags = deriveTags(save, metrics, segments, sampleCount);
    return { tags, segments, metrics, sampleCount, confidence };
  }

  function buildDifficultyAdjustment(profile: PlayerProfile, context: DifficultyContext = {}): DifficultyAdjustment {
    const m = profile.metrics;
    const s = profile.segments;
    const baseDifficulty = clamp(finiteNonNeg(context.baseDifficulty, 0.5), 0.05, 0.98);
    const tutorialLevels = clamp(nonNegInt(context.tutorialLevels, cfg.tutorialLevels), 0, 20);
    const isTutorial = typeof context.level === 'number' && Number.isFinite(context.level) && context.level > 0 && context.level <= tutorialLevels;
    const reasons: DifficultyReason[] = [];

    if (profile.sampleCount === 0 && m.consecutiveFails === 0) {
      if (isTutorial) reasons.push('tutorial_floor');
      else reasons.push('cold_start');
      return {
        delta: 0,
        multiplier: 1,
        targetDifficulty: round2(baseDifficulty),
        band: 'normal',
        starterAssists: isTutorial ? 1 : 0,
        preferredFamiliarity: isTutorial ? 'basic_heavy' : 'balanced',
        hintSupport: isTutorial ? 0.5 : 0.35,
        confidence: 0,
        reasons,
      };
    }

    let rawDelta = 0;

    if (m.consecutiveFails >= 2) {
      rawDelta -= Math.min(0.28, 0.1 * m.consecutiveFails);
      reasons.push('consecutive_fails');
    }

    if (m.levelsPlayed >= cfg.minSamples) {
      if (m.winRate >= 0.85 && m.consecutiveWins >= 2 && m.mistakeRate <= 0.2) {
        rawDelta += 0.12;
        reasons.push('high_win_rate');
      } else if (m.winRate < 0.5) {
        rawDelta -= 0.14;
      }
    }

    if (profile.sampleCount >= 1) {
      if (m.mistakeRate >= 0.35) {
        rawDelta -= 0.1;
        reasons.push('high_mistake_rate');
      } else if (m.mistakeRate <= 0.1 && m.medianSolveMs > 0 && m.medianSolveMs <= FAST_SOLVE_MS) {
        rawDelta += 0.08;
        reasons.push('fast_accurate');
      }
    }

    if (s.assistAffinity === 'reliant') {
      rawDelta -= 0.08;
      reasons.push('hint_reliant');
    }

    if (m.currentStreak >= 6 || m.maxStreak >= 10) {
      rawDelta += 0.08;
      reasons.push('strong_streak');
    }

    if (m.familiaritySamples >= MIN_KNOWLEDGE_SAMPLES) {
      if (s.proficiencyTier === 'advanced' || s.proficiencyTier === 'broad') {
        rawDelta += 0.06;
        reasons.push('advanced_knowledge');
      } else if (s.proficiencyTier === 'everyday' && m.mistakeRate >= 0.22) {
        rawDelta -= 0.05;
        reasons.push('everyday_knowledge');
      }
    }

    const effectiveScale = m.consecutiveFails >= 2 ? Math.max(profile.confidence, 0.75) : profile.confidence;
    let delta = round2(clamp(rawDelta * effectiveScale, -cfg.maxDelta, cfg.maxDelta));

    if (m.consecutiveFails >= 2) {
      delta = Math.min(-Math.min(0.07, cfg.maxDelta), delta);
    }

    if (isTutorial) {
      delta = Math.min(0, delta);
      reasons.push('tutorial_floor');
    }

    let band: DifficultyBand = 'normal';
    if (delta <= -0.2) band = 'much_easier';
    else if (delta <= -0.07) band = 'easier';
    else if (delta >= 0.2) band = 'much_harder';
    else if (delta >= 0.07) band = 'harder';

    const starterAssists = isTutorial || band === 'much_easier' || m.consecutiveFails >= 2 ? 1 : 0;

    let preferredFamiliarity: FamiliarityMix = 'balanced';
    if (isTutorial || band === 'much_easier' || (s.proficiencyTier === 'everyday' && delta < 0)) {
      preferredFamiliarity = 'basic_heavy';
    } else if (band === 'easier' || s.proficiencyTier === 'everyday') {
      preferredFamiliarity = 'common_mix';
    } else if (band === 'much_harder' || (band === 'harder' && (s.proficiencyTier === 'advanced' || s.proficiencyTier === 'broad'))) {
      preferredFamiliarity = 'challenge_mix';
    }

    const hintSupport = round2(clamp(
      0.35 - delta * 1.4 + (s.assistAffinity === 'reliant' ? 0.15 : 0) + (m.consecutiveFails >= 2 ? 0.15 : 0),
      0,
      1,
    ));

    return {
      delta,
      multiplier: round2(clamp(1 + delta, 0.65, 1.35)),
      targetDifficulty: round2(clamp(baseDifficulty + delta, 0.05, 0.98)),
      band,
      starterAssists,
      preferredFamiliarity,
      hintSupport,
      confidence: profile.confidence,
      reasons,
    };
  }

  function emitSnapshot(save: Save, level?: number, includeKnowledge = false, prebuiltProfile?: PlayerProfile): void {
    if (!cfg.emitEvents) return;
    if (!options.track && !getTelemetryHandle()) return;
    const profile = prebuiltProfile ?? buildProfile(save);
    const adj = buildDifficultyAdjustment(profile, level !== undefined ? { level } : undefined);
    const meta: TelemetryMeta = {
      skill: profile.segments.skillTier,
      vocab: profile.segments.proficiencyTier,
      pace: profile.segments.pace,
      archetype: profile.segments.archetype,
      tags: profile.tags.slice(0, 4).join(','),
      streak: profile.metrics.maxStreak,
      diff: adj.delta,
      ...(level !== undefined && Number.isFinite(level)
        ? { level: Math.floor(level) }
        : { mistake_pct: Math.round(profile.metrics.mistakeRate * 100) }),
    };
    track('design:player_profile', meta);

    if (includeKnowledge && profile.metrics.familiaritySamples > 0) {
      track('design:player_knowledge', {
        tier: profile.segments.proficiencyTier,
        streak: profile.metrics.currentStreak,
        max_streak: profile.metrics.maxStreak,
        common_pct: Math.round(profile.metrics.commonRatio * 100),
        adv_pct: Math.round(profile.metrics.advancedRatio * 100),
        bonus: profile.metrics.bonusCount,
        solve_ms: profile.metrics.avgSolveMs,
        score: profile.metrics.proficiencyScore,
      });
    }
  }

  function recordSessionStart(signal: SessionStartSignal = {}): void {
    const save = load();
    const at = finiteNonNeg(signal.at, now());
    const hour = typeof signal.localHour === 'number' && Number.isFinite(signal.localHour)
      ? signal.localHour
      : localHour();
    if (save.lastSessionStartAt !== null && at > save.lastSessionStartAt) {
      pendingGapMs = at - save.lastSessionStartAt;
    } else {
      pendingGapMs = undefined;
    }
    save.sessionsCount += 1;
    save.lastSessionStartAt = at;
    save.playWindows[windowFromHour(hour)] += 1;
    persist(save);
  }

  function recordSessionEnd(durationMs: number): void {
    const save = load();
    const duration = finiteNonNeg(durationMs, 0);
    save.sessions.push({
      durationMs: duration,
      ...(pendingGapMs !== undefined ? { gapMs: pendingGapMs } : {}),
    });
    pendingGapMs = undefined;
    persist(save);
    emitSnapshot(save, undefined, true);
  }

  function recordMove(signal: MoveSignal): void {
    const save = load();
    const ok = signal.correct === true;
    const ms = typeof signal.solveMs === 'number' && Number.isFinite(signal.solveMs) && signal.solveMs > 0
      ? Math.round(signal.solveMs)
      : undefined;
    const fam = isValidFamiliarity(signal.familiarity) ? signal.familiarity : undefined;
    const bonus = signal.bonus === true;
    const assisted = signal.assisted === true;

    save.moves.push({
      ok,
      ...(ms !== undefined ? { ms } : {}),
      ...(assisted ? { assisted: true } : {}),
    });

    save.totals.moves += 1;
    save.pendingLevel.moves += 1;

    if (ok) {
      save.totals.correctMoves += 1;
      if (assisted) {
        pushStreakEnd(save);
      } else {
        save.currentStreak += 1;
        if (save.currentStreak > save.maxStreak) save.maxStreak = save.currentStreak;
      }
      if (fam) {
        save.totals.familiarity[fam] += 1;
        save.pendingLevel.familiarityMoves += 1;
      }
      if (bonus) {
        save.totals.bonus += 1;
        save.pendingLevel.bonus += 1;
      }
    } else {
      save.totals.mistakes += 1;
      save.pendingLevel.mistakes += 1;
      pushStreakEnd(save);
    }

    persist(save);
  }

  function recordHint(kind: 'hint' | 'booster' = 'hint'): void {
    const save = load();
    if (kind === 'booster') save.pendingLevel.boosters += 1;
    else save.pendingLevel.hints += 1;
    pushStreakEnd(save);
    persist(save);
  }

  function recordLevelAttempt(attempt: LevelAttemptSignal): PlayerProfile {
    const save = load();
    const pending = save.pendingLevel;
    const level = nonNegInt(attempt.level, 0);
    const durationMs = Math.round(finiteNonNeg(attempt.durationMs, 0));
    const moves = attempt.moves !== undefined ? nonNegInt(attempt.moves) : pending.moves;
    const mistakes = attempt.mistakes !== undefined ? nonNegInt(attempt.mistakes) : pending.mistakes;
    const hints = attempt.hintsUsed !== undefined ? nonNegInt(attempt.hintsUsed) : pending.hints;
    const boosters = attempt.boostersUsed !== undefined ? nonNegInt(attempt.boostersUsed) : pending.boosters;
    const retries = nonNegInt(attempt.retries, 0);
    const bonus = attempt.bonusCount !== undefined ? nonNegInt(attempt.bonusCount) : pending.bonus;

    // Fold only unrecorded deltas into totals so recordMove + recordLevelAttempt never double-count.
    const extraMoves = Math.max(0, moves - pending.moves);
    const extraMistakes = Math.max(0, mistakes - pending.mistakes);
    const extraBonus = Math.max(0, bonus - pending.bonus);

    save.totals.levels += 1;
    save.totals.moves += extraMoves;
    save.totals.mistakes += extraMistakes;
    save.totals.correctMoves += Math.max(0, extraMoves - extraMistakes);
    save.totals.bonus += extraBonus;

    if (attempt.result === 'complete') {
      save.consecutiveWins += 1;
      save.consecutiveFails = 0;
    } else if (attempt.result === 'fail') {
      save.consecutiveFails += 1;
      save.consecutiveWins = 0;
      pushStreakEnd(save);
    } else {
      save.consecutiveWins = 0;
      save.consecutiveFails = 0;
      pushStreakEnd(save);
    }

    save.levels.push({
      result: attempt.result,
      durationMs,
      hints,
      boosters,
      retries,
      bonus,
      ...(extraMoves > 0 ? { extraMoves } : {}),
      ...(extraMistakes > 0 ? { extraMistakes } : {}),
    });

    const hadFamiliarity = pending.familiarityMoves > 0;
    save.pendingLevel = emptyPending();
    persist(save);
    const profile = buildProfile(save);
    emitSnapshot(save, level, hadFamiliarity, profile);
    return profile;
  }

  function getPlayerProfile(): PlayerProfile {
    return buildProfile(load());
  }

  function getDifficultyAdjustment(context?: DifficultyContext): DifficultyAdjustment {
    return buildDifficultyAdjustment(buildProfile(load()), context);
  }

  function emitProfileSnapshot(level?: number): void {
    const save = load();
    emitSnapshot(save, level, true);
  }

  function resetProfile(): void {
    pendingGapMs = undefined;
    persist(freshSave(settings.gameId));
  }

  function onChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    recordSessionStart,
    recordSessionEnd,
    recordMove,
    recordHint,
    recordLevelAttempt,
    getPlayerProfile,
    getDifficultyAdjustment,
    emitProfileSnapshot,
    resetProfile,
    onChange,
  };
}

export const {
  recordSessionStart,
  recordSessionEnd,
  recordMove,
  recordHint,
  recordLevelAttempt,
  getPlayerProfile,
  getDifficultyAdjustment,
  emitProfileSnapshot,
  resetProfile,
  onChange,
} = createPlayerProfiler(config as PlayerProfileConfig);
