/** Server-side Causal Learning & Counterfactual Policy Evaluation Loop.
 *
 * - Consumes correlated MonetizationFeedbackEvent streams (decision -> exposure -> impression -> outcome -> purchase -> return).
 * - Strictly excludes `revenueSource: 'fake'` from real LTV, eCPM, and payer optimization.
 * - Uses self-normalized Inverse Propensity Scoring (Hajek IPS) over logged propensities + holdout comparison.
 * - Enforces cold-start sample floors, bounded parameter updates, schema validation, and automatic rollback checks.
 * - Counts a day-1 or day-7 return only once the player's window has closed, for the arm of their last decision before it opened.
 */
import {
  DAY_MS,
  MAX_STARTER_SCALE,
  MIN_STARTER_SCALE,
  STARTER_BLOCK_REASONS,
  clamp,
  isPostAdQuitOutcome,
  createBoundedBaselinePolicy,
  round4,
  validateMonetizationPolicy,
  type DecisionFeedbackEvent,
  type MonetizationFeedbackEvent,
  type MonetizationPolicy,
  type OwnerGuardrailBounds,
  type PurchaseFeedbackEvent,
  type TreatmentArmKind,
} from './policy-schema';

export interface ArmEvaluation {
  armId: string;
  treatments: TreatmentArmKind[];
  users: number;
  decisions: number;
  exposures: number;
  realImpressions: number;
  realAdRevenueUsd: number;
  realIapRevenueUsd: number;
  totalRealRevenueUsd: number;
  postAdObservations: number;
  postAdQuits: number;
  postAdQuitRate: number;
  /** Players whose day-1 or day-7 window has a result for this arm. Retention divides by these, never by all users. */
  d1Eligible: number;
  d7Eligible: number;
  d1Returns: number;
  d7Returns: number;
  d1Retention: number;
  d7Retention: number;
  ipsLtvPerUserUsd: number;
  ipsNetUtilityUsd: number;
  /** 0..1 that this arm beats the holdout group on net utility per user. */
  confidence: number;
}

export interface PolicyEvaluationReport {
  policyId: string;
  policyRevision: string;
  totalEvents: number;
  deduplicatedEvents: number;
  fakeRevenueIgnoredUsd: number;
  uniqueUsers: number;
  holdoutUsers: number;
  activeUsers: number;
  holdoutLtvPerUserUsd: number;
  activeLtvPerUserUsd: number;
  ltvLiftUsd: number;
  holdoutPostAdQuitRate: number;
  activePostAdQuitRate: number;
  postAdQuitDelta: number;
  holdoutD1Eligible: number;
  activeD1Eligible: number;
  holdoutD1Retention: number;
  activeD1Retention: number;
  d1RetentionDelta: number;
  observedRealEcpmUsd: number | null;
  arms: ArmEvaluation[];
  winningArmId: string | null;
  shouldRollback: boolean;
  rollbackReason?: string;
}

export interface PolicyUpdateProposal {
  action: 'promote' | 'hold' | 'rollback';
  reason: string;
  evaluation: PolicyEvaluationReport;
  candidatePolicy?: MonetizationPolicy;
}

interface UserRollup {
  installId: string;
  armId: string;
  treatment: TreatmentArmKind;
  propensity: number;
  realAdRevenueUsd: number;
  realIapRevenueUsd: number;
  postAdObservations: number;
  postAdQuits: number;
}

interface ArmRef {
  armId: string;
  treatment: TreatmentArmKind;
  propensity: number;
}

/** One user's net utility and its inverse-propensity weight. */
interface UtilitySample {
  weight: number;
  utility: number;
}

/** Below this many users a group's mean is luck, whatever `minSamples` a policy sets. */
const MIN_GROUP_USERS = 20;

interface GroupStats {
  mean: number;
  variance: number;
}

/** Weighted mean and squared standard error. */
function meanAndVariance(samples: readonly UtilitySample[]): GroupStats {
  const total = samples.reduce((sum, s) => sum + s.weight, 0);
  if (total === 0) return { mean: 0, variance: 0 };
  const mean = samples.reduce((sum, s) => sum + s.weight * s.utility, 0) / total;
  const variance = samples.reduce((sum, s) => sum + (s.weight * (s.utility - mean)) ** 2, 0) / total ** 2;
  return { mean, variance };
}

