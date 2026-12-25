/** Adaptive monetization SDK & backward-compatible ads module (`src/ads.ts`).
 *
 * Preserves the full `createFakeAds` API (`rewardedReady`, `setLevel`, `watchRewardedReady`,
 * `showRewarded`, `showInterstitial`, `privacyOptionsRequired`, `showPrivacyOptions`) while adding:
 * - Active offline adaptive monetization policy execution (separate IAP propensity, ad revenue, churn models)
 * - Contextual bandit exploration + random holdout with logged propensities
 * - Per-game starter rules and a mode switch: `standard` (the game's numbers for every player) or `adaptive`
 *   (the learned policy decides per player and may move the starter numbers per player)
 * - Hard guardrails (No Ads, the starter rules, natural transitions, real vs fake revenue split)
 * - Heartbeat + next-launch exit inference with ad-overlay disambiguation & D1/D3/D7/D30 return attribution
 * - Non-blocking first-launch & event-driven background policy sync with dedupe/coalescing & rollback
 * - Native/web `globalThis.ongameAds` adapter seam, and the `globalThis.ongameAdsAdapter` real-adapter
 *   contract: opened, paid (own amount and currency, also after close), closed (completed or failed)
 * - Consent: no event and no policy request before the player's analytics answer, both stop when
 *   analytics is off. The package never asks a consent question of its own.
 * - No Ads owners: per game, `free` rewards without an ad (daily limit per placement) or `watch` keeps
 *   rewarded videos
 * - Pre-SDK players: `importPlayer` passes an already-paid flag, play time and session count
 * - Store test purchases never count as real revenue
 */
import config from './ongame-services/config';
import { confirmTest, isNativePlatform, type TestConfirmation } from './ongame-services/confirm';
import {
  BUILT_IN_NO_ADS_ENTITLEMENTS,
  DAY_MS,
  DEFAULT_STARTER_LIMITS,
  DEVICE_ID,
  MAX_STARTER_SCALE,
  MAX_STARTER_VALUE,
  MIN_STARTER_SCALE,
  MONETIZATION_SCHEMA_VERSION,
  NOT_A_WIN_PLACEMENTS,
  STARTER_BLOCK_REASONS,
  clamp,
  countryToTier,
  createBoundedBaselinePolicy,
  dayBucket,
  dotProduct,
  formatCohortKey,
  isPostAdQuitOutcome,
  resolveInterstitialRules,
  resolveStarterPolicy,
  round4,
  sigmoid,
  validateMonetizationPolicy,
  type AcquisitionChannel,
  type AdExposureFeedbackEvent,
  type AdImpressionFeedbackEvent,
  type AdRevenueFeedbackEvent,
  type AdOutcomeFeedbackEvent,
  type DecisionFeedbackEvent,
  type FeatureVector,
  type InterstitialRules,
  type MonetizationFeedbackEvent,
  type MonetizationMode,
  type MonetizationPolicy,
  type OwnerGuardrailBounds,
  type PlatformKind,
  type PlayerSignalsFeedbackEvent,
  type PolicyArm,
  type PolicyFetchRequest,
  type PolicyFetchResponse,
  type PolicyFetchSignals,
  type PolicyTrigger,
  type PurchaseFeedbackEvent,
  type ReturnObservationFeedbackEvent,
  type RevenueSource,
  type StarterPolicy,
  type TreatmentArmKind,
} from './ongame-services/monetization-schema';

export type {
  AdRevenueFeedbackEvent,
  InterstitialRules,
  MonetizationFeedbackEvent,
  MonetizationMode,
  MonetizationPolicy,
  PolicyFetchRequest,
  PolicyFetchResponse,
  PolicyTrigger,
  RevenueSource,
  StarterPolicy,
  TreatmentArmKind,
};

/** The player's answer to "may we measure play?", as the analytics package reports it. */
export type ConsentAnswer = 'granted' | 'denied' | 'unknown';

/** The reports one ad show makes to the SDK. `paid` may arrive after `closed`. */
export interface AdShowObserver {
  /** The ad opened on screen. A show that never reports this counts as never opened and pays nothing. */
  opened: () => void;
  /** The network paid this show. `amount` and `currency` as reported, never converted. */
  paid: (revenue: { amount: number; currency: string; network?: string }) => void;
}

/** How one ad show closed. `failed` never pays the reward. */
export interface AdShowOutcome {
  closed: 'completed' | 'failed';
}

/** A real ad adapter: one show, three reports (`opened`, `paid`, `closed`). Register it as
 * `globalThis.ongameAdsAdapter`, or pass it as the `adAdapter` option. It wins over the legacy
 * `globalThis.ongameAds` bridge. */
export interface RealAdsAdapter {
  isReal?: boolean;
  rewardedReady?: (placement?: string) => boolean;
  interstitialReady?: (placement?: string) => boolean;
  showRewarded?: (placement: string, observer: AdShowObserver) => Promise<AdShowOutcome>;
  showInterstitial?: (placement: string, observer: AdShowObserver) => Promise<AdShowOutcome>;
  privacyOptionsRequired?: () => boolean;
  showPrivacyOptions?: () => Promise<void>;
}

export interface AdsMonetizationConfig {
  /** `standard`: the starter rules and the fixed ad spacing decide, the same for every player.
   * `adaptive` (default): the learned policy decides per player and may move the starter numbers per player. */
  mode?: MonetizationMode;
  /** The game's starter rules. A number left out keeps its default. */
  starter?: Partial<StarterPolicy>;
  /** The game's interstitial rules. A value left out keeps the studio base. No policy can lift them. */
  interstitial?: Partial<InterstitialRules>;
  /** Adaptive mode: the lowest and highest number one player may get. The two interstitial numbers left out keep the
   * studio limits (15 to 40), moved out to hold the game's own number. Another number left out has no limit. */
  starterLimits?: { min?: Partial<StarterPolicy>; max?: Partial<StarterPolicy> };
  platform?: PlatformKind;
  country?: string;
  acquisitionChannel?: AcquisitionChannel;
  appVersion?: string;
  policyEndpoint?: string;
  policyAuthToken?: string;
  initialPolicy?: MonetizationPolicy;
  ownerBounds?: OwnerGuardrailBounds;
  /** Extra entitlement ids that remove ads, on top of the built-in ones. */
  noAdsEntitlements?: string[];
  /** What a No Ads owner gets from a rewarded placement. `free`: the reward without an ad, up to
   * `noAdsFreeDailyLimit` per placement per day. `watch`: rewarded videos stay. `none` (default):
   * nothing, as before. Interstitials stay off for an owner under every setting. */
  noAdsRewarded?: 'none' | 'free' | 'watch';
  /** Daily free rewards per placement for a No Ads owner under `noAdsRewarded: 'free'`. Default 5. */
  noAdsFreeDailyLimit?: number;
}

export interface AdsConfig {
  gameId: string;
  storageNamespace: string;
  mode: string;
  ads: {
    firstLevel: number;
    cooldownMs: number;
    placements?: Record<string, number>;
    dailyCap?: { count: number; fromLevel: number };
  };
  monetization?: AdsMonetizationConfig;
}

export interface AdShowResult {
  shown: boolean;
  /** A rewarded ad pays out only when this is `true`. */
  completed?: boolean;
  revenueUsd?: number;
  ecpmUsd?: number;
  network?: string;
  currency?: string;
  /** Ad income as the adapter reported it, in its own currency. Never converted. */
  revenue?: { amount: number; currency: string };
  revenueSource?: RevenueSource;
}

export interface ExternalAdsBridge {
  isReal?: boolean;
  rewardedReady?: (placement?: string) => boolean;
  interstitialReady?: (placement?: string) => boolean;
  showRewarded?: (placement: string) => Promise<boolean | AdShowResult>;
  showInterstitial?: (placement: string) => Promise<boolean | AdShowResult | void>;
  privacyOptionsRequired?: () => boolean;
  showPrivacyOptions?: () => Promise<void>;
}

export interface PlayerProfileSnapshot {
  metrics: {
    sessionsCount: number;
    levelsPlayed: number;
    winRate: number;
    failRate: number;
    quitRate: number;
    retryRate: number;
    avgSessionDurationMs: number;
    avgSessionGapHours: number | null;
    consecutiveFails: number;
  };
}

export interface IapOfferCandidate {
  id: string;
  sku?: string;
  priceUsd?: number;
  category?: 'starter' | 'coins' | 'booster' | 'no_ads' | 'bundle';
  /** A bundle that contains No Ads. It is hidden and ranked like a No Ads offer. */
  includesNoAds?: boolean;
  lastShownAt?: number;
}

export interface RankedIapOffer {
  offerId: string;
  sku?: string;
  score: number;
  priority: 'high' | 'medium' | 'low';
  reason: string;
}

export interface MonetizationEstimates {
  iapPropensity: number;
  expectedAdRevenueUsd: number;
  churnRisk: number;
  adInducedChurnDelta: number;
  netLtvUtility: number;
  confidence: number;
}

export type GuardrailBlockReason =
  | 'no_ads'
  | 'starter_ad_free'
  | 'starter_interstitial'
  | 'min_level'
  | 'session_warmup'
  | 'non_natural_transition'
  | 'cooldown'
  | 'daily_cap'
  | 'payer'
  | 'first_session'
  | 'session_wins'
  | 'not_a_win'
  | 'wins_between';

export interface MonetizationDecision {
  decisionId: string;
  policyId: string;
  policyRevision: string;
  policySource: MonetizationPolicy['source'];
  treatment: TreatmentArmKind;
  armId: string;
  propensity: number;
  format: 'interstitial' | 'rewarded' | 'iap_offer';
  placement: string;
  /** What the policy decided. */
  allow: boolean;
  /** False under a `shadow` policy: `allow` and `effectiveCooldownMs` are logged, and the game's own rules apply. */
  applied: boolean;
  effectiveCooldownMs: number;
  /** The rule that stops the ad for the player now. */
  guardrailBlocked?: GuardrailBlockReason;
  estimates: MonetizationEstimates;
  cohortKey: string;
}

/** One line of a player's rules log. A line is added when an interstitial decision applies other rules than the line before. */
export interface RulesChange {
  at: number;
  level: number;
  playTimeMin: number;
  policyRevision: string;
  treatment: TreatmentArmKind;
  armId: string;
  cooldownMs: number;
  /** Factor on the game's starter numbers for this player. 1 keeps the game's numbers. */
  starterFactor: number;
  /** The player's own numbers allow an interstitial. Always true outside the learned (`exploit`) group. */
  allowedByModel: boolean;
  /** Set while No Ads or a starter rule keeps interstitials off. */
  blockedBy?: GuardrailBlockReason;
}

export interface AdaptiveMonetizationOptions {
  storage?: Pick<globalThis.Storage, 'getItem' | 'setItem'> | null;
  now?: () => number;
  random?: () => number;
  owns?: (entitlement: string) => boolean;
  getPlayerProfile?: () => PlayerProfileSnapshot | null;
  getWalletPressure?: () => number;
  track?: (name: string, meta: Record<string, string | number | boolean>) => void;
  feedbackSink?: (events: MonetizationFeedbackEvent[]) => void | Promise<void>;
  policyFetcher?: (request: PolicyFetchRequest, auth: { token?: string; endpoint?: string }) => Promise<PolicyFetchResponse | null>;
  fetch?: typeof fetch;
  installId?: string;
  /** Vendor, advertising or attribution id of the device. `setDeviceId` sets it later. An empty or all-zero id drops the saved one. */
  deviceId?: string;
  platform?: PlatformKind;
  country?: string;
  acquisitionChannel?: AcquisitionChannel;
  /** Where the player's analytics answer comes from. Default: the analytics package's seam
   * (`ongameTelemetry.consent()`, then a pre-start `__ongameConsent` false). `unknown` and `denied`
   * send no event and make no policy request. */
  consent?: () => ConsentAnswer;
}

interface ArmAssignment {
  policyId: string;
  policyRevision: string;
  treatment: TreatmentArmKind;
  armId: string;
  propensity: number;
}

interface AttributionSnapshot extends ArmAssignment {
  decisionId: string;
}

interface PendingExposure extends AttributionSnapshot {
  exposureId: string;
  placement: string;
  sinceLastAdMs: number | null;
  revenueSource: RevenueSource;
  overlayClosedAt: number;
  lastHeartbeatAt: number;
  /** When the app went to the background after this ad. Null while the player is in the game. */
  backgroundedAt: number | null;
  /** Set once the player came back from a short background after this ad. */
  cameBack?: boolean;
}

