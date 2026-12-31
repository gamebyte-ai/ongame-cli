# Must-haves: what an account's store builds always carry

Use this page only when `whoami` returned `storeMustHaves` (SKILL step 1). Add every item on that list, also when nobody
asked for it, and tell the user what you added. It is not a choice to offer. Every other account skips this page.

Keys come from the owner or the build environment. Never invent one, never use another game's, and never write one into
the repo, a log or a chat. When a key is missing, finish the rest and ask for that key by name. The gate keeps failing
until it is there: never edit the check or the list to get past it.

| item | what to put in the build |
|---|---|
| `crash_reports` | `@sentry/capacitor`, started before the game's own code, with the game's DSN. The store build uploads its source maps with Sentry's bundler plugin, which also writes the debug ids into the JS. The upload token stays in the build environment, never in a `VITE_` name. Ship no `.map` file. |
| `sdk` | The snippet from `telemetry_provision` in the source `index.html`, written by `telemetry_inject`. It loads `sdk.js` from the telemetry host, which serves the current version. A copy bundled next to the page as `ongame-telemetry.js` also passes. |
| `raw_data` | The game's own ingest key, `consentDefault` left at `on`, no `privacyMode`. Level, ad and purchase events go through `src/telemetry.ts` and `src/ads.ts` (`analytics`, `game-services`). Add no question of your own; the one Accept button and the Analytics switch stay as `analytics` says. |
| `attribution` | One campaign tracker, never two. A game that has Adjust or AppsFlyer keeps it; a game with neither gets Adjust. Use the `attribution` package of `game-services`. Adjust: npm `com.adjust.sdk`, `initAttribution({ adjust: { appToken, environment: 'production' } })`, the token as `VITE_ADJUST_APP_TOKEN` in `.env.store`. AppsFlyer: npm `appsflyer-capacitor-plugin`, the key as `VITE_APPSFLYER_DEV_KEY`. Send the answer (network, campaign, ad set, ad) to the raw data as an event, so it joins the player's id. |
| `ads` | AdMob through `attachAdNetworkProvider` (`game-services` references/ad-rules.md section 3a): the app id where the ads SDK reads it, the ad units in `.env.store`, at least one mediation adapter per platform, and `"ads": "admob"` in `build-info.json`. Android reads the app id from the `com.google.android.gms.ads.APPLICATION_ID` meta-data directly under `application` in `android/app/src/main/AndroidManifest.xml`. Write the id there, or write `@string/<name>` and keep that string in `android/app/src/main/res/values`. The gate reads the `main` and `release` source sets of `android/app` and no other. An entry or a string in `release` replaces the one in `main`. iOS reads it from the `GADApplicationIdentifier` key of `Info.plist`. Write the id there. An id in any other place is never read, and an Android app without the entry crashes with `Missing application ID`. The gate cannot read a `${placeholder}` or a `$(BUILD_SETTING)` in either place, so it fails on one. On Android an adapter is a `com.google.ads.mediation:<network>` line in a Gradle file. On iOS it is a `GoogleMobileAdsMediation<Network>` pod, or a `googleads-mobile-ios-mediation-<network>` Swift package added in Xcode. A commented-out line does not count. Neither does a Gradle line for the debug or test build, such as `debugImplementation`. |

Ads and campaign tracking change the forms: the privacy page, App Privacy, Data safety, the advertising ID answer and the iOS
tracking prompt must all say so (`store-submit` references/privacy-forms.md).

A children's game keeps the `analytics` rule: no telemetry and no id. The list and that rule disagree there, so stop
and ask the owner.

## The ad policy is not on the list

It differs per game, and the gate never fails on it. When the game has no ad numbers of its own yet, start with this in
the `game-services` config: the first ad between levels comes after level 10, and each player's own pace follows.

```json
"monetization": {
  "mode": "adaptive",
  "starter": { "interstitialFreeLevels": 10, "interstitialFreeMinutes": 0 },
  "starterLimits": { "min": { "interstitialFreeLevels": 10 }, "max": { "interstitialFreeLevels": 40 } }
}
```

Keep the numbers of a game that already has them, unless the owner asks for this. Adaptive mode can move
a player's first ad later than level 10, never earlier. A puzzle game also shows no such ad in a player's first session.

## What the gate cannot see

`store-check.mjs` proves that the parts are in the build. Prove these on the installed build and report each one as
seen or not seen:

1. A test crash shows in Sentry with readable file names and lines.
2. A level, an ad and a test purchase arrive in the raw data under one player id, and the id is the same after a restart.
3. A test install from a campaign link shows its campaign on that player.
4. A real ad fills, and its `ad_revenue` event names the network that paid.
5. `app-ads.txt` on the developer website named in the store listing holds the lines AdMob and each mediated network give.
