/** Shared versioned monetization policy, request/response, and feedback schemas.
 * Zero external dependencies so client SDK, server policy endpoint, and backend learning loop
 * validate against one single source of truth.
 */

export const MONETIZATION_SCHEMA_VERSION = 1 as const;

export const FEATURE_KEYS = [
  'sessionCountLog',
  'avgSessionDurationMin',
  'sessionGapHoursNorm',
  'sessionAgeMin',
  'levelLog',
  'winRate',
  'failRate',
  'quitRate',
  'retryRate',
  'consecutiveFailsNorm',
  'realPurchaseCountLog',
  'realSpendUsdLog',
  'daysSinceLastPurchaseNorm',
  'isPayer',
  'shopViewsLog',
  'shopClicksLog',
  'shopCancelRate',
  'rewardedOffersLog',
  'rewardedUptakeRate',
  'sessionInterstitialCount',
  'recentInterstitialDosePerHour',
  'postAdQuitRate',
  'postAdResumeRate',
  'sinceLastAdNorm',
  'lowCurrencyPressure',
  'platformIos',
  'platformAndroid',
  'platformWeb',
  'countryTier1',
  'countryTier2',
  'countryTier3',
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];
export type FeatureVector = Record<FeatureKey, number>;
export type WeightMap = Partial<Record<FeatureKey, number>>;

export const COUNTRY_FEATURE_KEYS: ReadonlySet<string> = new Set([
  'countryTier1',
  'countryTier2',
  'countryTier3',
]);

/** Country may contribute as a coarse context signal, never as the sole determinant. */
export const MAX_COUNTRY_WEIGHT = 0.65;
export const MAX_MODEL_WEIGHT = 6;
export const MIN_TECHNICAL_COOLDOWN_MS = 5_000;
/** Upper limit of every starter rule number (levels or minutes). */
export const MAX_STARTER_VALUE = 100_000;
/** Limits of the factor a learned policy may put on one player's starter numbers. */
export const MIN_STARTER_SCALE = 0.25;
export const MAX_STARTER_SCALE = 4;

export type PlatformKind = 'web' | 'ios' | 'android' | 'unity';
/** `standard` plays the game's starter rules and its fixed ad spacing for every player.
 * `adaptive` lets the learned policy decide per player; it may also move the starter numbers per player. */
export type MonetizationMode = 'standard' | 'adaptive';
export type RevenueSource = 'real' | 'fake';
export type PolicyMode = 'active' | 'shadow';
export type PolicySource = 'baseline' | 'remote-config' | 'backend-policy' | 'agent-learned' | 'rollback';
export type TreatmentArmKind = 'exploit' | 'explore' | 'holdout';
export type AcquisitionChannel = 'organic' | 'paid_ua' | 'cross_promo' | 'referral' | 'unknown';
export type PolicyTrigger =
  | 'first_launch'
  | 'session_start'
  | 'level_milestone'
  | 'purchase_change'
  | 'post_ad_behavior'
  | 'segment_shift'
  | 'ttl_refresh';

export interface PolicyArm {
  id: string;
  pacingScale: number;
  cooldownScale: number;
  iapBoost: number;
  /** Factor on the starter numbers of this arm's players. Left out, 1. */
  starterScale?: number;
}

export interface PolicyObjective {
  iapWeight: number;
  iaaWeight: number;
  churnPenalty: number;
  horizonDays: number;
  expectedUserLtvUsd: number;
}

export interface PolicyExperiment {
  holdoutRate: number;
  explorationRate: number;
  minSamples: number;
  minConfidence: number;
  arms: PolicyArm[];
}

/** A game's own starter rules, set in its config as `monetization.starter`. Standard mode plays these numbers for
 * every player. Adaptive mode lets the learned policy move them per player (`MonetizationPolicy.starter`).
 * A level rule holds while the player's level is at or below its number. 0 turns a rule off.
 */
export interface StarterPolicy {
  /** No ad of any kind, rewarded included. */
  adFreeLevels: number;
  /** The shop shows no offer that contains No Ads. */
  noAdsOfferFreeLevels: number;
  /** No interstitial up to this level... */
  interstitialFreeLevels: number;
  /** ...and none before this many minutes of total play time. Interstitials start once both limits have passed. */
  interstitialFreeMinutes: number;
}

/** The puzzle numbers: no interstitial through level 25 or in the first 25 minutes of play, no No Ads offer through level 10.
 * Another genre never gets them (`GENRE_NUMBERS`). */
export const DEFAULT_STARTER_POLICY: Readonly<StarterPolicy> = {
  adFreeLevels: 0,
  noAdsOfferFreeLevels: 10,
  interstitialFreeLevels: 25,
  interstitialFreeMinutes: 25,
};

/** Puzzle, adaptive mode: one player's lowest and highest interstitial start, where the game sets no `starterLimits` of its own. */
export const DEFAULT_STARTER_LIMITS = {
  min: { interstitialFreeLevels: 15, interstitialFreeMinutes: 15 },
  max: { interstitialFreeLevels: 40, interstitialFreeMinutes: 40 },
} as const satisfies { min: Partial<StarterPolicy>; max: Partial<StarterPolicy> };

/** A game's rules for interstitials, set per game as `monetization.interstitial`; what it leaves out comes from its genre. They live in the game, so
 * they hold in both modes, for the comparison group, and under every policy: a policy can never lift one.
 * Adaptive mode moves only `winsBetween`, with the player's own ad gap: a gap 1.5 times the game's asks 1.5 times the wins.
 */
export interface InterstitialRules {
  /** No interstitial in the player's first session. */
  firstSessionFree: boolean;
  /** The first wins of every session show none. */
  sessionFreeWins: number;
  /** Wins between two interstitials, by level. The last step at or below the player's level counts. Empty = no win count. */
  winsBetween: { fromLevel: number; wins: number }[];
  /** Interstitials per UTC day. A policy may ask for fewer. Null = no limit of the game's own. */
  maxPerDay: number | null;
  /** Only after a level the player won. Never after a loss, a retry or a quit. */
  afterWinOnly: boolean;
  /** A player who bought anything with real money sees none. */
  payersFree: boolean;
  /** Time since the last ad, rewarded included: the game's gap, and the shortest and longest gap for one player. */
  gapMs: { min: number; base: number; max: number };
}

/** The puzzle rules. */
export const BASE_INTERSTITIAL_RULES: Readonly<InterstitialRules> = {
  firstSessionFree: true,
  sessionFreeWins: 2,
  winsBetween: [
    { fromLevel: 1, wins: 7 },
    { fromLevel: 100, wins: 5 },
    { fromLevel: 200, wins: 3 },
  ],
  maxPerDay: 8,
  afterWinOnly: true,
  payersFree: true,
  gapMs: { min: 120_000, base: 180_000, max: 300_000 },
};

/** The numbers one genre starts with. Every row names where its numbers come from and when. */
export interface GenreNumbers {
  source: string;
  updated: string;
  /** Usual minutes of one run or level. Null or left out: not researched. */
  runMinutes?: number | null;
  /** First forced ad and first No Ads offer. */
  starter: Readonly<StarterPolicy>;
  /** Left out, the game's own numbers are the limits. */
  starterLimits?: { min: Partial<StarterPolicy>; max: Partial<StarterPolicy> };
  /** Gap, wins between two forced ads and daily limit. */
  interstitial: Readonly<InterstitialRules>;
  /** Rewarded ads and the level each placement opens at. The game's config sets them in its `ads` block. */
  rewarded?: { firstLevel: number; cooldownMs: number; placements: Record<string, number>; dailyCap?: { count: number; fromLevel: number } };
  packs?: {
    starterPackFromLevel: number;
    /** Minutes of play each coin pack is worth, by the coins the player sees (the same amounts in every genre).
     * The player never sees the minutes. Null: not researched, so the game's own economy plan sets them. */
    coinPackMinutes: Readonly<Record<500 | 1000 | 2500, number>> | null;
  };
}