interface StoredMonetizationState {
  v: 1;
  gameId: string;
  installId: string;
  deviceId: string | null;
  installAt: number;
  bucket: number;
  holdoutBucket: number;
  level: number;
  playTimeMs: number;
  sessionsCount: number;
  lastSessionStartAt: number | null;
  sessionDurationSumMs: number;
  sessionGapSumHours: number;
  sessionGapCount: number;
  levelsPlayed: number;
  wins: number;
  fails: number;
  quits: number;
  retries: number;
  consecutiveFails: number;
  realPurchaseCount: number;
  realSpendUsd: number;
  lastRealPurchaseAt: number | null;
  shopViews: number;
  shopClicks: number;
  shopCancels: number;
  rewardedOffers: number;
  rewardedCompletions: number;
  interstitialDay: number;
  interstitialCountToday: number;
  totalInterstitials: number;
  lastInterstitialAt: number | null;
  /** The last ad of either format. */
  lastAdAt: number | null;
  /** Sessions as the interstitial rules count them: a start, or a return after a long break. */
  playSessions: number;
  winsSinceInterstitial: number;
  lastAttemptWon: boolean;
  postAdObservations: number;
  postAdQuits: number;
  postAdResumes: number;
  policySyncDay: number;
  policySyncCountToday: number;
  lastPolicySyncAt: number | null;
  cachedPolicy: MonetizationPolicy | null;
  /** A fetched policy that waits for the next decision. It is saved apart from the policy in use. */
  pendingPolicy: MonetizationPolicy | null;
  policyHistory: MonetizationPolicy[];
  pendingExposure: PendingExposure | null;
  lastAttribution: AttributionSnapshot | null;
  armAssignment: ArmAssignment | null;
  emittedReturnDays: number[];
  /** Every purchase of this install. Never trimmed: a replayed purchase must not count again. */
  claimedTransactionIds: string[];
  emittedEventIds: string[];
  rulesLog: RulesChange[];
  /** UTC day of the free-reward counters, and how many free rewards a No Ads owner took per placement that day. */
  freeRewardDay: number;
  freeRewardsToday: Record<string, number>;
}

const OVERLAY_DISMISS_GRACE_MS = 1_500;
const MAX_HISTORY = 10;
const MAX_EVENT_IDS = 500;
const MAX_FEEDBACK_QUEUE = 500;
const MAX_RULES_LOG = 30;
/** A longer gap between two SDK calls is a break, not play. A chosen value, not measured. */
const PLAY_TIME_MAX_GAP_MS = 10 * 60_000;
/** A return after this long in the background is a new session for the interstitial rules. A chosen value. */
const NEW_SESSION_AWAY_MS = 30 * 60_000;
/** Interstitials an engaged player sees per day. The churn model predicts churn over the whole policy
 * horizon, so one ad carries only its share of that cost: 1 / (horizonDays * this). */
const EXPECTED_ADS_PER_DAY = 5;
/** Free rewards a No Ads owner gets per placement per day under `noAdsRewarded: 'free'`. */
const DEFAULT_NO_ADS_FREE_DAILY_LIMIT = 5;
/** What the starting model gives a player who wins about 4 levels in 5. Dividing by it leaves that player on the game's
 * own numbers. From a simulation of the starting model, not from players. */
const TYPICAL_CAUTION = 0.93;
/** Empty, or only zeros and hyphens: the device gave no id. */
const NO_DEVICE_ID = /^[0-]*$/;

/** The lower of two daily limits. Null is no limit. */
const lowestCap = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.min(a, b));

const safeLog1p = (v: number): number => Math.log1p(Math.max(0, v));

function detectDefaultPlatform(): PlatformKind {
  try {
    const cap = (globalThis as { Capacitor?: { getPlatform?: () => string } }).Capacitor;
    const p = cap?.getPlatform?.();
    if (p === 'ios' || p === 'android') return p;
  } catch { /* fall through */ }
  return 'web';
}

function defaultOwnsReader(entitlement: string): boolean {
  try {
    const g = globalThis as { ongamePurchases?: { owns?: (e: string) => boolean } };
    return g.ongamePurchases?.owns?.(entitlement) === true;
  } catch {
    return false;
  }
}

function defaultTrackEmitter(name: string, meta: Record<string, string | number | boolean>): void {
  try {
    const g = globalThis as { ongameTelemetry?: { track?: (n: string, m: object) => void } };
    g.ongameTelemetry?.track?.(name, meta);
  } catch {
    /* analytics must never break the game */
  }
}

/** The player's analytics answer, read the way the analytics package reports it. No answer yet is
 * `unknown`: nothing is sent. This package adds no consent question of its own. */
function defaultConsentAnswer(): ConsentAnswer {
  try {
    const telemetry = (globalThis as { ongameTelemetry?: { consent?: () => ConsentAnswer } }).ongameTelemetry;
    const answer = telemetry?.consent?.();
    if (answer === 'granted' || answer === 'denied') return answer;
    // A saved "off" applied before the analytics SDK started.
    if ((globalThis as { __ongameConsent?: false }).__ongameConsent === false) return 'denied';
  } catch {
    /* fall through */
  }
  return 'unknown';
}

function getGlobalAdsAdapter(): RealAdsAdapter | null {
  try {
    return (globalThis as { ongameAdsAdapter?: RealAdsAdapter }).ongameAdsAdapter ?? null;
  } catch {
    return null;
  }
}

