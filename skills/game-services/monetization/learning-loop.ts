/** Server-side Causal Learning & Counterfactual Policy Evaluation Loop.
 *
 * - Consumes correlated MonetizationFeedbackEvent streams (decision -> exposure -> impression -> outcome -> purchase -> return).
 * - Strictly excludes `revenueSource: 'fake'` from real LTV, eCPM, and payer optimization.
 * - Uses self-normalized Inverse Propensity Scoring (Hajek IPS) over logged propensities + holdout comparison.
 * - Enforces cold-start sample floors, bounded parameter updates, schema validation, and automatic rollback checks.
 */
import {
  clamp,
  isPostAdQuitOutcome,
  round4,
  validateMonetizationPolicy,
  type MonetizationFeedbackEvent,
  type MonetizationPolicy,
  type OwnerGuardrailBounds,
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
  d1Returns: number;
  d7Returns: number;
  d1Retention: number;
  d7Retention: number;
  ipsLtvPerUserUsd: number;
  ipsNetUtilityUsd: number;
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
  armId: string;
  treatment: TreatmentArmKind;
  propensity: number;
  realAdRevenueUsd: number;
  realIapRevenueUsd: number;
  postAdObservations: number;
  postAdQuits: number;
  returnedD1: boolean;
  returnedD7: boolean;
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
  d1: number;
  d7: number;
  wSum: number;
  wRevSum: number;
}

interface GroupAccum {
  users: number;
  rev: number;
  obs: number;
  quits: number;
  d1: number;
}

const MIN_PROPENSITY_FLOOR = 0.05;