const PUZZLE_NUMBERS: GenreNumbers = {
  source: 'onGame puzzle rules, references/ad-rules.md section 1',
  updated: '2026-12-24',
  runMinutes: null,
  starter: DEFAULT_STARTER_POLICY,
  starterLimits: DEFAULT_STARTER_LIMITS,
  interstitial: BASE_INTERSTITIAL_RULES,
  rewarded: { firstLevel: 1, cooldownMs: 0, placements: { double: 11 }, dailyCap: { count: 5, fromLevel: 54 } },
  packs: { starterPackFromLevel: 25, coinPackMinutes: null },
};

/** A row from measured games (genre-research.mjs): the first forced ad and the gap, no earlier and no shorter than its usual value.
 * Wins between ads, a daily limit and the No Ads offer's level are not known in any of these genres. So the first two
 * have no rule, and the offer stays hidden until the owner sets its level. Never after a loss is our choice. */
const measured = (firstAd: { level?: number; minutes?: number }, min: number, base: number, max: number): GenreNumbers => ({
  source: 'published games of the genre, monetization/genre-research.mjs',
  updated: '2026-12-30',
  starter: {
    adFreeLevels: 0,
    noAdsOfferFreeLevels: MAX_STARTER_VALUE,
    interstitialFreeLevels: (firstAd.level ?? 1) - 1,
    interstitialFreeMinutes: firstAd.minutes ?? 0,
  },
  interstitial: {
    firstSessionFree: true, sessionFreeWins: 0, winsBetween: [], maxPerDay: null, afterWinOnly: true, payersFree: true,
    gapMs: { min: min * 1000, base: base * 1000, max: max * 1000 },
  },
});

/** The genres that start with forced-ad numbers. A genre without a row shows no forced ad until its owner sets them.
 * Never copy a row to another genre. A kind of puzzle starts with the puzzle numbers; its own ranges are a suggestion. */
export const GENRE_NUMBERS: Readonly<Record<string, GenreNumbers>> = {
  puzzle: PUZZLE_NUMBERS,
  'sort-puzzle': PUZZLE_NUMBERS,
  'match-puzzle': PUZZLE_NUMBERS,
  'block-puzzle': PUZZLE_NUMBERS,
  'word-puzzle': PUZZLE_NUMBERS,
  'path-puzzle': PUZZLE_NUMBERS,
  'physics-puzzle': PUZZLE_NUMBERS,
  'ball-smash': PUZZLE_NUMBERS,
  destruction: measured({ level: 6, minutes: 3 }, 60, 120, 180),
  shooter: measured({ level: 6, minutes: 40 }, 120, 240, 250),
  cooking: measured({ level: 8 }, 60, 60, 180),
  idle: measured({ minutes: 10 }, 60, 90, 180),
  conquest: measured({ level: 5 }, 60, 60, 180),
  tower: measured({ minutes: 40 }, 100, 115, 150),
};

/** Breaks that follow a loss or a player's own way out. `afterWinOnly` allows no interstitial there. */
export const NOT_A_WIN_PLACEMENTS: ReadonlySet<string> = new Set(['level_fail', 'retry', 'quit']);

/** Adaptive mode: how the learned policy moves a game's starter numbers for one player.
 * A player's numbers are the game's numbers times a factor inside [MIN_STARTER_SCALE, MAX_STARTER_SCALE].
 */
export interface StarterAdaptation {
  /** Factor for a player with average behaviour. 1 keeps the game's numbers. The learning loop moves it. */
  scale: number;
  /** How far a player's own behaviour moves their factor: up when ads may drive them away or they are a likely
   * payer, down when they tolerate ads. 0 gives every player the same numbers. */
  playerWeight: number;
}

/** Decisions a starter rule blocked. The rule is part of the player's arm, so these still count for that arm. */
export const STARTER_BLOCK_REASONS: ReadonlySet<string> = new Set(['starter_ad_free', 'starter_interstitial']);

export interface PolicyGuardrails {
  sessionWarmupMs: number;
  minInterstitialCooldownMs: number;
  maxInterstitialCooldownMs: number;
  naturalTransitions: string[];
  noAdsEntitlements: string[];
  /** First level with the No Ads offer for this player. Below the game's own first level for a player who behaves like No Ads buyers. */
  noAdsFirstLevel?: number;
  rewardedFirstLevel: number;
  rewardedPlacements: Record<string, number>;
  rewardedDailyCap?: { count: number; fromLevel: number };
  /** Null/omitted means no arbitrary low fixed ceiling; pacing adapts dynamically. */
  maxDailyInterstitials: number | null;
  postAdObservationWindowMs: number;
  abandonGraceMs: number;
  abandonWindowMs: number;
}

export interface LinearModelParams {
  bias: number;
  weights: WeightMap;
}

export interface AdRevenueModelParams extends LinearModelParams {
  baseEcpmUsd: number;
  minEcpmUsd: number;
  maxEcpmUsd: number;
}

export interface ChurnModelParams extends LinearModelParams {
  /** Marginal log-odds churn shift per unit of interstitial ad dose. */
  adDoseWeight: number;
}

export interface PolicyModels {
  iapPropensity: LinearModelParams;
  adRevenue: AdRevenueModelParams;
  churnRisk: ChurnModelParams;
}

export interface PolicyPacing {
  baseInterstitialCooldownMs: number;
  minNetLtvUtility: number;
  payerProtectionStrength: number;
  highToleranceBoost: number;
  rewardedPriorityThreshold: number;
  iapOfferPriorityWeights: {
    propensity: number;
    lowCoins: number;
    failStreak: number;
    shopInterest: number;
    recencyDecay: number;
  };
}

export interface PolicyReevaluation {
  onFirstLaunch: boolean;
  onSessionStart: boolean;
  levelMilestoneStep: number;
  onPurchaseChange: boolean;
  onPostAdExitSpike: boolean;
  minIntervalMs: number;
  maxRequestsPerSession: number;
  maxRequestsPerDay: number;
  ttlMs: number;
}

export interface CohortPolicyOverride {
  id: string;
  cohortPrefix: string;
  baseInterstitialCooldownMs?: number;
  minNetLtvUtility?: number;
  payerProtectionStrength?: number;
  highToleranceBoost?: number;
  adDoseWeight?: number;
}

export interface MonetizationPolicy {
  schemaVersion: 1;
  policyId: string;
  revision: string;
  parentRevision?: string;
  gameId: string;
  issuedAt: number;
  expiresAt: number;
  source: PolicySource;
  reason: string;
  mode: PolicyMode;
  rolloutPercent: number;
  objective: PolicyObjective;
  experiment: PolicyExperiment;
  guardrails: PolicyGuardrails;
  models: PolicyModels;
  pacing: PolicyPacing;
  reevaluation: PolicyReevaluation;
  /** Left out, every player keeps the game's starter numbers. */
  starter?: StarterAdaptation;
  cohorts?: CohortPolicyOverride[];
}

export interface OwnerGuardrailBounds {
  gameId?: string;
  minInterstitialCooldownMs?: number;
  maxDailyInterstitialsCap?: number | null;
  maxHoldoutRate?: number;
  maxExplorationRate?: number;
}

export interface PolicyFetchSignals {
  levelsPlayed: number;
  sessionsCount: number;
  winRate: number;
  failRate: number;
  quitRate: number;
  retryRate: number;
  realPurchaseCount: number;
  realSpendUsd: number;
  shopViews: number;
  shopClicks: number;
  rewardedOffers: number;
  rewardedCompletions: number;
  sessionInterstitialCount: number;
  postAdQuitRate: number;
  avgSessionDurationMs: number;
  daysSinceInstall: number;
  lowCurrencyPressure?: number;
  /** The player owns No Ads. Their behaviour still counts, so similar players can be found. */
  noAdsOwned?: boolean;
}

export interface PolicyFetchContext {
  platform: PlatformKind;
  country?: string;
  acquisitionChannel?: AcquisitionChannel;
  appVersion?: string;
}