function getGlobalAdsBridge(): ExternalAdsBridge | null {
  try {
    const g = globalThis as { ongameAds?: ExternalAdsBridge };
    return g.ongameAds ?? null;
  } catch {
    return null;
  }
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

function readLocalStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function makeId(prefix: string, now: () => number, random: () => number, seq: number): string {
  const r = Math.floor(random() * 1_000_000_000).toString(36);
  return `${prefix}_${now().toString(36)}_${seq.toString(36)}_${r}`;
}

export function createAdaptiveMonetization(
  settings: AdsConfig,
  options: AdaptiveMonetizationOptions = {},
) {
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const monCfg = settings.monetization ?? {};
  const mode: MonetizationMode = monCfg.mode === 'standard' ? 'standard' : 'adaptive';
  const starter = resolveStarterPolicy(monCfg.starter);
  const interstitialRules = resolveInterstitialRules(monCfg.interstitial);
  const starterLimit = (all: number, side: 'min' | 'max'): StarterPolicy => {
    const studio = DEFAULT_STARTER_LIMITS[side];
    const levels = Math[side](studio.interstitialFreeLevels, starter.interstitialFreeLevels);
    const minutes = Math[side](studio.interstitialFreeMinutes, starter.interstitialFreeMinutes);
    return resolveStarterPolicy(monCfg.starterLimits?.[side], {
      adFreeLevels: all,
      noAdsOfferFreeLevels: all,
      interstitialFreeLevels: levels,
      interstitialFreeMinutes: minutes,
    });
  };
  const starterMin = starterLimit(0, 'min');
  const starterMax = starterLimit(MAX_STARTER_VALUE, 'max');
  const platform: PlatformKind = options.platform ?? monCfg.platform ?? detectDefaultPlatform();
  const country: string | undefined = options.country ?? monCfg.country;
  const acquisitionChannel: AcquisitionChannel = options.acquisitionChannel ?? monCfg.acquisitionChannel ?? 'unknown';
  const ownerBounds: OwnerGuardrailBounds = {
    gameId: settings.gameId,
    ...(monCfg.ownerBounds ?? {}),
  };
  const noAdsRewarded = monCfg.noAdsRewarded ?? 'none';
  const noAdsFreeDailyLimit = monCfg.noAdsFreeDailyLimit ?? DEFAULT_NO_ADS_FREE_DAILY_LIMIT;
  const consentAnswer = (): ConsentAnswer => {
    try {
      return options.consent?.() ?? defaultConsentAnswer();
    } catch {
      return 'unknown';
    }
  };

  const storageKey = `ongame:${settings.gameId}:${settings.storageNamespace}:monetization`;
  let cachedState: StoredMonetizationState | null = null;
  let claimedTxSet = new Set<string>();
  let emittedEventSet = new Set<string>();
  let storageBroken = false;
  let seq = 0;

  let sessionStartedAt = now();
  let playClockAt = sessionStartedAt;
  /** True from `onAppBackground` to the return. A timer may still send heartbeats there, and that time is not play time. */
  let inBackground = false;
  let backgroundSince: number | null = null;
  let sessionWins = 0;
  let sessionInterstitialCount = 0;
  let sessionPolicyRequests = 0;
  let adOverlayActive = false;
  let adOverlayClosedAt: number | null = null;
  let noAdsOverride: boolean | null = null;
  let pendingPolicy: MonetizationPolicy | null = null;
  let inFlightPolicySync: Promise<MonetizationPolicy | null> | null = null;
  let lastLevelMilestoneSynced = 0;
  let cohortPolicyCache: { revision: string; cohort: string; policy: MonetizationPolicy } | null = null;
  let starterFactorMemo: { key: string; factor: number } | null = null;
  const feedbackQueue: MonetizationFeedbackEvent[] = [];
  // Events created before consent is answered stay in memory only: promoted on yes, dropped on no.
  const pendingConsentFeedback = new Map<string, MonetizationFeedbackEvent>();

  const baselinePolicy = (): MonetizationPolicy => {
    const base = createBoundedBaselinePolicy(settings.gameId, ownerBounds, {
      now: now(),
      rewardedFirstLevel: settings.ads.firstLevel,
      rewardedPlacements: settings.ads.placements ?? {},
      rewardedDailyCap: settings.ads.dailyCap,
    });
    if (monCfg.initialPolicy) {
      const check = validateMonetizationPolicy(monCfg.initialPolicy, ownerBounds);
      // The policy shipped with the game is its baseline: it does not age like a fetched one.
      if (check.ok) return { ...check.value, issuedAt: base.issuedAt, expiresAt: base.expiresAt };
    }
    return base;
  };

  /** The game's own rules: what the comparison group and every player under a shadow policy keep. */
  const gameRules = baselinePolicy();

  let activePolicy = gameRules;

  function resolveStorage() {
    if (options.storage !== undefined) return options.storage;
    return readLocalStorage();
  }

  function freshState(): StoredMonetizationState {
    const t = now();
    const today = dayBucket(t);
    return {
      v: 1,
      gameId: settings.gameId,
      installId: options.installId ?? makeId('inst', now, random, ++seq),
      deviceId: null,
      installAt: t,
      bucket: Math.floor(random() * 100),
      holdoutBucket: Math.floor(random() * 10_000),
      level: 1,
      playTimeMs: 0,
      sessionsCount: 0,
      lastSessionStartAt: null,
      sessionDurationSumMs: 0,
      sessionGapSumHours: 0,
      sessionGapCount: 0,
      levelsPlayed: 0,
      wins: 0,
      fails: 0,
      quits: 0,
      retries: 0,
      consecutiveFails: 0,
      realPurchaseCount: 0,
      realSpendUsd: 0,
      lastRealPurchaseAt: null,
      shopViews: 0,
      shopClicks: 0,
      shopCancels: 0,
      rewardedOffers: 0,
      rewardedCompletions: 0,
      interstitialDay: today,
      interstitialCountToday: 0,
      totalInterstitials: 0,
      lastInterstitialAt: null,
      lastAdAt: null,
      playSessions: 0,
      winsSinceInterstitial: 0,
      lastAttemptWon: false,
      postAdObservations: 0,
      postAdQuits: 0,
      postAdResumes: 0,
      policySyncDay: today,
      policySyncCountToday: 0,
      lastPolicySyncAt: null,
      cachedPolicy: null,
      pendingPolicy: null,
      policyHistory: [],
      pendingExposure: null,
      lastAttribution: null,
      armAssignment: null,
      emittedReturnDays: [],
      claimedTransactionIds: [],
      emittedEventIds: [],
      rulesLog: [],
      freeRewardDay: today,
      freeRewardsToday: {},
    };
  }

  function syncDedupSets(state: StoredMonetizationState): void {
    claimedTxSet = new Set(state.claimedTransactionIds);
    emittedEventSet = new Set(state.emittedEventIds);
  }

  function loadState(): StoredMonetizationState {
    if (cachedState) return cachedState;
    const st = resolveStorage();
    if (!st || storageBroken) {
      cachedState = freshState();
      syncDedupSets(cachedState);
      return cachedState;
    }
    try {
      const raw = st.getItem(storageKey);
      if (!raw) {
        cachedState = freshState();
        syncDedupSets(cachedState);
        saveState(cachedState);
        return cachedState;
      }
      const parsed = JSON.parse(raw) as Partial<StoredMonetizationState>;
      if (!parsed || parsed.v !== 1 || parsed.gameId !== settings.gameId) {
        cachedState = freshState();
        syncDedupSets(cachedState);
        saveState(cachedState);
        return cachedState;
      }
      cachedState = {
        ...freshState(),
        // A save from before the interstitial rules: its player is no newcomer.
        playSessions: parsed.sessionsCount ?? 0,
        winsSinceInterstitial: parsed.wins ?? 0,
        lastAdAt: parsed.lastInterstitialAt ?? null,
        ...parsed,
      };
      syncDedupSets(cachedState);
      return cachedState;
    } catch {
      storageBroken = true;
      cachedState = freshState();
      syncDedupSets(cachedState);
      return cachedState;
    }
  }

  /** Adds the time since the last count to the player's total play time. */
  function countPlayTime(state: StoredMonetizationState): number {
    const t = now();
    const gap = t - playClockAt;
    if (!inBackground && gap > 0 && gap <= PLAY_TIME_MAX_GAP_MS) state.playTimeMs += gap;
    playClockAt = t;
    return state.playTimeMs;
  }

  function saveState(state: StoredMonetizationState): void {
    cachedState = state;
    countPlayTime(state);
    if (state.policyHistory.length > MAX_HISTORY) {
      state.policyHistory = state.policyHistory.slice(-MAX_HISTORY);
    }
    if (state.rulesLog.length > MAX_RULES_LOG) state.rulesLog = state.rulesLog.slice(-MAX_RULES_LOG);
    if (state.emittedEventIds.length > MAX_EVENT_IDS) {
      state.emittedEventIds = state.emittedEventIds.slice(-MAX_EVENT_IDS);
      emittedEventSet = new Set(state.emittedEventIds);
    }
    const st = resolveStorage();
    if (!st || storageBroken) return;
    try {
      st.setItem(storageKey, JSON.stringify(state));
    } catch {
      storageBroken = true;
    }
  }

  // Hydrate the saved policies on startup (non-blocking). Standard mode never plays a learned policy.
  if (mode === 'adaptive') {
    const st = loadState();
    const usable = (saved: MonetizationPolicy | null): MonetizationPolicy | null => {
      const check = saved ? validateMonetizationPolicy(saved, ownerBounds) : null;
      return check?.ok && check.value.expiresAt > now() && st.bucket < check.value.rolloutPercent ? check.value : null;
    };
    activePolicy = usable(st.cachedPolicy) ?? activePolicy;
    // A policy that still waited when the game closed goes into use now, and the one before it into the history.
    const waiting = usable(st.pendingPolicy);
    if (waiting) activatePolicy(st, waiting);
  }
  if (options.deviceId !== undefined) setDeviceId(options.deviceId);

  /** The game passes the device's id once it has one. It is kept for later sessions.
   * Null, an empty id or an all-zero id means the device has none: the saved id is dropped. */
  function setDeviceId(id: string | null): boolean {
    const next = id == null || NO_DEVICE_ID.test(id) ? null : id;
    // A malformed id changes nothing.
    if (next !== null && (typeof next !== 'string' || !DEVICE_ID.test(next))) return false;
    const state = loadState();
    if (state.deviceId !== next) {
      state.deviceId = next;
      saveState(state);
    }
    return next !== null;
  }

  /** A starter level rule holds while the player's level is at or below its number. 0 turns it off. */
  function withinStarterLevels(state: StoredMonetizationState, levels: number): boolean {
    return levels > 0 && state.level <= levels;
  }

  /** Interstitials start once the level limit and the play-time limit have both passed. */
  function interstitialFree(state: StoredMonetizationState, own: StarterPolicy): boolean {
    return withinStarterLevels(state, own.interstitialFreeLevels) ||
      countPlayTime(state) < own.interstitialFreeMinutes * 60_000;
  }

  /** An owner has nothing to buy, and a starter rule keeps the offer back for a new player. */
  function noAdsOffersHidden(state: StoredMonetizationState, own: StarterPolicy): boolean {
    return hasNoAds() || withinStarterLevels(state, own.noAdsOfferFreeLevels);
  }

  /** The game's starter numbers times one player's factor, inside the game's limits. A rule the game turned off stays off. */
  function scaleStarter(factor: number): StarterPolicy {
    if (factor === 1) return starter;
    const own = { ...starter };
    for (const key of Object.keys(own) as (keyof StarterPolicy)[]) {
      if (own[key] === 0) continue;
      const scaled = clamp(own[key] * factor, starterMin[key], starterMax[key]);
      own[key] = key === 'interstitialFreeMinutes' ? Math.round(scaled * 10) / 10 : Math.round(scaled);
    }
    return own;
  }

  /** A policy brings the No Ads offer forward for a player who behaves like No Ads buyers: the offer shows from its
   * `noAdsFirstLevel` when that is below the game's own first level. The game's lower limit holds. */
  function withEarlierNoAdsOffer(own: StarterPolicy, firstLevel: number | undefined): StarterPolicy {
    // Every other player gets the game's own first level, or a later one: their number stays.
    if (firstLevel === undefined || firstLevel > starter.noAdsOfferFreeLevels) return own;
    const levels = Math.max(firstLevel - 1, starterMin.noAdsOfferFreeLevels);
    return { ...own, noAdsOfferFreeLevels: Math.min(own.noAdsOfferFreeLevels, levels) };
  }

  const playMinutes = (state: StoredMonetizationState): number => Math.round(countPlayTime(state) / 6_000) / 10;

  /** Built-in, owner and policy ids together: a policy can add an id but never remove one. */
  function noAdsEntitlementIds(): string[] {
    return [...BUILT_IN_NO_ADS_ENTITLEMENTS, ...(monCfg.noAdsEntitlements ?? []), ...activePolicy.guardrails.noAdsEntitlements];
  }

  function hasNoAds(): boolean {
    if (noAdsOverride === true) return true;
    const owns = options.owns ?? defaultOwnsReader;
    return noAdsEntitlementIds().some((ent) => {
      try {
        return owns(ent) === true;
      } catch {
        return false;
      }
    });
  }

  function cohortKey(state: StoredMonetizationState): string {
    return formatCohortKey(platform, country, state.realPurchaseCount);
  }

  function eventMeta(state: StoredMonetizationState, t: number) {
    return {
      gameId: settings.gameId,
      installId: state.installId,
      ...(state.deviceId ? { deviceId: state.deviceId } : {}),
      at: t,
      cohortKey: cohortKey(state),
      noAds: hasNoAds(),
    };
  }

  function trimFeedbackQueue(): void {
    if (feedbackQueue.length > MAX_FEEDBACK_QUEUE) feedbackQueue.splice(0, feedbackQueue.length - MAX_FEEDBACK_QUEUE);
  }

  function queueFeedback(state: StoredMonetizationState, event: MonetizationFeedbackEvent): boolean {
    if (emittedEventSet.has(event.eventId)) return false;
    emittedEventSet.add(event.eventId);
    state.emittedEventIds.push(event.eventId);
    if (event.type === 'return_observation' && !state.emittedReturnDays.includes(event.dayBucket)) {
      state.emittedReturnDays.push(event.dayBucket);
    }
    feedbackQueue.push(event);
    trimFeedbackQueue();
    try {
      const track = options.track ?? defaultTrackEmitter;
      if (event.type === 'monetization_decision') {
        track('design:monetization_decision', {
          policy: event.policyRevision,
          arm: event.armId,
          treat: event.treatment,
          allow: event.allow,
          fmt: event.format,
          place: event.placement,
          cool_s: Math.round(event.effectiveCooldownMs / 1000),
          ltv_u: round4(event.netLtvUtility),
        });
      } else if (event.type === 'ad_outcome') {
        track('design:ad_outcome', {
          policy: event.policyRevision,
          arm: event.armId,
          out: event.outcome,
          by: event.inferredBy,
          place: event.placement,
          rev_src: event.revenueSource,
        });
      } else if (event.type === 'ad_revenue') {
        track('design:ad_revenue', {
          place: event.placement,
          fmt: event.format,
          amt: event.amount,
          cur: event.currency,
          ...(event.network ? { net: event.network } : {}),
          rev_src: event.revenueSource,
        });
      } else if (event.type === 'return_observation') {
        track('design:monetization_return', {
          day: event.dayBucket,
          policy: event.attributedPolicyId ?? 'none',
          arm: event.attributedArmId ?? 'none',
          dose: round4(event.avgDailyAdDose),
        });
      }
    } catch {
      /* never break game */
    }
    return true;
  }

  function promotePendingConsent(state?: StoredMonetizationState): boolean {
    if (!pendingConsentFeedback.size) return false;
    const pending = [...pendingConsentFeedback.values()];
    pendingConsentFeedback.clear();
    const target = state ?? loadState();
    let promoted = false;
    for (const ev of pending) {
      let resolved = ev;
      if (target.deviceId) {
        if (ev.deviceId !== target.deviceId) resolved = { ...ev, deviceId: target.deviceId };
      } else if (ev.deviceId !== undefined) {
        const copy = { ...ev };
        delete copy.deviceId;
        resolved = copy;
      }
      if (queueFeedback(target, resolved)) promoted = true;
    }
    if (promoted && !state) saveState(target);
    return promoted;
  }

  /** Queues and tracks one event. Before consent is answered, holds it in memory only (nothing sent
   * or marked as sent) until granted or dropped on refusal; returns false unless queued for sending. */
  function emitFeedback(state: StoredMonetizationState, event: MonetizationFeedbackEvent): boolean {
    const answer = consentAnswer();
    if (answer === 'unknown') {
      if (!emittedEventSet.has(event.eventId) && !pendingConsentFeedback.has(event.eventId)) {
        pendingConsentFeedback.set(event.eventId, event);
        if (pendingConsentFeedback.size > MAX_FEEDBACK_QUEUE) {
          const oldest = pendingConsentFeedback.keys().next().value;
          if (oldest !== undefined) pendingConsentFeedback.delete(oldest);
        }
      }
      return false;
    }
    if (answer !== 'granted') {
      pendingConsentFeedback.clear();
      return false;
    }
    const promoted = promotePendingConsent(state);
    return queueFeedback(state, event) || promoted;
  }

  function activatePolicy(state: StoredMonetizationState, candidate: MonetizationPolicy): void {
    if (activePolicy.revision !== candidate.revision) {
      state.policyHistory.push(activePolicy);
    }
    activePolicy = candidate;
    // A policy put into use replaces one that was still waiting.
    pendingPolicy = null;
    state.pendingPolicy = null;
    cohortPolicyCache = null;
    state.cachedPolicy = candidate;
    saveState(state);
  }

  function promotePendingPolicyIfReady(state: StoredMonetizationState): boolean {
    const candidate = pendingPolicy;
    if (!candidate) return false;
    if (candidate.expiresAt <= now() || state.bucket >= candidate.rolloutPercent) {
      discardPendingPolicy();
      return false;
    }
    activatePolicy(state, candidate);
    return true;
  }

  /** Drops a policy that was still waiting, in memory and in the saved state, so the next start cannot load it. */
  function discardPendingPolicy(): void {
    if (!pendingPolicy) return;
    pendingPolicy = null;
    const state = loadState();
    state.pendingPolicy = null;
    saveState(state);
  }

  function applyRemotePolicy(candidate: unknown, optionsApply: { immediate?: boolean } = {}): { ok: boolean; errors?: string[] } {
    if (mode === 'standard') {
      return { ok: false, errors: ['standard_mode'] };
    }
    const check = validateMonetizationPolicy(candidate, ownerBounds);
    if (!check.ok) {
      return { ok: false, errors: check.errors };
    }
    const state = loadState();
    if (check.value.expiresAt <= now()) {
      return { ok: false, errors: ['policy expired'] };
    }
    if (state.bucket >= check.value.rolloutPercent) {
      // The server moved on to this policy, so one that was still waiting is no longer wanted.
      discardPendingPolicy();
      return { ok: true };
    }
    if (optionsApply.immediate) {
      activatePolicy(state, check.value);
    } else {
      pendingPolicy = check.value;
      state.pendingPolicy = check.value;
      saveState(state);
    }
    return { ok: true };
  }

  function rollbackPolicy(targetRevision?: string): MonetizationPolicy {
    const state = loadState();
    // Standard mode runs the game's own rules only. A policy saved before the game switched to it stays unused.
    const history = mode === 'standard' ? [] : state.policyHistory;
    // No `findLast` or `at`: a game may build with the ES2020 library, which has neither.
    const target = targetRevision
      ? history.filter((p) => p.revision === targetRevision).pop()
      : history.pop();
    // A game update may have tightened the owner's limits since the entry was saved, and the entry may have expired.
    const check = target && target.expiresAt > now() ? validateMonetizationPolicy(target, ownerBounds) : null;
    const next = check?.ok
      ? { ...check.value, source: 'rollback' as const, reason: `rollback_to_${check.value.revision}` }
      : { ...baselinePolicy(), source: 'rollback' as const, reason: 'rollback_to_baseline' };
    activePolicy = next;
    cohortPolicyCache = null;
    pendingPolicy = null;
    state.pendingPolicy = null;
    state.cachedPolicy = next;
    saveState(state);
    return activePolicy;
  }

  function resolveCohortPolicy(state: StoredMonetizationState): MonetizationPolicy {
    if (activePolicy.expiresAt <= now()) {
      activePolicy = baselinePolicy();
      cohortPolicyCache = null;
    }
    if (!activePolicy.cohorts?.length) return activePolicy;
    const ck = cohortKey(state);
    if (cohortPolicyCache && cohortPolicyCache.revision === activePolicy.revision && cohortPolicyCache.cohort === ck) {
      return cohortPolicyCache.policy;
    }
    const match = activePolicy.cohorts.find((c) => ck.startsWith(c.cohortPrefix));
    const resolved: MonetizationPolicy = !match
      ? activePolicy
      : {
          ...activePolicy,
          pacing: {
            ...activePolicy.pacing,
            ...(match.baseInterstitialCooldownMs !== undefined ? { baseInterstitialCooldownMs: match.baseInterstitialCooldownMs } : {}),
            ...(match.minNetLtvUtility !== undefined ? { minNetLtvUtility: match.minNetLtvUtility } : {}),
            ...(match.payerProtectionStrength !== undefined ? { payerProtectionStrength: match.payerProtectionStrength } : {}),
            ...(match.highToleranceBoost !== undefined ? { highToleranceBoost: match.highToleranceBoost } : {}),
          },
          models: {
            ...activePolicy.models,
            churnRisk: {
              ...activePolicy.models.churnRisk,
              ...(match.adDoseWeight !== undefined ? { adDoseWeight: match.adDoseWeight } : {}),
            },
          },
        };
    cohortPolicyCache = { revision: activePolicy.revision, cohort: ck, policy: resolved };
    return resolved;
  }

  function extractFeatures(state: StoredMonetizationState): { features: FeatureVector; sampleCount: number } {
    const profile = options.getPlayerProfile?.() ?? null;
    const pm = profile?.metrics;
    const sessionsCount = Math.max(state.sessionsCount, pm?.sessionsCount ?? 0);
    const levelsPlayed = Math.max(state.levelsPlayed, pm?.levelsPlayed ?? 0);
    const winRate = pm && pm.levelsPlayed > 0 ? pm.winRate : (state.levelsPlayed > 0 ? state.wins / state.levelsPlayed : 0.5);
    const failRate = pm && pm.levelsPlayed > 0 ? pm.failRate : (state.levelsPlayed > 0 ? state.fails / state.levelsPlayed : 0);
    const quitRate = pm && pm.levelsPlayed > 0 ? pm.quitRate : (state.levelsPlayed > 0 ? state.quits / state.levelsPlayed : 0);
    const retryRate = pm && pm.levelsPlayed > 0 ? pm.retryRate : (state.levelsPlayed > 0 ? state.retries / state.levelsPlayed : 0);
    const consecutiveFails = Math.max(state.consecutiveFails, pm?.consecutiveFails ?? 0);
    const avgSessionDurationMs = pm && pm.avgSessionDurationMs > 0
      ? pm.avgSessionDurationMs
      : (state.sessionsCount > 0 ? state.sessionDurationSumMs / state.sessionsCount : 0);
    const avgGapHours = pm?.avgSessionGapHours ?? (state.sessionGapCount > 0 ? state.sessionGapSumHours / state.sessionGapCount : 24);

    const t = now();
    const sessionAgeMin = clamp((t - sessionStartedAt) / 60_000, 0, 60);
    const daysSinceLastPurchase = state.lastRealPurchaseAt !== null ? Math.max(0, (t - state.lastRealPurchaseAt) / DAY_MS) : 30;
    const shopCancelRate = state.shopClicks > 0 ? clamp(state.shopCancels / state.shopClicks, 0, 1) : 0;
    const rewardedUptakeRate = state.rewardedOffers > 0 ? clamp(state.rewardedCompletions / state.rewardedOffers, 0, 1) : 0;
    const postAdQuitRate = state.postAdObservations > 0 ? clamp(state.postAdQuits / state.postAdObservations, 0, 1) : 0;
    const postAdResumeRate = state.postAdObservations > 0 ? clamp(state.postAdResumes / state.postAdObservations, 0, 1) : 0;
    const sinceLastAdMin = state.lastInterstitialAt !== null ? clamp((t - state.lastInterstitialAt) / 60_000, 0, 30) : 10;
    const dosePerHour = sessionAgeMin > 0.25 ? clamp(sessionInterstitialCount / (sessionAgeMin / 60), 0, 30) : sessionInterstitialCount;
    const lowCurrencyPressure = clamp(options.getWalletPressure?.() ?? 0, 0, 1);

    const cTier = countryToTier(country);
    const features: FeatureVector = {
      sessionCountLog: safeLog1p(sessionsCount),
      avgSessionDurationMin: clamp(avgSessionDurationMs / 60_000, 0, 60) / 10,
      sessionGapHoursNorm: clamp(avgGapHours / 24, 0, 7),
      sessionAgeMin: sessionAgeMin / 10,
      levelLog: safeLog1p(state.level),
      winRate: clamp(winRate, 0, 1),
      failRate: clamp(failRate, 0, 1),
      quitRate: clamp(quitRate, 0, 1),
      retryRate: clamp(retryRate, 0, 5),
      consecutiveFailsNorm: clamp(consecutiveFails / 5, 0, 2),
      realPurchaseCountLog: safeLog1p(state.realPurchaseCount),
      realSpendUsdLog: safeLog1p(state.realSpendUsd),
      daysSinceLastPurchaseNorm: clamp(daysSinceLastPurchase / 30, 0, 1),
      isPayer: state.realPurchaseCount > 0 ? 1 : 0,
      shopViewsLog: safeLog1p(state.shopViews),
      shopClicksLog: safeLog1p(state.shopClicks),
      shopCancelRate,
      rewardedOffersLog: safeLog1p(state.rewardedOffers),
      rewardedUptakeRate,
      sessionInterstitialCount,
      recentInterstitialDosePerHour: dosePerHour / 10,
      postAdQuitRate,
      postAdResumeRate,
      sinceLastAdNorm: sinceLastAdMin / 10,
      lowCurrencyPressure,
      platformIos: platform === 'ios' ? 1 : 0,
      platformAndroid: platform === 'android' ? 1 : 0,
      platformWeb: platform === 'web' ? 1 : 0,
      countryTier1: cTier === 1 ? 1 : 0,
      countryTier2: cTier === 2 ? 1 : 0,
      countryTier3: cTier === 3 ? 1 : 0,
    };
    const sampleCount = levelsPlayed + state.postAdObservations + state.rewardedOffers + state.realPurchaseCount;
    return { features, sampleCount };
  }

  /** What showing one more interstitial costs. Only real payers carry the direct purchase-loss cost;
   * likely payers are protected by a longer cooldown instead. */
  function perAdCosts(
    policy: MonetizationPolicy,
    features: FeatureVector,
    risk: Pick<MonetizationEstimates, 'adInducedChurnDelta' | 'iapPropensity'>,
  ): { churnUsd: number; payerUsd: number } {
    const { expectedUserLtvUsd, churnPenalty, horizonDays, iapWeight } = policy.objective;
    return {
      churnUsd: (risk.adInducedChurnDelta * expectedUserLtvUsd * churnPenalty) / (horizonDays * EXPECTED_ADS_PER_DAY),
      payerUsd: features.isPayer * risk.iapPropensity * policy.pacing.payerProtectionStrength * iapWeight * 0.025,
    };
  }

  function scoreEstimates(policy: MonetizationPolicy, features: FeatureVector, sampleCount: number): MonetizationEstimates {
    const iapPropensity = sigmoid(policy.models.iapPropensity.bias + dotProduct(policy.models.iapPropensity.weights, features));
    const ecpmScale = Math.exp(clamp(policy.models.adRevenue.bias + dotProduct(policy.models.adRevenue.weights, features), -3, 3));
    const ecpmUsd = clamp(policy.models.adRevenue.baseEcpmUsd * ecpmScale, policy.models.adRevenue.minEcpmUsd, policy.models.adRevenue.maxEcpmUsd);
    const expectedAdRevenueUsd = ecpmUsd / 1000;

    const baseChurnLogit = policy.models.churnRisk.bias + dotProduct(policy.models.churnRisk.weights, features);
    const churnRisk = sigmoid(baseChurnLogit);
    const doseFactor = 1 + 0.25 * features.sessionInterstitialCount + 0.5 * features.postAdQuitRate;
    const churnWithAd = sigmoid(baseChurnLogit + policy.models.churnRisk.adDoseWeight * doseFactor);
    const adInducedChurnDelta = Math.max(0, churnWithAd - churnRisk);

    const confidence = clamp(sampleCount / policy.experiment.minSamples, 0, 1);
    const costs = perAdCosts(policy, features, { adInducedChurnDelta, iapPropensity });
    const netLtvUtility = policy.objective.iaaWeight * expectedAdRevenueUsd - costs.churnUsd - costs.payerUsd;

    return {
      iapPropensity: round4(iapPropensity),
      expectedAdRevenueUsd: round4(expectedAdRevenueUsd),
      churnRisk: round4(churnRisk),
      adInducedChurnDelta: round4(adInducedChurnDelta),
      netLtvUtility: round4(netLtvUtility),
      confidence: round4(confidence),
    };
  }

  /** Draws the player's arm once per policy revision; every later decision under it reuses that arm. */
  function selectArm(
    policy: MonetizationPolicy,
    state: StoredMonetizationState,
  ): { treatment: TreatmentArmKind; arm: PolicyArm; propensity: number } {
    const arms = policy.experiment.arms;
    // Standard mode runs no experiment: every player gets the plain first arm.
    if (mode === 'standard') {
      return { treatment: 'holdout', arm: arms[0], propensity: 1 };
    }
    const kept = state.armAssignment;
    const keptArm = kept?.policyId === policy.policyId && kept.policyRevision === policy.revision
      ? arms.find((a) => a.id === kept.armId)
      : undefined;
    if (kept && keptArm) return { treatment: kept.treatment, arm: keptArm, propensity: kept.propensity };

    const drawn = drawArm(policy, state);
    state.armAssignment = {
      policyId: policy.policyId,
      policyRevision: policy.revision,
      treatment: drawn.treatment,
      armId: drawn.arm.id,
      propensity: drawn.propensity,
    };
    return drawn;
  }

  function drawArm(
    policy: MonetizationPolicy,
    state: StoredMonetizationState,
  ): { treatment: TreatmentArmKind; arm: PolicyArm; propensity: number } {
    const arms = policy.experiment.arms;
    const baselineArm = arms[0];
    const holdoutCutoff = Math.round(policy.experiment.holdoutRate * 10_000);
    if (holdoutCutoff > 0 && state.holdoutBucket < holdoutCutoff) {
      return {
        treatment: 'holdout',
        arm: baselineArm,
        propensity: round4(Math.max(0.001, policy.experiment.holdoutRate)),
      };
    }
    // The learned group plays the policy's own plain arm. The variants are for `explore`, and the learning loop moves
    // the policy toward the one that won. An untrained model picked the ad-heavy variant for every player, so nobody
    // outside the comparison group got the game's own numbers.
    const nonHoldoutMass = Math.max(0.01, 1 - policy.experiment.holdoutRate);
    const exploreProb = arms.length > 1 ? clamp(policy.experiment.explorationRate / nonHoldoutMass, 0, 0.9) : 0;
    // The logged chance is that of this draw of this arm. The 2 draws of one arm are 2 treatments:
    // only `exploit` refuses an ad.
    if (random() < exploreProb) {
      const arm = arms[Math.floor(random() * arms.length)];
      return { treatment: 'explore', arm, propensity: round4(Math.max(0.001, (nonHoldoutMass * exploreProb) / arms.length)) };
    }
    return { treatment: 'exploit', arm: baselineArm, propensity: round4(nonHoldoutMass * (1 - exploreProb)) };
  }

  /** How careful the policy is with one player: 1 for a typical one, above 1 when ads may drive them away or they are
   * a likely payer, below 1 when they tolerate ads. */
  function playerCaution(policy: MonetizationPolicy, estimates: MonetizationEstimates): number {
    // High tolerance + strong ad revenue shrinks cooldown (no arbitrary low fixed ceiling);
    // churn sensitivity or IAP payer value stretches cooldown.
    const toleranceFactor = Math.max(0, 0.12 - estimates.adInducedChurnDelta) * 4 * policy.pacing.highToleranceBoost;
    const churnStretch = estimates.adInducedChurnDelta * 5 * policy.objective.churnPenalty;
    const payerStretch = estimates.iapPropensity * policy.pacing.payerProtectionStrength * policy.objective.iapWeight;
    return clamp((1 + churnStretch + payerStretch) / (1 + toleranceFactor) / TYPICAL_CAUTION, 0.25, 4.0);
  }

  function computeDynamicCooldownMs(
    policy: MonetizationPolicy,
    arm: PolicyArm,
    estimates: MonetizationEstimates,
  ): number {
    const base = policy.pacing.baseInterstitialCooldownMs;
    const rawMultiplier = playerCaution(policy, estimates) * arm.cooldownScale;
    // Cold-start shrinkage toward baseline when sample count is low
    const effectiveMultiplier = 1 + (rawMultiplier - 1) * Math.max(estimates.confidence, 0.2);
    return Math.round(
      clamp(
        base * effectiveMultiplier,
        policy.guardrails.minInterstitialCooldownMs,
        policy.guardrails.maxInterstitialCooldownMs,
      ),
    );
  }

  function rolloverInterstitialDay(state: StoredMonetizationState, t: number): void {
    const today = dayBucket(t);
    if (state.interstitialDay !== today) {
      state.interstitialDay = today;
      state.interstitialCountToday = 0;
    }
  }

  /** Factor on the game's starter numbers for one player. A shadow policy, the comparison group (all of standard
   * mode) and a policy with no starter part keep the game's numbers. */
  function starterFactor(
    state: StoredMonetizationState,
    policy: MonetizationPolicy,
    treatment: TreatmentArmKind,
    arm: PolicyArm,
    estimates: MonetizationEstimates,
  ): number {
    if (policy.mode !== 'active' || treatment === 'holdout' || !policy.starter) return 1;
    // The factor holds for one level of one session, so a rule cannot switch back and forth while the player is in it.
    const key = `${policy.revision}|${arm.id}|${state.level}|${sessionStartedAt}`;
    if (starterFactorMemo?.key !== key) {
      // Few samples keep the player's own part near 1, like the cooldown.
      const own = 1 + (playerCaution(policy, estimates) - 1) * policy.starter.playerWeight * Math.max(estimates.confidence, 0.2);
      const factor = clamp(policy.starter.scale * (arm.starterScale ?? 1) * own, MIN_STARTER_SCALE, MAX_STARTER_SCALE);
      starterFactorMemo = { key, factor: round4(factor) };
    }
    return starterFactorMemo.factor;
  }

  /** What every decision about a player starts from. It never promotes a waiting policy and sends no event. */
  function playerContext(state: StoredMonetizationState) {
    const policy = resolveCohortPolicy(state);
    const { features, sampleCount } = extractFeatures(state);
    const estimates = scoreEstimates(policy, features, sampleCount);
    const { treatment, arm, propensity } = selectArm(policy, state);
    // The rules the policy gives this player. The comparison group keeps the game's own rules, so a policy
    // cannot move the side it is measured against.
    const assigned = treatment === 'holdout' ? gameRules : policy;
    // The rules in force. A shadow policy only watches: every player keeps the game's own rules under it.
    const live = policy.mode === 'active' ? assigned : gameRules;
    const factor = starterFactor(state, policy, treatment, arm, estimates);
    // Only the policy's own rules pace by player. The game's rules keep their plain gap.
    const policyCooldownMs = treatment !== 'holdout'
      ? computeDynamicCooldownMs(policy, arm, estimates)
      : assigned.pacing.baseInterstitialCooldownMs;
    const cooldownMs = policy.mode === 'active' ? policyCooldownMs : live.pacing.baseInterstitialCooldownMs;
    // Only the learned group may refuse an ad on the player's own numbers: explore ads are what the loop learns from.
    const allowedByModel = treatment !== 'exploit' || estimates.netLtvUtility >= policy.pacing.minNetLtvUtility;
    // Only the rules in force move the offer. Under a shadow policy and in the comparison group those are the game's
    // own rules, which carry no such level.
    const own = withEarlierNoAdsOffer(scaleStarter(factor), live.guardrails.noAdsFirstLevel);
    const starterAdFree = withinStarterLevels(state, own.adFreeLevels);
    // The rule that keeps rewarded ads off for this player now. A No Ads owner keeps the rewarded button
    // where the game chose `free` rewards or `watch`; `none` (the default) keeps today's behavior.
    const owner = hasNoAds();
    const adBlock: GuardrailBlockReason | undefined = owner ? 'no_ads' : starterAdFree ? 'starter_ad_free' : undefined;
    const rewardedBlock = owner && noAdsRewarded !== 'none' ? undefined : adBlock;
    // The rule that keeps interstitials off. No Ads stops interstitials under every setting.
    const ruleBlock: GuardrailBlockReason | undefined = adBlock ?? (interstitialFree(state, own) ? 'starter_interstitial' : undefined);
    return { policy, assigned, live, features, sampleCount, estimates, treatment, arm, propensity, factor, own, cooldownMs, policyCooldownMs, allowedByModel, ruleBlock, rewardedBlock };
  }

  type PlayerContext = ReturnType<typeof playerContext>;

  function prepareDecisionContext() {
    const state = loadState();
    promotePendingPolicyIfReady(state);
    return { state, ...playerContext(state), ck: cohortKey(state), decisionId: makeId('dec', now, random, ++seq) };
  }

  /** Adds a line to the player's rules log when the rules differ from the line before. */
  function logRules(state: StoredMonetizationState, ctx: PlayerContext, t: number): void {
    const line: RulesChange = {
      at: t,
      level: state.level,
      playTimeMin: playMinutes(state),
      policyRevision: ctx.policy.revision,
      treatment: ctx.treatment,
      armId: ctx.arm.id,
      cooldownMs: ctx.cooldownMs,
      starterFactor: ctx.factor,
      allowedByModel: ctx.allowedByModel,
      ...(ctx.ruleBlock ? { blockedBy: ctx.ruleBlock } : {}),
    };
    // The gap counts in whole seconds, so a move of a few milliseconds adds no line.
    const rules = (l: RulesChange): string =>
      [l.policyRevision, l.treatment, l.armId, Math.round(l.cooldownMs / 1000), l.starterFactor, l.allowedByModel, l.blockedBy].join('|');
    const last = state.rulesLog[state.rulesLog.length - 1];
    if (!last || rules(last) !== rules(line)) state.rulesLog.push(line);
  }

  /** Wins the player needs between two interstitials now. It moves with the player's own ad gap, so one learned number
   * paces both. The gap stays inside the game's limits here, whatever limits a policy names. */
  function winsNeeded(state: StoredMonetizationState, cooldownMs: number): number {
    const step = interstitialRules.winsBetween.filter((s) => s.fromLevel <= state.level).pop();
    if (!step) return 0;
    const g = gameRules.guardrails;
    const gap = clamp(cooldownMs, g.minInterstitialCooldownMs, g.maxInterstitialCooldownMs);
    return Math.max(1, Math.round((step.wins * gap) / gameRules.pacing.baseInterstitialCooldownMs));
  }

  /** The game's own interstitial rule that stops an ad now. The same under every policy and in every group. */
  function gameBlock(state: StoredMonetizationState, placement: string, cooldownMs: number): GuardrailBlockReason | undefined {
    const r = interstitialRules;
    if (r.payersFree && state.realPurchaseCount > 0) return 'payer';
    if (r.firstSessionFree && state.playSessions <= 1) return 'first_session';
    if (r.afterWinOnly && (NOT_A_WIN_PLACEMENTS.has(placement) || !state.lastAttemptWon)) return 'not_a_win';
    if (sessionWins <= r.sessionFreeWins && r.sessionFreeWins > 0) return 'session_wins';
    if (r.maxPerDay !== null && state.interstitialCountToday >= r.maxPerDay) return 'daily_cap';
    if (state.winsSinceInterstitial < winsNeeded(state, cooldownMs)) return 'wins_between';
    return undefined;
  }

  /** The first pacing rule of `rules` that stops an interstitial now, with `cooldownMs` between two ads. */
  function pacingBlock(
    state: StoredMonetizationState,
    rules: MonetizationPolicy,
    placement: string,
    cooldownMs: number,
    t: number,
  ): GuardrailBlockReason | undefined {
    const g = rules.guardrails;
    if (!g.naturalTransitions.includes(placement)) return 'non_natural_transition';
    if (t - sessionStartedAt < g.sessionWarmupMs) return 'session_warmup';
    if (g.maxDailyInterstitials !== null && state.interstitialCountToday >= g.maxDailyInterstitials) return 'daily_cap';
    const gap = Math.max(cooldownMs, gameRules.guardrails.minInterstitialCooldownMs);
    if (state.lastAdAt !== null && t - state.lastAdAt < gap) return 'cooldown';
    return gameBlock(state, placement, cooldownMs);
  }

  function evaluateInterstitial(placement: string): MonetizationDecision {
    const ctx = prepareDecisionContext();
    const { state, policy, assigned, live, estimates, treatment, arm, propensity, ck, decisionId } = ctx;
    const effectiveCooldownMs = ctx.policyCooldownMs;
    const t = now();
    rolloverInterstitialDay(state, t);

    // What the policy decides, and what stops the ad for the player. The two differ only under a shadow policy.
    const policyBlock = ctx.ruleBlock ?? pacingBlock(state, assigned, placement, effectiveCooldownMs, t);
    const guardrailBlocked = live === assigned
      ? policyBlock
      : ctx.ruleBlock ?? pacingBlock(state, live, placement, ctx.cooldownMs, t);

    const dynamicAllow = !policyBlock && ctx.allowedByModel;
    // A starter rule is part of the player's arm, so what the player does while it holds still counts for that arm.
    if (!guardrailBlocked || STARTER_BLOCK_REASONS.has(guardrailBlocked)) {
      state.lastAttribution = { policyId: policy.policyId, policyRevision: policy.revision, decisionId, treatment, armId: arm.id, propensity };
    }
    logRules(state, ctx, t);

    const decision: MonetizationDecision = {
      decisionId,
      policyId: policy.policyId,
      policyRevision: policy.revision,
      policySource: policy.source,
      treatment,
      armId: arm.id,
      propensity,
      format: 'interstitial',
      placement,
      allow: dynamicAllow,
      applied: policy.mode === 'active',
      effectiveCooldownMs,
      ...(guardrailBlocked ? { guardrailBlocked } : {}),
      estimates,
      cohortKey: ck,
    };

    const event: DecisionFeedbackEvent = {
      eventId: `evt_${decisionId}`,
      type: 'monetization_decision',
      ...eventMeta(state, t),
      decisionId,
      policyId: policy.policyId,
      policyRevision: policy.revision,
      treatment,
      armId: arm.id,
      propensity,
      format: 'interstitial',
      placement,
      allow: dynamicAllow,
      ...(guardrailBlocked ? { guardrailBlocked } : {}),
      effectiveCooldownMs,
      iapPropensity: estimates.iapPropensity,
      expectedAdRevenueUsd: estimates.expectedAdRevenueUsd,
      churnRisk: estimates.churnRisk,
      adInducedChurnDelta: estimates.adInducedChurnDelta,
      netLtvUtility: estimates.netLtvUtility,
      confidence: estimates.confidence,
    };
    emitFeedback(state, event);
    saveState(state);
    return decision;
  }

  function rewardedMinLevel(policy: MonetizationPolicy, placement: string): number {
    return policy.guardrails.rewardedPlacements[placement] ?? policy.guardrails.rewardedFirstLevel;
  }

  /** No Ads, level and daily-limit check for the rewarded button. It records nothing, so the game may poll it.
   * `watchedToday` is the number of rewarded ads the player finished today. */
  function rewardedUnlocked(placement = '', watchedToday = 0): boolean {
    const state = loadState();
    const { live, rewardedBlock } = playerContext(state);
    if (rewardedBlock) return false;
    const cap = live.guardrails.rewardedDailyCap;
    if (cap && state.level >= cap.fromLevel && watchedToday >= cap.count) return false;
    if (state.level < rewardedMinLevel(live, placement)) return false;
    // An owner reaches this line under `free` or `watch`; only `free` has a daily limit.
    return !(noAdsRewarded === 'free' && hasNoAds()) || freeRewardsLeft(state, placement) > 0;
  }

  /** Starts a new free-reward day when the UTC day changed. */
  function rolloverFreeRewardDay(state: StoredMonetizationState, t: number): void {
    const today = dayBucket(t);
    if (state.freeRewardDay !== today) {
      state.freeRewardDay = today;
      state.freeRewardsToday = {};
    }
  }

  /** Free rewards a No Ads owner may still take at this placement today. */
  function freeRewardsLeft(state: StoredMonetizationState, placement: string): number {
    rolloverFreeRewardDay(state, now());
    return Math.max(0, noAdsFreeDailyLimit - (state.freeRewardsToday[placement] ?? 0));
  }

  /** True while this placement's reward comes free, without an ad, for a No Ads owner. */
  function rewardedFreeForOwner(placement: string): boolean {
    if (noAdsRewarded !== 'free' || !hasNoAds()) return false;
    return freeRewardsLeft(loadState(), placement) > 0;
  }

  /** Takes one free reward for a No Ads owner. The game grants the reward itself when
   * `showRewarded` resolves true; this counts it against the per-placement daily limit. */
  function recordFreeReward(placement: string): void {
    const state = loadState();
    rolloverFreeRewardDay(state, now());
    state.freeRewardsToday[placement] = (state.freeRewardsToday[placement] ?? 0) + 1;
    saveState(state);
  }

  /** For a player who had the game before this SDK: pass what the game knows, once, at start.
   * `paid` marks the player as a real payer without inventing an amount or a date. `playTimeMs` and
   * `sessionsCount` from before keep the starter and first-session rules from treating them as a
   * newcomer. Each number only raises what the SDK counted; calling it again changes nothing. */
  function importPlayer(history: { paid?: boolean; playTimeMs?: number; sessionsCount?: number }): void {
    const state = loadState();
    const whole = (value?: number) => Number.isFinite(value) ? Math.max(0, Math.floor(value!)) : 0;
    if (history.paid === true) state.realPurchaseCount = Math.max(state.realPurchaseCount, 1);
    state.playTimeMs = Math.max(state.playTimeMs, whole(history.playTimeMs));
    state.sessionsCount = Math.max(state.sessionsCount, whole(history.sessionsCount));
    state.playSessions = Math.max(state.playSessions, whole(history.sessionsCount));
    saveState(state);
  }

  /** Ad income to the millionth: one view can pay less than 0.00005. */
  const roundIncome = (amount: number): number => Math.round(amount * 1_000_000) / 1_000_000;

  function attributionOf(decision: MonetizationDecision): AttributionSnapshot {
    const { policyId, policyRevision, decisionId, treatment, armId, propensity } = decision;
    return { policyId, policyRevision, decisionId, treatment, armId, propensity };
  }

  /** Ad income as the network reported it, in its own currency, never converted. A paid report may
   * arrive after the ad closed; it is recorded whenever it arrives. It is never a second impression:
   * `decision` and `exposureId` (from `recordAdShown`) tie it to the ad it pays for. */
  function recordAdRevenue(report: {
    decision?: MonetizationDecision;
    exposureId?: string;
    placement: string;
    format: 'interstitial' | 'rewarded';
    amount: number;
    currency: string;
    network?: string;
    revenueSource?: RevenueSource;
  }): void {
    const state = loadState();
    const t = now();
    const amount = Math.max(0, Number.isFinite(report.amount) ? report.amount : 0);
    const event: AdRevenueFeedbackEvent = {
      eventId: makeId('rev', now, random, ++seq),
      type: 'ad_revenue',
      ...eventMeta(state, t),
      ...(report.decision ? attributionOf(report.decision) : {}),
      ...(report.exposureId ? { exposureId: report.exposureId } : {}),
      placement: report.placement,
      format: report.format,
      amount: roundIncome(amount),
      currency: report.currency,
      revenueUsd: report.currency === 'USD' ? roundIncome(amount) : 0,
      ...(report.network ? { network: report.network } : {}),
      revenueSource: report.revenueSource ?? 'real',
    };
    if (emitFeedback(state, event)) saveState(state);
  }

  function evaluateRewarded(placement: string): MonetizationDecision {
    const { state, policy, assigned, live, estimates, treatment, arm, propensity, rewardedBlock, ck, decisionId } = prepareDecisionContext();
    const blockUnder = (rules: MonetizationPolicy): GuardrailBlockReason | undefined =>
      rewardedBlock ?? (state.level < rewardedMinLevel(rules, placement) ? 'min_level' : undefined);
    // As for an interstitial: `allow` is the policy's answer, `guardrailBlocked` the rule in force for the player.
    const guardrailBlocked = blockUnder(live);
    return {
      decisionId,
      policyId: policy.policyId,
      policyRevision: policy.revision,
      policySource: policy.source,
      treatment,
      armId: arm.id,
      propensity,
      format: 'rewarded',
      placement,
      allow: !blockUnder(assigned),
      applied: policy.mode === 'active',
      effectiveCooldownMs: settings.ads.cooldownMs,
      ...(guardrailBlocked ? { guardrailBlocked } : {}),
      estimates,
      cohortKey: ck,
    };
  }

  function evaluateIapOffers(offers: IapOfferCandidate[]): RankedIapOffer[] {
    const state = loadState();
    const ctx = playerContext(state);
    const { live, features, own } = ctx;
    // A shadow policy does not reorder the shop, and the comparison group keeps the game's order: offers follow the rules in force.
    const estimates = live === ctx.policy ? ctx.estimates : scoreEstimates(live, features, ctx.sampleCount);
    const w = live.pacing.iapOfferPriorityWeights;
    const t = now();
    const sellsNoAds = (o: IapOfferCandidate): boolean => o.category === 'no_ads' || o.includesNoAds === true;
    const hideNoAds = noAdsOffersHidden(state, own);

    return offers
      .filter((o) => !(hideNoAds && sellsNoAds(o)))
      .map((offer) => {
        const recentHours = offer.lastShownAt ? Math.max(0, (t - offer.lastShownAt) / 3_600_000) : 48;
        const fatigue = offer.lastShownAt ? Math.exp(-recentHours / 6) * w.recencyDecay : 0;
        let categoryBonus = 0;
        if (sellsNoAds(offer) && state.totalInterstitials >= 2) categoryBonus += 0.35;
        if (offer.category === 'starter' && state.realPurchaseCount === 0) categoryBonus += 0.3;
        if (offer.category === 'booster' && features.consecutiveFailsNorm > 0.3) categoryBonus += 0.4;
        if (offer.category === 'coins' && features.lowCurrencyPressure > 0.5) categoryBonus += 0.35;
        const rawScore =
          estimates.iapPropensity * w.propensity +
          features.lowCurrencyPressure * w.lowCoins +
          features.consecutiveFailsNorm * w.failStreak +
          clamp(features.shopClicksLog * 0.4 + features.shopViewsLog * 0.2, 0, 1.5) * w.shopInterest +
          categoryBonus -
          fatigue;
        const score = round4(clamp(rawScore, 0, 5));
        const priority: RankedIapOffer['priority'] = score >= 1.2 ? 'high' : score >= 0.55 ? 'medium' : 'low';
        const reason = estimates.iapPropensity >= 0.4
          ? 'high_iap_propensity'
          : features.consecutiveFailsNorm >= 0.4
            ? 'fail_streak_help'
            : features.lowCurrencyPressure >= 0.5
              ? 'low_currency_need'
              : 'baseline_offer';
        return { offerId: offer.id, ...(offer.sku ? { sku: offer.sku } : {}), score, priority, reason };
      })
      .sort((a, b) => b.score - a.score);
  }

  function resolvePendingExposure(
    state: StoredMonetizationState,
    outcome: AdOutcomeFeedbackEvent['outcome'],
    inferredBy: AdOutcomeFeedbackEvent['inferredBy'],
    nextLevelStarted: boolean,
  ): void {
    const pending = state.pendingExposure;
    if (!pending) return;
    const t = now();
    const timeToOutcomeMs = Math.max(0, t - pending.overlayClosedAt);
    state.postAdObservations += 1;
    if (isPostAdQuitOutcome(outcome)) {
      state.postAdQuits += 1;
    } else {
      state.postAdResumes += 1;
    }
    const event: AdOutcomeFeedbackEvent = {
      eventId: `out_${pending.exposureId}`,
      type: 'ad_outcome',
      ...eventMeta(state, t),
      exposureId: pending.exposureId,
      decisionId: pending.decisionId,
      policyId: pending.policyId,
      policyRevision: pending.policyRevision,
      treatment: pending.treatment,
      armId: pending.armId,
      propensity: pending.propensity,
      placement: pending.placement,
      outcome,
      inferredBy,
      sinceLastAdMs: pending.sinceLastAdMs,
      timeToOutcomeMs,
      nextLevelStarted,
      revenueSource: pending.revenueSource,
    };
    state.pendingExposure = null;
    emitFeedback(state, event);
  }

  /** The player stayed in the game after the ad. A short trip to the background on the way is named as such. */
  function resolveAsStayed(state: StoredMonetizationState, nextLevelStarted: boolean): void {
    const pending = state.pendingExposure;
    if (!pending) return;
    const hadBriefBg = pending.backgroundedAt !== null || pending.cameBack === true;
    resolvePendingExposure(
      state,
      hadBriefBg ? 'brief_background_resumed' : 'resumed_action',
      hadBriefBg ? 'resume' : 'action',
      nextLevelStarted,
    );
  }

  function resolveActivePendingExposure(state: StoredMonetizationState, nextLevelStarted: boolean): boolean {
    if (!state.pendingExposure || adOverlayActive) return false;
    resolveAsStayed(state, nextLevelStarted);
    return true;
  }

  /** A return day counts only when the player opened the game inside that 24-hour window after install.
   * A window that passed without a visit is reported as `returned: false`. */
  function checkDelayedReturnMilestones(state: StoredMonetizationState, t: number): boolean {
    let reported = false;
    const daysSinceInstall = Math.floor((t - state.installAt) / DAY_MS);
    const buckets: (1 | 3 | 7 | 30)[] = [1, 3, 7, 30];
    const activeDays = Math.max(1, daysSinceInstall);
    const avgDailyAdDose = state.totalInterstitials / activeDays;
    const attr = state.lastAttribution;
    for (const dayBucketValue of buckets) {
      if (daysSinceInstall >= dayBucketValue && !state.emittedReturnDays.includes(dayBucketValue)) {
        const event: ReturnObservationFeedbackEvent = {
          eventId: `ret_${state.installId}_d${dayBucketValue}`,
          type: 'return_observation',
          ...eventMeta(state, t),
          dayBucket: dayBucketValue,
          returned: daysSinceInstall === dayBucketValue,
          ...(attr
            ? {
                attributedPolicyId: attr.policyId,
                policyRevision: attr.policyRevision,
                attributedDecisionId: attr.decisionId,
                attributedTreatment: attr.treatment,
                attributedArmId: attr.armId,
                attributedPropensity: attr.propensity,
              }
            : {}),
          avgDailyAdDose: round4(avgDailyAdDose),
        };
        // The day is marked only when the event goes out: an answer that comes later still reports it.
        if (emitFeedback(state, event)) {
          reported = true;
        }
      }
    }
    return reported;
  }

  /** One player's behaviour numbers. A No Ads owner's numbers go out too, so similar players can be found. */
  function buildSignals(state: StoredMonetizationState): PolicyFetchSignals {
    const levelsPlayed = state.levelsPlayed;
    return {
      levelsPlayed,
      sessionsCount: state.sessionsCount,
      winRate: levelsPlayed > 0 ? round4(state.wins / levelsPlayed) : 0,
      failRate: levelsPlayed > 0 ? round4(state.fails / levelsPlayed) : 0,
      quitRate: levelsPlayed > 0 ? round4(state.quits / levelsPlayed) : 0,
      retryRate: levelsPlayed > 0 ? round4(state.retries / levelsPlayed) : 0,
      realPurchaseCount: state.realPurchaseCount,
      realSpendUsd: round4(state.realSpendUsd),
      shopViews: state.shopViews,
      shopClicks: state.shopClicks,
      rewardedOffers: state.rewardedOffers,
      rewardedCompletions: state.rewardedCompletions,
      sessionInterstitialCount,
      postAdQuitRate: state.postAdObservations > 0 ? round4(state.postAdQuits / state.postAdObservations) : 0,
      avgSessionDurationMs: state.sessionsCount > 0 ? Math.round(state.sessionDurationSumMs / state.sessionsCount) : 0,
      daysSinceInstall: Math.max(0, Math.floor((now() - state.installAt) / DAY_MS)),
      lowCurrencyPressure: round4(clamp(options.getWalletPressure?.() ?? 0, 0, 1)),
      noAdsOwned: hasNoAds(),
    };
  }

  function buildPolicyRequest(state: StoredMonetizationState, trigger: PolicyTrigger): PolicyFetchRequest {
    return {
      schemaVersion: MONETIZATION_SCHEMA_VERSION,
      requestId: makeId('req', now, random, ++seq),
      gameId: settings.gameId,
      installId: state.installId,
      ...(state.deviceId ? { deviceId: state.deviceId } : {}),
      trigger,
      currentPolicyRevision: activePolicy.revision,
      context: {
        platform,
        ...(country ? { country } : {}),
        acquisitionChannel,
        ...(monCfg.appVersion ? { appVersion: monCfg.appVersion } : {}),
      },
      signals: buildSignals(state),
    };
  }

  /** Standard mode plays the game's own rules, so it never asks for a learned policy. No policy request
   * goes out before the player's consent answer, and none while analytics is off. */
  function requestPolicySync(trigger: PolicyTrigger, opts: { force?: boolean } = {}): Promise<MonetizationPolicy | null> {
    if (consentAnswer() !== 'granted') return Promise.resolve(null);
    if (mode === 'standard') return Promise.resolve(null);
    if (!options.policyFetcher && !monCfg.policyEndpoint) return Promise.resolve(null);
    if (inFlightPolicySync) return inFlightPolicySync;

    const state = loadState();
    const t = now();
    const today = dayBucket(t);
    if (state.policySyncDay !== today) {
      state.policySyncDay = today;
      state.policySyncCountToday = 0;
    }
    const re = activePolicy.reevaluation;
    if (!opts.force) {
      if (sessionPolicyRequests >= re.maxRequestsPerSession) return Promise.resolve(null);
      if (state.policySyncCountToday >= re.maxRequestsPerDay) return Promise.resolve(null);
      const isInitialColdFetch = trigger === 'first_launch' && state.lastPolicySyncAt === null;
      if (!isInitialColdFetch && state.lastPolicySyncAt !== null && t - state.lastPolicySyncAt < re.minIntervalMs) {
        return Promise.resolve(null);
      }
    }

    const request = buildPolicyRequest(state, trigger);
    sessionPolicyRequests += 1;
    state.policySyncCountToday += 1;
    state.lastPolicySyncAt = t;
    saveState(state);

    const run = async (): Promise<MonetizationPolicy | null> => {
      try {
        let response: PolicyFetchResponse | null = null;
        if (options.policyFetcher) {
          response = await options.policyFetcher(request, {
            token: monCfg.policyAuthToken,
            endpoint: monCfg.policyEndpoint,
          });
        } else if (monCfg.policyEndpoint) {
          const fetcher = options.fetch ?? globalThis.fetch;
          if (!fetcher) return null;
          const headers: Record<string, string> = { 'content-type': 'application/json' };
          if (monCfg.policyAuthToken) headers.authorization = `Bearer ${monCfg.policyAuthToken}`;
          const res = await fetcher(monCfg.policyEndpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify(request),
          });
          if (!res.ok) return null;
          response = (await res.json()) as PolicyFetchResponse;
        }
        // An answer to another request, or in another format, changes nothing.
        if (response?.requestId !== request.requestId || response.schemaVersion !== MONETIZATION_SCHEMA_VERSION) return null;
        if (response.status === 'not_modified') {
          // The server confirmed the policy in use, so it took back the one still waiting.
          discardPendingPolicy();
          return null;
        }
        if (response.status !== 'ok' || !response.policy) return null;
        const applied = applyRemotePolicy(response.policy, { immediate: false });
        return applied.ok ? response.policy : null;
      } catch {
        return null;
      }
    };

    // Cleared after the assignment, so a fetch that fails at once does not leave a finished sync in place.
    inFlightPolicySync = run().finally(() => { inFlightPolicySync = null; });
    return inFlightPolicySync;
  }

  function recordSessionStart(): void {
    const state = loadState();
    const t = now();
    sessionStartedAt = t;
    playClockAt = t;
    inBackground = false;
    backgroundSince = null;
    state.playSessions += 1;
    sessionWins = 0;
    sessionInterstitialCount = 0;
    sessionPolicyRequests = 0;
    adOverlayActive = false;
    adOverlayClosedAt = null;

    // Infer silent post-ad exit from previous session via persisted heartbeat & next launch
    // The absence starts when the player left, because a timer may send heartbeats from the background.
    if (state.pendingExposure &&
      t - (state.pendingExposure.backgroundedAt ?? state.pendingExposure.lastHeartbeatAt) >= activePolicy.guardrails.abandonWindowMs) {
      resolvePendingExposure(state, 'inferred_post_ad_quit', 'next_launch_heartbeat', false);
    } else if (state.pendingExposure && state.pendingExposure.backgroundedAt !== null) {
      // The phone ended the game in the background, and the player is back soon enough to count as a resume.
      state.pendingExposure.backgroundedAt = null;
      state.pendingExposure.cameBack = true;
    }

    if (state.lastSessionStartAt !== null && t > state.lastSessionStartAt) {
      state.sessionGapSumHours += (t - state.lastSessionStartAt) / 3_600_000;
      state.sessionGapCount += 1;
    }
    const isFirstLaunch = state.sessionsCount === 0;
    state.sessionsCount += 1;
    state.lastSessionStartAt = t;
    checkDelayedReturnMilestones(state, t);
    // One behaviour snapshot per session, in both modes and for a No Ads owner too.
    const signalsEvent: PlayerSignalsFeedbackEvent = {
      eventId: `sig_${state.installId}_${state.sessionsCount}`,
      type: 'player_signals',
      ...eventMeta(state, t),
      mode,
      level: state.level,
      playTimeMin: playMinutes(state),
      platform,
      ...(country ? { country } : {}),
      signals: buildSignals(state),
    };
    emitFeedback(state, signalsEvent);
    logRules(state, playerContext(state), t);
    saveState(state);

    // Non-blocking background policy sync on launch/session start
    if (isFirstLaunch && activePolicy.reevaluation.onFirstLaunch) {
      void requestPolicySync('first_launch');
    } else if (!isFirstLaunch && activePolicy.reevaluation.onSessionStart) {
      const expired = activePolicy.expiresAt <= t;
      void requestPolicySync(expired ? 'ttl_refresh' : 'session_start');
    }
  }

  function recordHeartbeat(): void {
    const state = loadState();
    countPlayTime(state);
    if (!state.pendingExposure) return;
    const t = now();
    state.pendingExposure.lastHeartbeatAt = t;
    if (!state.pendingExposure.backgroundedAt &&
      t - state.pendingExposure.overlayClosedAt >= activePolicy.guardrails.postAdObservationWindowMs) {
      // The player is in the game past the post-ad observation window.
      resolveAsStayed(state, false);
    }
    saveState(state);
  }

  function recordAction(kind: 'gameplay' | 'level_start' = 'gameplay'): void {
    const state = loadState();
    if (resolveActivePendingExposure(state, kind === 'level_start')) {
      saveState(state);
    }
  }

  function onAppBackground(): void {
    const t = now();
    const state = loadState();
    // Critical: distinguish ad overlay focus loss from genuine player exit!
    const causedByAd = adOverlayActive || (adOverlayClosedAt !== null && t - adOverlayClosedAt <= OVERLAY_DISMISS_GRACE_MS);
    if (!causedByAd && state.pendingExposure &&
      t - state.pendingExposure.overlayClosedAt <= activePolicy.guardrails.postAdObservationWindowMs) {
      state.pendingExposure.backgroundedAt = t;
    }
    // Saved every time: the phone may end the game in the background, and the play time must survive.
    saveState(state);
    if (!inBackground) backgroundSince = t;
    inBackground = true;
  }

  function onAppResume(): void {
    const t = now();
    // Time in the background is not play time, during an ad too.
    inBackground = false;
    playClockAt = t;
    const awaySince = backgroundSince;
    backgroundSince = null;
    if (adOverlayActive) return;
    const state = loadState();
    if (awaySince !== null && t - awaySince >= NEW_SESSION_AWAY_MS) {
      state.playSessions += 1;
      sessionWins = 0;
      saveState(state);
    }
    // A guess, not measured: phones may keep the app in memory overnight, so a resume can be a return.
    if (state.sessionsCount > 0 && checkDelayedReturnMilestones(state, t)) saveState(state);
    if (!state.pendingExposure || state.pendingExposure.backgroundedAt === null) return;
    const awayMs = t - state.pendingExposure.backgroundedAt;
    if (awayMs >= activePolicy.guardrails.abandonWindowMs) {
      resolvePendingExposure(state, 'inferred_post_ad_quit', 'next_launch_heartbeat', false);
      saveState(state);
      if (activePolicy.reevaluation.onPostAdExitSpike) {
        void requestPolicySync('post_ad_behavior');
      }
    } else {
      // The player is back in the game, so heartbeats count again. The ad's result stays open until the player
      // acts, stays past the observation window or leaves again.
      state.pendingExposure.backgroundedAt = null;
      state.pendingExposure.cameBack = true;
      if (awayMs > activePolicy.guardrails.abandonGraceMs) state.pendingExposure.lastHeartbeatAt = t;
      saveState(state);
    }
  }

  function recordSessionEnd(durationMs?: number): void {
    const state = loadState();
    const t = now();
    const dur = durationMs !== undefined && Number.isFinite(durationMs) && durationMs >= 0
      ? durationMs
      : Math.max(0, t - sessionStartedAt);
    state.sessionDurationSumMs += dur;
    if (state.pendingExposure && !adOverlayActive) {
      if (t - state.pendingExposure.overlayClosedAt <= activePolicy.guardrails.postAdObservationWindowMs) {
        resolvePendingExposure(state, 'session_end_after_ad', 'session_end', false);
      } else if (state.pendingExposure.backgroundedAt === null) {
        // The player was still in the game past the observation window. Left open, the next launch would call it a quit.
        resolveAsStayed(state, false);
      }
    }
    saveState(state);
  }

  function setLevel(level: number): void {
    const state = loadState();
    const next = Number.isFinite(level) && level >= 0 ? Math.floor(level) : 0;
    state.level = next;
    saveState(state);
    const step = activePolicy.reevaluation.levelMilestoneStep;
    if (next > 0 && step > 0 && next % step === 0 && next > lastLevelMilestoneSynced) {
      lastLevelMilestoneSynced = next;
      void requestPolicySync('level_milestone');
    }
  }

  function recordLevelAttempt(attempt: { level: number; result: 'complete' | 'fail' | 'quit'; retries?: number }): void {
    const state = loadState();
    state.level = Math.max(state.level, Math.floor(attempt.level));
    state.levelsPlayed += 1;
    state.lastAttemptWon = attempt.result === 'complete';
    if (attempt.result === 'complete') {
      state.wins += 1;
      state.winsSinceInterstitial += 1;
      sessionWins += 1;
      state.consecutiveFails = 0;
    } else if (attempt.result === 'fail') {
      state.fails += 1;
      state.consecutiveFails += 1;
    } else {
      state.quits += 1;
      state.consecutiveFails = 0;
    }
    state.retries += Math.max(0, Math.floor(attempt.retries ?? 0));
    resolveActivePendingExposure(state, true);
    saveState(state);
    const step = activePolicy.reevaluation.levelMilestoneStep;
    if (state.levelsPlayed > 0 && step > 0 && state.levelsPlayed % step === 0) {
      void requestPolicySync('level_milestone');
    }
  }

  function recordPurchase(purchase: {
    transactionId: string;
    sku: string;
    productKind: 'consumable' | 'entitlement';
    entitlement?: string;
    revenueUsd: number;
    currency?: string;
    revenueSource: RevenueSource;
    /** A store test or sandbox purchase. It never counts as real revenue, whatever its source says. */
    test?: boolean;
  }): { deduplicated: boolean } {
    const state = loadState();
    if (claimedTxSet.has(purchase.transactionId)) {
      return { deduplicated: true };
    }
    claimedTxSet.add(purchase.transactionId);
    state.claimedTransactionIds.push(purchase.transactionId);
    const t = now();
    const safeRev = Math.max(0, Number.isFinite(purchase.revenueUsd) ? purchase.revenueUsd : 0);
    // A test purchase is never real revenue. Strictly separate real vs fake: only real purchases
    // update payer/RFM features.
    const source: RevenueSource = purchase.test === true ? 'fake' : purchase.revenueSource;
    if (source === 'real') {
      state.realPurchaseCount += 1;
      state.realSpendUsd += safeRev;
      state.lastRealPurchaseAt = t;
    }
    if (purchase.entitlement && noAdsEntitlementIds().includes(purchase.entitlement)) {
      noAdsOverride = true;
    }
    const event: PurchaseFeedbackEvent = {
      eventId: `pur_${purchase.transactionId}`,
      type: 'purchase_event',
      ...eventMeta(state, t),
      transactionId: purchase.transactionId,
      sku: purchase.sku,
      productKind: purchase.productKind,
      ...(purchase.entitlement ? { entitlement: purchase.entitlement } : {}),
      revenueSource: source,
      revenueUsd: safeRev,
      currency: purchase.currency ?? 'USD',
      ...(purchase.test === true ? { test: true } : {}),
      ...state.lastAttribution,
    };
    emitFeedback(state, event);
    saveState(state);
    if (source === 'real' && activePolicy.reevaluation.onPurchaseChange) {
      void requestPolicySync('purchase_change');
    }
    return { deduplicated: false };
  }

  function recordShopEvent(kind: 'view' | 'click' | 'cancel'): void {
    const state = loadState();
    if (kind === 'view') state.shopViews += 1;
    else if (kind === 'click') state.shopClicks += 1;
    else state.shopCancels += 1;
    saveState(state);
  }

  function recordRewardedOffer(_placement: string): void {
    const state = loadState();
    state.rewardedOffers += 1;
    saveState(state);
  }

  function beginAdOverlay(): void {
    adOverlayActive = true;
  }

  function endAdOverlay(): void {
    if (!adOverlayActive) return;
    adOverlayActive = false;
    adOverlayClosedAt = now();
  }

  /** Returns the exposure id, which `recordAdRevenue` takes when the income arrives later. */
  function recordAdShown(params: {
    decision: MonetizationDecision;
    format: 'interstitial' | 'rewarded';
    placement: string;
    result: AdShowResult;
  }): string {
    const state = loadState();
    const t = now();
    const revenueSource: RevenueSource = params.result.revenueSource ?? 'fake';
    const sinceLastAdMs = state.lastInterstitialAt !== null ? Math.max(0, t - state.lastInterstitialAt) : null;
    const exposureId = makeId('exp', now, random, ++seq);
    const attr = attributionOf(params.decision);

    if (params.result.shown) state.lastAdAt = t;
    if (params.format === 'interstitial' && params.result.shown) {
      state.winsSinceInterstitial = 0;
      rolloverInterstitialDay(state, t);
      state.interstitialCountToday += 1;
      state.totalInterstitials += 1;
      sessionInterstitialCount += 1;
      state.lastInterstitialAt = t;
      state.pendingExposure = {
        ...attr,
        exposureId,
        placement: params.placement,
        sinceLastAdMs,
        revenueSource,
        overlayClosedAt: t,
        lastHeartbeatAt: t,
        backgroundedAt: null,
      };
    } else if (params.format === 'rewarded' && params.result.completed) {
      state.rewardedCompletions += 1;
      if (state.rewardedOffers < state.rewardedCompletions) {
        state.rewardedOffers = state.rewardedCompletions;
      }
    }

    const baseMeta = {
      ...eventMeta(state, t),
      ...attr,
      exposureId,
      format: params.format,
      placement: params.placement,
      revenueSource,
    };

    const exposureEvent: AdExposureFeedbackEvent = {
      eventId: `expevt_${exposureId}`,
      type: 'ad_exposure',
      ...baseMeta,
      sinceLastAdMs,
      sessionInterstitialCount,
      shown: params.result.shown,
      ...(params.result.completed !== undefined ? { completed: params.result.completed } : {}),
    };
    emitFeedback(state, exposureEvent);

    if (params.result.shown) {
      // Ad income the adapter reported in its own currency, never converted. Only a USD report fills
      // `revenueUsd`; no rate is invented on the device.
      const pair = params.result.revenue
        && Number.isFinite(params.result.revenue.amount)
        && typeof params.result.revenue.currency === 'string'
        ? params.result.revenue
        : null;
      // The legacy USD fields, used only when the adapter reported no currency pair.
      const legacyUsd = typeof params.result.revenueUsd === 'number' && Number.isFinite(params.result.revenueUsd) && params.result.revenueUsd >= 0
        ? params.result.revenueUsd
        : (revenueSource === 'real' && typeof params.result.ecpmUsd === 'number' ? params.result.ecpmUsd / 1000 : 0);
      // Without any income report the currency is unknown: it may still arrive through `recordAdRevenue`.
      const currency = pair?.currency ?? params.result.currency
        ?? (params.result.revenueUsd !== undefined || params.result.ecpmUsd !== undefined ? 'USD' : undefined);
      const revenueUsd = pair
        ? (pair.currency === 'USD' ? Math.max(0, pair.amount) : 0)
        : legacyUsd;
      const impressionEvent: AdImpressionFeedbackEvent = {
        eventId: `imp_${exposureId}`,
        type: 'ad_impression',
        ...baseMeta,
        revenueUsd: roundIncome(revenueUsd),
        ...(pair ? { revenueAmount: roundIncome(Math.max(0, pair.amount)), revenueCurrency: pair.currency } : {}),
        ...(params.result.ecpmUsd !== undefined ? { ecpmUsd: params.result.ecpmUsd } : {}),
        ...(params.result.network ? { network: params.result.network } : {}),
        ...(currency ? { currency } : {}),
      };
      emitFeedback(state, impressionEvent);
    }

    saveState(state);
    return exposureId;
  }

  async function flushFeedback(): Promise<MonetizationFeedbackEvent[]> {
    const answer = consentAnswer();
    // Refusal or Analytics off drops events held before consent; an already-consented batch waits for a later yes.
    if (answer === 'denied') {
      pendingConsentFeedback.clear();
      return [];
    }
    if (answer !== 'granted') return [];
    promotePendingConsent();
    if (!feedbackQueue.length) return [];
    const batch = feedbackQueue.splice(0, feedbackQueue.length);
    try {
      await options.feedbackSink?.(batch);
    } catch (error) {
      // Keep the batch for the next flush.
      feedbackQueue.unshift(...batch);
      trimFeedbackQueue();
      throw error;
    }
    return batch;
  }

  function getFeedbackQueue(): MonetizationFeedbackEvent[] {
    return [...feedbackQueue];
  }

  function getPolicyState() {
    const state = loadState();
    return {
      active: activePolicy,
      pending: pendingPolicy,
      historyRevisions: state.policyHistory.map((p) => p.revision),
      installId: state.installId,
      deviceId: state.deviceId,
      cohortKey: cohortKey(state),
      noAds: hasNoAds(),
      adOverlayActive,
      pendingExposure: state.pendingExposure,
    };
  }

  /** Read-only: the rules this player gets now and how they changed. It sends no event and shows no ad. */
  function getRulesView() {
    const state = loadState();
    const ctx = playerContext(state);
    const { policy } = ctx;
    return {
      mode,
      policyId: policy.policyId,
      policyRevision: policy.revision,
      policySource: policy.source,
      /** False while the policy only observes (`shadow`): its decisions are logged, and the game's own rules apply. */
      applied: policy.mode === 'active',
      /** The player's group: `holdout` keeps the game's plain rules, `explore` tries an arm, `exploit` gets the learned rules. */
      treatment: ctx.treatment,
      armId: ctx.arm.id,
      level: state.level,
      playTimeMin: playMinutes(state),
      noAds: hasNoAds(),
      starter: {
        /** The game's numbers, from its config. */
        game: starter,
        /** This player's numbers: the game's numbers times `factor`, inside `limits`. */
        player: ctx.own,
        factor: ctx.factor,
        limits: { min: starterMin, max: starterMax },
      },
      interstitial: {
        cooldownMs: ctx.cooldownMs,
        allowedByModel: ctx.allowedByModel,
        /** Set while No Ads or a starter rule keeps interstitials off. */
        ...(ctx.ruleBlock ? { blockedBy: ctx.ruleBlock } : {}),
        shownToday: state.interstitialCountToday,
        shownTotal: state.totalInterstitials,
        dailyCap: lowestCap(ctx.live.guardrails.maxDailyInterstitials, interstitialRules.maxPerDay),
        /** The game's own rules, which no policy can lift. */
        rules: interstitialRules,
        winsNeeded: winsNeeded(state, ctx.cooldownMs),
        winsSinceLast: state.winsSinceInterstitial,
      },
      rewarded: {
        /** Set while No Ads or the player's `adFreeLevels` rule keeps rewarded ads off. */
        ...(ctx.rewardedBlock ? { blockedBy: ctx.rewardedBlock } : {}),
        /** Whether the player's `adFreeLevels` rule holds. */
        blockedByStarter: withinStarterLevels(state, ctx.own.adFreeLevels),
        firstLevel: ctx.live.guardrails.rewardedFirstLevel,
      },
      shop: {
        /** No Ads offers and bundles are hidden for an owner and while the player's `noAdsOfferFreeLevels` rule holds. */
        noAdsOffersHidden: noAdsOffersHidden(state, ctx.own),
      },
      estimates: ctx.estimates,
      log: [...state.rulesLog],
    };
  }

  return {
    evaluateInterstitial,
    evaluateRewarded,
    rewardedUnlocked,
    evaluateIapOffers,
    recordSessionStart,
    recordSessionEnd,
    recordHeartbeat,
    recordAction,
    onAppBackground,
    onAppResume,
    setLevel,
    recordLevelAttempt,
    recordPurchase,
    recordShopEvent,
    recordRewardedOffer,
    importPlayer,
    recordAdRevenue,
    rewardedFreeForOwner,
    recordFreeReward,
    beginAdOverlay,
    endAdOverlay,
    recordAdShown,
    setNoAds: (enabled: boolean) => { noAdsOverride = enabled; },
    setDeviceId,
    applyRemotePolicy,
    rollbackPolicy,
    requestPolicySync,
    flushFeedback,
    getFeedbackQueue,
    getPolicyState,
    getRulesView,
  };
}

