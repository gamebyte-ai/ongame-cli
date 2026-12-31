# Ad and offer rules: integration guide

For an agent that wires the ad and offer rules of `game-services` into a TypeScript web game.
Do the steps in order. The package shows no real ad and takes no real payment. This guide adds neither.

## 1. Set the rules in the game's services config

**First set `genre`, from the game's design and never from its title.** The numbers belong to the genre:

| `genre` | What the game gets |
|---|---|
| `puzzle`, or its kind: `sort-puzzle`, `match-puzzle`, `block-puzzle`, `word-puzzle`, `path-puzzle`, `physics-puzzle`, `ball-smash` | The puzzle numbers below, without any other setting, except the rewarded limits: copy the `ads` block |
| `shooter`, `tower`, `cooking`, `idle`, `destruction`, `conquest` | The genre's own first forced ad and gap (section 1a). No No Ads offer until the owner sets its level |
| Any other, `merge` and `turn-battle` included | No interstitial and no No Ads offer, until the owner's numbers are in the config |

Pick the kind closest to what the player does. When two fit, take the narrower one: an idle game whose core is shooting
waves is a `shooter`, not `idle`, because the closest shooters start their ads later and rest longer.
A game that knocks down buildings is `destruction`. A game that smashes stacks on a ladder of puzzle levels is `ball-smash`.

For a genre without numbers to start with, never copy another genre's numbers. Do this:

1. Study similar games of the genre: minutes of one run, first forced ad, gap, wins or runs between two ads, daily
   limit, rewarded ads and packs with the point each opens, and the minutes of play behind each coin pack.
2. Propose the numbers to the owner, each with its source. Until the owner agrees, ship without them.
3. Write the agreed numbers in the config. Forced ads open only when all six are there:
   `starter.interstitialFreeLevels`, `starter.interstitialFreeMinutes`, `interstitial.sessionFreeWins`,
   `interstitial.winsBetween`, `interstitial.maxPerDay` and `interstitial.gapMs`.
   Set `starter.noAdsOfferFreeLevels` to open the No Ads offer.

A game installed before `genre` existed keeps its puzzle numbers until you install again. If it is not a puzzle game,
the installer stops and asks for its numbers and its No Ads offer level, so an upgrade never changes them unseen.
It asks the same when a game installed as `puzzle` or its kind moves to another genre.
It stops too when a game shows no forced ads or no No Ads offer and its genre, the same or a new one, has numbers now.
It says what to write to keep them off. A game already live keeps what it has.

### 1a. Numbers per genre

What a game of the genre starts with, updated 2026-12-30. No first ad is earlier, and no gap shorter, than the usual
value measured in the genre:

| `genre` | First forced ad | Gap | `adaptive` gap, per player |
|---|---|---|---|
| `shooter` | Level 6 and 40 min of play | 240 s | 120-250 s |
| `tower` | 40 min of play | 115 s | 115-150 s |
| `cooking` | Level 8 | 60 s | 60-180 s |
| `idle` | 10 min of play | 90 s | 60-180 s |
| `destruction` | Level 6 and 3 min of play | 120 s | 70-180 s |
| `conquest` | Level 5 | 60 s | 60-180 s |

In all six: none in the first session, after a loss or for a payer. These three are our choice, not a measured habit.
The gap counts from a rewarded ad too. Wins between two ads and a daily limit are not known, so they have no rule.

What similar published games do, updated 2026-12-30. Each cell is the range, then the usual value where one was measured,
then the number of games. "?" = not known: fewer than 3 games gave a number.