export interface PolicyFetchRequest {
  schemaVersion: 1;
  requestId: string;
  gameId: string;
  installId: string;
  deviceId?: string;
  trigger: PolicyTrigger;
  currentPolicyRevision?: string;
  context: PolicyFetchContext;
  signals: PolicyFetchSignals;
}

export interface PolicyFetchResponse {
  schemaVersion: 1;
  requestId: string;
  status: 'ok' | 'not_modified';
  policy?: MonetizationPolicy;
  cacheUntil: number;
  cohortKey: string;
}

export type PostAdOutcomeKind =
  | 'resumed_action'
  | 'brief_background_resumed'
  | 'inferred_post_ad_quit'
  | 'session_end_after_ad';

export type OutcomeInferenceSource =
  | 'action'
  | 'resume'
  | 'next_launch_heartbeat'
  | 'session_end';

interface FeedbackEventBase {
  eventId: string;
  gameId: string;
  /** Random id this SDK creates once per install. */
  installId: string;
  /** Id the game passes in (vendor, advertising or attribution id). It groups one player's data across installs. */
  deviceId?: string;
  at: number;
  cohortKey: string;
  /** The player owns No Ads. Their events still go out. */
  noAds: boolean;
}

export interface DecisionFeedbackEvent extends FeedbackEventBase {
  type: 'monetization_decision';
  decisionId: string;
  policyId: string;
  policyRevision: string;
  treatment: TreatmentArmKind;
  armId: string;
  propensity: number;
  format: 'interstitial' | 'rewarded' | 'iap_offer';
  placement: string;
  allow: boolean;
  guardrailBlocked?: string;
  effectiveCooldownMs: number;
  iapPropensity: number;
  expectedAdRevenueUsd: number;
  churnRisk: number;
  adInducedChurnDelta: number;
  netLtvUtility: number;
  confidence: number;
}

export interface AdExposureFeedbackEvent extends FeedbackEventBase {
  type: 'ad_exposure';
  exposureId: string;
  decisionId: string;
  policyId: string;
  policyRevision: string;
  treatment: TreatmentArmKind;
  armId: string;
  propensity: number;
  format: 'interstitial' | 'rewarded';
  placement: string;
  sinceLastAdMs: number | null;
  sessionInterstitialCount: number;
  revenueSource: RevenueSource;
  shown: boolean;
  completed?: boolean;
}

export interface AdImpressionFeedbackEvent extends FeedbackEventBase {
  type: 'ad_impression';
  exposureId: string;
  decisionId: string;
  policyId: string;
  policyRevision: string;
  treatment: TreatmentArmKind;
  armId: string;
  propensity: number;
  format: 'interstitial' | 'rewarded';
  placement: string;
  revenueSource: RevenueSource;
  revenueUsd: number;
  /** Ad income the adapter reported in its own currency, never converted. `revenueUsd` is 0 when the
   * currency is not USD: no rate is invented on the device. */
  revenueAmount?: number;
  revenueCurrency?: string;
  ecpmUsd?: number;
  network?: string;
  currency?: string;
}

/** What the network paid for one ad, as it reported it. A paid report may arrive after the ad closed.
 * `exposureId` names the ad. It is absent when the adapter reported income before the ad was recorded. */
export interface AdRevenueFeedbackEvent extends FeedbackEventBase,
  Partial<Pick<AdImpressionFeedbackEvent, 'exposureId' | 'decisionId' | 'policyId' | 'policyRevision' | 'treatment' | 'armId' | 'propensity'>> {
  type: 'ad_revenue';
  placement: string;
  format: 'interstitial' | 'rewarded';
  /** The paid amount in `currency`, as the network reported it. Never converted. */
  amount: number;
  /** ISO 4217 code of the payment currency. */
  currency: string;
  /** `amount` when it is in USD, else 0: no rate is invented on the device. */
  revenueUsd: number;
  network?: string;
  revenueSource: RevenueSource;
}

export interface AdOutcomeFeedbackEvent extends FeedbackEventBase {
  type: 'ad_outcome';
  exposureId: string;
  decisionId: string;
  policyId: string;
  policyRevision: string;
  treatment: TreatmentArmKind;
  armId: string;
  propensity: number;
  placement: string;
  outcome: PostAdOutcomeKind;
  inferredBy: OutcomeInferenceSource;
  sinceLastAdMs: number | null;
  timeToOutcomeMs: number;
  nextLevelStarted: boolean;
  revenueSource: RevenueSource;
}

export interface PurchaseFeedbackEvent extends FeedbackEventBase {
  type: 'purchase_event';
  transactionId: string;
  sku: string;
  productKind: 'consumable' | 'entitlement';
  entitlement?: string;
  revenueSource: RevenueSource;
  revenueUsd: number;
  currency: string;
  /** A store test or sandbox purchase: it never counts as real revenue. */
  test?: boolean;
  policyId?: string;
  decisionId?: string;
  treatment?: TreatmentArmKind;
  armId?: string;
  propensity?: number;
  policyRevision?: string;
}

export interface ReturnObservationFeedbackEvent extends FeedbackEventBase {
  type: 'return_observation';
  dayBucket: 1 | 3 | 7 | 30;
  returned: boolean;
  attributedPolicyId?: string;
  policyRevision?: string;
  attributedDecisionId?: string;
  attributedTreatment?: TreatmentArmKind;
  attributedArmId?: string;
  attributedPropensity?: number;
  avgDailyAdDose: number;
}

/** One behaviour snapshot per session start, in both modes and for No Ads owners too. */
export interface PlayerSignalsFeedbackEvent extends FeedbackEventBase {
  type: 'player_signals';
  mode: MonetizationMode;
  level: number;
  playTimeMin: number;
  platform: PlatformKind;
  country?: string;
  signals: PolicyFetchSignals;
}

export type MonetizationFeedbackEvent =
  | PlayerSignalsFeedbackEvent
  | DecisionFeedbackEvent
  | AdExposureFeedbackEvent
  | AdImpressionFeedbackEvent
  | AdRevenueFeedbackEvent
  | AdOutcomeFeedbackEvent
  | PurchaseFeedbackEvent
  | ReturnObservationFeedbackEvent;

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; code: string; errors: string[] };

const FEATURE_KEY_SET: ReadonlySet<string> = new Set(FEATURE_KEYS);
const SAFE_ID = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;
const SAFE_SHORT_CODE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
const ISO_COUNTRY = /^[A-Z]{2}$/;
/** Shape of an install id and of a device id a game passes in. */
export const DEVICE_ID = /^[a-zA-Z0-9._:-]{6,128}$/;
const PLATFORMS: ReadonlySet<string> = new Set(['web', 'ios', 'android', 'unity']);
const ACQUISITION_CHANNELS: ReadonlySet<string> = new Set(['organic', 'paid_ua', 'cross_promo', 'referral', 'unknown']);
const POLICY_TRIGGERS: ReadonlySet<string> = new Set([
  'first_launch',
  'session_start',
  'level_milestone',
  'purchase_change',
  'post_ad_behavior',
  'segment_shift',
  'ttl_refresh',
]);
const POLICY_SOURCES: ReadonlySet<string> = new Set([
  'baseline',
  'remote-config',
  'backend-policy',
  'agent-learned',
  'rollback',
]);
const POLICY_MODES: ReadonlySet<string> = new Set(['active', 'shadow']);

const FORBIDDEN_CLIENT_FIELDS: ReadonlySet<string> = new Set([
  'prompt',
  'systemPrompt',
  'system_prompt',
  'userPrompt',
  'messages',
  'model',
  'provider',
  'url',
  'endpoint',
  'baseUrl',
  'base_url',
  'apiKey',
  'api_key',
  'tools',
  'temperature',
  'maxTokens',
  'max_tokens',
  'objective',
  'gameObjective',
  'guardrails',
  'policyOverride',
  'authorization',
]);

