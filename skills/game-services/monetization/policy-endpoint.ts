/** Server-side Adaptive Monetization Policy Endpoint.
 *
 * Security boundary:
 * - Strictly validates incoming PolicyFetchRequest payloads (allowlisted fields only; rejects prompt/model/URL injection).
 * - Auth is verified server-side via bearer/session token callback; clients never pass provider API keys or model overrides.
 * - Any synthesized or published policy candidate is validated against OwnerGuardrailBounds before serving.
 */
import {
  BASELINE_REVISION,
  MONETIZATION_SCHEMA_VERSION,
  createBoundedBaselinePolicy,
  dayBucket,
  formatCohortKey,
  isRecord,
  validateMonetizationPolicy,
  validatePolicyFetchRequest,
  type MonetizationPolicy,
  type OwnerGuardrailBounds,
  type PolicyFetchRequest,
  type PolicyFetchResponse,
  type ValidationResult,
} from './policy-schema';

export interface PolicyEndpointAuthResult {
  ok: boolean;
  subject?: string;
  reason?: string;
}

export interface PolicyAuditEntry {
  at: number;
  action: 'publish' | 'synthesize' | 'rollback' | 'reject';
  gameId: string;
  revision: string;
  actor: string;
  reason: string;
}

export interface PolicyEndpointOptions {
  now?: () => number;
  /** Required. It must also check that the token may act for `request.gameId`. Without it every request gets 401. */
  verifyAuth: (token: string | null, request: PolicyFetchRequest) => Promise<PolicyEndpointAuthResult> | PolicyEndpointAuthResult;
  ownerBoundsByGame?: Record<string, OwnerGuardrailBounds>;
  initialPolicies?: MonetizationPolicy[];
  /** Optional server-side agent/model policy synthesizer. Output is strictly schema-validated before use.
   * One answer serves the whole cohort, so treat `request.signals` as one sample player, not as the target.
   * A changed answer needs a new revision name. The same answer may come again under its name. */
  synthesizePolicy?: (
    request: PolicyFetchRequest,
    currentPolicy: MonetizationPolicy,
  ) => Promise<unknown>;
  rateLimit?: {
    maxRequestsPerMinutePerInstall?: number;
    maxRequestsPerDayPerInstall?: number;
  };
  /** Limits model spend. Counts live in this process: divide the cap by the number of server instances. */
  modelBudget?: {
    maxCallsPerDayPerGame?: number;
    /** How long one cohort's synthesized policy is shared before the model runs again. */
    cohortRefreshMs?: number;
  };
  defaultTtlMs?: number;
}

export interface PolicyEndpointHttpResult {
  status: number;
  body: PolicyFetchResponse | { error: string; details?: string[] };
}

const MINUTE_MS = 60_000;
const MAX_AUDIT_LOG = 1_000;
const REPLAY_WINDOW_MS = 5 * MINUTE_MS;

/** A short mark of a policy's content: the same content gives the same mark. Its two times change on every reissue. */
function contentMark(policy: MonetizationPolicy): number {
  let mark = 2166136261;
  for (const ch of JSON.stringify({ ...policy, issuedAt: 0, expiresAt: 0 })) mark = Math.imul(mark ^ ch.charCodeAt(0), 16777619);
  return mark >>> 0;
}

