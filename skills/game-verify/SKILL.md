---
name: game-verify
description: Before saying a game change is done, before a web publish and before a store build — prove the change works on the built game (test count before = after, a scripted proof run, screenshot sets you look at, rare outcomes forced deterministically), build from the game's latest line, and prove the live page serves every file of this build.
---

Read and apply [the mandatory game rules](../game-design/game-rules.md) for every build and later change.


`/make-game` (Work and verify, `play_gate`), the polish phase (steps 1b-1e: `verify_build`, `?test=1` self-checks,
`contact_sheet`, `play_gate`) and `/publish` (live `index.html` byte check) already define the gates. This skill adds
what they leave open. Use those first; do not repeat them here.

```sh
node <this skill's dir>/line-check.mjs <gameDir> [--fetch]       # 0 = latest line, 1 = other work or BEHIND, 2 = error
node <this skill's dir>/live-diff.mjs <gameDir>/dist <liveUrl>   # 0 = all byte-identical live, 1 = differs, 2 = error
```

## 1. Rules did not break

- **Compare the test suite's pass and fail COUNTS before and after.** A truncated tail can hide a `N failed` line
  just above the cut; grep the summary line or read the whole output.
- **A visual or sound change leaves rule files untouched.** If the count moved, find out why first.
- **Assert every scripted edit.** A `str.replace` or `sed` whose anchor is gone changes nothing and raises nothing;
  build, type check and console stay clean. Anchor on structure (a signature), then `grep -c` the new symbol.

- **A new or changed coin economy passes the runway check.** Run its normal economy tests, including
  `assertEconomyRunway` from `skills/game-design/economy-check.mjs` (see `economy.md` beside it). Missing simulation
  coverage is unverified, not a pass. Report the first shortage and checked horizon in sessions, minutes and days.
- **A game with sound passes the sound coverage count.** Run `skills/game-design/sound-coverage.mjs <gameDir>`
  (rules in `sound.md` beside it). Report the uncovered count; a game with a gap is not done.

## 2. Prove it on the build, with a scripted player

First run `playOnboarding` from `onboarding.mjs` on a fresh context, before `play_gate`, as
`skills/game-design/onboarding.md` specifies. Record seconds per level and verify the actual feature unlocks against
the numeric model. Tutorial-first and no intervening menus/offers must pass; missing instrumentation is unverified.
The remote gate does not yet consume this helper; do not claim remote enforcement.

This section and `references/proof-run.md` are the home of the verification traps; other skills point here.
- **Verify the built output, never the dev server**, built into its own folder: `vite build` empties its outDir.
- **Click with real input** (`mouse.click` / `touchscreen.tap` at the hit area's centre). `dispatchEvent` skips
  pointer capture and hides a button that a player cannot press.
- **On a stepped clock, render once before each click**: hit tests use the last drawn transforms.
- **Wait out transitions and drain delayed reward cards** before each tap, or the tap lands on the wrong screen.
- **Force rare outcomes with a deterministic driver** (`__game.drive.forceStuck()`, `forceLose()`). A random player
  rarely loses a forgiving game, so the lose and stuck cards go unchecked otherwise.
- **Console and `pageerror` count 0 for the whole run**: it catches silent errors (tweens on destroyed objects).

## 3. Look at every screen

`contact_sheet` judges the look over time. For a change, also take a **screenshot set per state** at the phone
sizes of the `/make-game` phone check and open every image before calling it passed.
- **Seed a save that unlocks everything** (`addInitScript` writing storage) and walk every screen and popup: text
  that wraps onto a bar or touches a close X is only seen this way.
- **Check the fullest case of each slot** (the reward row with the most items, the longest label). Icons enlarged
  on a one-item row overlapped a level badge on a three-item row.
- **A screen with an approved concept is compared with it element by element** using
  [concept-diff](../concept-diff/SKILL.md). Layout is never slid, and level-specific content is masked.
- **When porting or rewriting, compare old and new side by side** on the same levels, and read the comparison. A
  port once shipped with its own side-by-side image showing the missing table and washed-out colours.

## 4. Give the verdict only when the run is over

- A signal at the start of a run is not the verdict: wait for the run to end, then check the evidence is from this
  run (timestamp), it ended cleanly, and later effects happened.
- **Say plainly when a gate failed or was not measured**, and never move it to "known deviations" silently. A store
  rule or desktop check that fails is advice for a prototype or a test publish (`game-design/game-rules.md`).

## 5. Before a web publish or a store build: the latest line

Building from an older line overwrites newer live work, and a feature that lives on only one branch disappears
when another branch is published.
1. `game_summary({gameId})` and `line-check.mjs <gameDir>`. Read-only by default; `--fetch` first updates the
   remote-tracking refs (its only write) and exits 2 if the fetch fails. Local and remote branches are compared;
   ones merged into the default branch are collapsed. Exit 1 lists branches with work neither HEAD nor the default
   branch has, and the files that differ (`NEWER` = newer than HEAD); a `BEHIND` line means pull the default branch
   first. Merge the work or have the user confirm it is abandoned; never build past a `NEWER` line on your own.
2. Build, then `live-diff.mjs <gameDir>/dist <live url>` BEFORE publishing. Every differing file should be one
   your change explains. `foreign` = the live page loads files this build lacks, so the live game came from other
   source: stop and find it. `outside` = a same-origin ref outside the page's folder (wrong `base`).
3. A call that returned an error may still have uploaded files: measure the live page.

## 6. After the publish: every file, not only the page

`/publish` step 4 compares the live `index.html`. Run `live-diff.mjs` again: exit 0 proves every asset, including
stable-named ones (a model or sound kept under one name), is this build. Then open the live URL at phone size
with the console open.
