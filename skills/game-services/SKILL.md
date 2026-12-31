---
name: game-services
description: Install shared fake store, rewarded ads, analytics, wallet (coins, items, rewards, optional lives), liveops (daily rewards, offers, timed events), remote config and player profiling/adaptive difficulty modules into an existing TypeScript web game while preserving its identities.
---

# Game services

**Ad, pack and coin numbers belong to a genre. Never give a game another genre's numbers.**

- Set `genre` in the services config from the game's design (`docs/GAME_DESIGN.md`): what the player does and how
  long one run lasts. Never take it from words in the title. The installer stops without it.
- `references/ad-rules.md` section 1 lists the genre names, what each one starts with and what similar games do, with the
  date and the number of games. `shooter`, `tower`, `cooking`, `idle`, `destruction` and `conquest` start with their own
  numbers. `puzzle` and its kinds, such as `sort-puzzle` and `word-puzzle`, start with the puzzle numbers.
- A field marked not known stays open: propose a number to the owner. For a kind of puzzle, the measured numbers are a
  suggestion for a new game only. A live game keeps the numbers it has.
- Any other genre gets no forced ads and no ready numbers. Research how similar games of that genre do it,
  then propose numbers to the owner. Never fill the gap with another genre's numbers.
- A coin pack shows a fixed amount: 500, 1,000 or 2,500 coins. The minutes of play behind it follow the genre, and
  the player never sees them.

Use this for an existing web TypeScript game with `src/`. Native-only engines need their own adapter.
The packages are source modules, with no dependency install or network call. Store and ads are test-only;
there is no live switch. Native Capacitor shells and `MODE=store` builds refuse fake purchases and rewards.

## Adopt the packages

1. Read the game's purchase, reward, boot and save code. Record its existing app/package IDs, telemetry
   gameId and tenant, save keys, product IDs and entitlement names. Keep them unchanged. Choose a unique
   storageNamespace for this game; never borrow another game's identifiers.
2. Remove existing live purchase/ad initialization and duplicate provider hooks in the game. This installer
   replaces seams, not boot code. Migrate purchase grants into the callback passed to `buy`; never also grant
   after a `bought` return. Keep durable grant deduplication in the game's save layer. Grant ad rewards only
   when `await showRewarded(placement)` is true. Set the current level with `setLevel`.
3. For analytics, follow `skills/analytics/SKILL.md` first: record the audience and current privacy page.
   General-audience games need their existing JSON `window.__ONGAME_TELEMETRY__` assignment in `index.html`.
   Preserve the whole snippet, tenant/key and gameId. Children's games must have no telemetry injection.
   Keep the saved opt-out applied before the first boot await. Never change audience to bypass a check.
4. Copy `config.example.json` outside the managed source, set `genre`, substitute the game's identities and catalog, and
   choose ad gates appropriate to its gameplay. For every existing seam being replaced, add its exact current
   SHA-256 to `replace`, for example `"src/purchases.ts": "<64 hex digits>"`. Read and migrate custom behavior
   before acknowledging that hash. The installer refuses unacknowledged files and later managed edits.
5. Run one command:

   `node <pluginRoot>/skills/game-services/install.mjs <gameDir> <config.json> all`

   Use `store`, `ads`, `analytics`, `wallet`, `liveops`, `remote-config`, `player-profile`, `attribution`, or a comma-separated subset for individual adoption. Later invocations
   retain previously installed packages. `all` adds `wallet`, `liveops` and `player-profile` only when the config has their section (`playerProfile` for `player-profile`); `player-profile` can also be installed directly with defaults. `attribution` is explicit opt-in and is never added by `all`. `liveops` needs `wallet`. The config must still contain all required fields. Repeating the
   same install changes nothing. Updating the config regenerates managed modules; keep game logic outside them.
6. Build and type-check the actual game. Play purchase confirm/cancel, failed save, repeated taps, reward
   cancellation, cooldown, and level transitions. Run the game's play gate. Verify analytics with an authorized
   read-back of a new event under the unchanged game identity. A successful HTTP send is not read-back proof.
   Report unavailable proof explicitly. Do not publish or enable real monetization as part of this command.

## Runtime contracts

