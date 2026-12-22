/** Server-side Adaptive Monetization Policy Endpoint.
 *
 * Security boundary:
 * - Strictly validates incoming PolicyFetchRequest payloads (allowlisted fields only; rejects prompt/model/URL injection).
 * - Auth is verified server-side via bearer/session token callback; clients never pass provider API keys or model overrides.
 * - Any synthesized or published policy candidate is validated against OwnerGuardrailBounds before serving.
 * - Privacy-restricted requests (children audience or consent denied) immediately receive a safe static baseline.
 */
import {
  MONETIZATION_SCHEMA_VERSION,
  createBaselinePolicy,
  dayBucket,
  formatCohortKey,
  isRecord,
  validateMonetizationPolicy,
  validatePolicyFetchRequest,
  type AudienceKind,
  type MonetizationPolicy,
  type OwnerGuardrailBounds,
  type PolicyFetchRequest,
  type PolicyFetchResponse,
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
  verifyAuth?: (token: string | null, request: PolicyFetchRequest) => Promise<PolicyEndpointAuthResult> | PolicyEndpointAuthResult;
  ownerBoundsByGame?: Record<string, OwnerGuardrailBounds>;
  initialPolicies?: MonetizationPolicy[];
  /** Optional server-side agent/model policy synthesizer. Output is strictly schema-validated before use. */
  synthesizePolicy?: (
    request: PolicyFetchRequest,
    currentPolicy: MonetizationPolicy,
  ) => Promise<unknown>;
  rateLimit?: {
    maxRequestsPerMinutePerInstall?: number;
    maxRequestsPerDayPerInstall?: number;
  };
  defaultTtlMs?: number;
}

export interface PolicyEndpointHttpResult {
  status: number;
  body: PolicyFetchResponse | { error: string; details?: string[] };
}

const MINUTE_MS = 60_000;
const MAX_AUDIT_LOG = 1_000;