export function createPolicyEndpoint(options: PolicyEndpointOptions) {
  const now = options.now ?? Date.now;
  const defaultTtlMs = options.defaultTtlMs ?? 6 * 3_600_000;
  const maxPerMin = options.rateLimit?.maxRequestsPerMinutePerInstall ?? 6;
  const maxPerDay = options.rateLimit?.maxRequestsPerDayPerInstall ?? 48;

  const maxModelCallsPerDay = options.modelBudget?.maxCallsPerDayPerGame ?? 100;
  const cohortRefreshMs = options.modelBudget?.cohortRefreshMs ?? 60 * MINUTE_MS;

  const activeByGame = new Map<string, MonetizationPolicy>();
  const historyByGame = new Map<string, MonetizationPolicy[]>();
  /** Every revision name given out: `null` for a published policy, a content mark for a model answer.
   * It outlives the rollback history, because a phone may still run a policy that history dropped. */
  const issuedByGame = new Map<string, Map<string, number | null>>();
  const auditLog: PolicyAuditEntry[] = [];
  const minuteHits = new Map<string, number[]>();
  const dayHits = new Map<string, { day: number; count: number }>();
  const answersByRequest = new Map<string, { until: number; answer: Promise<PolicyEndpointHttpResult> }>();
  const cohortCacheByGame = new Map<string, Map<string, { until: number; policy: Promise<MonetizationPolicy | null> }>>();
  const modelCallsByGame = new Map<string, { day: number; count: number }>();
  let lastRateLimitSweep = 0;

  function setActivePolicy(policy: MonetizationPolicy): void {
    activeByGame.set(policy.gameId, policy);
    // Policies synthesized from the previous active policy are stale now.
    cohortCacheByGame.delete(policy.gameId);
  }

  function recordAudit(entry: PolicyAuditEntry): void {
    auditLog.push(entry);
    if (auditLog.length > MAX_AUDIT_LOG) {
      auditLog.splice(0, auditLog.length - MAX_AUDIT_LOG);
    }
  }

  for (const p of options.initialPolicies ?? []) {
    const bounds = options.ownerBoundsByGame?.[p.gameId];
    const check = validateMonetizationPolicy(p, bounds);
    if (check.ok) {
      claimRevision(check.value, null);
      activeByGame.set(p.gameId, check.value);
      historyByGame.set(p.gameId, [check.value]);
    }
  }

  function boundsFor(gameId: string): OwnerGuardrailBounds {
    return {
      gameId,
      ...(options.ownerBoundsByGame?.[gameId] ?? {}),
    };
  }

  function buildBoundedBaseline(gameId: string, t: number): MonetizationPolicy {
    return createBoundedBaselinePolicy(gameId, options.ownerBoundsByGame?.[gameId], { now: t, ttlMs: defaultTtlMs });
  }

  function getOrCreateActivePolicy(gameId: string, t: number): MonetizationPolicy {
    const existing = activeByGame.get(gameId);
    if (existing && existing.expiresAt > t) return existing;
    const base = buildBoundedBaseline(gameId, t);
    setActivePolicy(base);
    return base;
  }

  /**
   * Takes the policy's revision name, or returns false when the name already stands for something else.
   * A revision names one content for good: a phone that reports it is answered "not modified".
   * The built-in name is never free, because every new phone reports it. A publish needs a name never given out
   * (`mark` is null). A model answer may repeat only an earlier model answer with the same content mark.
   */
  function claimRevision(policy: MonetizationPolicy, mark: number | null): boolean {
    if (policy.revision === BASELINE_REVISION) return false;
    let issued = issuedByGame.get(policy.gameId);
    if (!issued) issuedByGame.set(policy.gameId, (issued = new Map()));
    const held = issued.get(policy.revision);
    if (held !== undefined && (held === null || held !== mark)) return false;
    issued.set(policy.revision, mark);
    return true;
  }

  /** Admits a valid policy that phones accept, and takes its revision name. */
  function admitPolicy(candidate: unknown, gameId: string, t: number, modelAnswer = false): ValidationResult<MonetizationPolicy> {
    const check = validateMonetizationPolicy(candidate, boundsFor(gameId));
    if (!check.ok) return check;
    // Phones refuse a policy that has already expired.
    const error = check.value.expiresAt <= t ? 'policy expired'
      : claimRevision(check.value, modelAnswer ? contentMark(check.value) : null) ? null : 'revision already used';
    return error ? { ok: false, code: 'INVALID_POLICY', errors: [error] } : check;
  }

  function publishPolicy(
    candidate: unknown,
    meta: { actor: string; reason: string },
  ): { ok: true; policy: MonetizationPolicy } | { ok: false; errors: string[] } {
    const t = now();
    const gameId = isRecord(candidate) && typeof candidate.gameId === 'string' ? candidate.gameId : 'unknown';
    const check = admitPolicy(candidate, gameId, t);
    if (!check.ok) {
      recordAudit({
        at: t,
        action: 'reject',
        gameId,
        revision: 'invalid',
        actor: meta.actor,
        reason: `${meta.reason}: ${check.errors.join('; ')}`,
      });
      return { ok: false, errors: check.errors };
    }
    const prev = activeByGame.get(check.value.gameId);
    const hist = historyByGame.get(check.value.gameId) ?? [];
    if (prev && !hist.some((p) => p.revision === prev.revision)) {
      hist.push(prev);
    }
    hist.push(check.value);
    historyByGame.set(check.value.gameId, hist.slice(-25));
    setActivePolicy(check.value);
    recordAudit({
      at: t,
      action: 'publish',
      gameId: check.value.gameId,
      revision: check.value.revision,
      actor: meta.actor,
      reason: meta.reason,
    });
    return { ok: true, policy: check.value };
  }

  /** A policy's reason must be a safe id, or phones refuse the policy. The audit log keeps the full text. */
  function safeReason(reason: string): string {
    return reason.replace(/[^a-zA-Z0-9._:-]+/g, '_').replace(/^[^a-zA-Z0-9]+/, '').slice(0, 128) || 'rollback';
  }

  function rollbackPolicy(
    gameId: string,
    meta: { actor: string; reason: string; targetRevision?: string },
  ): MonetizationPolicy {
    const t = now();
    const failed = activeByGame.get(gameId)?.revision;
    // The failed policy leaves the history, so a second rollback can never return to it.
    const hist = (historyByGame.get(gameId) ?? []).filter((p) => p.revision !== failed);
    historyByGame.set(gameId, hist);
    const target = hist.findLast((p) =>
      (!meta.targetRevision || p.revision === meta.targetRevision) && validateMonetizationPolicy(p, boundsFor(gameId)).ok);
    const restored = target ? { ...target, issuedAt: t, expiresAt: t + defaultTtlMs } : buildBoundedBaseline(gameId, t);
    // The restored policy goes to every player, whatever share it had before. A phone outside that share
    // would refuse it and stay on the failed policy.
    const rolled: MonetizationPolicy = { ...restored, rolloutPercent: 100, source: 'rollback', reason: safeReason(meta.reason) };
    setActivePolicy(rolled);
    recordAudit({
      at: t,
      action: 'rollback',
      gameId,
      revision: rolled.revision,
      actor: meta.actor,
      reason: meta.reason,
    });
    return rolled;
  }

  function sweepRateLimitMaps(t: number, today: number): void {
    if (t - lastRateLimitSweep < MINUTE_MS) return;
    lastRateLimitSweep = t;
    for (const [k, hits] of minuteHits) {
      const kept = hits.filter((ts) => t - ts < MINUTE_MS);
      if (kept.length === 0) minuteHits.delete(k);
      else minuteHits.set(k, kept);
    }
    for (const [k, entry] of dayHits) {
      if (entry.day !== today) dayHits.delete(k);
    }
    for (const [k, entry] of answersByRequest) {
      if (entry.until <= t) answersByRequest.delete(k);
    }
  }

  /** Counts one use against a daily limit. Returns false when the limit is already spent. */
  function spendDaily(counts: Map<string, { day: number; count: number }>, key: string, limit: number, today: number): boolean {
    const entry = counts.get(key);
    const used = entry?.day === today ? entry.count : 0;
    if (used >= limit) return false;
    counts.set(key, { day: today, count: used + 1 });
    return true;
  }

  function checkRateLimit(key: string, t: number): boolean {
    const today = dayBucket(t);
    sweepRateLimitMaps(t, today);
    const recent = (minuteHits.get(key) ?? []).filter((ts) => t - ts < MINUTE_MS);
    if (recent.length >= maxPerMin) {
      minuteHits.set(key, recent);
      return false;
    }
    if (!spendDaily(dayHits, key, maxPerDay, today)) return false;
    recent.push(t);
    minuteHits.set(key, recent);
    return true;
  }

  /** Runs the model once and validates its answer. Returns null when the active policy must be used. */
  async function synthesize(
    req: PolicyFetchRequest,
    current: MonetizationPolicy,
    cohortKey: string,
    t: number,
  ): Promise<MonetizationPolicy | null> {
    try {
      const candidate = await options.synthesizePolicy?.(req, current);
      if (candidate === null || candidate === undefined) return null;
      // An expired answer, or one under a name that already means other rules, is never served or shared.
      const check = admitPolicy(candidate, req.gameId, t, true);
      const usable = check.ok ? check.value : null;
      recordAudit({
        at: t,
        action: usable ? 'synthesize' : 'reject',
        gameId: req.gameId,
        revision: usable ? usable.revision : 'synthesizer_invalid',
        actor: 'synthesizer',
        reason: check.ok ? `trigger:${req.trigger}:${cohortKey}` : check.errors.join('; '),
      });
      return usable;
    } catch {
      return null;
    }
  }

  /** One model call per cohort and refresh window, shared by every player in it and capped per game and day. */
  async function cohortPolicy(
    req: PolicyFetchRequest,
    current: MonetizationPolicy,
    cohortKey: string,
    t: number,
  ): Promise<MonetizationPolicy | null> {
    if (!options.synthesizePolicy) return null;
    let byCohort = cohortCacheByGame.get(req.gameId);
    if (!byCohort) cohortCacheByGame.set(req.gameId, (byCohort = new Map()));
    const cached = byCohort.get(cohortKey);
    if (cached && cached.until > t) {
      const shared = await cached.policy;
      if (!shared || shared.expiresAt > t) return shared;
    }
    // Another request may have refreshed the cohort while this one waited.
    const latest = byCohort.get(cohortKey);
    if (latest && latest !== cached && latest.until > t) return latest.policy;

    if (!spendDaily(modelCallsByGame, req.gameId, maxModelCallsPerDay, dayBucket(t))) return null;
    const policy = synthesize(req, current, cohortKey, t);
    byCohort.set(cohortKey, { until: t + cohortRefreshMs, policy });
    return policy;
  }

  async function handleRequest(input: {
    body: unknown;
    authorization?: string | null;
  }): Promise<PolicyEndpointHttpResult> {
    const t = now();
    const validation = validatePolicyFetchRequest(input.body);
    if (!validation.ok) {
      return {
        status: 400,
        body: { error: 'invalid_policy_request', details: validation.errors },
      };
    }
    const req = validation.value;

    const token = input.authorization?.startsWith('Bearer ')
      ? input.authorization.slice('Bearer '.length).trim()
      : input.authorization ?? null;

    // Without an auth check every request is refused: an open endpoint would let anyone spend model calls.
    const auth = options.verifyAuth ? await options.verifyAuth(token, req) : { ok: false, reason: 'auth_not_configured' };
    if (!auth.ok) {
      return {
        status: 401,
        body: { error: 'unauthorized', details: auth.reason ? [auth.reason] : undefined },
      };
    }

    // Copies and retries of one request share one answer and one rate-limit hit.
    // An id may contain a colon, so a JSON list keeps the ids apart.
    const player = [req.gameId, req.installId];
    const rlKey = JSON.stringify(player);
    const replayKey = JSON.stringify([...player, req.requestId]);
    const replay = answersByRequest.get(replayKey);
    if (replay && replay.until > t) return replay.answer;
    if (!checkRateLimit(rlKey, t)) {
      return {
        status: 429,
        body: { error: 'rate_limited' },
      };
    }
    const answer = answerRequest(req, t);
    answersByRequest.set(replayKey, { until: t + REPLAY_WINDOW_MS, answer });
    return answer;
  }

  async function answerRequest(req: PolicyFetchRequest, t: number): Promise<PolicyEndpointHttpResult> {
    const cohortKey = formatCohortKey(req.context.platform, req.context.country, req.signals.realPurchaseCount);

    let policy = getOrCreateActivePolicy(req.gameId, t);
    const synthesized = await cohortPolicy(req, policy, cohortKey, t);
    // A publish or rollback during the model call wins over its answer.
    const active = getOrCreateActivePolicy(req.gameId, t);
    policy = active === policy && synthesized ? synthesized : active;

    const cacheUntil = Math.min(policy.expiresAt, t + defaultTtlMs);
    if (req.currentPolicyRevision && req.currentPolicyRevision === policy.revision) {
      return {
        status: 200,
        body: {
          schemaVersion: MONETIZATION_SCHEMA_VERSION,
          requestId: req.requestId,
          status: 'not_modified',
          cacheUntil,
          cohortKey,
        },
      };
    }

    return {
      status: 200,
      body: {
        schemaVersion: MONETIZATION_SCHEMA_VERSION,
        requestId: req.requestId,
        status: 'ok',
        policy,
        cacheUntil,
        cohortKey,
      },
    };
  }

  return {
    handleRequest,
    publishPolicy,
    rollbackPolicy,
    getActivePolicy: (gameId: string) => activeByGame.get(gameId) ?? null,
    getHistory: (gameId: string) => [...(historyByGame.get(gameId) ?? [])],
    getAuditLog: () => [...auditLog],
  };
}
