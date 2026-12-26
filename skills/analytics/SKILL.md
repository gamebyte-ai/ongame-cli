---
name: analytics
description: Make every game send the same core data to onGame's own telemetry (return, play time, levels, coins, ads, sales, campaign), keep the game's own events apart, keep its privacy page and store labels matching, and record once whether the game is aimed at children. Used by /analytics, the code and polish phases, store builds and /publish.
---

# Analytics: core data, the game's own events, privacy page, audience

A web game reports play through `src/telemetry.ts` (the shim). Version 2 adds screens, taps, level attempts,
currency and tutorial steps. The published page's `sdk.js` does the sending; the shim does nothing until then.

## Every game sends the same core data

Do this while you build the game, not at release. Every new game sends the core list below to onGame's own telemetry,
under exactly these names. What only this game has goes into its own short list (next section). Never mix the two: a
core event under another name still arrives, but no report counts it.

| the question | what answers it |
|---|---|
| Do players come back (day 1, day 7)? How long do they play? | comes by itself: `session_start`, `session_end`, `engagement` |
| Which screens and buttons do they use? | `screen(id)`; taps come by themselves from the `label` |
| Where do they get stuck? | `levelStart(n)`, `levelEnd(a, 'complete' \| 'fail' \| 'quit', { reason, progress, moves, score })` |
| Do they finish the first lessons? | `tutorial(step, done)` |
| Where do coins come from and go? | `moved(currency, delta, balance, source)` |
| Do they watch ads? What does an ad earn? | `adResult(format, placement, status)`, `adRevenue(format, placement, amount, currency)` |
| Do they buy? Why does a purchase not finish? | `sale(item, amount, currency)`, `saleLost(item, status, reason)` |
| Which campaign brings good players? | `campaign(source, name)` |
| Does the game run well? | comes by itself: `error`, and the frame rate in `engagement` |

`screen`, `levelStart`, `levelEnd` and `tutorial` come from `src/telemetry.ts`. `moved`, `adResult`, `adRevenue`, `sale`,
`saleLost` and `campaign` come from `src/game-data.ts`: copy `<pluginRoot>/skills/analytics/game-data.ts` there.

Rules:
- **One call for one thing.** Coins change in one place in the code, and that place calls `moved`. The store adapter
  calls `sale`, the ad adapter calls `adResult` and `adRevenue`. Never call from the button too.
- **Every attempt ends.** A loss is `'fail'`, a retry before the end is `'fail'` with `reason: 'restart'`, going back
  to the menu is `'quit'`. With no end call, a loss is counted as a level the player walked away from.
- **`n` is a number.** An idle game passes its zone or stage number. A game with no levels passes the run number.
- **Real money only.** `sale` and `adRevenue` carry the amount and currency the store or ad network gave. Never
  convert, never send a test purchase, never send a restore.
- **One source of ad income.** A game that forwards the ads package's events (`monetization.flushFeedback()`, each sent
  as `ongameTelemetry.track(event.type, event)`) does not call `adRevenue`.
- **Use the named calls before `track`:** `booster`, `rewardClaim`, `offer`, `notification`, `setting`, `checkpoint`
  (all in `src/telemetry.ts`). They join across games.

## The game's own events

Ask first: which decision about this game's design needs a number that the core list does not give? Each answer is one
event. No question, no event.

- Send it with `track(name, meta)`: at most 8 keys, numbers, yes/no or short codes. It arrives as `design:<name>`.
- Prefer one summary when a level ends over one event per move. Put a plain count in `levelEnd` (`moves`), not in an event.
- At most 10 of them. Name them `<thing>_<what_happened>`: `crate_packed`, `tower_captured`.
- When a second game needs the same event, it belongs in the core list. Propose it instead of copying it.
- Write `docs/EVENTS.md` in the game: one table, `event | when | keys | the question it answers`. List only the
  game's own events there and link to this skill for the rest.

Examples:

| game type | its own events |
|---|---|
| sort puzzle | `level_flow`: moves refused, longest pause, times stuck |
| tower battle | `battle_flow`: attacks, towers captured, towers lost, first capture second |
| aim and shoot | `shot_summary`: shots, hits, balls left |

## The store app keeps the same data

The Android and iOS builds send the same list. This is where the data is usually lost, so check it on every store build:

- The store build keeps the `<!-- ongame-telemetry -->` settings block. Never strip it.
- **Day 1 and day 7 need the random install id.** With `privacyMode: 'anonymous'` every launch looks like a new player, so
  neither can be measured. Use it only when the publisher chose it for this game, and say what is lost. A Unity
  project has the same setting in `OngameTelemetry/config.json`.