export type AdaptiveMonetizationEngine = ReturnType<typeof createAdaptiveMonetization>;

function normalizeAdResult(
  raw: boolean | AdShowResult | void,
  defaultSource: RevenueSource,
  isRewarded: boolean,
): AdShowResult {
  if (typeof raw === 'boolean') {
    return isRewarded
      ? { shown: raw, completed: raw, revenueSource: defaultSource }
      : { shown: raw, revenueSource: defaultSource };
  }
  if (raw && typeof raw === 'object') {
    return { ...raw, revenueSource: raw.revenueSource ?? defaultSource };
  }
  return { shown: true, revenueSource: defaultSource };
}

export function createFakeAds(settings: AdsConfig, options: {
  confirm?: TestConfirmation;
  isNative?: () => boolean;
  now?: () => number;
  random?: () => number;
  storage?: Storage | null;
  adBridge?: ExternalAdsBridge | null;
  /** The real ad adapter contract (opened, paid, closed). Wins over `adBridge`. */
  adAdapter?: RealAdsAdapter | null;
  monetization?: AdaptiveMonetizationOptions;
} = {}) {
  const confirm = options.confirm ?? confirmTest;
  const native = options.isNative ?? isNativePlatform;
  const now = options.now ?? Date.now;
  let level = 1;
  let busy = false;
  let nextReward = -Infinity;
  const storage = options.storage === undefined ? readLocalStorage() : options.storage;
  const capKey = `ongame:${settings.gameId}:${settings.storageNamespace}:ads-daily`;
  const today = () => dayBucket(now());
  let savedDaily: string | null = null;
  const dailyStorage: Storage = storage ?? { getItem: () => savedDaily, setItem: (_key, value) => { savedDaily = value; } };

  const monetization = createAdaptiveMonetization(settings, {
    storage,
    now,
    random: options.random,
    ...(options.monetization ?? {}),
  });

  function resolveBridge(): ExternalAdsBridge | null {
    if (options.adBridge !== undefined) return options.adBridge;
    return getGlobalAdsBridge();
  }

  function resolveAdapter(): RealAdsAdapter | null {
    if (options.adAdapter !== undefined) return options.adAdapter;
    return getGlobalAdsAdapter();
  }

  /** What would show this format, or `null` when nothing can. The adapter wins over the legacy bridge. */
  function pickSource(format: 'interstitial' | 'rewarded') {
    const adapter = resolveAdapter();
    const adapterShow = format === 'rewarded' ? adapter?.showRewarded : adapter?.showInterstitial;
    if (adapter && adapterShow) {
      return { adapter, adapterShow, ready: format === 'rewarded' ? adapter.rewardedReady : adapter.interstitialReady };
    }
    const bridge = resolveBridge();
    const bridgeShow = format === 'rewarded' ? bridge?.showRewarded : bridge?.showInterstitial;
    if (bridge && bridgeShow) {
      return { bridge, bridgeShow, ready: format === 'rewarded' ? bridge.rewardedReady : bridge.interstitialReady };
    }
    return null;
  }

  /** A source with no ready hook of its own is always ready. */
  function sourceReady(format: 'interstitial' | 'rewarded', placement?: string): boolean {
    const source = pickSource(format);
    return !!source && (source.ready ? source.ready(placement) === true : true);
  }

  /** One show through whatever can show it, recorded: the real adapter reports through its observer, the
   * legacy bridge through its result object. Returns `null` when no source can show this format;
   * a throwing bridge show propagates so the caller's catch handles it like a failed show. */
  async function showThroughSource(
    decision: MonetizationDecision,
    format: 'interstitial' | 'rewarded',
    placement: string,
  ): Promise<AdShowResult | null> {
    const picked = pickSource(format);
    if (!picked) return null;
    if (picked.adapter) {
      // A show that throws is a failed show; a show that never reports `opened` never reached the
      // screen. A `paid` report may arrive after close and is recorded whenever it does.
      let opened = false;
      let exposureId: string | undefined; // known once the ad is recorded, so only a late `paid` carries it
      const source: RevenueSource = picked.adapter.isReal === false ? 'fake' : 'real';
      const observer: AdShowObserver = {
        opened: () => { opened = true; },
        paid: ({ amount, currency, network }) => monetization.recordAdRevenue({
          decision, exposureId, placement, format, amount, currency, network, revenueSource: source,
        }),
      };
      let outcome: AdShowOutcome | null = null;
      try {
        outcome = await picked.adapterShow(placement, observer);
      } catch {
        /* a failed show still counts as an exposure with no reward */
      }
      monetization.endAdOverlay();
      const result = { shown: opened, completed: opened && outcome?.closed === 'completed', revenueSource: source };
      exposureId = monetization.recordAdShown({ decision, format, placement, result });
      return result;
    }
    const raw = await picked.bridgeShow(placement);
    const result = normalizeAdResult(raw, picked.bridge.isReal === false ? 'fake' : 'real', format === 'rewarded');
    monetization.endAdOverlay();
    monetization.recordAdShown({ decision, format, placement, result });
    return result;
  }

  function watchedToday() {
    try {
      const saved = JSON.parse(dailyStorage.getItem(capKey) ?? 'null');
      return saved?.day === today() && Number.isFinite(saved.count) ? saved.count : 0;
    } catch { return 0; }
  }

  function recordRewardedSuccess(): void {
    nextReward = now() + settings.ads.cooldownMs;
    try { dailyStorage.setItem(capKey, JSON.stringify({ day: today(), count: watchedToday() + 1 })); } catch {}
  }

  function rewardedReady(placement?: string) {
    try {
      const { firstLevel, placements, dailyCap } = settings.ads;
      if (busy || level < (placements?.[placement ?? ''] ?? firstLevel)) return false;
      // A No Ads owner under `free` takes the reward without an ad, inside the per-placement daily limit.
      if (monetization.rewardedFreeForOwner(placement ?? '')) return monetization.rewardedUnlocked(placement);
      const watched = watchedToday();
      const capped = !!dailyCap && level >= dailyCap.fromLevel && watched >= dailyCap.count;
      if (capped || now() < nextReward) return false;
      // The policy in use may ask for a later level or a lower daily limit than the game's config.
      if (!monetization.rewardedUnlocked(placement, watched)) return false;
      return sourceReady('rewarded', placement) || (settings.mode === 'fake' && !native());
    } catch { return false; }
  }

  function setLevel(value: number) {
    level = Number.isFinite(value) ? value : 0;
    monetization.setLevel(level);
  }

  function watchRewardedReady(onChange: (ready: boolean) => void, placement?: string) {
    let previous = rewardedReady(placement);
    onChange(previous);
    const timer = setInterval(() => {
      const ready = rewardedReady(placement);
      if (ready !== previous) { previous = ready; onChange(ready); }
    }, 250);
    return () => clearInterval(timer);
  }

  async function showRewarded(placement: string): Promise<boolean> {
    monetization.recordRewardedOffer(placement);
    // The decision may put a waiting policy into use, so the ready check comes after it.
    const decision = monetization.evaluateRewarded(placement);
    if (!rewardedReady(placement)) return false;
    // A No Ads owner under `free` takes the reward without an ad. It is not recorded as an ad.
    if (monetization.rewardedFreeForOwner(placement)) {
      monetization.recordFreeReward(placement);
      return true;
    }
    busy = true;
    monetization.beginAdOverlay();
    try {
      const result = await showThroughSource(decision, 'rewarded', placement);
      if (result?.shown && result.completed === true) {
        recordRewardedSuccess();
        return true;
      }
      if (result) return false;
      // Fake mode: an explicit confirmation stands in for the ad, on the web only.
      if (await confirm(`Simulate rewarded ad for ${placement}? Confirm to earn the test reward.`) !== true) return false;
      if (settings.mode !== 'fake' || native()) return false;
      recordRewardedSuccess();
      monetization.endAdOverlay();
      monetization.recordAdShown({
        decision,
        format: 'rewarded',
        placement,
        result: { shown: true, completed: true, revenueUsd: 0, revenueSource: 'fake' },
      });
      return true;
    } catch {
      return false;
    } finally {
      monetization.endAdOverlay();
      busy = false;
    }
  }

  async function showInterstitial(placement: string): Promise<void> {
    if (busy) return;
    const decision = monetization.evaluateInterstitial(placement);
    if (decision.guardrailBlocked) return;
    if (decision.applied && !decision.allow) return;
    // A source whose ready check throws must not break the game's level change.
    try {
      if (!sourceReady('interstitial', placement)) return;
    } catch {
      return;
    }
    busy = true;
    monetization.beginAdOverlay();
    try {
      await showThroughSource(decision, 'interstitial', placement);
    } catch {
      /* ad failure must never crash the game */
    } finally {
      monetization.endAdOverlay();
      busy = false;
    }
  }

  function privacyOptionsRequired() {
    const adapter = resolveAdapter();
    if (adapter) return adapter.privacyOptionsRequired?.() ?? false;
    const bridge = resolveBridge();
    return bridge?.privacyOptionsRequired?.() ?? false;
  }

  async function showPrivacyOptions(): Promise<void> {
    const adapter = resolveAdapter();
    if (adapter) {
      await adapter.showPrivacyOptions?.();
      return;
    }
    const bridge = resolveBridge();
    await bridge?.showPrivacyOptions?.();
  }

  return {
    rewardedReady,
    setLevel,
    watchRewardedReady,
    showRewarded,
    showInterstitial,
    privacyOptionsRequired,
    showPrivacyOptions,
    monetization,
    evaluateInterstitial: monetization.evaluateInterstitial,
    evaluateRewarded: monetization.evaluateRewarded,
    evaluateIapOffers: monetization.evaluateIapOffers,
  };
}

export const {
  rewardedReady,
  setLevel,
  watchRewardedReady,
  showRewarded,
  showInterstitial,
  privacyOptionsRequired,
  showPrivacyOptions,
  monetization,
  evaluateInterstitial,
  evaluateRewarded,
  evaluateIapOffers,
} = createFakeAds(config as AdsConfig);
