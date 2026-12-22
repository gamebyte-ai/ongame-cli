# Adaptive Monetization SDK & Agent-Learned Policy Pipeline — Design

**Date:** 2026-12-22
**Scope:** `skills/game-services` (`ads` module, shared policy schema, server-side policy endpoint, backend causal learning loop, installer, and Unity/Capacitor/Web adapter contracts).

## 1. Goal & Principles

Extend `ongame-cli`'s `game-services` `ads` package into an active, learning adaptive monetization SDK while preserving full backward compatibility with existing `src/ads.ts`, `createFakeAds`, `player-profile`, `remote-config`, `wallet`, `store`, `liveops`, and `analytics` integrations.

Core principles:
- **Net LTV objective (IAP + real IAA minus churn cost):** Optimize configurable per-game long-term total IAP + real ad LTV, estimating IAP propensity, expected ad revenue, and marginal ad-induced churn risk separately.
- **No arbitrary low fixed ad ceiling:** Hard guardrails (No Ads, consent/children, natural transitions, tutorial floor, technical anti-spam floor) remain fixed, while ad pacing adapts dynamically — tightening for churn-sensitive or high-IAP players and increasing frequency for high-tolerance, high-IAA players.
- **Agent-generated versioned policies, fast offline phone decisions:** Runtime decisions execute offline in <1ms using a validated versioned policy (feature weights, pacing parameters, bandit arms, re-evaluation triggers). Expensive model/agent calls happen only server-side on a dedicated monetization-policy endpoint and in the offline/async causal learning loop.
- **Active by default (no mandatory shadow mode):** Decisions apply directly at natural ad opportunities (with optional shadow mode only if explicitly configured).
- **Causal discipline:** Log decision IDs, policy revision, treatment arm (`exploit` / `explore` / `holdout`), and exact propensity scores. Separate `real` vs `fake` revenue strictly so simulated dev traffic never pollutes real LTV learning.
- **Reliable post-ad exit inference:** Mobile exit callbacks are unreliable and ad overlays trigger false background events. Track ad overlay active state and combine heartbeats, grace windows, next-launch inference, and D1/D3/D7/D30 return observations.
- **Strict server-side isolation:** The client never sends prompts, model names, or provider URLs. Server-side endpoint enforces scoped auth, strict schema allowlists, per-game & per-install budgets, idempotency, TTL caching, and output validation.

## 2. Module Layout

```
skills/game-services/
├── monetization/
│   ├── policy-schema.ts       # SSOT: versioned policy, request/response schemas, validators, presets
│   ├── policy-endpoint.ts     # Server-side dedicated policy endpoint, auth, budgets, cache, isolation
│   └── learning-loop.ts       # Causal IPS cohort evaluator, real/fake split, policy evolution & rollback
├── packages/
│   └── ads/
│       └── index.ts           # Backward-compatible src/ads.ts + active adaptive engine + ongameAds bridge
├── install.mjs                # Installs monetization-schema alongside ads; validates optional monetization config
├── config.example.json        # Example config with backward-compatible defaults + optional monetization settings
└── SKILL.md                   # Updated contracts, guardrails, and Unity/Capacitor/Web adapter roadmap
```

When `install.mjs` installs `ads`, it writes:
- `src/ads.ts`
- `src/ongame-services/config.ts`
- `src/ongame-services/confirm.ts`
- `src/ongame-services/monetization-schema.ts`

Server-side modules (`policy-endpoint.ts`, `learning-loop.ts`) live in `skills/game-services/monetization/` and share `policy-schema.ts` without being copied into client game bundles.

## 3. Data Flow & Runtime Lifecycle

1. **Non-blocking boot (`init` / `startSession`):**
   - Load last valid cached policy (within TTL) -> else remote-config policy -> else baseline policy.
   - Evaluate decisions immediately with zero blocking or visible UI.
   - If consent is granted, audience is `general`, and a scoped policy endpoint is configured, issue a background `first_launch` request with strict allowlisted cold-start context.
   - Stage the validated response as `pendingPolicy` and activate it cleanly at the next natural ad opportunity.
2. **Multi-signal feature extraction (country never sole determinant):**
   - Session cadence & duration, level progression, win/fail/retry/quit (from `player-profile` or direct calls), real purchase RFM, shop views/clicks/cancels, voluntary rewarded uptake, interstitial dose & post-ad outcomes, wallet resource pressure, and permitted coarse country/platform (country feature weights strictly bounded by schema).