export function evaluateMonetizationFeedback(
  policy: MonetizationPolicy,
  rawEvents: readonly MonetizationFeedbackEvent[],
  options: { rollbackThreshold?: number } = {},
): PolicyEvaluationReport {
  const rollbackThreshold = clamp(options.rollbackThreshold ?? 0.08, 0.01, 0.5);
  const seen = new Set<string>();
  const events: MonetizationFeedbackEvent[] = [];
  for (const evt of rawEvents) {
    if (!evt || typeof evt.eventId !== 'string' || seen.has(evt.eventId)) continue;
    seen.add(evt.eventId);
    if (evt.gameId !== policy.gameId) continue;
    events.push(evt);
  }

  let fakeRevenueIgnoredUsd = 0;
  let realImpressionsTotal = 0;
  let realAdRevenueTotal = 0;

  const users = new Map<string, UserRollup>();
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
        d1: 0,
        d7: 0,
        wSum: 0,
        wRevSum: 0,
      };
      armMap.set(armId, acc);
    }
    return acc;
  }

  function ensureUser(installId: string, armId: string, treatment: TreatmentArmKind, propensity: number): UserRollup {
    let u = users.get(installId);
    if (!u) {
      u = {
        armId,
        treatment,
        propensity: clamp(propensity, MIN_PROPENSITY_FLOOR, 1),
        realAdRevenueUsd: 0,
        realIapRevenueUsd: 0,
        postAdObservations: 0,
        postAdQuits: 0,
        returnedD1: false,
        returnedD7: false,
      };
      users.set(installId, u);
    }
    return u;
  }

  // Pass 1: decisions establish primary arm/treatment/propensity assignment per user
  for (const evt of events) {
    if (evt.type === 'monetization_decision') {
      ensureUser(evt.installId, evt.armId, evt.treatment, evt.propensity);
      const arm = getArm(evt.armId);
      arm.decisions += 1;
      arm.treatments.add(evt.treatment);
    }
  }

  // Pass 2: exposures, impressions, outcomes, purchases, and delayed returns
  for (const evt of events) {
    if (evt.type === 'ad_exposure') {
      ensureUser(evt.installId, evt.armId, evt.treatment, evt.propensity);
      if (evt.shown) getArm(evt.armId).exposures += 1;
    } else if (evt.type === 'ad_impression') {
      const u = ensureUser(evt.installId, evt.armId, evt.treatment, evt.propensity);
      const rev = Math.max(0, evt.revenueUsd);
      if (evt.revenueSource === 'real') {
        u.realAdRevenueUsd += rev;
        realAdRevenueTotal += rev;
        realImpressionsTotal += 1;
        getArm(u.armId).realImpressions += 1;
      } else {
        fakeRevenueIgnoredUsd += rev;
      }
    } else if (evt.type === 'ad_outcome') {
      const u = ensureUser(evt.installId, evt.armId, evt.treatment, evt.propensity);
      u.postAdObservations += 1;
      if (isPostAdQuitOutcome(evt.outcome)) {
        u.postAdQuits += 1;
      }
    } else if (evt.type === 'purchase_event') {
      const existing = users.get(evt.installId);
      const u = ensureUser(
        evt.installId,
        evt.armId ?? existing?.armId ?? 'baseline',
        evt.treatment ?? existing?.treatment ?? 'exploit',
        evt.propensity ?? existing?.propensity ?? 1,
      );
      const rev = Math.max(0, evt.revenueUsd);
      if (evt.revenueSource === 'real') u.realIapRevenueUsd += rev;
      else fakeRevenueIgnoredUsd += rev;
    } else if (evt.type === 'return_observation') {
      const existing = users.get(evt.installId);
      const u = ensureUser(
        evt.installId,
        evt.attributedArmId ?? existing?.armId ?? 'baseline',
        evt.attributedTreatment ?? existing?.treatment ?? 'exploit',
        evt.attributedPropensity ?? existing?.propensity ?? 1,
      );
      if (evt.returned) {
        if (evt.dayBucket === 1) u.returnedD1 = true;
        if (evt.dayBucket === 7) u.returnedD7 = true;
      }
    }
  }

  // Single pass over users to accumulate per-arm Hajek IPS + holdout/active totals
  const holdoutAcc: GroupAccum = { users: 0, rev: 0, obs: 0, quits: 0, d1: 0 };
  const activeAcc: GroupAccum = { users: 0, rev: 0, obs: 0, quits: 0, d1: 0 };

  for (const u of users.values()) {
    const acc = getArm(u.armId);
    const weightedRev = u.realAdRevenueUsd * policy.objective.iaaWeight + u.realIapRevenueUsd * policy.objective.iapWeight;
    const w = 1 / Math.max(u.propensity, MIN_PROPENSITY_FLOOR);
    acc.users += 1;
    acc.realAd += u.realAdRevenueUsd;
    acc.realIap += u.realIapRevenueUsd;
    acc.obs += u.postAdObservations;
    acc.quits += u.postAdQuits;
    if (u.returnedD1) acc.d1 += 1;
    if (u.returnedD7) acc.d7 += 1;
    acc.wSum += w;
    acc.wRevSum += w * weightedRev;

    const grp = u.treatment === 'holdout' ? holdoutAcc : activeAcc;
    grp.users += 1;
    grp.rev += u.realAdRevenueUsd + u.realIapRevenueUsd;
    grp.obs += u.postAdObservations;
    grp.quits += u.postAdQuits;
    if (u.returnedD1) grp.d1 += 1;
  }

  const arms: ArmEvaluation[] = [];
  for (const [armId, acc] of armMap.entries()) {
    if (acc.users === 0) continue;
    const postAdQuitRate = acc.obs > 0 ? acc.quits / acc.obs : 0;
    const d1Retention = acc.d1 / acc.users;
    const d7Retention = acc.d7 / acc.users;
    const ipsLtvPerUserUsd = acc.wSum > 0 ? acc.wRevSum / acc.wSum : 0;
    const churnCost = postAdQuitRate * policy.objective.expectedUserLtvUsd * policy.objective.churnPenalty;
    const retentionBonus = d1Retention * policy.objective.expectedUserLtvUsd * 0.2;
    const ipsNetUtilityUsd = ipsLtvPerUserUsd - churnCost + retentionBonus;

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
      d1Returns: acc.d1,
      d7Returns: acc.d7,
      d1Retention: round4(d1Retention),
      d7Retention: round4(d7Retention),
      ipsLtvPerUserUsd: round4(ipsLtvPerUserUsd),
      ipsNetUtilityUsd: round4(ipsNetUtilityUsd),
    });
  }

  arms.sort((a, b) => b.ipsNetUtilityUsd - a.ipsNetUtilityUsd);

  const summarize = (g: GroupAccum) => ({
    ltv: g.users > 0 ? g.rev / g.users : 0,
    quitRate: g.obs > 0 ? g.quits / g.obs : 0,
    d1: g.users > 0 ? g.d1 / g.users : 0,
  });

  const holdoutStats = summarize(holdoutAcc);
  const activeStats = summarize(activeAcc);
  const ltvLiftUsd = round4(activeStats.ltv - holdoutStats.ltv);
  const postAdQuitDelta = round4(activeStats.quitRate - holdoutStats.quitRate);
  const d1RetentionDelta = round4(activeStats.d1 - holdoutStats.d1);

  let shouldRollback = false;
  let rollbackReason: string | undefined;
  const enoughHoldout =
    holdoutAcc.users >= Math.max(5, Math.floor(policy.experiment.minSamples * 0.1)) &&
    activeAcc.users >= Math.max(5, Math.floor(policy.experiment.minSamples * 0.2));
  if (enoughHoldout) {
    const thresh = rollbackThreshold;
    if (postAdQuitDelta > thresh) {
      shouldRollback = true;
      rollbackReason = `post_ad_quit_spike_${postAdQuitDelta}_gt_${thresh}`;
    } else if (d1RetentionDelta < -thresh && holdoutStats.d1 > 0) {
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
    uniqueUsers: users.size,
    holdoutUsers: holdoutAcc.users,
    activeUsers: activeAcc.users,
    holdoutLtvPerUserUsd: round4(holdoutStats.ltv),
    activeLtvPerUserUsd: round4(activeStats.ltv),
    ltvLiftUsd,
    holdoutPostAdQuitRate: round4(holdoutStats.quitRate),
    activePostAdQuitRate: round4(activeStats.quitRate),
    postAdQuitDelta,
    holdoutD1Retention: round4(holdoutStats.d1),
    activeD1Retention: round4(activeStats.d1),
    d1RetentionDelta,
    observedRealEcpmUsd: realImpressionsTotal > 0 ? round4((realAdRevenueTotal / realImpressionsTotal) * 1000) : null,
    arms,
    winningArmId: arms[0]?.armId ?? null,
    shouldRollback,
    ...(rollbackReason ? { rollbackReason } : {}),
  };
}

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
  const evaluation = evaluateMonetizationFeedback(currentPolicy, events, {
    rollbackThreshold: options.rollbackThreshold,
  });

  if (evaluation.shouldRollback) {
    const fallback = options.parentPolicy ?? currentPolicy;
    const candidate: MonetizationPolicy = {
      ...fallback,
      revision: options.nextRevision ?? `${fallback.revision}-rb-${t.toString(36)}`,
      parentRevision: currentPolicy.revision,
      issuedAt: t,
      expiresAt: t + ttlMs,
      source: 'rollback',
      rolloutPercent: 100,
      reason: evaluation.rollbackReason ?? 'holdout_guardrail_rollback',
    };
    return {
      action: 'rollback',
      reason: evaluation.rollbackReason ?? 'holdout_guardrail_rollback',
      evaluation,
      candidatePolicy: candidate,
    };
  }

  if (evaluation.uniqueUsers < currentPolicy.experiment.minSamples) {
    return {
      action: 'hold',
      reason: `insufficient_samples_${evaluation.uniqueUsers}_lt_${currentPolicy.experiment.minSamples}`,
      evaluation,
    };
  }

  const winningEval = evaluation.arms[0];
  const winningArm = currentPolicy.experiment.arms.find((a) => a.id === winningEval?.armId) ?? currentPolicy.experiment.arms[0];
  if (!winningEval || !winningArm) {
    return { action: 'hold', reason: 'no_winning_arm', evaluation };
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

  const nextRevision = options.nextRevision ?? `${currentPolicy.revision}-learn-${t.toString(36)}`;
  const rawCandidate: MonetizationPolicy = {
    ...currentPolicy,
    revision: nextRevision,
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
  };

  const bounds: OwnerGuardrailBounds = {
    gameId: currentPolicy.gameId,
    ...(options.ownerBounds ?? {}),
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