| `genre` | The player's main action | First ad, level | First ad, min | Gap, s | After a rewarded ad, s | Ad after a loss | Win-coin rewarded ad, from level | No Ads, $ | Cheapest pack, $ |
|---|---|---|---|---|---|---|---|---|---|
| `sort-puzzle` | sort water, screws, goods or passengers | 2-61, 6.5 (20) | ? | 60-240, 90 (21) | 20-100 (6) | 7 of 9 | 6-21 (5) | 1.99-9.99, 6.99 (15) | 0.99-4.99, 1.99 (13) |
| `match-puzzle` | match three or more pieces or tiles | 5-20, 10.5 (8) | ? | 30-180, 105 (8) | ? | 4 of 4 | 3-11 (4) | 4.99-9.99, 6.99 (3) | 0.99-1.99, 1.99 (5) |
| `block-puzzle` | place, slide or clear blocks | 5-20, 12 (9) | 0.5-1440 (5) | 30-180, 120 (11) | ? | 10 of 10 | 6-50 (4) | 5.99-14.99, 7.99 (5) | 1.99-9.99, 1.99 (7) |
| `word-puzzle` | find, build or sort words | 5-20, 15 (8) | ? | 0-300, 60 (11) | ? | 5 of 7 | 4-15 (4) | 4.99-9.99, 9.99 (9) | 0.99-2.99, 1.99 (9) |
| `path-puzzle` | draw a path, fill a board or clear a way out | 4-15, 10 (7) | ? | 30-300, 95 (7) | ? | 5 of 6 | ? | ? | 0.99-1.99, 0.99 (3) |
| `physics-puzzle` | aim at bubbles or pieces, or cut and drop them | 6-20, 11.5 (4) | ? | 60-180, 120 (7) | ? | 6 of 7 | ? | 4.99-11.99, 9.99 (5) | 1.99 (5) |
| `ball-smash` | throw balls to smash a stack, on a ladder of puzzle levels | 6-20, 20 (5) | ? | 120-240, 120 (5) | ? | 4 of 5 | ? | 7.99-9.99, 9.99 (5) | 1.99 (5) |
| `destruction` | aim and knock down buildings, castles or towers | 4-9 (5) | 1-3 (4) | 30-180, 70 (4) | ? | 7 of 7 | ? | 0.99-9.99 (4) | 0.99-1.99 (4) |
| `shooter` | shoot waves of enemies, idle and cover shooters included | 4-11, 6 (5) | 1-4320 (5) | 30-250, 120 (5) | 60-500 (4) | ? | ? | 0.99-9.99 (9) | 0.99-9.99, 3.99 (5) |
| `cooking` | cook and serve orders against the clock | 2-8, 7 (3) | ? | 20-180, 60 (5) | ? | 4 of 4 | 5 (3) | 2.99-7.99, 5.99 (4) | 0.99-1.99, 1.99 (4) |
| `idle` | earn over time and buy upgrades, without shooting at its core | 1-6, 4 (4) | 1-10, 2 (5) | 0-180, 60 (7) | ? | ? | ? | 2.99-21.99, 7.99 (10) | 0.99-3.99, 0.99 (11) |
| `conquest` | send troops from tower to tower to take the map | 1-7, 3 (7) | 0-4, 0 (5) | 30-180, 30 (9) | ? | ? | ? | 1.99-9.99, 2.99 (7) | 0.99 (7) |
| `tower` | defend a base or a lane with towers or units | ? | 12-2880 (4) | 60-250, 115 (4) | 5-500 (3) | ? | ? | 2.99-9.99, 9.99 (4) | 0.99-3.99, 1.99 (5) |
| `merge` | merge equal pieces into better ones | ? | ? | 60-120, 90 (4) | ? | ? | ? | ? | ? |
| `turn-battle` | take turns to shoot at an opponent | ? | ? | 35-75 (3) | ? | ? | ? | ? | ? |

- For a "?", propose a number to the game's owner and say it is a proposal. Never take it from another genre.
- For a kind of puzzle these ranges are a suggestion for a new game. The game starts with the puzzle numbers until its owner
  agrees to others.
- An ad after a loss is common in many genres. Ours stay off after a loss (`afterWinOnly`) unless the owner asks for them.
- Few games is weak proof: tell the owner how many games stand behind a number.
- In `conquest` players complain in reviews about the usual 30 s gap. Do not use it as a goal.
- In 4 of 4 shooters that sell a money boost for a rewarded ad, the boost lasts 5 minutes.
- Restaurant management, ring-rotating puzzles and strategy battles were studied too. Too few games gave a number for a row.
- The installer prints its genre's ranges. They live in `monetization/genre-research.mjs`.