/** Confidence 0..1 that group `a` beats the holdout `h` (normal approximation). 0 means no better than the holdout. */
function confidenceOverHoldout(a: GroupStats, h: GroupStats): number {
  const diff = a.mean - h.mean;
  if (diff <= 0) return 0;
  const se = Math.sqrt(a.variance + h.variance);
  if (se === 0) return 1;
  // Abramowitz-Stegun 7.1.27: erf(x) for x >= 0
  const x = diff / se / Math.SQRT2;
  const d = 1 + x * (0.278393 + x * (0.230389 + x * (0.000972 + x * 0.078108)));
  return 1 - 1 / d ** 4;
}

const RETURN_DAYS = [1, 7] as const;
type ReturnDay = (typeof RETURN_DAYS)[number];

/** Players whose return window has a result, and how many of them came back. */
interface ReturnTally {
  known: number;
  back: number;
}

const newTally = (): ReturnTally => ({ known: 0, back: 0 });
const returnRate = (t: ReturnTally): number => (t.known > 0 ? t.back / t.known : 0);

/** `undefined` is no result yet: the player counts neither as back nor as gone. */
function tally(t: ReturnTally, cameBack: boolean | undefined): void {
  if (cameBack === undefined) return;
  t.known += 1;
  if (cameBack) t.back += 1;
}

interface ArmAccum {
  treatments: Set<TreatmentArmKind>;
  decisions: number;
  exposures: number;
  realImpressions: number;
  users: number;
  realAd: number;
  realIap: number;
  obs: number;
  quits: number;
  d1: ReturnTally;
  d7: ReturnTally;
  wSum: number;
  wRevSum: number;
  samples: UtilitySample[];
}

interface GroupAccum {
  users: number;
  rev: number;
  obs: number;
  quits: number;
  d1: ReturnTally;
}

const MIN_PROPENSITY_FLOOR = 0.05;
/** Where a player on the game's own rules is counted. */
const UNTREATED: ArmRef = { armId: 'holdout', treatment: 'holdout', propensity: 1 };

