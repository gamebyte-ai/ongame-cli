---
kind: principles
id: principles
title: Lessons for every genre
summary: Lessons that held across the genre and studio reviews so far. Read for every game.
sources:
  - "Two and a Half Gamers podcast, episode reviewing Maze Out by Grand Games (November 2026): lessons rewritten in our own words"
  - "Shipped word-puzzle and time-management/cafe builds and production reviews (December 2026): lessons rewritten in our own words"
  - "Shipped puzzle game teardowns (Cube Land, Word Tiles, Color Maze Adventure, Brick Smash, Smash Party) and conversion popup UX reviews (December 2026): lessons rewritten in our own words"
updated: 2026-12-23
---

# Lessons for every genre

A lesson moves here when it holds beyond one genre. Each one names the genre lessons it came from.

**principles/1 — A purchase needs a loss to restore.** Lives, time, moves or progress that a player can lose
are what purchases and rewarded ads sell back. A game with no way to fail earns from ads alone. From
`arrow-escape/1`, `arrow-escape/11`.

**principles/2 — New mechanics carry retention.** Players stay while they learn. Plan when each new mechanic
arrives, not only how hard each level is. From `arrow-escape/7`, `arrow-escape/8`.

**principles/3 — Protect the first sessions.** No interstitial ads and no feature clutter in the first levels;
unlock features one by one. From `arrow-escape/9`.
When ads and packs open depends on the genre: use its row in `skills/game-services`, never another genre's.
The default coin runway is 12 completed sessions AND 3 full elapsed days without a needed-item shortage, even
when purchases and rewarded ads are declined. Four 5–6 minute sessions/day is a planning assumption; follow
`skills/game-design/economy.md` for the early check. If the game sells coins, use `pattern:level-design` Step 6
to plan the first shortage soon after both limits. A late or missing shortage fails the plan.

**principles/4 — Lower what the player must scan.** Reveal big boards in parts and make untappable pieces look
untappable. From `arrow-escape/4`, `arrow-escape/5`.

**principles/5 — Copy the proven core, win on execution.** A core action that already sells is a smaller risk
than a new one. The gain is in the curve, the fail state, the economy and the ads. From `grand-games/1`,
`grand-games/6`.

**principles/6 — Standardize the UI shell, win payoff, rescue deals, and booster onboarding.** Keep every game's
non-gameplay craft consistent across genres using `skills/game-design/ui-ux-standards.md` and wire the
Adaptive Monetization SDK + non-store Dev tab where applicable. From `word-puzzle/5`, `word-puzzle/7`,
`time-management-cafe/5`, `time-management-cafe/7`, `time-management-cafe/8`.

**principles/7 — Button presence, size, contrast, and placement shape player behavior.** Every button on a
screen steers what players tap next. Never stack a competing `'Not Now'`, `'Later'`, or `'No Thanks'`
dismiss button underneath a primary conversion CTA (Rate Us, revive/rescue, rewarded offers, refills);
keep the conversion CTA as the sole focal button and route dismissal to a subtle top-right close (`×`)
button on the popup frame (or trigger the native OS review sheet directly on store builds, as Cube Land's
`RateUsManager` does). Full checklist in `skills/game-design/ui-ux-standards.md` section 9.