### 1b. The puzzle numbers

```json
"genre": "puzzle",
"ads": { "firstLevel": 1, "cooldownMs": 0, "placements": { "double": 11 }, "dailyCap": { "count": 5, "fromLevel": 54 } },
"monetization": {
  "mode": "adaptive",
  "starter": {
    "adFreeLevels": 0,
    "noAdsOfferFreeLevels": 10,
    "interstitialFreeLevels": 25,
    "interstitialFreeMinutes": 25
  }
}
```

| Starter rule | What the player gets | Left out, puzzle |
|---|---|---|
| `adFreeLevels` | No ad of any kind up to this level, rewarded ads included | 0 |
| `noAdsOfferFreeLevels` | The shop shows no offer that contains No Ads up to this level | 10 |
| `interstitialFreeLevels` | No interstitial up to this level | 25 |
| `interstitialFreeMinutes` | No interstitial before this many minutes of total play time | 25 |

- Each number is a whole number from 0 to 100000. 0 turns the rule off.
- A level rule holds while the player's level is at or below its number.
- Interstitials start once the level rule and the play-time rule have both passed.
- Play time is the time between calls to the package. A gap over 10 minutes does not count.
  Time between `onAppBackground` and `onAppResume` does not count either, during an ad too, even when a timer still sends heartbeats.

| `mode` | Who decides |
|---|---|
| `standard` | The 4 numbers above and one fixed gap between interstitials, the same for every player. The game asks no server for rules. Its events still go out. |
| `adaptive` (default) | Each player gets the 4 numbers times a factor from 0.25 to 4, and a gap of their own. |

In `adaptive` mode, `starterLimits.min` and `starterLimits.max` take the same 4 fields.
They bound what one player can get. Left out, a puzzle game's two interstitial numbers stay between 15 and 40, and another genre's stay at its starting numbers. A rule set to 0 stays off for every player.
One group of players always keeps the game's own numbers, as a comparison.

A player who behaves like No Ads buyers gets the No Ads offer earlier.
The server sends that player a `guardrails.noAdsFirstLevel` below your first level, and the shop shows the offer from that level.
`starterLimits.min.noAdsOfferFreeLevels` still holds. Rules that only observe change nothing.

`monetization.interstitial` holds the game's own interstitial rules. They hold in both modes and no policy can lift them.

| Rule | What the player gets | Left out, puzzle |
|---|---|---|
| `firstSessionFree` | No interstitial in the first session. A return after 30 minutes away is a new session | `true` |
| `sessionFreeWins` | None after the first wins of a session | 2 |
| `winsBetween` | Wins between two interstitials, as steps `{ fromLevel, wins }` | 7, from level 100 5, from level 200 3 |
| `maxPerDay` | At most this many per UTC day. `null` = no limit | 8 |
| `afterWinOnly` | Only after a level the player won | `true` |
| `payersFree` | None for a player who paid real money | `true` |
| `gapMs` | Milliseconds since the last ad, rewarded included, as `{ min, base, max }`. `adaptive` mode moves one player between `min` and `max` | 120000, 180000, 300000 |

In `adaptive` mode the wins move with the player's own gap: a gap 1.5 times the base asks 1.5 times the wins.
The rules count wins from `recordLevelAttempt`, so call it before `showInterstitial`. Without it no interstitial shows.

The installer accepts only `mode`, `starter`, `starterLimits`, `interstitial`, `platform`, `policyEndpoint`, `appVersion` and
`noAdsEntitlements` under `monetization`. Never put a key, a token or a password in the config: it ships inside the game.

The `ads` block (`firstLevel`, `cooldownMs`, `placements`, `dailyCap`) keeps its own rules; `SKILL.md` describes them.
A rewarded ad shows only when that block and the starter rules both allow it.

## 2. Install

`node <pluginRoot>/skills/game-services/install.mjs <gameDir> <config.json> ads,store`

Import from `src/ads.ts`. Never edit the installed files; change the config and install again.

## 3. Wire the calls

The package listens to nothing by itself. The game makes every call below.

