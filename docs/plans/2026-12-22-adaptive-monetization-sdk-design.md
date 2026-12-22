# Adaptive Monetization SDK & Agent-Learned Policy Pipeline — Design

**Date:** 2026-12-22
**Scope:** `skills/game-services` (`ads` module, shared policy schema, installer, and Unity/Capacitor/Web adapter contracts). The server-side policy endpoint and the backend causal learning loop are a separate change.

## 1. Goal & Principles

Extend `ongame-cli`'s `game-services` `ads` package into an active, learning adaptive monetization SDK while preserving full backward compatibility with existing `src/ads.ts`, `createFakeAds`, `player-profile`, `remote-config`, `wallet`, `store`, `liveops`, and `analytics` integrations.

Core principles:
- **Net LTV objective (IAP + real IAA minus churn cost):** Optimize configurable per-game long-term total IAP + real ad LTV, estimating IAP propensity, expected ad revenue, and marginal ad-induced churn risk separately.
- **No arbitrary low fixed ad ceiling:** Hard guardrails (No Ads, natural transitions, technical anti-spam floor) remain fixed. Each game sets its own starter rules (`monetization.starter`); adaptive mode may move them per player by a factor of 0.25 to 4, inside the owner's `starterLimits`. Ad pacing adapts dynamically — tightening for churn-sensitive or high-IAP players and increasing frequency for high-tolerance, high-IAA players.
- **Agent-generated versioned policies, fast offline phone decisions:** Runtime decisions execute offline in <1ms using a validated versioned policy (feature weights, pacing parameters, bandit arms, re-evaluation triggers). Expensive model/agent calls happen only server-side on a dedicated monetization-policy endpoint and in the offline/async causal learning loop.
- **Active by default (no mandatory shadow mode):** Decisions apply directly at natural ad opportunities (with optional shadow mode only if explicitly configured).
- **Causal discipline:** Log decision IDs, policy revision, treatment arm (`exploit` / `explore` / `holdout`), and exact propensity scores. Separate `real` vs `fake` revenue strictly so simulated dev traffic never pollutes real LTV learning.
- **Reliable post-ad exit inference:** Mobile exit callbacks are unreliable and ad overlays trigger false background events. Track ad overlay active state and combine heartbeats, grace windows, next-launch inference, and D1/D3/D7/D30 return observations.
- **Strict server-side isolation:** The client never sends prompts, model names, or provider URLs, and the shared request schema rejects them.

## 2. Module Layout

```
skills/game-services/
├── monetization/
│   └── policy-schema.ts       # SSOT: versioned policy, request/response schemas, validators, presets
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

## 3. Data Flow & Runtime Lifecycle

1. **Non-blocking boot (`init` / `startSession`):**
   - Load last valid cached policy (within TTL) -> else remote-config policy -> else baseline policy.
   - Evaluate decisions immediately with zero blocking or visible UI.
   - `standard` mode gives every player the game's starter rules and the fixed gap. It requests no policy and refuses a remote one. Its events still go out.
   - In `adaptive` mode, when a scoped policy endpoint is configured, issue a background `first_launch` request with strict allowlisted cold-start context.
   - Stage the validated response as `pendingPolicy` and activate it cleanly at the next natural ad opportunity.
2. **Multi-signal feature extraction (country never sole determinant):**
   - Session cadence & duration, level progression, win/fail/retry/quit (from `player-profile` or direct calls), real purchase RFM, shop views/clicks/cancels, voluntary rewarded uptake, interstitial dose & post-ad outcomes, wallet resource pressure, and permitted coarse country/platform (country feature weights strictly bounded by schema).
3. **Separate estimates & contextual bandit selection:**
   - `iapPropensity` (logistic), `expectedAdRevenueUsd` (log-linear eCPM), `churnRisk` + `adInducedChurnDelta` (logistic with dose term).
   - Assign one treatment arm (`holdout`, `explore`, or `exploit`) per player and policy revision, with logged propensity. The arm survives restarts and changes only with the policy. The holdout group plays the game's standard rules: its own starter numbers and the fixed gap.
   - Starter rules: a player's numbers are the game's numbers times `starter.scale` × the arm's `starterScale` × the player's own part, clamped to 0.25–4 and then to the owner's `starterLimits`. The player's own part rises with churn risk and payer value and falls with ad tolerance; few samples keep it near 1.
   - Charge each ad only its share of the predicted churn cost: the model predicts churn over the whole policy horizon, so one ad carries 1 / (`horizonDays` × 5 ads a day). Explore players skip the utility check, so the loop keeps seeing what more ads do.
   - Compute dynamic cooldown & net LTV utility, shrunk by cold-start confidence toward baseline when `sampleCount < minSamples`.
   - Rank IAP offers by propensity, wallet pressure, fail streak, and shop interest.
4. **Feedback & exit inference:**
   - Wrap ad display with `adOverlayActive` tracking so ad-induced focus loss is never misclassified as player quit.
   - Persist pending post-ad exposure + heartbeat timestamps; infer silent exits on next launch when `now - lastHeartbeatAt > abandonWindowMs`, and emit deduplicated D1/D3/D7/D30 return observations. Dn counts only a visit inside the 24 hours that start n days after install; a missed window is reported as `returned: false`.

## 4. Security & Privacy Boundaries

- **No Ads always wins:** an owner gets no interstitial and no rewarded ad. The built-in ids, the owner's `noAdsEntitlements` and the policy's ids are combined. A remote policy can add ids but never remove one.
- **Client request allowlist:** Reject unknown keys and explicitly block prompt/model/URL injection fields (`prompt`, `systemPrompt`, `model`, `provider`, `url`, `endpoint`, `messages`, `tools`, `apiKey`, `gameObjective`).
- **No consent gate in the SDK:** the ads package asks for no consent of its own. The game's terms and the stores' permission prompts cover it. A batch that fails to send stays queued.
- **Owner bounds and expiry hold offline:** The phone's own baseline is tightened to `ownerBounds`. A fetched policy that expires mid-session gives way to that baseline. A policy shipped as `initialPolicy` is the baseline and does not age.
- **Rewarded ads:** The policy's placement level gates both the button and the ad. Only a finished ad pays the reward.
- **No children audience:** the ads package has no children mode. It treats every game as a general-audience game.
- **Player ids:** every event carries the random `installId`. A game may add one `deviceId` (a vendor, advertising or attribution id) with `setDeviceId`; the SDK reads no id from the device itself. No IPs, raw text, emails, names, age, or gender.

## 5. Adapter Roadmap (Web / Capacitor / Unity)

- **Web:** `src/ads.ts` runs locally with fake dev confirmation when `globalThis.ongameAds` is absent, and delegates to `globalThis.ongameAds` when a web ad adapter is mounted.
- **Capacitor (iOS / Android):** Native bridge registers `globalThis.ongameAds` (`isReal: true`, `showRewarded`, `showInterstitial`, `isRewardedReady`, `isInterstitialReady`, `onAdRevenuePaid`, `onOverlayStateChange`) backed by AdMob / AppLovin MAX / IronSource mediation, wired to Capacitor `App.addListener('appStateChange')` for lifecycle heartbeats.
- **Unity (WebGL & Native C#):** Shares the exact same JSON `MonetizationPolicy` schema, `PolicyFetchRequest` contract, and feedback event envelope. WebGL uses `.jslib` interop to `globalThis.ongameAds` / `src/ads.ts`; native iOS/Android Unity implements a thin C# `OnGameMonetizationClient` mirror executing the identical offline policy schema and reporting mediation `OnAdPaid` callbacks.