- Nothing is sent before the player taps Accept (see "One Accept button" below). Where the store release adds an ad
  network's own form (Google's, for example), wait for its answer too and forward it with `setConsent(true | false)`:
  a no there keeps the data off. The settings block then carries `"consentFrom": "app"`. Never add another consent step.
- `appVersion` is the store version, so releases can be compared.
- Firebase, GameAnalytics and the attribution SDK are copies for ad networks. Feed them from the same calls. Never
  write a second event list for them:

| ours | Firebase name |
|---|---|
| `level_start` / `level_complete`, `level_fail`, `level_quit` | `level_start` / `level_end` with `success` 1 or 0 and `result` |
| `economy` earn / spend | `earn_virtual_currency` / `spend_virtual_currency` |
| `tutorial_step` | `tutorial_begin`, `tutorial_step`, `tutorial_complete` |
| `purchase` | not sent: Firebase records store sales by itself |

**Unity:** the package `com.ongame.telemetry` has `Screen`, `LevelStart`, `LevelEnd`, `Economy`, `Tutorial`, `Revenue`
(a sale) and `Attribution` (a campaign). `Economy` takes the balance: `balance: 350`. For ads use `Track("ad_break", …)` and
`Track("ad_impression", …)` with the keys `game-data.ts` uses, `eventId` included. From version 2.3 they arrive under
these names. An older package sends them as `design:ad_break` and `design:ad_impression`, so a report must read both.

## Prove the core data

1. `node <pluginRoot>/skills/analytics/check-core.mjs {gameDir}` must exit 0. It reads the code and names every missing
   call. For a game without ads, purchases, coins, lessons or levels add `--no-ads`, `--no-iap`, `--no-currency`,
   `--no-tutorial` or `--no-levels`. Never add a flag to get past a missing call.
2. Play once with `?test=1`: win a level, lose one, leave one, spend coins, watch an ad, make a test purchase. The posts to
   `/ingest` answer 200 with `accepted` above 0 and nothing in `rejected`. Test rounds are left out of the numbers.
3. On a store build, do the same on a phone, close the app and open it again. Both launches must carry the same
   `installId`.

## Unrelated local edits

An existing web-game edit that neither publishes nor enables analytics may run
`node <pluginRoot>/skills/analytics/upgrade.mjs --local-edit <gameDir>` first.
This flag is for the standard `src/`, `index.html` and `dist/index.html` layout.
It does not scan other entry pages, output folders or SDK configuration; inspect those first and keep the full checks if present.
Only absent `.ongame/analytics.json` and no onGame telemetry in `index.html` or `dist/index.html` allow deferral.
The inert shim alone does not enable sending. The result is `{status: "deferred", changed: false, reason: ...}`.
It writes nothing. Skip analytics setup and its audience question for that edit; do not infer an audience.
Keep the game build and play checks. Other results keep the normal requirements below.
`--local-edit --check` uses the same boundary. Plain `--check` stays strict for publishing.
The flag cannot be combined with `--shim`, `--audience`, `--title` or `--opt-out`.
Never use it for publishing or an analytics request.

## The shim v2 calls

| call | when |
|---|---|
| `screen(id)` | a screen became visible: `'menu'`, `'level'`, `'shop'`, `'settings'`, `'gameover'` |
| `tap(id)` | a control the SDK cannot see was used: a DOM button, a key, a swipe |
| `const a = levelStart(n)` | a level begins play, after any intro. `n` is a number. Keep `a`. |
| `levelEnd(a, 'complete' \| 'fail' \| 'quit', meta?)` | the attempt `a` ended: won, lost, or left to the menu |
| `economy('earn' \| 'spend', currency, amount, source)` | in-game currency changed |
| `tutorial(stepId, done?)` | a tutorial step was shown (`done` once finished) |
| `track(name, meta?)` | a game-specific event: at most 8 keys, numbers, yes/no or short codes |
| `setConsent(on)` | the player's analytics switch in settings |

`trackLevelStart`, `trackLevelComplete` and `trackLevelFail` still work in v2.

**Taps come by themselves.** The SDK reports a tap on every Pixi display object with `eventMode` `'static'` or
`'dynamic'` and a `label`. So give every interactive object a short, stable `label` (`'play'`, `'shop_buy_coins'`,
`'tile'`). An object with no label is reported as `"unlabelled"`.

**Never pass** typed text, a player name, an email, a URL or a position as meta.

## upgrade.mjs

`node <pluginRoot>/skills/analytics/upgrade.mjs <gameDir> [--shim <file>] [--audience general|children] [--title <t>] [--opt-out yes|no]`