```ts
import { setLevel, showInterstitial, showRewarded, rewardedReady, evaluateIapOffers, monetization } from './ads';
```

| When | Call |
|---|---|
| The game starts | `monetization.recordSessionStart()` |
| A level starts | `setLevel(level)`, then `monetization.recordAction('level_start')` |
| The player makes a move | `monetization.recordAction()` |
| The player plays | `monetization.recordHeartbeat()` every 15 s |
| A level ends | `monetization.recordLevelAttempt({ level, result })`, with `result` `complete`, `fail` or `quit` |
| A natural break | `await showInterstitial(placement)` |
| A rewarded button is drawn | `rewardedReady(placement)` |
| The player taps a rewarded button | `if (await showRewarded(placement)) grantReward()` |
| The shop opens | `monetization.recordShopEvent('view')`, then `evaluateIapOffers(offers)` |
| The player taps or leaves an offer | `monetization.recordShopEvent('click')` or `('cancel')` |
| A purchase is granted | `monetization.recordPurchase({ transactionId, sku, productKind, entitlement, revenueUsd, revenueSource })`, with `test: true` for a store test purchase |
| The app goes to the background, then returns | `monetization.onAppBackground()`, `monetization.onAppResume()` |
| The player answers consent, or switches analytics on or off | `setConsent(on)`, then `monetization.flushFeedback()` (section 6) |
| The page closes (`pagehide`) | `monetization.recordSessionEnd()` |
| The player had the game before this SDK | `monetization.importPlayer({ paid, playTimeMs, sessionsCount })` once, at start |
| A real ad SDK is attached | set `globalThis.ongameAdsAdapter` before the first call (see below) |

- An interstitial `placement` must be one of `level_end`, `level_complete`, `level_fail`, `retry`, `quit`, `stage_clear`.
  Call `showInterstitial` at every such break. The rules decide whether an ad shows.
  Without a real ad adapter no interstitial opens. The decision is still made and reported.
- `evaluateIapOffers` takes `{ id, sku, priceUsd, category, includesNoAds }` per offer.
  It returns `{ offerId, score, priority, reason }` per offer, best first.
  Draw only the returned offers, in the returned order. It leaves out No Ads offers while they are hidden.
  Set `category: 'no_ads'` on a No Ads product and `includesNoAds: true` on a bundle that contains it.
- `productKind` is `consumable` or `entitlement`. `revenueSource` is `fake` for a test purchase and `real` for a paid one.
  Only `real` revenue reaches the learning. A `transactionId` counts once. A purchase recorded with `test: true` is
  never real revenue: it makes no payer.
- A real adapter is `globalThis.ongameAdsAdapter` with `rewardedReady(placement)`, `interstitialReady(placement)`,
  `showRewarded(placement, observer)`, `showInterstitial(placement, observer)` and the privacy pair. It wins over the
  legacy `globalThis.ongameAds` bridge. One show reports through the observer: `opened()` when the ad reaches the
  screen, `paid({ amount, currency, network })` when the network pays — also after the show closed — and closes with
  `{ closed: 'completed' }` or `{ closed: 'failed' }`. Without `opened()` the show pays nothing. Income goes out as
  `ad_revenue` events in the network's own currency; nothing is converted on the device.
- `rewardedReady` asks the rules and the ad adapter. For the rules alone, call
  `monetization.rewardedUnlocked(placement, watchedToday)`. It records nothing, so a game may poll it.
- `recordAction` and `recordHeartbeat` tell the rules that the player kept playing after an ad.
  By default, 45 s without either after an ad reads as "left after the ad" at the next start.
- `src/player-profile.ts` has calls with the same names. They are separate. A game that uses both makes both calls.

## 3a. Turn on AppLovin MAX, Google AdMob or Unity Ads by adding a key

`src/ads.ts` ships three native adapters behind `RealAdsAdapter`. All ad rules (`starter`, `interstitial`, `dailyCap`,
`cooldownMs`, `no_ads`, consent and `ad_revenue`) stay unchanged.