export function evaluateMonetizationFeedback(
  policy: MonetizationPolicy,
  rawEvents: readonly MonetizationFeedbackEvent[],
  options: { rollbackThreshold?: number; now?: number } = {},
): PolicyEvaluationReport {
  const rollbackThreshold = clamp(options.rollbackThreshold ?? 0.08, 0.01, 0.5);
  const now = options.now ?? Date.now();
  // Another policy's results say nothing about this one. Two policies of one game can share a
  // revision name, so the id counts too. Late events may carry neither.
  const ofThisPolicy = (evt: MonetizationFeedbackEvent): boolean => {
    const id = ('policyId' in evt ? evt.policyId : undefined)
      ?? ('attributedPolicyId' in evt ? evt.attributedPolicyId : undefined);
    const revision = 'policyRevision' in evt ? evt.policyRevision : undefined;
    return (id === undefined || id === policy.policyId) && (revision === undefined || revision === policy.revision);
  };
  const seen = new Set<string>();
  const gameEvents: MonetizationFeedbackEvent[] = [];
  /** The latest moment each player can have installed: the oldest sign of them, under any policy. */
  const installedBy = new Map<string, number>();
  for (const evt of rawEvents) {
    if (!evt || typeof evt.eventId !== 'string' || seen.has(evt.eventId)) continue;
    seen.add(evt.eventId);
    if (evt.gameId !== policy.gameId) continue;
    gameEvents.push(evt);
    const age = evt.type === 'player_signals' ? evt.signals.daysSinceInstall * DAY_MS : 0;
    installedBy.set(evt.installId, Math.min(installedBy.get(evt.installId) ?? Infinity, evt.at - age));
  }
  const events = gameEvents.filter(ofThisPolicy);

  let fakeRevenueIgnoredUsd = 0;
  let realImpressionsTotal = 0;
  let realAdRevenueTotal = 0;

  const users = new Map<string, UserRollup>();
  const firstRollup = new Map<string, UserRollup>();
  const armByDecision = new Map<string, ArmRef>();
  const armMap = new Map<string, ArmAccum>();

  function getArm(armId: string): ArmAccum {
    let acc = armMap.get(armId);
    if (!acc) {
      acc = {
        treatments: new Set<TreatmentArmKind>(),
        decisions: 0,
        exposures: 0,
        realImpressions: 0,
        users: 0,
        realAd: 0,
        realIap: 0,
        obs: 0,
        quits: 0,
        d1: newTally(),
        d7: newTally(),
        wSum: 0,
        wRevSum: 0,
        samples: [],
      };
      armMap.set(armId, acc);
    }
    return acc;
  }

  // A policy that only watches leaves every player on the game's own rules. All of them count for the
  // comparison group, whatever arm the policy named, so real results never score rules that no player had.
  const watching = policy.mode !== 'active';

  function ensureUser(installId: string, named: ArmRef): UserRollup {
    const arm: ArmRef = watching ? UNTREATED : named;
    const key = `${installId}|${arm.treatment}|${arm.armId}`;
    let u = users.get(key);
    if (!u) {
      u = {
        installId,
        armId: arm.armId,
        treatment: arm.treatment,
        propensity: clamp(arm.propensity, MIN_PROPENSITY_FLOOR, 1),
        realAdRevenueUsd: 0,
        realIapRevenueUsd: 0,
        postAdObservations: 0,
        postAdQuits: 0,
      };
      users.set(key, u);
      if (!firstRollup.has(installId)) firstRollup.set(installId, u);
    }
    return u;
  }

  /** A purchase belongs to the decision it names, or else to the player's own arm. */
  function rollupForPurchase(evt: PurchaseFeedbackEvent): UserRollup | undefined {
    const { decisionId, armId, treatment, propensity } = evt;
    const decided = decisionId !== undefined ? armByDecision.get(decisionId) : undefined;
    if (decided) return ensureUser(evt.installId, decided);
    if (armId !== undefined && treatment !== undefined && propensity !== undefined) {
      return ensureUser(evt.installId, { armId, treatment, propensity });
    }
    return firstRollup.get(evt.installId);
  }

  // A decision puts a player in an arm unless a guardrail blocked it.
  // A starter rule is part of the arm, so a player it still holds back counts for that arm too.
  const blocked = (evt: DecisionFeedbackEvent): boolean =>
    !!evt.guardrailBlocked && !STARTER_BLOCK_REASONS.has(evt.guardrailBlocked);

  // Pass 1: every decision that was not blocked names the player's arm.
  for (const evt of events) {
    if (evt.type !== 'monetization_decision' || blocked(evt)) continue;
    armByDecision.set(evt.decisionId, evt);
    if (ensureUser(evt.installId, evt).treatment === 'holdout') continue;
    const arm = getArm(evt.armId);
    arm.decisions += 1;
    arm.treatments.add(evt.treatment);
  }

  // A return window belongs to the arm of the player's last decision before it opened. The client credits a return the same way.
  // When that decision was another policy's, the window says nothing about this one.
  const windowHolder: Record<ReturnDay, Map<string, { at: number; rollup?: UserRollup }>> = { 1: new Map(), 7: new Map() };
  // A return is a fact about the player, whichever policy the client named on it.
  const cameBack: Record<ReturnDay, Set<string>> = { 1: new Set(), 7: new Set() };
  for (const evt of gameEvents) {
    if (evt.type === 'return_observation') {
      if (evt.returned && (evt.dayBucket === 1 || evt.dayBucket === 7)) cameBack[evt.dayBucket].add(evt.installId);
      continue;
    }
    if (evt.type !== 'monetization_decision' || blocked(evt)) continue;
    const mine = ofThisPolicy(evt);
    const age = evt.at - installedBy.get(evt.installId)!;
    for (const day of RETURN_DAYS) {
      const last = windowHolder[day].get(evt.installId);
      if (age >= day * DAY_MS || (last && last.at > evt.at)) continue;
      windowHolder[day].set(evt.installId, { at: evt.at, rollup: mine ? ensureUser(evt.installId, evt) : undefined });
    }
  }

  /**
   * Whether the player came back on that day. A player who never opens the game again counts as gone.
   * `undefined` until the window has closed, and for a window this arm does not hold.
   */
  const returnResult = (u: UserRollup, day: ReturnDay): boolean | undefined =>
    windowHolder[day].get(u.installId)?.rollup === u && now - installedBy.get(u.installId)! >= (day + 1) * DAY_MS
      ? cameBack[day].has(u.installId)
      : undefined;

  // Pass 2: credit every later event to the arm of its own decision
  for (const evt of events) {
    if (evt.type === 'monetization_decision' || evt.type === 'player_signals' || evt.type === 'return_observation') continue;
    // A simulated ad or purchase is not real traffic. It and what the player did after it stay out of learning.
    if (evt.revenueSource !== 'real') {
      if (evt.type !== 'ad_exposure' && evt.type !== 'ad_outcome') fakeRevenueIgnoredUsd += Math.max(0, evt.revenueUsd);
      continue;
    }
    if (evt.type === 'purchase_event') {
      const u = rollupForPurchase(evt);
      if (u) u.realIapRevenueUsd += Math.max(0, evt.revenueUsd);
      continue;
    }
    const u = ensureUser(evt.installId, armByDecision.get(evt.decisionId) ?? evt);
    const arm = u.treatment === 'holdout' ? null : getArm(u.armId);
    if (evt.type === 'ad_exposure') {
      if (evt.shown && arm) arm.exposures += 1;
    } else if (evt.type === 'ad_impression') {
      const rev = Math.max(0, evt.revenueUsd);
      u.realAdRevenueUsd += rev;
      realAdRevenueTotal += rev;
      realImpressionsTotal += 1;
      if (arm) arm.realImpressions += 1;
    } else {
      u.postAdObservations += 1;
      if (isPostAdQuitOutcome(evt.outcome)) u.postAdQuits += 1;
    }
  }

  // Single pass over users to accumulate per-arm Hajek IPS + holdout/active totals
  const holdoutAcc: GroupAccum = { users: 0, rev: 0, obs: 0, quits: 0, d1: newTally() };
  const holdoutSamples: UtilitySample[] = [];
  const activeAcc: GroupAccum = { users: 0, rev: 0, obs: 0, quits: 0, d1: newTally() };

  // A player with no day-1 result yet scores the average result, so a group with more new players looks neither better nor worse.
  const everyone = newTally();
  for (const u of users.values()) tally(everyone, returnResult(u, 1));
  const averageD1 = returnRate(everyone);

  for (const u of users.values()) {
    const weightedRev = u.realAdRevenueUsd * policy.objective.iaaWeight + u.realIapRevenueUsd * policy.objective.iapWeight;
    const w = 1 / u.propensity;
    const quitRate = u.postAdObservations > 0 ? u.postAdQuits / u.postAdObservations : 0;
    const d1 = returnResult(u, 1);
    const utility =
      weightedRev -
      quitRate * policy.objective.expectedUserLtvUsd * policy.objective.churnPenalty +
      (d1 === undefined ? averageD1 : Number(d1)) * policy.objective.expectedUserLtvUsd * 0.2;

    const grp = u.treatment === 'holdout' ? holdoutAcc : activeAcc;
    grp.users += 1;
    grp.rev += u.realAdRevenueUsd + u.realIapRevenueUsd;
    grp.obs += u.postAdObservations;
    grp.quits += u.postAdQuits;
    tally(grp.d1, d1);
    if (u.treatment === 'holdout') {
      holdoutSamples.push({ weight: w, utility });
      continue;
    }

    const acc = getArm(u.armId);
    acc.samples.push({ weight: w, utility });
    acc.users += 1;
    acc.realAd += u.realAdRevenueUsd;
    acc.realIap += u.realIapRevenueUsd;
    acc.obs += u.postAdObservations;
    acc.quits += u.postAdQuits;
    tally(acc.d1, d1);
    tally(acc.d7, returnResult(u, 7));
    acc.wSum += w;
    acc.wRevSum += w * weightedRev;
  }

  const holdoutUtility = meanAndVariance(holdoutSamples);
  const arms: ArmEvaluation[] = [];
  for (const [armId, acc] of armMap.entries()) {
    if (acc.users === 0) continue;
    const utility = meanAndVariance(acc.samples);
    const postAdQuitRate = acc.obs > 0 ? acc.quits / acc.obs : 0;
    const ipsLtvPerUserUsd = acc.wSum > 0 ? acc.wRevSum / acc.wSum : 0;

    arms.push({
      armId,
      treatments: [...acc.treatments],
      users: acc.users,
      decisions: acc.decisions,
      exposures: acc.exposures,
      realImpressions: acc.realImpressions,
      realAdRevenueUsd: round4(acc.realAd),
      realIapRevenueUsd: round4(acc.realIap),
      totalRealRevenueUsd: round4(acc.realAd + acc.realIap),
      postAdObservations: acc.obs,
      postAdQuits: acc.quits,
      postAdQuitRate: round4(postAdQuitRate),
      d1Eligible: acc.d1.known,
      d7Eligible: acc.d7.known,
      d1Returns: acc.d1.back,
      d7Returns: acc.d7.back,
      d1Retention: round4(returnRate(acc.d1)),
      d7Retention: round4(returnRate(acc.d7)),
      ipsLtvPerUserUsd: round4(ipsLtvPerUserUsd),
      ipsNetUtilityUsd: round4(utility.mean),
      confidence: round4(confidenceOverHoldout(utility, holdoutUtility)),
    });
  }

  arms.sort((a, b) => b.ipsNetUtilityUsd - a.ipsNetUtilityUsd);

  const summarize = (g: GroupAccum) => ({
    ltv: g.users > 0 ? g.rev / g.users : 0,
    quitRate: g.obs > 0 ? g.quits / g.obs : 0,
    d1: returnRate(g.d1),
  });

  const holdoutStats = summarize(holdoutAcc);
  const activeStats = summarize(activeAcc);
  const ltvLiftUsd = round4(activeStats.ltv - holdoutStats.ltv);
  const postAdQuitDelta = round4(activeStats.quitRate - holdoutStats.quitRate);
  const d1RetentionDelta = round4(activeStats.d1 - holdoutStats.d1);

  let shouldRollback = false;
  let rollbackReason: string | undefined;
  const minHoldout = Math.max(5, Math.floor(policy.experiment.minSamples * 0.1));
  const minActive = Math.max(5, Math.floor(policy.experiment.minSamples * 0.2));
  const enoughHoldout = holdoutAcc.users >= minHoldout && activeAcc.users >= minActive;
  // A day-1 drop needs that many players with a day-1 result, not just that many players.
  const enoughD1 = holdoutAcc.d1.known >= minHoldout && activeAcc.d1.known >= minActive;
  if (enoughHoldout) {
    const thresh = rollbackThreshold;
    if (postAdQuitDelta > thresh) {
      shouldRollback = true;
      rollbackReason = `post_ad_quit_spike_${postAdQuitDelta}_gt_${thresh}`;
    } else if (enoughD1 && d1RetentionDelta < -thresh && holdoutStats.d1 > 0) {
      shouldRollback = true;
      rollbackReason = `d1_retention_drop_${d1RetentionDelta}_lt_-${thresh}`;
    } else if (holdoutStats.ltv > 0 && activeStats.ltv < holdoutStats.ltv * (1 - thresh * 2)) {
      shouldRollback = true;
      rollbackReason = `real_ltv_regression_${round4(activeStats.ltv)}_vs_${round4(holdoutStats.ltv)}`;
    }
  }

  return {
    policyId: policy.policyId,
    policyRevision: policy.revision,
    totalEvents: rawEvents.length,
    deduplicatedEvents: events.length,
    fakeRevenueIgnoredUsd: round4(fakeRevenueIgnoredUsd),
    uniqueUsers: firstRollup.size,
    holdoutUsers: holdoutAcc.users,
    activeUsers: activeAcc.users,
    holdoutLtvPerUserUsd: round4(holdoutStats.ltv),
    activeLtvPerUserUsd: round4(activeStats.ltv),
    ltvLiftUsd,
    holdoutPostAdQuitRate: round4(holdoutStats.quitRate),
    activePostAdQuitRate: round4(activeStats.quitRate),
    postAdQuitDelta,
    holdoutD1Eligible: holdoutAcc.d1.known,
    activeD1Eligible: activeAcc.d1.known,
    holdoutD1Retention: round4(holdoutStats.d1),
    activeD1Retention: round4(activeStats.d1),
    d1RetentionDelta,
    observedRealEcpmUsd: realImpressionsTotal > 0 ? round4((realAdRevenueTotal / realImpressionsTotal) * 1000) : null,
    arms,
    winningArmId: arms.find((a) => a.users >= MIN_GROUP_USERS)?.armId ?? null,
    shouldRollback,
    ...(rollbackReason ? { rollbackReason } : {}),
  };
}