const ALLOWED_REQUEST_KEYS: ReadonlySet<string> = new Set([
  'schemaVersion',
  'requestId',
  'gameId',
  'installId',
  'deviceId',
  'trigger',
  'currentPolicyRevision',
  'context',
  'signals',
]);

const ALLOWED_CONTEXT_KEYS: ReadonlySet<string> = new Set([
  'platform',
  'country',
  'acquisitionChannel',
  'appVersion',
]);

const ALLOWED_SIGNAL_KEYS: ReadonlySet<string> = new Set([
  'levelsPlayed',
  'sessionsCount',
  'winRate',
  'failRate',
  'quitRate',
  'retryRate',
  'realPurchaseCount',
  'realSpendUsd',
  'shopViews',
  'shopClicks',
  'rewardedOffers',
  'rewardedCompletions',
  'sessionInterstitialCount',
  'postAdQuitRate',
  'avgSessionDurationMs',
  'daysSinceInstall',
  'lowCurrencyPressure',
  'noAdsOwned',
]);

const TIER1_COUNTRIES: ReadonlySet<string> = new Set(['US', 'CA', 'GB', 'AU', 'NZ', 'CH', 'NO', 'JP', 'KR', 'DE']);
const TIER2_COUNTRIES: ReadonlySet<string> = new Set(['FR', 'NL', 'SE', 'DK', 'FI', 'IE', 'AT', 'SG', 'ES', 'IT', 'TW', 'AE', 'SA', 'IL', 'PL']);

export const DAY_MS = 86_400_000;

/** Owning any of these always removes ads. A policy or the owner may add ids, never remove these. */
export const BUILT_IN_NO_ADS_ENTITLEMENTS: readonly string[] = ['no_ads', 'no-ads', 'remove_ads', 'ad_free'];

export function dayBucket(ts: number): number {
  return Math.floor(ts / DAY_MS);
}

export function round4(v: number): number {
  return Math.round(v * 10_000) / 10_000;
}

export function isPostAdQuitOutcome(outcome: PostAdOutcomeKind): boolean {
  return outcome === 'inferred_post_ad_quit' || outcome === 'session_end_after_ad';
}

export function formatCohortKey(
  platform: PlatformKind,
  country: string | undefined,
  realPurchaseCount: number,
): string {
  const payer = realPurchaseCount > 0 ? 'payer' : 'nonpayer';
  return `${platform}:t${countryToTier(country)}:${payer}`;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function sigmoid(x: number): number {
  const z = clamp(x, -20, 20);
  return 1 / (1 + Math.exp(-z));
}

export function dotProduct(weights: WeightMap, features: FeatureVector): number {
  let sum = 0;
  for (const key in weights) {
    const w = weights[key as FeatureKey];
    if (typeof w === 'number' && Number.isFinite(w)) {
      sum += w * (features[key as FeatureKey] ?? 0);
    }
  }
  return sum;
}

export function countryToTier(country?: string): 1 | 2 | 3 {
  if (!country) return 2;
  const code = country.trim().toUpperCase();
  if (TIER1_COUNTRIES.has(code)) return 1;
  if (TIER2_COUNTRIES.has(code)) return 2;
  return 3;
}

function isFiniteRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isIntRange(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

/** Fills a game's starter rules with the defaults. A missing or invalid number keeps its default. */
export function resolveStarterPolicy(
  input: Partial<StarterPolicy> = {},
  defaults: Readonly<StarterPolicy> = DEFAULT_STARTER_POLICY,
): StarterPolicy {
  const out: StarterPolicy = { ...defaults };
  for (const key of Object.keys(out) as (keyof StarterPolicy)[]) {
    const value = input[key];
    const valid = key === 'interstitialFreeMinutes' ? isFiniteRange : isIntRange;
    if (valid(value, 0, MAX_STARTER_VALUE)) out[key] = value;
  }
  return out;
}

/** Fills a game's interstitial rules with its genre's rules. A missing or invalid value keeps the base value. */
export function resolveInterstitialRules(
  input: Partial<InterstitialRules> = {},
  base: Readonly<InterstitialRules> = BASE_INTERSTITIAL_RULES,
): InterstitialRules {
  const flag = (value: unknown, own: boolean): boolean => (typeof value === 'boolean' ? value : own);
  const steps = input.winsBetween;
  const gap = input.gapMs;
  const validGap = isRecord(gap) && [gap.min, gap.base, gap.max].every((ms) => isIntRange(ms, MIN_TECHNICAL_COOLDOWN_MS, 3_600_000))
    && gap.min <= gap.base && gap.base <= gap.max;
  const validSteps = Array.isArray(steps) && steps.length <= 20 && steps.every((s, i) =>
    isIntRange(s?.fromLevel, 1, MAX_STARTER_VALUE) && isIntRange(s.wins, 1, 1000) && (i === 0 || s.fromLevel > steps[i - 1].fromLevel));
  return {
    firstSessionFree: flag(input.firstSessionFree, base.firstSessionFree),
    sessionFreeWins: isIntRange(input.sessionFreeWins, 0, 1000) ? input.sessionFreeWins : base.sessionFreeWins,
    winsBetween: (validSteps ? steps : base.winsBetween).map((s) => ({ ...s })),
    maxPerDay: input.maxPerDay === null || isIntRange(input.maxPerDay, 1, 500) ? input.maxPerDay : base.maxPerDay,
    afterWinOnly: flag(input.afterWinOnly, base.afterWinOnly),
    payersFree: flag(input.payersFree, base.payersFree),
    gapMs: { ...(validGap ? gap : base.gapMs) },
  };
}

/** The numbers a genre without a row needs from its owner before it shows forced ads. install.mjs keeps a copy. */
export const FORCED_AD_NUMBERS = {
  starter: ['interstitialFreeLevels', 'interstitialFreeMinutes'],
  interstitial: ['sessionFreeWins', 'winsBetween', 'maxPerDay', 'gapMs'],
} as const;

/** A genre without a row: no forced ad and no No Ads offer. */
const UNRESEARCHED: Pick<GenreNumbers, 'starter' | 'interstitial' | 'starterLimits'> = {
  starter: { adFreeLevels: 0, noAdsOfferFreeLevels: MAX_STARTER_VALUE, interstitialFreeLevels: MAX_STARTER_VALUE, interstitialFreeMinutes: MAX_STARTER_VALUE },
  interstitial: {
    firstSessionFree: true, sessionFreeWins: 0, winsBetween: [], maxPerDay: null, afterWinOnly: true, payersFree: true,
    gapMs: { min: 3_600_000, base: 3_600_000, max: 3_600_000 },
  },
};

/** One game's ad numbers: its genre's row, with the game's own numbers on top.
 * `forcedAds` is false for a genre without a row until its owner sets every number in `FORCED_AD_NUMBERS`.
 * `noAdsOffer` is false while the row does not know the offer's level, until the owner sets `noAdsOfferFreeLevels`.
 * No genre at all is a config from before genres: it keeps the numbers it always had.
 */
export function resolveGenreNumbers(
  genre = 'puzzle',
  ownStarter: Partial<StarterPolicy> = {},
  ownInterstitial: Partial<InterstitialRules> = {},
): { starter: StarterPolicy; starterLimits?: GenreNumbers['starterLimits']; interstitial: InterstitialRules; forcedAds: boolean; noAdsOffer: boolean } {
  const researched = Object.prototype.hasOwnProperty.call(GENRE_NUMBERS, genre);
  const base = researched ? GENRE_NUMBERS[genre] : UNRESEARCHED;
  return {
    starter: resolveStarterPolicy(ownStarter, base.starter),
    starterLimits: base.starterLimits,
    interstitial: resolveInterstitialRules(ownInterstitial, base.interstitial),
    forcedAds: researched || (FORCED_AD_NUMBERS.starter.every((key) => ownStarter[key] !== undefined)
      && FORCED_AD_NUMBERS.interstitial.every((key) => ownInterstitial[key] !== undefined)),
    noAdsOffer: base.starter.noAdsOfferFreeLevels < MAX_STARTER_VALUE || ownStarter.noAdsOfferFreeLevels !== undefined,
  };
}

function checkAllowedKeys(
  obj: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  label: string,
): { ok: false; code: string; errors: string[] } | null {
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_CLIENT_FIELDS.has(key)) {
      return { ok: false, code: 'FORBIDDEN_CLIENT_FIELD', errors: [`${label} may not supply forbidden field: ${key}`] };
    }
    if (!allowed.has(key)) {
      return { ok: false, code: 'UNKNOWN_FIELD', errors: [`unknown ${label} field: ${key}`] };
    }
  }
  return null;
}