- Exit 3: the audience is not recorded. Ask the maker once, with `ask_user`: **"Is this game aimed at children?"**
  with the options **No, general audience** and **Yes, aimed at children**. Run again with `--audience`.
  The answer is kept in `.ongame/analytics.json`; never ask again for that game.
- Exit 4: the shim is not v2. The audience and privacy page are saved anyway and the JSON line is printed; the shim
  is left as it was. Update the onGame CLI, then take `src/telemetry.ts` from a fresh scaffold.
- Exit 2: a file imports a name the v2 shim does not export. The output names the file and the name. Change that
  call to its v2 form, then run again.
- Exit 5: a children's game still holds a telemetry script the script did not write. Remove every script that
  sets `__ONGAME_TELEMETRY__` and the `sdk.js` tag, then run again. Never finish or publish on exit 5.
- Exit 0 (and exit 4): the last line is JSON, `{audience, consentDefault, shim, privacy, changed}`. `changed: false` means the
  game already had all of it.

`--check <gameDir>` exits 0 only when the audience is recorded, the shim is v2, `public/privacy.html` is current, and a
children's game has no telemetry left in `index.html`. A game with the Analytics switch must also apply its saved
answer at boot (see "Audience and consent"); the upgrade run names what is missing in a `note:` line. For a children's game the script removes the block
`telemetry_inject` wrote; it names any other telemetry script for you to remove.

## Audience and consent

| audience | consentDefault | telemetry |
|---|---|---|
| `general` | `on` | inject the `sdk.js` tag. Hold collection until acceptance. Respect Analytics off in Settings. |
| `children` | `off` | inject nothing. Remove any `__ONGAME_TELEMETRY__` config and `sdk.js` tag. No id is ever made. |

**One Accept button.** Follow [first launch](../game-design/game-rules.md) everywhere, including Germany
and the rest of the EEA. Link Terms of Service and Privacy Policy. Use no Refuse button, separate play-data
question, regional dialog or country check. Leave OS and ad network forms alone and respect their answers.
For a general audience, Accept includes the disclosed play data. Never enable telemetry for children.

A `general` game's settings screen gets an **Analytics** on/off switch that calls `setConsent(on)`. The privacy page
promises the switch only when you say the player has one: after adding it, run `upgrade.mjs` again with `--opt-out yes`.
A `setConsent` call alone is no switch (a game may call `setConsent(true)` at start). Without a switch, pass
`--opt-out no`. The answer is kept in `.ongame/analytics.json`, and `--check` reads the page against it.

**Apply a saved off at boot.** The deployed SDK starts after the game's own code. While it starts, it sends what an
earlier visit left queued. So a game with the switch reads its saved answer in `src/main.ts`, before the first
`await` of its boot. When that answer is off, it calls `setConsent(false)` there: `if (saved === 'off') setConsent(false);`.
Use this boot template before `await app.initialize()`. Read `accepted` as a boolean from the game's saved
terms acceptance (default false). Keep it separate from the player's Analytics preference.

```ts
setConsent(accepted && saved !== 'off');
```

Run it on every launch. On Accept, save acceptance and apply the same expression with `accepted` now true.
An early false blocks the SDK's queued sends. An early true only clears that block, so repeat the current
answer when the SDK is ready. Keep a saved off until the player changes it in Settings. In Unity, apply
the same answer with `OngameTelemetry.SetConsent`.

**Never write the SDK's own storage keys**, `ongame_consent:*` and `ongame_spool:*`. Keep the switch's answer under
the game's own key. Give it to the SDK only through `setConsent`.

**`--check` enforces it** for a game with the switch. It fails when:
- `src/main.ts` calls no `setConsent` with an answer before its first `await`. A call made only inside an imported
  function, a method or a constructor does not count: make it in `src/main.ts` itself.
- a game file that `src/main.ts` imports has a top-level `await`. The boot then runs only after it.
- `src/telemetry.ts` drops a `setConsent(false)` made before the SDK starts. An older shim does: its exported names are
  the same, so the v2 name check cannot see it. Update the onGame CLI to the release after `cli-v0.2.51`, then take
  the shim from a fresh scaffold (`/analytics add` steps 1-2). An upgrade never swaps a shim that keeps that early no
  for one that drops it.

The upgrade run prints the same lines as `note:` lines. Never pass `--opt-out no` to get past them while the game has
the switch.

## Privacy page and store labels

`public/privacy.html` lists exactly the events and device details in `events.json`; the build serves it at `/privacy.html`.
Store answers: `store-labels.md`. When the event list changes, change `events.json`; the page follows on the next run.