| Network | Capacitor / Cordova plugin | Required keys (from build env) | Web support |
|---|---|---|---|
| AppLovin MAX | `AppLovin-MAX-Cordova` (`globalThis.AppLovinMAX`) or Capacitor bridge | `sdkKey` + at least one ad unit id | None (clean no-op) |
| Google AdMob | `@capacitor-community/admob` (`Capacitor.Plugins.AdMob`) + native App ID in `Info.plist` / `AndroidManifest.xml` | At least one ad unit id | None (clean no-op) |
| Unity Ads | `@openanime/capacitor-plugin-unityads` or Capacitor Unity Ads bridge (`Capacitor.Plugins.UnityAds`) | `gameId` + at least one ad unit id | None (clean no-op) |

Call `attachAdNetworkProvider` once at boot, reading keys from build-time environment variables (never from `config.json`,
source literals, logs or comments):

```ts
import { attachAdNetworkProvider } from './ads';

attachAdNetworkProvider({
  applovinMax: {
    sdkKey: import.meta.env.VITE_APPLOVIN_MAX_SDK_KEY,
    rewardedAdUnitId: {
      ios: import.meta.env.VITE_APPLOVIN_MAX_IOS_REWARDED_ID,
      android: import.meta.env.VITE_APPLOVIN_MAX_ANDROID_REWARDED_ID,
    },
    interstitialAdUnitId: {
      ios: import.meta.env.VITE_APPLOVIN_MAX_IOS_INTERSTITIAL_ID,
      android: import.meta.env.VITE_APPLOVIN_MAX_ANDROID_INTERSTITIAL_ID,
    },
  },
  admob: {
    rewardedAdUnitId: {
      ios: import.meta.env.VITE_ADMOB_IOS_REWARDED_ID,
      android: import.meta.env.VITE_ADMOB_ANDROID_REWARDED_ID,
    },
    interstitialAdUnitId: {
      ios: import.meta.env.VITE_ADMOB_IOS_INTERSTITIAL_ID,
      android: import.meta.env.VITE_ADMOB_ANDROID_INTERSTITIAL_ID,
    },
  },
  unityAds: {
    gameId: {
      ios: import.meta.env.VITE_UNITY_ADS_IOS_GAME_ID,
      android: import.meta.env.VITE_UNITY_ADS_ANDROID_GAME_ID,
    },
    rewardedAdUnitId: {
      ios: import.meta.env.VITE_UNITY_ADS_IOS_REWARDED_ID,
      android: import.meta.env.VITE_UNITY_ADS_ANDROID_REWARDED_ID,
    },
    interstitialAdUnitId: {
      ios: import.meta.env.VITE_UNITY_ADS_IOS_INTERSTITIAL_ID,
      android: import.meta.env.VITE_UNITY_ADS_ANDROID_INTERSTITIAL_ID,
    },
  },
});
```

- When no key is set, `attachAdNetworkProvider` returns `null` and leaves the game behaving identically to today.
- When multiple networks have keys, `priority` picks the first configured one (default: `['applovin_max', 'admob', 'unity_ads']`).
- On the web, all three providers are clean no-ops (`supportedOnWeb: false`) and never overwrite web preview behavior.
- You can also construct one provider directly with `createAppLovinMaxAdapter`, `createAdMobAdapter`, `createUnityAdsAdapter` or `createAdNetworkAdapter`.
- Use `rewardedUnitIds` / `interstitialUnitIds` to map individual placements (for example `double` or `revive`) to separate unit IDs.

## 4. No Ads

A player who owns `no_ads`, `no-ads`, `remove_ads`, `ad_free` or an id in `monetization.noAdsEntitlements` never sees an interstitial.
What they get from a rewarded placement is `monetization.noAdsRewarded`:

- `none` (default): no rewarded ad. `rewardedReady` is false and `showRewarded` resolves false, so hide the rewarded buttons.
- `free`: the reward without an ad. `rewardedReady` is true and `showRewarded` resolves true without showing anything,
  at most `monetization.noAdsFreeDailyLimit` (default 5) times per placement per UTC day. Keep the button drawn.
- `watch`: rewarded videos stay, through the adapter or bridge, with the game's own rules.