const SIGNAL_RANGES: readonly [keyof PolicyFetchSignals, number, number][] = [
  ['levelsPlayed', 0, 100_000],
  ['sessionsCount', 0, 100_000],
  ['winRate', 0, 1],
  ['failRate', 0, 1],
  ['quitRate', 0, 1],
  ['retryRate', 0, 100],
  ['realPurchaseCount', 0, 10_000],
  ['realSpendUsd', 0, 100_000],
  ['shopViews', 0, 100_000],
  ['shopClicks', 0, 100_000],
  ['rewardedOffers', 0, 100_000],
  ['rewardedCompletions', 0, 100_000],
  ['sessionInterstitialCount', 0, 1_000],
  ['postAdQuitRate', 0, 1],
  ['avgSessionDurationMs', 0, DAY_MS],
  ['daysSinceInstall', 0, 3_650],
];

function validateWeights(weights: unknown, label: string, errors: string[]): void {
  if (!isRecord(weights)) {
    errors.push(`${label}.weights must be an object`);
    return;
  }
  let countryWeightAbsSum = 0;
  let nonCountryWeightCount = 0;
  for (const [key, val] of Object.entries(weights)) {
    if (!FEATURE_KEY_SET.has(key)) {
      errors.push(`${label}.weights has unknown feature key: ${key}`);
      continue;
    }
    if (!isFiniteRange(val, -MAX_MODEL_WEIGHT, MAX_MODEL_WEIGHT)) {
      errors.push(`${label}.weights.${key} must be a finite number in [-${MAX_MODEL_WEIGHT}, ${MAX_MODEL_WEIGHT}]`);
      continue;
    }
    if (COUNTRY_FEATURE_KEYS.has(key)) {
      if (Math.abs(val) > MAX_COUNTRY_WEIGHT) {
        errors.push(`${label}.weights.${key} exceeds MAX_COUNTRY_WEIGHT (${MAX_COUNTRY_WEIGHT})`);
      }
      countryWeightAbsSum += Math.abs(val);
    } else if (Math.abs(val) > 0) {
      nonCountryWeightCount += 1;
    }
  }
  if (countryWeightAbsSum > 0 && nonCountryWeightCount === 0) {
    errors.push(`${label}.weights cannot rely solely on country features`);
  }
}