3. **Separate estimates & contextual bandit selection:**
   - `iapPropensity` (logistic), `expectedAdRevenueUsd` (log-linear eCPM), `churnRisk` + `adInducedChurnDelta` (logistic with dose term).
   - Assign one treatment arm (`holdout`, `explore`, or `exploit`) per player and policy revision, with logged propensity. The arm survives restarts and changes only with the policy.
   - Charge each ad only its share of the predicted churn cost: the model predicts churn over the whole policy horizon, so one ad carries 1 / (`horizonDays` × 5 ads a day). Explore players skip the utility check, so the loop keeps seeing what more ads do.
   - Compute dynamic cooldown & net LTV utility, shrunk by cold-start confidence toward baseline when `sampleCount < minSamples`.
   - Rank IAP offers by propensity, wallet pressure, fail streak, and shop interest.
4. **Feedback, exit inference & causal learning:**
   - Wrap ad display with `adOverlayActive` tracking so ad-induced focus loss is never misclassified as player quit.
   - Persist pending post-ad exposure + heartbeat timestamps; infer silent exits on next launch when `now - lastHeartbeatAt > abandonWindowMs`, and emit deduplicated D1/D3/D7/D30 return observations. Dn counts only a visit inside the 24 hours that start n days after install; a missed window is reported as `returned: false`.
   - Backend `learning-loop.ts` deduplicates events, ignores `revenueSource: 'fake'`, computes IPS treatment-vs-holdout churn & net LTV lift per cohort, and generates a validated next policy revision (or rolls back on regression).
   - Revenue and returns are credited to the decision they name. Decisions a guardrail blocked are ignored.
   - Promotion needs at least 20 holdout users, at least 20 users in the winning arm, and a winner that beats the holdout with at least the policy's `minConfidence`. Otherwise the proposal is `hold` with the reason.
   - Rollback goes to the parent policy when it still passes the owner's bounds, else to a baseline tightened to those bounds. It never goes back to the failing policy. The endpoint's own rollback follows the same rule and drops the failed revision from its history.
   - The evaluator ignores events of any other policy revision.

## 4. Security & Privacy Boundaries

- **Auth is mandatory:** without `verifyAuth` the endpoint answers 401 to every request.
- **Model spend is capped:** one model call per cohort and hour, at most 100 a day per game (`modelBudget`). Copies and retries of one `requestId` share one answer. Over budget, players get the active policy. Counts live in the server process.
- **No Ads always wins:** the built-in ids, the owner's `noAdsEntitlements` and the policy's ids are combined. A remote policy can add ids but never remove one.
- **Client request allowlist:** Reject unknown keys and explicitly block prompt/model/URL injection fields (`prompt`, `systemPrompt`, `model`, `provider`, `url`, `endpoint`, `messages`, `tools`, `apiKey`, `gameObjective`).
- **Scoped auth:** Request `gameId` (and `installId` when install-scoped) must match verified server-side token claims.
- **Unanswered consent:** Decisions stay on the phone. No policy request and no feedback batch is sent until consent is `granted`. A batch that fails to send stays queued, unless consent was withdrawn.
- **Owner bounds and expiry hold offline:** The phone's own baseline is tightened to `ownerBounds`. A fetched policy that expires mid-session gives way to that baseline. A policy shipped as `initialPolicy` is the baseline and does not age.
- **Rewarded ads:** The policy's placement level gates both the button and the ad. Only a finished ad pays the reward.
- **Children & denied consent:** Never call the model or emit behavioral telemetry; run deterministic non-personalized local baseline.
- **No fingerprinting / PII:** No device IDs, IPs, raw text, emails, names, age, or gender.

## 5. Adapter Roadmap (Web / Capacitor / Unity)

- **Web:** `src/ads.ts` runs locally with fake dev confirmation when `globalThis.ongameAds` is absent, and delegates to `globalThis.ongameAds` when a web ad adapter is mounted.
- **Capacitor (iOS / Android):** Native bridge registers `globalThis.ongameAds` (`isReal: true`, `showRewarded`, `showInterstitial`, `isRewardedReady`, `isInterstitialReady`, `onAdRevenuePaid`, `onOverlayStateChange`) backed by AdMob / AppLovin MAX / IronSource mediation, wired to Capacitor `App.addListener('appStateChange')` for lifecycle heartbeats.
- **Unity (WebGL & Native C#):** Shares the exact same JSON `MonetizationPolicy` schema, `PolicyFetchRequest` contract, and feedback event envelope. WebGL uses `.jslib` interop to `globalThis.ongameAds` / `src/ads.ts`; native iOS/Android Unity implements a thin C# `OnGameMonetizationClient` mirror executing the identical offline policy schema and reporting mediation `OnAdPaid` callbacks.
