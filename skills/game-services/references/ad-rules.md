# Ad and offer rules: integration guide

For an agent that wires the ad and offer rules of `game-services` into a TypeScript web game.
Do the steps in order. The package shows no real ad and takes no real payment. This guide adds neither.

## 1. Set the rules in the game's services config

An example. Choose the game's own numbers.

```json
"monetization": {
  "mode": "adaptive",
  "starter": {
    "adFreeLevels": 10,
    "noAdsOfferFreeLevels": 10,
    "interstitialFreeLevels": 25,
    "interstitialFreeMinutes": 25
  }
}
```

| Starter rule | What the player gets | Left out |
|---|---|---|
| `adFreeLevels` | No ad of any kind up to this level, rewarded ads included | 0 |
| `noAdsOfferFreeLevels` | The shop shows no offer that contains No Ads up to this level | 0 |
| `interstitialFreeLevels` | No interstitial up to this level | 4 |
| `interstitialFreeMinutes` | No interstitial before this many minutes of total play time | 0 |

- Each number is a whole number from 0 to 100000. 0 turns the rule off.
- A level rule holds while the player's level is at or below its number.
- Interstitials start once the level rule and the play-time rule have both passed.
- Play time is the time between calls to the package. A gap over 10 minutes does not count.

| `mode` | Who decides |
|---|---|
| `standard` | The 4 numbers above and one fixed gap between interstitials, the same for every player. The game asks no server for rules. Its events still go out. |
| `adaptive` (default) | Each player gets the 4 numbers times a factor from 0.25 to 4, and a gap of their own. |

In `adaptive` mode, `starterLimits.min` and `starterLimits.max` take the same 4 fields.
They bound what one player can get. A rule set to 0 stays off for every player.
One group of players always keeps the game's own numbers, as a comparison.

The installer accepts only `mode`, `starter`, `starterLimits`, `platform`, `policyEndpoint`, `appVersion` and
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
| A purchase is granted | `monetization.recordPurchase({ transactionId, sku, productKind, entitlement, revenueUsd, revenueSource })` |
| The app goes to the background, then returns | `monetization.onAppBackground()`, `monetization.onAppResume()` |
| The page closes (`pagehide`) | `monetization.recordSessionEnd()` |

- An interstitial `placement` must be one of `level_end`, `level_complete`, `level_fail`, `retry`, `quit`, `stage_clear`.
  Call `showInterstitial` at every such break. The rules decide whether an ad shows.
  Without a real ad adapter no interstitial opens. The decision is still made and reported.
- `evaluateIapOffers` takes `{ id, sku, priceUsd, category, includesNoAds }` per offer.
  It returns `{ offerId, score, priority, reason }` per offer, best first.
  Draw only the returned offers, in the returned order. It leaves out No Ads offers while they are hidden.
  Set `category: 'no_ads'` on a No Ads product and `includesNoAds: true` on a bundle that contains it.
- `productKind` is `consumable` or `entitlement`. `revenueSource` is `fake` for a test purchase and `real` for a paid one.
  Only `real` revenue reaches the learning. A `transactionId` counts once.
- `recordAction` and `recordHeartbeat` tell the rules that the player kept playing after an ad.
  By default, 45 s without either after an ad reads as "left after the ad" at the next start.
- `src/player-profile.ts` has calls with the same names. They are separate. A game that uses both makes both calls.

## 4. No Ads

A player who owns `no_ads`, `no-ads`, `remove_ads`, `ad_free` or an id in `monetization.noAdsEntitlements` sees no interstitial.
Rewarded ads stay available. The player's events still go out, marked `noAds: true`.

- With the installed store, the ads package asks the store what the player owns. Nothing to wire.
- With another store, call `monetization.setNoAds(true)` at each start while the player owns No Ads. The package does not save it.

## 5. Player ids

Each install gets a random `installId`. The package reads no id from the device.
To add an id your game already holds, call `monetization.setDeviceId(id)`. It is saved and sent with every later event.
The id takes 6 to 128 letters, digits, `.`, `_`, `:` or `-`. The call returns `false` for any other value.

## 6. Send events and get rules

- `const events = await monetization.flushFeedback()` returns the waiting events and empties the queue.
  Send them to your server after each level and when the app goes to the background.
  The queue lives in memory and keeps the newest 500 events. Events not flushed before the page closes are lost.
  Keep a batch your server did not accept and send it again. The learning counts an `eventId` once.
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
| `applied` | `false` while the rules only observe. Their decisions are logged and the game's own rules apply. The view then shows the game's own gap, daily cap and rewarded level |
| `treatment`, `armId` | `holdout` keeps the game's own rules, `explore` tries a variant, `exploit` gets the learned rules |
| `level`, `playTimeMin`, `noAds` | What the rules read from the player |
| `starter.game`, `starter.player`, `starter.factor`, `starter.limits` | The game's 4 numbers, this player's 4 numbers, the factor between them and the bounds |
| `interstitial` | `cooldownMs`, `allowedByModel`, `shownToday`, `shownTotal`, `dailyCap`, and `blockedBy` while No Ads or a starter rule keeps interstitials off: `no_ads`, `starter_ad_free` or `starter_interstitial` |
| `rewarded.blockedByStarter`, `shop.noAdsOffersHidden` | Whether a starter rule holds right now |
| `estimates` | The numbers the rules computed for this player |
| `log` | The last 30 changes of this player's rules, oldest first |

## 8. Server side, for `adaptive` mode

The helpers are in `skills/game-services/monetization/`. They run on your server, never in the game.

1. `createPolicyEndpoint({ verifyAuth, ownerBoundsByGame, synthesizePolicy, modelBudget })` in `policy-endpoint.ts`.
   `verifyAuth(token, request)` is required and returns `{ ok }`. Installed games send no token, so it gets `null`.
   Pass each request to `handleRequest({ body, authorization })` and return its `status` and `body`.
   Give every `synthesizePolicy` answer its own revision name. The endpoint drops an answer under a used name.
2. Store every event the games send.
3. On a schedule, call `proposePolicyUpdate(currentPolicy, events, { now, ownerBounds })` from `learning-loop.ts`.
   - `promote`: `endpoint.publishPolicy(proposal.candidatePolicy, { actor, reason })`. Check its `ok`.
     It refuses an expired policy and a revision name used before, `v1-baseline` included.
     A phone that reports a name is told nothing changed, so changed rules need a new name.
   - `rollback`: `endpoint.rollbackPolicy(gameId, { actor, reason })`.
     It returns to the newest earlier rules your limits still allow, or to the starting rules.
   - `hold`: change nothing.
4. `ownerBoundsByGame` holds the limits no learned rules may pass. Set them per game.

## 9. Check your work

- Type-check and build the game.
- Start a new save. `getRulesView().interstitial.blockedBy` is `starter_ad_free` or `starter_interstitial` while a starter rule holds.
- Pass the starter level and play time. `blockedBy` is gone.
- Buy No Ads in the test store. `getRulesView().noAds` is `true` and `blockedBy` is `no_ads`.
- `flushFeedback()` returns events that carry `installId`, and `deviceId` once you set it.