export function validateMonetizationPolicy(
  input: unknown,
  ownerBounds: OwnerGuardrailBounds = {},
): ValidationResult<MonetizationPolicy> {
  const errors: string[] = [];
  if (!isRecord(input)) {
    return { ok: false, code: 'INVALID_POLICY', errors: ['policy must be an object'] };
  }
  if (input.schemaVersion !== MONETIZATION_SCHEMA_VERSION) errors.push('schemaVersion must be 1');
  if (typeof input.policyId !== 'string' || !SAFE_ID.test(input.policyId)) errors.push('invalid policyId');
  if (typeof input.revision !== 'string' || !SAFE_SHORT_CODE.test(input.revision)) errors.push('invalid revision');
  if (input.parentRevision !== undefined && (typeof input.parentRevision !== 'string' || !SAFE_SHORT_CODE.test(input.parentRevision))) {
    errors.push('invalid parentRevision');
  }
  if (typeof input.gameId !== 'string' || !SAFE_ID.test(input.gameId)) errors.push('invalid gameId');
  if (ownerBounds.gameId && input.gameId !== ownerBounds.gameId) errors.push('policy gameId does not match owner scope');
  if (!isFiniteRange(input.issuedAt, 0, Number.MAX_SAFE_INTEGER)) errors.push('invalid issuedAt');
  if (!isFiniteRange(input.expiresAt, 1, Number.MAX_SAFE_INTEGER) || (typeof input.issuedAt === 'number' && (input.expiresAt as number) <= input.issuedAt)) {
    errors.push('expiresAt must be greater than issuedAt');
  }
  if (typeof input.source !== 'string' || !POLICY_SOURCES.has(input.source)) errors.push('invalid policy source');
  if (typeof input.reason !== 'string' || !SAFE_ID.test(input.reason)) errors.push('invalid policy reason');
  if (typeof input.mode !== 'string' || !POLICY_MODES.has(input.mode)) errors.push('invalid policy mode');
  if (!isFiniteRange(input.rolloutPercent, 0, 100)) errors.push('rolloutPercent must be in [0, 100]');

  // Objective
  const obj = input.objective;
  if (!isRecord(obj)) {
    errors.push('objective must be an object');
  } else {
    if (!isFiniteRange(obj.iapWeight, 0, 20)) errors.push('objective.iapWeight out of range');
    if (!isFiniteRange(obj.iaaWeight, 0, 20)) errors.push('objective.iaaWeight out of range');
    if ((obj.iapWeight as number) === 0 && (obj.iaaWeight as number) === 0) errors.push('objective iapWeight and iaaWeight cannot both be 0');
    if (!isFiniteRange(obj.churnPenalty, 0, 20)) errors.push('objective.churnPenalty out of range');
    if (!isFiniteRange(obj.horizonDays, 1, 90)) errors.push('objective.horizonDays must be in [1, 90]');
    if (!isFiniteRange(obj.expectedUserLtvUsd, 0.01, 500)) errors.push('objective.expectedUserLtvUsd out of range');
  }

  // Experiment
  const exp = input.experiment;
  if (!isRecord(exp)) {
    errors.push('experiment must be an object');
  } else {
    const maxHoldout = ownerBounds.maxHoldoutRate ?? 0.3;
    const maxExplore = ownerBounds.maxExplorationRate ?? 0.5;
    if (!isFiniteRange(exp.holdoutRate, 0, maxHoldout)) errors.push(`experiment.holdoutRate must be in [0, ${maxHoldout}]`);
    if (!isFiniteRange(exp.explorationRate, 0, maxExplore)) errors.push(`experiment.explorationRate must be in [0, ${maxExplore}]`);
    if (typeof exp.holdoutRate === 'number' && typeof exp.explorationRate === 'number' && exp.holdoutRate + exp.explorationRate > 0.6) {
      errors.push('experiment.holdoutRate + explorationRate must be <= 0.6');
    }
    if (!isIntRange(exp.minSamples, 1, 1000)) {
      errors.push('experiment.minSamples must be integer in [1, 1000]');
    }
    if (!isFiniteRange(exp.minConfidence, 0, 1)) errors.push('experiment.minConfidence must be in [0, 1]');
    if (!Array.isArray(exp.arms) || exp.arms.length < 1 || exp.arms.length > 12) {
      errors.push('experiment.arms must have 1..12 entries');
    } else {
      const armIds = new Set<string>();
      for (const arm of exp.arms) {
        if (!isRecord(arm) || typeof arm.id !== 'string' || !SAFE_SHORT_CODE.test(arm.id) || armIds.has(arm.id)) {
          errors.push('invalid or duplicate experiment arm id');
          continue;
        }
        armIds.add(arm.id);
        if (!isFiniteRange(arm.pacingScale, 0.25, 4)) errors.push(`arm ${arm.id} pacingScale out of range`);
        if (!isFiniteRange(arm.cooldownScale, 0.25, 4)) errors.push(`arm ${arm.id} cooldownScale out of range`);
        if (!isFiniteRange(arm.iapBoost, -1, 2)) errors.push(`arm ${arm.id} iapBoost out of range`);
        if (arm.starterScale !== undefined && !isFiniteRange(arm.starterScale, 0.5, 2)) errors.push(`arm ${arm.id} starterScale out of range`);
      }
    }
  }

  // Guardrails
  const g = input.guardrails;
  if (!isRecord(g)) {
    errors.push('guardrails must be an object');
  } else {
    if (!isFiniteRange(g.sessionWarmupMs, 0, 600_000)) errors.push('guardrails.sessionWarmupMs out of range');
    const minFloor = Math.max(MIN_TECHNICAL_COOLDOWN_MS, ownerBounds.minInterstitialCooldownMs ?? MIN_TECHNICAL_COOLDOWN_MS);
    if (!isFiniteRange(g.minInterstitialCooldownMs, minFloor, 3_600_000)) {
      errors.push(`guardrails.minInterstitialCooldownMs must be >= ${minFloor}`);
    }
    if (!isFiniteRange(g.maxInterstitialCooldownMs, MIN_TECHNICAL_COOLDOWN_MS, 7_200_000) ||
      (typeof g.minInterstitialCooldownMs === 'number' && (g.maxInterstitialCooldownMs as number) < g.minInterstitialCooldownMs)) {
      errors.push('guardrails.maxInterstitialCooldownMs must be >= minInterstitialCooldownMs');
    }
    if (!Array.isArray(g.naturalTransitions) || g.naturalTransitions.length === 0 || g.naturalTransitions.length > 20 ||
      !g.naturalTransitions.every((t) => typeof t === 'string' && SAFE_SHORT_CODE.test(t))) {
      errors.push('guardrails.naturalTransitions must be a non-empty list of placement codes');
    }
    if (!Array.isArray(g.noAdsEntitlements) || g.noAdsEntitlements.length === 0 ||
      !g.noAdsEntitlements.every((e) => typeof e === 'string' && SAFE_SHORT_CODE.test(e))) {
      errors.push('guardrails.noAdsEntitlements must be a non-empty list of entitlement ids');
    }
    if (g.noAdsFirstLevel !== undefined && !isIntRange(g.noAdsFirstLevel, 1, Number.MAX_SAFE_INTEGER)) {
      errors.push('guardrails.noAdsFirstLevel must be integer >= 1');
    }
    if (!isIntRange(g.rewardedFirstLevel, 1, Number.MAX_SAFE_INTEGER)) {
      errors.push('guardrails.rewardedFirstLevel must be integer >= 1');
    }
    if (!isRecord(g.rewardedPlacements) ||
      !Object.entries(g.rewardedPlacements).every(([k, v]) => SAFE_SHORT_CODE.test(k) && isIntRange(v, 1, Number.MAX_SAFE_INTEGER))) {
      errors.push('guardrails.rewardedPlacements must map placement codes to level >= 1');
    }
    if (g.rewardedDailyCap !== undefined) {
      if (!isRecord(g.rewardedDailyCap) || !isIntRange(g.rewardedDailyCap.count, 1, Number.MAX_SAFE_INTEGER) ||
        !isIntRange(g.rewardedDailyCap.fromLevel, 1, Number.MAX_SAFE_INTEGER)) {
        errors.push('guardrails.rewardedDailyCap invalid');
      }
    }
    if (g.maxDailyInterstitials !== null && !isIntRange(g.maxDailyInterstitials, 1, 500)) {
      errors.push('guardrails.maxDailyInterstitials must be null or integer in [1, 500]');
    }
    if (ownerBounds.maxDailyInterstitialsCap != null) {
      if (g.maxDailyInterstitials === null || (typeof g.maxDailyInterstitials === 'number' && g.maxDailyInterstitials > ownerBounds.maxDailyInterstitialsCap)) {
        errors.push(`guardrails.maxDailyInterstitials exceeds owner cap (${ownerBounds.maxDailyInterstitialsCap})`);
      }
    }
    if (!isFiniteRange(g.postAdObservationWindowMs, 5_000, 300_000)) errors.push('guardrails.postAdObservationWindowMs out of range');
    if (!isFiniteRange(g.abandonGraceMs, 1_000, 120_000)) errors.push('guardrails.abandonGraceMs out of range');
    if (!isFiniteRange(g.abandonWindowMs, 5_000, 600_000)) errors.push('guardrails.abandonWindowMs out of range');
  }

  // Models
  const m = input.models;
  if (!isRecord(m)) {
    errors.push('models must be an object');
  } else {
    for (const key of ['iapPropensity', 'adRevenue', 'churnRisk'] as const) {
      const sub = m[key];
      if (!isRecord(sub)) {
        errors.push(`models.${key} must be an object`);
        continue;
      }
      if (!isFiniteRange(sub.bias, -10, 10)) errors.push(`models.${key}.bias out of range`);
      validateWeights(sub.weights, `models.${key}`, errors);
    }
    if (isRecord(m.adRevenue)) {
      if (!isFiniteRange(m.adRevenue.baseEcpmUsd, 0.1, 200)) errors.push('models.adRevenue.baseEcpmUsd out of range');
      if (!isFiniteRange(m.adRevenue.minEcpmUsd, 0.05, 100)) errors.push('models.adRevenue.minEcpmUsd out of range');
      if (!isFiniteRange(m.adRevenue.maxEcpmUsd, 0.1, 500) ||
        (typeof m.adRevenue.minEcpmUsd === 'number' && (m.adRevenue.maxEcpmUsd as number) < m.adRevenue.minEcpmUsd)) {
        errors.push('models.adRevenue.maxEcpmUsd invalid');
      }
    }
    if (isRecord(m.churnRisk) && !isFiniteRange(m.churnRisk.adDoseWeight, 0, 5)) {
      errors.push('models.churnRisk.adDoseWeight must be in [0, 5]');
    }
  }

  // Pacing
  const p = input.pacing;
  if (!isRecord(p)) {
    errors.push('pacing must be an object');
  } else {
    if (!isFiniteRange(p.baseInterstitialCooldownMs, MIN_TECHNICAL_COOLDOWN_MS, 3_600_000)) {
      errors.push('pacing.baseInterstitialCooldownMs out of range');
    }
    if (!isFiniteRange(p.minNetLtvUtility, -1, 10)) errors.push('pacing.minNetLtvUtility out of range');
    if (!isFiniteRange(p.payerProtectionStrength, 0, 10)) errors.push('pacing.payerProtectionStrength out of range');
    if (!isFiniteRange(p.highToleranceBoost, 0, 5)) errors.push('pacing.highToleranceBoost out of range');
    if (!isFiniteRange(p.rewardedPriorityThreshold, 0, 1)) errors.push('pacing.rewardedPriorityThreshold out of range');
    const ow = p.iapOfferPriorityWeights;
    if (!isRecord(ow)) {
      errors.push('pacing.iapOfferPriorityWeights must be an object');
    } else {
      for (const k of ['propensity', 'lowCoins', 'failStreak', 'shopInterest', 'recencyDecay']) {
        if (!isFiniteRange(ow[k], 0, 5)) errors.push(`pacing.iapOfferPriorityWeights.${k} out of range`);
      }
    }
  }

  // Re-evaluation
  const re = input.reevaluation;
  if (!isRecord(re)) {
    errors.push('reevaluation must be an object');
  } else {
    for (const k of ['onFirstLaunch', 'onSessionStart', 'onPurchaseChange', 'onPostAdExitSpike']) {
      if (typeof re[k] !== 'boolean') errors.push(`reevaluation.${k} must be boolean`);
    }
    if (!isIntRange(re.levelMilestoneStep, 1, 100)) {
      errors.push('reevaluation.levelMilestoneStep must be integer in [1, 100]');
    }
    if (!isFiniteRange(re.minIntervalMs, 10_000, DAY_MS)) errors.push('reevaluation.minIntervalMs out of range');
    if (!isIntRange(re.maxRequestsPerSession, 1, 20)) {
      errors.push('reevaluation.maxRequestsPerSession must be integer in [1, 20]');
    }
    if (!isIntRange(re.maxRequestsPerDay, 1, 100)) {
      errors.push('reevaluation.maxRequestsPerDay must be integer in [1, 100]');
    }
    if (!isFiniteRange(re.ttlMs, 60_000, 604_800_000)) errors.push('reevaluation.ttlMs out of range');
  }

  // Optional per-player starter numbers
  const st = input.starter;
  if (st !== undefined) {
    if (!isRecord(st)) {
      errors.push('starter must be an object');
    } else {
      if (!isFiniteRange(st.scale, MIN_STARTER_SCALE, MAX_STARTER_SCALE)) {
        errors.push(`starter.scale must be in [${MIN_STARTER_SCALE}, ${MAX_STARTER_SCALE}]`);
      }
      if (!isFiniteRange(st.playerWeight, 0, 2)) errors.push('starter.playerWeight must be in [0, 2]');
    }
  }

  // Optional cohort overrides
  if (input.cohorts !== undefined) {
    if (!Array.isArray(input.cohorts) || input.cohorts.length > 64) {
      errors.push('cohorts must be an array of at most 64 entries');
    } else {
      for (const c of input.cohorts) {
        if (!isRecord(c) || typeof c.id !== 'string' || !SAFE_SHORT_CODE.test(c.id) ||
          typeof c.cohortPrefix !== 'string' || !SAFE_ID.test(c.cohortPrefix)) {
          errors.push('invalid cohort override entry');
          continue;
        }
        if (c.baseInterstitialCooldownMs !== undefined && !isFiniteRange(c.baseInterstitialCooldownMs, MIN_TECHNICAL_COOLDOWN_MS, 3_600_000)) {
          errors.push(`cohort ${c.id} baseInterstitialCooldownMs out of range`);
        }
        if (c.minNetLtvUtility !== undefined && !isFiniteRange(c.minNetLtvUtility, -1, 10)) {
          errors.push(`cohort ${c.id} minNetLtvUtility out of range`);
        }
        if (c.payerProtectionStrength !== undefined && !isFiniteRange(c.payerProtectionStrength, 0, 10)) {
          errors.push(`cohort ${c.id} payerProtectionStrength out of range`);
        }
        if (c.highToleranceBoost !== undefined && !isFiniteRange(c.highToleranceBoost, 0, 5)) {
          errors.push(`cohort ${c.id} highToleranceBoost out of range`);
        }
        if (c.adDoseWeight !== undefined && !isFiniteRange(c.adDoseWeight, 0, 5)) {
          errors.push(`cohort ${c.id} adDoseWeight out of range`);
        }
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, code: 'INVALID_POLICY', errors };
  }
  return { ok: true, value: input as unknown as MonetizationPolicy };
}

export function validatePolicyFetchRequest(input: unknown): ValidationResult<PolicyFetchRequest> {
  if (!isRecord(input)) {
    return { ok: false, code: 'INVALID_REQUEST', errors: ['request body must be a JSON object'] };
  }
  const topKeyErr = checkAllowedKeys(input, ALLOWED_REQUEST_KEYS, 'client');
  if (topKeyErr) return topKeyErr;

  const errors: string[] = [];
  if (input.schemaVersion !== MONETIZATION_SCHEMA_VERSION) errors.push('schemaVersion must be 1');
  if (typeof input.requestId !== 'string' || !/^[a-zA-Z0-9._:-]{8,128}$/.test(input.requestId)) {
    errors.push('requestId must be 8..128 safe characters');
  }
  if (typeof input.gameId !== 'string' || !SAFE_ID.test(input.gameId)) errors.push('invalid gameId');
  if (typeof input.installId !== 'string' || !DEVICE_ID.test(input.installId)) {
    errors.push('installId must be 6..128 safe characters');
  }
  if (input.deviceId !== undefined && (typeof input.deviceId !== 'string' || !DEVICE_ID.test(input.deviceId))) {
    errors.push('deviceId must be 6..128 safe characters');
  }
  if (typeof input.trigger !== 'string' || !POLICY_TRIGGERS.has(input.trigger)) errors.push('invalid trigger');
  if (input.currentPolicyRevision !== undefined && (typeof input.currentPolicyRevision !== 'string' || !SAFE_SHORT_CODE.test(input.currentPolicyRevision))) {
    errors.push('invalid currentPolicyRevision');
  }

  // Context
  const ctx = input.context;
  if (!isRecord(ctx)) {
    errors.push('context must be an object');
  } else {
    const ctxKeyErr = checkAllowedKeys(ctx, ALLOWED_CONTEXT_KEYS, 'context');
    if (ctxKeyErr) return ctxKeyErr;
    if (typeof ctx.platform !== 'string' || !PLATFORMS.has(ctx.platform)) errors.push('invalid context.platform');
    if (ctx.country !== undefined && (typeof ctx.country !== 'string' || !ISO_COUNTRY.test(ctx.country))) {
      errors.push('context.country must be uppercase ISO-2 code');
    }
    if (ctx.acquisitionChannel !== undefined && (typeof ctx.acquisitionChannel !== 'string' || !ACQUISITION_CHANNELS.has(ctx.acquisitionChannel))) {
      errors.push('invalid context.acquisitionChannel');
    }
    if (ctx.appVersion !== undefined && (typeof ctx.appVersion !== 'string' || !SAFE_SHORT_CODE.test(ctx.appVersion))) {
      errors.push('invalid context.appVersion');
    }
  }

  // Signals
  const sig = input.signals;
  if (!isRecord(sig)) {
    errors.push('signals must be an object');
  } else {
    const sigKeyErr = checkAllowedKeys(sig, ALLOWED_SIGNAL_KEYS, 'signals');
    if (sigKeyErr) return sigKeyErr;
    for (const [k, min, max] of SIGNAL_RANGES) {
      if (!isFiniteRange(sig[k], min, max)) errors.push(`signals.${k} must be finite in [${min}, ${max}]`);
    }
    if (sig.lowCurrencyPressure !== undefined && !isFiniteRange(sig.lowCurrencyPressure, 0, 1)) {
      errors.push('signals.lowCurrencyPressure must be in [0, 1]');
    }
    if (sig.noAdsOwned !== undefined && typeof sig.noAdsOwned !== 'boolean') errors.push('signals.noAdsOwned must be boolean');
  }

  if (errors.length > 0) {
    return { ok: false, code: 'INVALID_REQUEST', errors };
  }
  return { ok: true, value: input as unknown as PolicyFetchRequest };
}

/** The revision name of the rules built into every game. A phone that has no other policy reports it. */
export const BASELINE_REVISION = 'v2-baseline';

export type GameProfilePreset = 'iaa_hybrid_puzzle' | 'iap_heavy_midcore';

export function createBaselinePolicy(
  gameId: string,
  options: {
    now?: number;
    ttlMs?: number;
    revision?: string;
    policyId?: string;
    source?: PolicySource;
    reason?: string;
    mode?: PolicyMode;
    rewardedFirstLevel?: number;
    rewardedPlacements?: Record<string, number>;
    rewardedDailyCap?: { count: number; fromLevel: number };
    /** The game's gap between two ads. Left out, the puzzle gap. */
    gapMs?: InterstitialRules['gapMs'];
  } = {},
): MonetizationPolicy {
  const issuedAt = options.now ?? Date.now();
  const ttlMs = options.ttlMs ?? 6 * 3_600_000;
  const gapMs = options.gapMs ?? BASE_INTERSTITIAL_RULES.gapMs;
  return {
    schemaVersion: MONETIZATION_SCHEMA_VERSION,
    policyId: options.policyId ?? `${gameId}:baseline`,
    revision: options.revision ?? BASELINE_REVISION,
    gameId,
    issuedAt,
    expiresAt: issuedAt + ttlMs,
    source: options.source ?? 'baseline',
    reason: options.reason ?? 'cold_start_baseline',
    mode: options.mode ?? 'active',
    rolloutPercent: 100,
    objective: {
      iapWeight: 1.0,
      iaaWeight: 1.0,
      churnPenalty: 1.4,
      horizonDays: 7,
      expectedUserLtvUsd: 0.6,
    },
    experiment: {
      holdoutRate: 0.05,
      explorationRate: 0.1,
      minSamples: 5,
      // At 0.4 about half of the learning runs moved the pacing on chance alone (simulated).
      minConfidence: 0.9,
      arms: [
        { id: 'balanced', pacingScale: 1.0, cooldownScale: 1.0, iapBoost: 0 },
        { id: 'gentle', pacingScale: 0.75, cooldownScale: 1.35, iapBoost: 0.15, starterScale: 1.25 },
        { id: 'assertive', pacingScale: 1.35, cooldownScale: 0.65, iapBoost: -0.05, starterScale: 0.75 },
      ],
    },
    guardrails: {
      sessionWarmupMs: 30_000,
      minInterstitialCooldownMs: gapMs.min,
      maxInterstitialCooldownMs: gapMs.max,
      naturalTransitions: ['level_end', 'level_complete', 'level_fail', 'retry', 'quit', 'stage_clear'],
      noAdsEntitlements: [...BUILT_IN_NO_ADS_ENTITLEMENTS],
      rewardedFirstLevel: options.rewardedFirstLevel ?? 1,
      rewardedPlacements: options.rewardedPlacements ?? { double: 11 },
      ...(options.rewardedDailyCap ? { rewardedDailyCap: options.rewardedDailyCap } : {}),
      maxDailyInterstitials: null,
      postAdObservationWindowMs: 30_000,
      abandonGraceMs: 15_000,
      abandonWindowMs: 45_000,
    },
    models: {
      iapPropensity: {
        bias: -2.2,
        weights: {
          realPurchaseCountLog: 1.6,
          realSpendUsdLog: 1.2,
          isPayer: 1.8,
          daysSinceLastPurchaseNorm: -0.5,
          shopViewsLog: 0.6,
          shopClicksLog: 0.9,
          shopCancelRate: -0.25,
          sessionCountLog: 0.35,
          avgSessionDurationMin: 0.15,
          levelLog: 0.4,
          lowCurrencyPressure: 0.45,
          rewardedUptakeRate: -0.15,
          countryTier1: 0.35,
          countryTier2: 0.1,
          countryTier3: -0.2,
        },
      },
      adRevenue: {
        baseEcpmUsd: 12,
        minEcpmUsd: 1,
        maxEcpmUsd: 80,
        bias: 0,
        weights: {
          platformIos: 0.25,
          platformAndroid: 0.05,
          platformWeb: -0.35,
          countryTier1: 0.45,
          countryTier2: 0.1,
          countryTier3: -0.35,
          sessionInterstitialCount: -0.04,
          rewardedUptakeRate: 0.2,
          avgSessionDurationMin: 0.05,
        },
      },
      churnRisk: {
        bias: -2.0,
        adDoseWeight: 0.28,
        weights: {
          failRate: 1.1,
          quitRate: 1.6,
          consecutiveFailsNorm: 0.9,
          postAdQuitRate: 2.2,
          postAdResumeRate: -0.8,
          sessionInterstitialCount: 0.14,
          recentInterstitialDosePerHour: 0.12,
          sessionCountLog: -0.45,
          avgSessionDurationMin: -0.1,
          winRate: -0.6,
          rewardedUptakeRate: -0.35,
          isPayer: -0.4,
        },
      },
    },
    pacing: {
      baseInterstitialCooldownMs: gapMs.base,
      minNetLtvUtility: 0.0,
      payerProtectionStrength: 0.55,
      highToleranceBoost: 1.0,
      rewardedPriorityThreshold: 0.35,
      iapOfferPriorityWeights: {
        propensity: 1.4,
        lowCoins: 0.8,
        failStreak: 0.6,
        shopInterest: 0.9,
        recencyDecay: 0.3,
      },
    },
    reevaluation: {
      onFirstLaunch: true,
      onSessionStart: true,
      levelMilestoneStep: 5,
      onPurchaseChange: true,
      onPostAdExitSpike: true,
      minIntervalMs: 300_000,
      maxRequestsPerSession: 3,
      maxRequestsPerDay: 10,
      ttlMs,
    },
    starter: { scale: 1, playerWeight: 1 },
  };
}

/** The baseline policy, tightened until it passes the owner's own bounds. */
export function createBoundedBaselinePolicy(
  gameId: string,
  bounds: OwnerGuardrailBounds = {},
  options: Parameters<typeof createBaselinePolicy>[1] = {},
): MonetizationPolicy {
  const base = createBaselinePolicy(gameId, options);
  const { guardrails: g, pacing, experiment } = base;
  g.minInterstitialCooldownMs = Math.max(g.minInterstitialCooldownMs, bounds.minInterstitialCooldownMs ?? 0);
  g.maxInterstitialCooldownMs = Math.max(g.maxInterstitialCooldownMs, g.minInterstitialCooldownMs);
  pacing.baseInterstitialCooldownMs = Math.max(pacing.baseInterstitialCooldownMs, g.minInterstitialCooldownMs);
  g.maxDailyInterstitials = bounds.maxDailyInterstitialsCap ?? g.maxDailyInterstitials;
  experiment.holdoutRate = Math.min(experiment.holdoutRate, bounds.maxHoldoutRate ?? 1);
  experiment.explorationRate = Math.min(experiment.explorationRate, bounds.maxExplorationRate ?? 1);
  return base;
}

/**
 * Two distinct starter game profiles for testing and owner onboarding.
 * Each has its own revision name. A phone on its built-in rules reports `v2-baseline`,
 * and the server answers "nothing changed" to a phone that reports the published name.
 */
export function createProfiledBaselinePolicy(
  gameId: string,
  profile: GameProfilePreset,
  options: Parameters<typeof createBaselinePolicy>[1] = {},
): MonetizationPolicy {
  const base = createBaselinePolicy(gameId, options);
  if (profile === 'iaa_hybrid_puzzle') {
    return {
      ...base,
      policyId: options.policyId ?? `${gameId}:iaa-hybrid-v1`,
      revision: options.revision ?? 'v1-iaa-hybrid',
      reason: options.reason ?? 'profile_iaa_hybrid_puzzle',
      objective: {
        iapWeight: 0.85,
        iaaWeight: 1.4,
        churnPenalty: 1.15,
        horizonDays: 7,
        expectedUserLtvUsd: 0.45,
      },
      guardrails: {
        ...base.guardrails,
        sessionWarmupMs: 20_000,
        minInterstitialCooldownMs: 15_000,
        maxDailyInterstitials: null,
      },
      pacing: {
        ...base.pacing,
        baseInterstitialCooldownMs: 60_000,
        payerProtectionStrength: 0.45,
        highToleranceBoost: 1.5,
      },
    };
  }
  // iap_heavy_midcore
  return {
    ...base,
    policyId: options.policyId ?? `${gameId}:iap-midcore-v1`,
    revision: options.revision ?? 'v1-iap-midcore',
    reason: options.reason ?? 'profile_iap_heavy_midcore',
    objective: {
      iapWeight: 2.2,
      iaaWeight: 0.6,
      churnPenalty: 2.4,
      horizonDays: 30,
      expectedUserLtvUsd: 3.5,
    },
    guardrails: {
      ...base.guardrails,
      sessionWarmupMs: 60_000,
      minInterstitialCooldownMs: 45_000,
      maxDailyInterstitials: null,
    },
    pacing: {
      ...base.pacing,
      baseInterstitialCooldownMs: 150_000,
      minNetLtvUtility: 0.002,
      payerProtectionStrength: 1.6,
      highToleranceBoost: 0.6,
      iapOfferPriorityWeights: {
        propensity: 1.9,
        lowCoins: 1.0,
        failStreak: 0.85,
        shopInterest: 1.3,
        recencyDecay: 0.4,
      },
    },
  };
}