The player's events still go out, marked `noAds: true`.

- With the installed store, the ads package asks the store what the player owns. Nothing to wire.
- With another store, call `monetization.setNoAds(true)` at each start while the player owns No Ads. The package does not save it.

## 5. Player ids

Each install gets a random `installId`. The package reads no id from the device.
To add an id your game already holds, call `monetization.setDeviceId(id)`. It is saved and sent with every later event.
The id takes 6 to 128 letters, digits, `.`, `_`, `:` or `-`. The call returns `false` for any other value.
Null, an empty id or an all-zero id means the device has none. The call then drops the saved id and returns `false`, and later events carry no `deviceId`.

## 6. Send events and get rules

- `const events = await monetization.flushFeedback()` returns the waiting events and empties the queue.
  Send them to your server after each level and when the app goes to the background.
  With web analytics `on` (the default if the mode is omitted), an `unknown` answer allows feedback and
  policy requests. Both require a telemetry handle and config for this default to apply. In `ask` mode
  or while waiting for an app answer, events stay in memory and no policy request goes out.
  Approval sends pending events once. Refusal or analytics `off` drops them and stops both paths.
  Call `flushFeedback()` right after every consent answer, yes or no, and send what it returns.
  The ads package asks no consent question of its own.
  The queue lives in memory and keeps the newest 500 events. Events not flushed before the page closes are lost.
  Keep a batch your server did not accept and send it again. Each event carries an `eventId`, so your server can count it once.
- For `adaptive` mode set `monetization.policyEndpoint` to a relative or `https:` address.
  The package asks it for rules at the first start, at each session start, at level milestones, after a `real` purchase
  and after a player left on an ad. The rules cap how often it asks. The game never waits for the answer.
  Until an answer arrives, and without an endpoint, the built-in starting rules decide.
- The installed module sends no `Authorization` header.

## 7. Show the active rules

`monetization.getRulesView()` returns what holds for this player now. It sends no event and shows no ad.
Use it for a developer panel.

| Field | Meaning |
|---|---|
| `mode`, `policyId`, `policyRevision`, `policySource` | The mode and the rules in use |
| `genre`, `forcedAds` | The game's genre. `forcedAds` is `false` when the genre has no numbers to start with and the owner did not set all six |
| `applied` | `false` while the rules only observe. Their decisions are logged and the game's own rules apply. The view then shows the game's own gap, daily cap and rewarded level |
| `treatment`, `armId` | `holdout` keeps the game's own rules, `explore` tries a variant, `exploit` gets the learned rules |
| `level`, `playTimeMin`, `noAds` | What the rules read from the player |
| `starter.game`, `starter.player`, `starter.factor`, `starter.limits` | The game's 4 numbers, this player's 4 numbers, the factor between them and the bounds. An earlier No Ads offer lowers the player's `noAdsOfferFreeLevels` below what the factor gives |
| `interstitial` | `cooldownMs`, `allowedByModel`, `shownToday`, `shownTotal`, `dailyCap`, and `blockedBy` while No Ads or a starter rule keeps interstitials off: `no_ads`, `starter_ad_free` or `starter_interstitial`. `rules` holds the game's interstitial rules, `winsNeeded` and `winsSinceLast` the player's count |
| `rewarded.blockedBy` | Set while No Ads or the `adFreeLevels` rule keeps rewarded ads off: `no_ads` or `starter_ad_free` |
| `rewarded.blockedByStarter`, `shop.noAdsOffersHidden` | Whether a starter rule holds right now |
| `estimates` | The numbers the rules computed for this player |
| `log` | The last 30 changes of this player's rules, oldest first |

## 8. Check your work

- Type-check and build the game.
- Start a new save. `getRulesView().interstitial.blockedBy` is `starter_ad_free` or `starter_interstitial` while a starter rule holds.
- Pass the starter level and play time. `blockedBy` is gone.
- Buy No Ads in the test store. `getRulesView().noAds` is `true`, and `interstitial.blockedBy` and `rewarded.blockedBy` are `no_ads`.
- `flushFeedback()` returns events that carry `installId`, and `deviceId` once you set it.