export function createPolicyEndpoint(options: PolicyEndpointOptions = {}) {
  const now = options.now ?? Date.now;
  const defaultTtlMs = options.defaultTtlMs ?? 6 * 3_600_000;
  const maxPerMin = options.rateLimit?.maxRequestsPerMinutePerInstall ?? 6;
  const maxPerDay = options.rateLimit?.maxRequestsPerDayPerInstall ?? 48;

  const activeByGame = new Map<string, MonetizationPolicy>();
  const privacyBaselineByKey = new Map<string, MonetizationPolicy>();
  const historyByGame = new Map<string, MonetizationPolicy[]>();
  const auditLog: PolicyAuditEntry[] = [];
  const minuteHits = new Map<string, number[]>();
  const dayHits = new Map<string, { day: number; count: number }>();
  let lastRateLimitSweep = 0;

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
      activeByGame.set(p.gameId, check.value);
      historyByGame.set(p.gameId, [check.value]);
    }
  }

  function boundsFor(gameId: string, audience: AudienceKind = 'general'): OwnerGuardrailBounds {
    return {
      gameId,
      audience,
      ...(options.ownerBoundsByGame?.[gameId] ?? {}),
    };
  }

  function buildBoundedBaseline(gameId: string, audience: AudienceKind, t: number): MonetizationPolicy {
    const base = createBaselinePolicy(gameId, { now: t, audience, ttlMs: defaultTtlMs });
    const bounds = options.ownerBoundsByGame?.[gameId];
    if (!bounds) return base;
    if (bounds.minTutorialLevels !== undefined) {
      base.guardrails.tutorialLevels = Math.max(base.guardrails.tutorialLevels, bounds.minTutorialLevels);
    }
    if (bounds.minInterstitialCooldownMs !== undefined) {
      base.guardrails.minInterstitialCooldownMs = Math.max(
        base.guardrails.minInterstitialCooldownMs,
        bounds.minInterstitialCooldownMs,
      );
      base.guardrails.maxInterstitialCooldownMs = Math.max(
        base.guardrails.maxInterstitialCooldownMs,
        base.guardrails.minInterstitialCooldownMs,
      );
      base.pacing.baseInterstitialCooldownMs = Math.max(
        base.pacing.baseInterstitialCooldownMs,
        base.guardrails.minInterstitialCooldownMs,
      );
    }
    if (bounds.maxDailyInterstitialsCap != null) {
      base.guardrails.maxDailyInterstitials = bounds.maxDailyInterstitialsCap;
    }
    return base;
  }

  function getOrCreateActivePolicy(gameId: string, t: number): MonetizationPolicy {
    const existing = activeByGame.get(gameId);
    if (existing && existing.expiresAt > t) return existing;
    const base = buildBoundedBaseline(gameId, 'general', t);
    activeByGame.set(gameId, base);
    return base;
  }

  function getOrCreatePrivacyBaseline(gameId: string, audience: AudienceKind, t: number): MonetizationPolicy {
    const key = `${gameId}:${audience}`;
    const cached = privacyBaselineByKey.get(key);
    if (cached && cached.expiresAt > t) return cached;
    const base = buildBoundedBaseline(gameId, audience, t);
    privacyBaselineByKey.set(key, base);
    return base;
  }

  function publishPolicy(
    candidate: unknown,
    meta: { actor: string; reason: string },
  ): { ok: true; policy: MonetizationPolicy } | { ok: false; errors: string[] } {
    const gameId = isRecord(candidate) && typeof candidate.gameId === 'string' ? candidate.gameId : 'unknown';
    const check = validateMonetizationPolicy(candidate, boundsFor(gameId));
    if (!check.ok) {
      recordAudit({
        at: now(),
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
    activeByGame.set(check.value.gameId, check.value);
    recordAudit({
      at: now(),
      action: 'publish',
      gameId: check.value.gameId,
      revision: check.value.revision,
      actor: meta.actor,
      reason: meta.reason,
    });
    return { ok: true, policy: check.value };
  }

  function rollbackPolicy(
    gameId: string,
    meta: { actor: string; reason: string; targetRevision?: string },
  ): MonetizationPolicy {
    const t = now();
    const hist = historyByGame.get(gameId) ?? [];
    const current = activeByGame.get(gameId);
    const target = meta.targetRevision
      ? hist.findLast((p) => p.revision === meta.targetRevision)
      : hist.findLast((p) => p.revision !== current?.revision);
    const rolled: MonetizationPolicy = target
      ? {
          ...target,
          source: 'rollback',
          issuedAt: t,
          expiresAt: t + defaultTtlMs,
          reason: meta.reason,
        }
      : {
          ...buildBoundedBaseline(gameId, 'general', t),
          source: 'rollback',
          reason: meta.reason,
        };
    activeByGame.set(gameId, rolled);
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
  }

  function checkRateLimit(key: string, t: number): boolean {
    const today = dayBucket(t);
    sweepRateLimitMaps(t, today);
    const recent = (minuteHits.get(key) ?? []).filter((ts) => t - ts < MINUTE_MS);
    if (recent.length >= maxPerMin) {
      minuteHits.set(key, recent);
      return false;
    }
    const dayEntry = dayHits.get(key);
    const countToday = dayEntry && dayEntry.day === today ? dayEntry.count : 0;
    if (countToday >= maxPerDay) return false;
    recent.push(t);
    minuteHits.set(key, recent);
    dayHits.set(key, { day: today, count: countToday + 1 });
    return true;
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

    if (options.verifyAuth) {
      const auth = await options.verifyAuth(token, req);
      if (!auth.ok) {
        return {
          status: 401,
          body: { error: 'unauthorized', details: auth.reason ? [auth.reason] : undefined },
        };
      }
    }

    const rlKey = `${req.gameId}:${req.installId}`;
    if (!checkRateLimit(rlKey, t)) {
      return {
        status: 429,
        body: { error: 'rate_limited' },
      };
    }

    const isPrivacyRestricted = req.context.audience === 'children' || !req.context.consentGranted;
    const cohortKey = formatCohortKey(
      req.context.platform,
      req.context.country,
      isPrivacyRestricted,
      isPrivacyRestricted ? 0 : req.signals.realPurchaseCount,
    );

    // Privacy-safe branch: children or consent-denied never use personal signals or remote model synthesis
    let policy: MonetizationPolicy;
    if (isPrivacyRestricted) {
      policy = getOrCreatePrivacyBaseline(req.gameId, req.context.audience, t);
    } else {
      policy = getOrCreateActivePolicy(req.gameId, t);

      // Optional server-side agent/model synthesizer (strictly validated; invalid outputs safely ignored)
      if (options.synthesizePolicy) {
        try {
          const candidate = await options.synthesizePolicy(req, policy);
          if (candidate !== null && candidate !== undefined) {
            const check = validateMonetizationPolicy(candidate, boundsFor(req.gameId, req.context.audience));
            if (check.ok) {
              policy = check.value;
              recordAudit({
                at: t,
                action: 'synthesize',
                gameId: req.gameId,
                revision: policy.revision,
                actor: 'synthesizer',
                reason: `trigger:${req.trigger}:${cohortKey}`,
              });
            } else {
              recordAudit({
                at: t,
                action: 'reject',
                gameId: req.gameId,
                revision: 'synthesizer_invalid',
                actor: 'synthesizer',
                reason: check.errors.join('; '),
              });
            }
          }
        } catch {
          /* fallback cleanly to active validated policy */
        }
      }
    }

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