- `src/purchases.ts`: `products`, `purchasesReady`, `buy`, `owns`, `restorePurchases`, `onPurchaseCompleted`.
  Products say TEST/no charge. Confirmation is explicit; cancel grants nothing. Consumables require a grant
  callback. The callback is awaited while checkout stays busy. A rejected callback returns `failed`.
  Test transaction keys include gameId and storageNamespace. Entitlements last for this runtime instance only;
  restore returns readiness/success without recreating entitlements; query them with `owns`. It never replays consumables. `onPurchaseCompleted` is a compatibility
  no-op: migrate callers to the `buy` grant callback. Real store restoration is not implemented.
- `src/ads.ts`: `setLevel`, `rewardedReady`, `showRewarded`, `watchRewardedReady`, `showInterstitial`,
  `privacyOptionsRequired`, `showPrivacyOptions`, `monetization`, `evaluateInterstitial`, `evaluateRewarded`,
  `evaluateIapOffers`.
  To wire the ad and offer rules into a game, follow `references/ad-rules.md` step by step: config, calls,
  No Ads, player ids, events and the rules view.
  Rewarded ads require confirmation in fake mode, respect level/cooldown and refuse concurrent requests.
  When no native/web real adapter is attached (`globalThis.ongameAds`), interstitials evaluate the adaptive
  policy in fake mode without showing a modal prompt. When a real `globalThis.ongameAds` bridge is attached
  (Capacitor native mediation, Web ads, or Unity bridge), `showInterstitial` and `showRewarded` execute the
  active adaptive monetization policy: separate IAP propensity, ad revenue, and churn/exit models; contextual
  bandit exploration + holdout with logged propensities; hard guardrails (`no_ads`, the game's starter
  rules, natural transitions, session warmup, cooldown, optional daily cap); real vs fake revenue separation;
  heartbeat + next-launch exit inference with ad-overlay disambiguation (`onAppBackground`, `onAppResume`,
  `recordHeartbeat`, `recordAction`, `recordSessionStart`, `recordSessionEnd`); D1/D3/D7/D30 return
  attribution; and non-blocking background policy sync (`requestPolicySync`, `applyRemotePolicy`,
  `rollbackPolicy`). The policy format, the request a game sends and the events it reports are defined in
  `skills/game-services/monetization/policy-schema.ts`.
  The ads package follows analytics in every country. An explicit `consent` reader overrides the default.
  On the web, when `ongameTelemetry.consent()` returns `unknown`, a web config with mode `on` or no
  mode allows events and policy requests. A missing config or telemetry handle, an app awaiting consent,
  or mode `ask` awaiting an answer holds both. Refusal or analytics `off` blocks both.
  Pending events wait in memory. Call `monetization.flushFeedback()` after each answer to send them
  once on approval or drop them on refusal. The ads package never asks its own consent question.
  The holdout group plays the game's standard rules. `standard` mode requests no policy and refuses a remote one;
  its events still go out.
  A real adapter registers as `globalThis.ongameAdsAdapter` (or the `adAdapter` option) and wins over the legacy
  `globalThis.ongameAds` bridge. One show reports through the observer it gets: `opened()` (the ad reached the
  screen; without it the show pays nothing), `paid({ amount, currency })` (network income, whenever it arrives,
  also after close) and closes with `{ closed: 'completed' }` or `{ closed: 'failed' }`. A `failed` close pays no
  reward. Income goes out as `ad_revenue` events in the network's own currency; nothing is converted on the device.
  `src/ads.ts` includes built-in native adapters for AppLovin MAX (`createAppLovinMaxAdapter`), Google AdMob
  (`createAdMobAdapter`) and Unity Ads (`createUnityAdsAdapter`), plus `createAdNetworkAdapter` and
  `attachAdNetworkProvider` to turn a network on from build-time env keys without changing any game call or ad rule.
  None of the three ships a browser/web SDK: on web every provider is a clean no-op (`supportedOnWeb: false`).
  When no key is set, `createAdNetworkAdapter` and `attachAdNetworkProvider` return `null` and the game behaves
  identically to today. Never place keys in `config.json`, code, logs or comments. See `references/ad-rules.md`
  section 3a for the Capacitor plugin setup and env-key wiring.
  A bridge's `showRewarded` must return `true` or `{ shown: true, completed: true }` to pay the reward; it may add
  `revenue: { amount, currency }`, which goes out on its `ad_impression`, never converted.
  Dispose readiness subscriptions when their UI is removed.
  Config `ads`: `firstLevel`, `cooldownMs`, optional `placements` (a placement's own first level) and optional
  `dailyCap` (`count` a UTC day once the player reaches `fromLevel`). Optional `monetization`: `mode`, `starter`,
  `starterLimits`, `platform`, `policyEndpoint` (relative or `https:`), `appVersion`, `noAdsEntitlements` (your own
  entitlement ids that remove ads; `no_ads`, `no-ads`, `remove_ads` and `ad_free` always do). Never store secrets
  or API keys in game config.
  `mode` is `adaptive` (default) or `standard`. `standard` gives every player the game's starter rules and one
  fixed gap between interstitials, 180 s in the default policy. `adaptive` sets the gap per player.
  `starter` holds the game's own starter rules: 4 numbers, 0 turns a rule off. `adFreeLevels`: no ad of any kind,
  rewarded included. `noAdsOfferFreeLevels`: the shop shows no offer that contains No Ads.
  `interstitialFreeLevels` (default 25) and `interstitialFreeMinutes` (total play time, default 25): interstitials start once
  both have passed. A level rule holds while the player's level is at or below its number.
  In `adaptive` mode a player's starter numbers are the game's numbers times a factor from 0.25 to 4: higher for
  a player ads may drive away or a likely payer, lower for a player who tolerates ads. `starterLimits` (`min` and
  `max`, each with the same 4 numbers) bounds what one player gets.
  A No Ads owner never sees an interstitial. What they get from a rewarded placement is `monetization.noAdsRewarded`:
  `none` (default) — `rewardedReady` is false and `showRewarded` resolves false; `free` — the reward without an ad,
  at most `noAdsFreeDailyLimit` (default 5) per placement per UTC day, and `showRewarded` resolves true without
  showing anything; `watch` — rewarded videos stay, through the adapter or bridge. `monetization.importPlayer({
  paid, playTimeMs, sessionsCount })` passes what the game knows about a player who had it before this SDK: it marks
  an already-paid player as a payer and keeps the starter and first-session rules from treating them as a newcomer;
  it only raises numbers, so calling it again changes nothing. A store test purchase is recorded with
  `test: true`: it goes out marked, and never counts as real revenue or a payer.
  `monetization.setDeviceId(id)` adds a device
  id to the events beside the install id; the package reads no id from the device itself. Pass the placement to `rewardedReady(placement)` and `watchRewardedReady(onChange, placement)`; a
  placement not in `placements` uses `firstLevel`.

## Puzzle ad rules

Only a game with `"genre": "puzzle"` or a kind of puzzle uses these rules, unless the user sets others. For its rewarded ads, write
`"placements": { "double": 11 }, "dailyCap": { "count": 5, "fromLevel": 54 }` in the config's `ads` block.

| ad | rule |
|---|---|
| x2 coins on the win card (`double`) | Not on levels 1-10. Offered from level 11, while a rewarded ad is ready. |
| Rewarded for lives, boosters and the continue | From level 1. No cooldown between them. |
| Daily cap on rewarded ads | From level 54: at most 5 a day, counted per UTC day. Before level 54: no cap. |
| Interstitial | The puzzle rules below. Never with No Ads. |
| Banner | None. |

### Interstitials in a puzzle game

A puzzle game that sets nothing gets these rules. They are built into `src/ads.ts` (rules name `v2-baseline`), so no game copies the numbers.

| rule | base | adaptive mode, per player |
|---|---|---|
| Start | After level 25 and 25 minutes of play | Level 15-40, minute 15-40 |
| Wins between two | 7, from level 100 5, from level 200 3 | 5-12, 3-8, 2-5 |
| Time since the last ad, rewarded included | 180 s | 120-300 s |
| First session | None | Fixed |
| First 2 wins of a session | None | Fixed |
| Per UTC day | At most 8 | Fixed; a policy may ask for fewer |
| Where | Only after a win | Fixed |
| A player who paid real money | None | Fixed |

Set `monetization.starter` or `monetization.interstitial` only when a puzzle game needs other numbers.

### Rewarded and interstitial calls, in every genre

- The x2 button says **"CLAIM 2X"** beside the video icon (`skills/game-design/ui-ux-standards.md` section 10) and doubles only that level's coin reward. Hide it while no ad is ready.
- Hide each rewarded button while `rewardedReady(placement)` is false.
- The fake package does not open interstitial modals without a real `globalThis.ongameAds` adapter; when a real adapter is attached, `src/ads.ts` enforces the adaptive policy and hard guardrails automatically.
- `src/wallet.ts`: `grant`, `spend`, `balance`, `canAfford`, `hasClaimed`, `lives`, `useLife`, `onChange`.
  Config `wallet`: `currencies` and `items` (`id`, `start`), optional `lives` (`max`, `refillMs`); omit lives
  for a game without them. Every reward source calls `grant(grantId, bundle, source)` with a durable id that
  names the reward, such as `daily:2026-12-09` or the `buy` key. One save write holds the balances and the id,
  so a retry after a restart returns `duplicate`. `spend(spendId, cost, reason)` is all-or-nothing and returns
  `insufficient` rather than go below zero. A bundle may add `lives` and `unlimitedLivesMs`. `useLife()` starts
  a level: free in an unlimited window, false at zero lives. The save key is
  `ongame:<gameId>:<storageNamespace>:wallet`. Move existing balances into `start` or a one-time grant.
- `src/liveops.ts`: `daily`, `claimDaily`, `offers`, `buyOffer`, `grantOffer`, `events`, `addPoints`, `claimTier`, `onChange`.
  Config `liveops`: `daily` (`start`, `rewards`: one bundle per streak day), `offers` and `events`. An offer or
  event has `id`, `start` (ISO time with zone), `hours` and optional `everyDays` to repeat. An offer has a `reward`
  and either a wallet `cost` or a store `sku`: pay a sku offer with `buy(sku, () => grantOffer(id))`. An event
  has `tiers` (`points`, `reward`). Every bundle uses wallet ids; the installer refuses any other id.
  Each claim is one `grant` with an id per run, such as `daily:<n>` or `event:<id>#<n>:<tier>`, so it pays once.
  The package keeps the highest time it has seen, so a clock set back cannot reopen a period.
  A missed day restarts the daily streak. Never change a published `start` or `everyDays`: run ids would shift.
- `src/remote-config.ts`: `loadConfig`, `configValues`, `configSession`. Call `await loadConfig()` once at boot,
  then read prices, unlock levels and other tuning from `configValues()`. The defaults come from `remoteConfig.defaults`
  in the installer config; `ads` defaults to the `ads` block and feeds the ads package's spacing. Boot uses the server
  file if it arrives within `timeoutMs` (1500 by default) and passes checks, else the last valid cached revision, else
  the defaults. A file with an unknown key, a wrong type or a negative number is ignored whole. Values stay fixed for
  the session; a late download applies next session. `configSession()` gives `{ revision, cohort, source }`, and one
  `config_applied` event carries it when analytics is present.
  The onGame backend has no config service. The file is `ongame-config.json` next to the published `index.html`
  (`remoteConfig.url`), so it is served from the game's own folder in the onGame games bucket. The installer adds
  `public/ongame-config.json` with revision `initial` when it is missing, so a boot never logs a 404. The game owns it after that:
  `{ "revision": "r2", "values": { "prices": { "hammer": 80 } }, "cohorts": [{ "id": "cheap", "weight": 50, "values": {} }] }`.
  Values may be partial. Cohort weights add up to at most 100; a player outside every cohort is `base`.
  The player's 0-99 bucket is stored locally, so a cohort stays stable on one device.
- `src/telemetry.ts`: v2 analytics shim plus legacy level calls. It delegates to the existing SDK, creates
  no identifier and sends nothing without that SDK. See the analytics skill for consent and event contracts.
- `src/player-profile.ts`: `recordSessionStart`, `recordSessionEnd`, `recordMove`, `recordHint`,
  `recordLevelAttempt`, `getPlayerProfile`, `getDifficultyAdjustment`, `emitProfileSnapshot`, `resetProfile`,
  `onChange`. Tracks bounded local behavior signals (pace, mistakes, hints/boosters, retries, play cadence,
  consecutive streaks, item/word familiarity tiers `basic|common|uncommon|rare|advanced`, and extra/bonus
  discoveries), derives behavior tags and coarse privacy-safe behavioral segments (never PII, raw text,
  age, or gender), and exposes adaptive difficulty adjustments (`delta`, `multiplier`, `targetDifficulty`,
  `band`, `starterAssists`, `preferredFamiliarity`, `hintSupport`, `confidence`, `reasons`) with a tutorial
  safety floor and consecutive-fail mercy relief. Persists under
  `ongame:<gameId>:<storageNamespace>:player-profile` and emits compact `design:player_profile` and
  `design:player_knowledge` snapshots (<= 8 primitive keys) through the existing `ongameTelemetry` SDK when
  consent allows. Optional config `playerProfile`: `windowSize`, `moveWindowSize`, `minSamples`, `emitEvents`,
  `maxDelta`, `tutorialLevels`.
- `src/attribution.ts`: `createAttribution`, `initAttribution`, `getAttributionStatus`, `getInstallAttribution`,
  `getAttributionId`, `setAttributionConsent`, `syncAttributionConsent`, `forgetAttributionDevice`,
  `trackPurchase`, `trackAdRevenue`, `forwardFeedbackEvent`, `forwardFeedbackEvents`,
  `createAttributionFeedbackSink`.
  Install with `node <pluginRoot>/skills/game-services/install.mjs <gameDir> <config.json> attribution`.
  Supports two install attribution providers, **Adjust** and **AppsFlyer**, selected at runtime by which key is
  supplied to `initAttribution(...)`. Never place an Adjust App Token or AppsFlyer Dev Key in `config.json`,
  `src/ongame-services/config.ts`, source code, logs, or comments; pass the key at boot from build or native
  environment configuration. When no key is supplied, every call is a clean no-op and the game behaves as before.
  - **Adjust**: pass `{ adjust: { appToken, environment, purchaseEventToken, sdk? } }`. On Capacitor, installs
    against `com.adjust.sdk` v5 (`globalThis.Adjust` / `Capacitor.Plugins.Adjust`) and forwards both real
    purchases and real ad revenue. On web, uses `@adjustcom/adjust-web-sdk` when provided (`adjust.sdk` or
    `globalThis.AdjustWebSdk`) for attribution and purchases; Adjust's Web SDK has no `trackAdRevenue` API, so
    ad revenue is a clean no-op on web.
  - **AppsFlyer**: pass `{ appsflyer: { devKey, appId, isDebug?, sdk? } }`. On Capacitor, installs against
    `appsflyer-capacitor-plugin` v7 (`Capacitor.Plugins.AppsFlyer`) and forwards real purchases (`af_purchase`)
    and real ad revenue (`logAdRevenue`). AppsFlyer has no browser-game web attribution SDK, so web runs are a
    clean no-op.
  - **Forwarding existing SDK events**: pass `feedbackSink: createAttributionFeedbackSink(attribution, existingSink)`
    to `createAdaptiveMonetization(...)`, or call `await forwardFeedbackEvents(await monetization.flushFeedback())`.
    Only `revenueSource: 'real'` events (and purchases with `test !== true`) are forwarded, with deduplication by
    `transactionId`, `eventId`, and `exposureId`, and exact ad-revenue currency preserved. Follows analytics
    consent (`ongameTelemetry.consent()`): holds pre-consent events in memory only until granted, drops them on
    denial, and stops the provider SDK on opt-out.
  - **Unity**: Unity install attribution lives in `gamebyte-ai/ongame` under `packages/unity-telemetry`.

## Managed files and recovery

`.ongame/services.json` records installed packages, identities, file hashes and base64 originals. Keep it in
version control with the managed files. The installer never rewrites HTML, app configs, save data or dependencies.
Originals are retained for manual restoration; `--rollback` is for an interrupted install, not uninstall.

Writes are journaled in `.ongame/services.pending.json`. A synchronous failure rolls back automatically.
After a process crash, first verify no installer is running, then remove its stale `.ongame/services.lock`
directory and run `node <pluginRoot>/skills/game-services/install.mjs --rollback <gameDir>`.
Recovery refuses files edited since the interruption. Preserve those edits and reconcile them before retrying;
do not delete the journal to bypass the check. The lock prevents cooperating installer runs from overlapping.

## Optional Firebase Analytics and Remote Config

Enable either service independently. Leave it unregistered without its project configuration.
Keep credentials outside source and logs. Review the audience, disclosures and consent before enabling collection.
Skip Analytics for children. Disable automatic collection before startup and honor opt-out in Firebase too.

**Web and Capacitor WebView.** Install `firebase` in the game. Initialize the app once with the
Firebase console's web configuration from the deployment environment. Include the Analytics measurement ID.
Use each module's `isSupported()` first. Skip unsupported modules and catch setup failures.
With the initialized `app`, use the following bindings in the game's startup code.

```ts
import * as analytics from 'firebase/analytics';
import * as rc from 'firebase/remote-config';
import { setFirebaseAnalytics } from './telemetry';
import { setFirebaseRemoteConfig } from './remote-config';

// When analytics is not opted out (skip for children). On opt-out, unregister and disable collection.
const events = analytics.getAnalytics(app);
setFirebaseAnalytics((name, params) => analytics.logEvent(events, name, params));
// Before loadConfig(), independently of the event binding.
const settings = rc.getRemoteConfig(app);
setFirebaseRemoteConfig({
  fetchAndActivate: () => rc.fetchAndActivate(settings),
  getString: key => rc.getString(settings, key),
});
```

On opt-out call `setFirebaseAnalytics()` and `analytics.setAnalyticsCollectionEnabled(events, false)`.
Re-enable collection only when the player opts back in. Keep calling the shim once per event.
The mirror sends unless onGame consent is `denied`. It maps `design:bonus` to `design_bonus` and booleans to 0/1.
Automatic SDK events stay separate. Publish the existing revision/values/cohorts JSON as the
`ongame_config` string parameter. A valid Firebase revision takes priority. Missing or invalid
data falls back to the game file within the same boot deadline, then cache or defaults.

## Optional Firebase Crashlytics

Keep Sentry and the shared SDK's boot and consent paths intact. Reuse the game's Firebase project.
Without Firebase configuration, omit the native Crashlytics dependency and skip initialization.
Never copy keys into source, service config or logs. Follow the game's privacy and reporting choices.
Native SDKs can start before game code. Disable automatic collection by default in AndroidManifest.xml
(`firebase_crashlytics_collection_enabled`) and Info.plist (`FirebaseCrashlyticsCollectionEnabled`) for opt-in builds.
Apply changes through Firebase too. Native settings can persist across launches.

For TypeScript, explicitly select `crashlytics` in step 5. `all` leaves it out on first install.
Import `connectCrashlytics` from `./crashlytics`. Choose one setup at boot after checking configuration and permission.

- [Web preview](https://firebase.google.com/docs/crashlytics/web/get-started) uses the existing Firebase app and release version.
  Install `@firebase/crashlytics` in the host game.
  ```ts
  const report = await connectCrashlytics(allowed && !!app.options.apiKey?.trim(), async () => {
    const { getCrashlytics, recordError } = await import('@firebase/crashlytics');
    const client = getCrashlytics(app, { appVersion });
    return { recordError: (error: Error) => recordError(client, error) };
  });
  ```
- [Capacitor](https://capawesome.io/plugins/firebase/crashlytics/) requires the matching
  `@capacitor-firebase/crashlytics` plugin, Firebase native configuration, platform setup and `npx cap sync`.
  Derive `nativeConfigured` from the build that supplies the Firebase files and plugin.
  ```ts
  const report = await connectCrashlytics(allowed && nativeConfigured, async () => {
    const { FirebaseCrashlytics } = await import('@capacitor-firebase/crashlytics');
    await FirebaseCrashlytics.setEnabled({ enabled: true });
    return FirebaseCrashlytics;
  });
  ```

Call `void report(error)` alongside existing Sentry reporting for handled exceptions only.
Send sanitized errors. Stop calling it on opt-out and disable native collection with `setEnabled({ enabled: false })`.
A true result means the call succeeded locally. Check delivery separately in Firebase.
