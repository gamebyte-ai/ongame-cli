---
name: game-verify
description: Before saying a game change is done, before a web publish and before a store build — prove the change works on the built game in one clean pass (test count before = after, a single build check, no redundant browser loops), build from the game's latest line, and prove the live page serves every file of this build.
---

Read and apply [the mandatory game rules](../game-design/game-rules.md) for every build and later change.


`/make-game` (Work and verify, `play_gate`), the polish phase (steps 1b-1e: `verify_build`, `?test=1` self-checks,
`contact_sheet`, `play_gate`) and `/publish` (`live-diff.mjs`) already define the gates. This skill adds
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

- **A new or changed coin economy (store-ready build) passes the runway check.** Run
  `assertEconomyRunway` from `skills/game-design/economy-check.mjs` (see `economy.md` beside it) when adding or
  changing a coin economy for a store-ready game. This checks only the early limit.
  If the game sells coins, also follow `skills/game-design/economy.md` and `pattern:level-design` Step 6.
  Fail the plan if any group runs short too late or never runs short.
- **Sound coverage (store-ready build).** When auditing sound coverage for a store-ready game, run
  `skills/game-design/sound-coverage.mjs <gameDir>` (rules in `sound.md` beside it). Skip it on changes that do not
  touch audio.

## 2. Prove it on the build, once

Keep browser checks to one clean pass on the built output (`dist/`). Do not duplicate `play_gate` with an extra
full-playthrough script, and skip store-only checks during normal web builds or test publishes
(`skills/game-design/game-rules.md`).

This section and `references/proof-run.md` are the home of the verification traps; other skills point here.
- **Verify the built output, never the dev server**, built into its own folder: `vite build` empties its outDir.
- **Click with real input** (`mouse.click` / `touchscreen.tap` at the hit area's centre). `dispatchEvent` skips
  pointer capture and hides a button that a player cannot press.
- **On a stepped clock, render once before each click**: hit tests use the last drawn transforms.
- **Wait out transitions and drain delayed reward cards** before each tap, or the tap lands on the wrong screen.
- **Force rare outcomes only when a change touches them** (`__game.drive.forceStuck()`, `forceLose()`).
- **Console and `pageerror` count 0 for the whole run**: it catches silent errors (tweens on destroyed objects).

## 3. Look at changed screens

Inspect the screens affected by your change at phone size (`390×844`) and open each screenshot before calling it done
(`play_gate` checks `360x640` and `390x844` layout automatically — no separate unlock-all tour of unrelated screens).
- **A screen with an approved concept is compared with it element by element** using
  [concept-diff](../concept-diff/SKILL.md) once, with layout never slid and level-specific content masked.
- **When porting or rewriting, compare old and new side by side** on the same levels, and read the comparison.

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
2. A call that returned an error may still have uploaded files: measure the live page.

## 6. After the publish: one live-diff check

Run `live-diff.mjs <gameDir>/dist <liveUrl>` once after upload: exit 0 proves `index.html` and every built asset
(including stable-named ones) are byte-identical live and the page loads nothing foreign.