/** A new revision name of fixed length. It never builds on the earlier name, which would pass the 64-character
 * limit after a few cycles; `parentRevision` keeps the lineage. */
const newRevision = (kind: 'learn' | 'rb', t: number): string => `${kind}-${t.toString(36)}`;

export function proposePolicyUpdate(
  currentPolicy: MonetizationPolicy,
  events: readonly MonetizationFeedbackEvent[],
  options: {
    now?: number;
    nextRevision?: string;
    ownerBounds?: OwnerGuardrailBounds;
    parentPolicy?: MonetizationPolicy;
    learningRate?: number;
    rolloutPercent?: number;
    ttlMs?: number;
    rollbackThreshold?: number;
  } = {},
): PolicyUpdateProposal {
  const t = options.now ?? Date.now();
  const lr = clamp(options.learningRate ?? 0.35, 0.05, 0.8);
  const ttlMs = options.ttlMs ?? 24 * 3_600_000;
  const bounds: OwnerGuardrailBounds = { gameId: currentPolicy.gameId, ...(options.ownerBounds ?? {}) };
  const evaluation = evaluateMonetizationFeedback(currentPolicy, events, {
    rollbackThreshold: options.rollbackThreshold,
    now: t,
  });

  // No player had this policy's rules, so its results can neither promote nor fail them.
  if (currentPolicy.mode !== 'active') {
    return { action: 'hold', reason: 'policy_only_watches', evaluation };
  }

  if (evaluation.shouldRollback) {
    const reason = evaluation.rollbackReason ?? 'holdout_guardrail_rollback';
    const reissue = (policy: MonetizationPolicy) => validateMonetizationPolicy({
      ...policy,
      revision: options.nextRevision ?? newRevision('rb', t),
      parentRevision: currentPolicy.revision,
      issuedAt: t,
      expiresAt: t + ttlMs,
      source: 'rollback',
      rolloutPercent: 100,
      reason,
    }, bounds);
    // Never fall back to the policy that just failed. A parent the owner no longer allows is skipped too.
    const parent = options.parentPolicy ? reissue(options.parentPolicy) : undefined;
    const check = parent?.ok
      ? parent
      : reissue(createBoundedBaselinePolicy(currentPolicy.gameId, bounds, { now: t }));
    if (!check.ok) {
      return { action: 'hold', reason: `rollback_validation_failed:${check.errors.join(',')}`, evaluation };
    }
    return { action: 'rollback', reason, evaluation, candidatePolicy: check.value };
  }

  if (evaluation.uniqueUsers < currentPolicy.experiment.minSamples) {
    return {
      action: 'hold',
      reason: `insufficient_samples_${evaluation.uniqueUsers}_lt_${currentPolicy.experiment.minSamples}`,
      evaluation,
    };
  }

  if (evaluation.holdoutUsers < MIN_GROUP_USERS) {
    return { action: 'hold', reason: `insufficient_holdout_${evaluation.holdoutUsers}_lt_${MIN_GROUP_USERS}`, evaluation };
  }
  const winningEval = evaluation.arms.find((a) => a.armId === evaluation.winningArmId);
  if (!winningEval) {
    return { action: 'hold', reason: `insufficient_arm_samples_lt_${MIN_GROUP_USERS}`, evaluation };
  }
  const winningArm = currentPolicy.experiment.arms.find((a) => a.id === winningEval.armId);
  if (!winningArm) {
    return { action: 'hold', reason: 'unknown_winning_arm', evaluation };
  }
  const { minConfidence } = currentPolicy.experiment;
  if (winningEval.confidence === 0 || winningEval.confidence < minConfidence) {
    return { action: 'hold', reason: `low_confidence_${winningEval.confidence}_lt_${minConfidence}`, evaluation };
  }

  // Smoothly shift base cooldown toward winning arm's effective cooldown scale
  const targetCooldownMs = clamp(
    Math.round(currentPolicy.pacing.baseInterstitialCooldownMs * (1 + (winningArm.cooldownScale - 1) * lr)),
    currentPolicy.guardrails.minInterstitialCooldownMs,
    currentPolicy.guardrails.maxInterstitialCooldownMs,
  );

  // Update ad eCPM prior using observed real impressions only
  const updatedEcpm = evaluation.observedRealEcpmUsd !== null
    ? round4(
        clamp(
          currentPolicy.models.adRevenue.baseEcpmUsd * (1 - lr) + evaluation.observedRealEcpmUsd * lr,
          currentPolicy.models.adRevenue.minEcpmUsd,
          currentPolicy.models.adRevenue.maxEcpmUsd,
        ),
      )
    : currentPolicy.models.adRevenue.baseEcpmUsd;

  // Adjust adDoseWeight based on observed post-ad quit rate (higher quits -> stronger churn penalty; lower quits -> allow faster pacing)
  const targetDoseWeight = clamp(
    currentPolicy.models.churnRisk.adDoseWeight + (winningEval.postAdQuitRate - 0.12) * 1.2 * lr,
    0.05,
    1.5,
  );

  // Increase highToleranceBoost when winning arm has fast pacing + low quit rate
  const toleranceStep = winningArm.pacingScale > 1 && winningEval.postAdQuitRate < 0.15 ? 0.15 * lr : -0.1 * lr;
  const updatedToleranceBoost = round4(clamp(currentPolicy.pacing.highToleranceBoost + toleranceStep, 0, 2));

  // Protect payers more if real IAP revenue is a meaningful share of total revenue
  const iapShare = winningEval.totalRealRevenueUsd > 0 ? winningEval.realIapRevenueUsd / winningEval.totalRealRevenueUsd : 0;
  const payerStep = iapShare > 0.35 ? 0.15 * lr : -0.05 * lr;
  const updatedPayerProtection = round4(clamp(currentPolicy.pacing.payerProtectionStrength + payerStep, 0, 2));

  // Move every player's starter numbers toward the winning arm's: a winner that waits longer lengthens them.
  const updatedStarter = currentPolicy.starter && {
    ...currentPolicy.starter,
    scale: round4(clamp(
      currentPolicy.starter.scale * (1 + ((winningArm.starterScale ?? 1) - 1) * lr),
      MIN_STARTER_SCALE,
      MAX_STARTER_SCALE,
    )),
  };

  const rawCandidate: MonetizationPolicy = {
    ...currentPolicy,
    revision: options.nextRevision ?? newRevision('learn', t),
    parentRevision: currentPolicy.revision,
    issuedAt: t,
    expiresAt: t + ttlMs,
    source: 'agent-learned',
    rolloutPercent: options.rolloutPercent ?? 100,
    reason: `causal_update_winner_${winningArm.id}_ltv_${winningEval.ipsLtvPerUserUsd}`,
    pacing: {
      ...currentPolicy.pacing,
      baseInterstitialCooldownMs: targetCooldownMs,
      highToleranceBoost: updatedToleranceBoost,
      payerProtectionStrength: updatedPayerProtection,
    },
    models: {
      ...currentPolicy.models,
      adRevenue: {
        ...currentPolicy.models.adRevenue,
        baseEcpmUsd: updatedEcpm,
      },
      churnRisk: {
        ...currentPolicy.models.churnRisk,
        adDoseWeight: round4(targetDoseWeight),
      },
    },
    ...(updatedStarter ? { starter: updatedStarter } : {}),
  };

  const check = validateMonetizationPolicy(rawCandidate, bounds);
  if (!check.ok) {
    return {
      action: 'hold',
      reason: `candidate_validation_failed:${check.errors.join(',')}`,
      evaluation,
    };
  }

  return {
    action: 'promote',
    reason: `promoted_${winningArm.id}`,
    evaluation,
    candidatePolicy: check.value,
  };
}
