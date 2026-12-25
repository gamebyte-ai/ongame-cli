---
kind: genre
id: word-puzzle
title: Word and letter-connect puzzles
summary: Word-wheel, crossword, and letter-tile games win on clean everyday dictionaries, World Tour chapter momentum, and rival-calibrated hint economies.
match: [word, word puzzle, word connect, crossword, letter wheel, word tile, anagram, Wordscapes, Kelime Gezmece, Word Collect, Words of Wonders]
studios: []
sources:
  - "Shipped word-puzzle builds, regional rival studies (Wordscapes, Kelime Gezmece), and production reviews (December 2026): lessons rewritten in our own words"
updated: 2026-12-22
---

# Word and letter-connect puzzles

Word games feel smart and effortless only when the dictionary feels fair, the chapter journey gives every
clear a destination, and hint costs match regional player expectations.

## Mechanics

**word-puzzle/1 — Filter target word lists to clean lemmas and route extra words to a bonus jar.** Build
each level's target grid from familiar, everyday root words and strip mechanical plural filler (such as
English `-s`/`-es` or Turkish `-ler`/`-lar` duplicates of already-placed stems), obscure abbreviations,
and offensive entries. Accept valid non-target dictionary words as bonus words that fill a coin jar
instead of rejecting them as errors. *Check:* inspect the level dictionary generator and confirm plural
duplicates are filtered from target grids while valid non-target words increment a bonus-word counter.

**word-puzzle/2 — Keep wheel drags multi-touch safe and protect earned progress.** Ignore secondary
fingers on the letter wheel so an accidental palm or second touch never breaks an active drag, never
charge coins for a hint on a letter that is already revealed, and persist solved words and bought hints
across app restarts. *Check:* run automated tests for a second pointer during drag, hint spending on
partially revealed words, and reload persistence mid-level.

## Level design

**word-puzzle/3 — Structure progression as a World Tour of themed chapters.** Group levels into named
regional chapters, cities, or scenic landmarks (a World Tour map with chapter headers, scenic backdrops,
and a clear chapter progress bar) rather than an endless flat level counter. *Our inference:* group
8 to 16 levels per chapter with a visible milestone reward at each chapter completion so
players always see the next destination. *Check:* open the lobby and progression map and confirm levels
belong to named chapters with a visible World Tour milestone bar.

## Difficulty and mechanic curve

**word-puzzle/4 — Ramp word familiarity and wheel size with relief boards.** Start early chapters on
short, high-frequency words and grow wheel size, board word count, and vocabulary tier (`basic` to
`common` to `uncommon`) gradually, interleaving shorter relief boards after hard ones. Pair difficulty
tuning with `src/player-profile.ts` familiarity and streak signals when adaptive difficulty is enabled.
*Our inference:* hold the opening 4 to 5 tutorial levels to 3-to-4-letter everyday words before introducing
longer stems. *Check:* inspect the level generator curve and confirm early levels stay within the opening
familiarity tier and relief levels appear after spikes.

## Retention

**word-puzzle/5 — Pair word clears with energetic celebration and chapter momentum.** Pair the universal
win pre-celebration and coin-to-HUD flight (`skills/game-design/ui-ux-standards.md`, Win Endcard) with
visible progression toward the next World Tour chapter or milestone chest. *Check:* complete a level at
phone size and verify the pre-celebration, coin flight, and World Tour chapter progress advance cleanly.

## Money

**word-puzzle/6 — Calibrate coin rewards and hint boosters against top regional rivals.** Benchmark level
coin payouts, bonus-word jar payouts, and booster/hint prices (single-letter reveal, targeted tile pick,
multi-letter burst, shuffle) against leading regional word-game rivals such as Wordscapes and Turkish
chart leaders such as Kelime Gezmece before locking economy numbers, while keeping the studio no-shortage
runway (`skills/game-design/economy.md`). *Check:* confirm `docs/GAME_DESIGN.md` has a filled rival
economy table covering coin rewards and hint prices, and economy simulation passes.

**word-puzzle/7 — Wire the Adaptive Monetization SDK and expose live rules in the Dev tab.** Integrate
`skills/game-services` (`src/ads.ts` adaptive monetization policy and `src/player-profile.ts`) with
word-game starter thresholds so No Ads buyers see zero ads (neither interstitial nor rewarded) and every
rewarded button shows the video icon and its reward (`skills/game-design/ui-ux-standards.md`). In non-store builds (`MODE !== 'store'`), configure
the studio Dev tab (`skills/dev-panel/SKILL.md` / `STUDIO_DEV_TAB`) to show live adaptive monetization
rules on clean separate lines for QA verification, and strip it from store builds. *Check:* verify a No
Ads buyer gets `rewardedReady === false`, every ad button shows the video icon and its reward, and the Dev tab renders each
monetization rule on its own line in preview builds and is absent in store builds.

## Live ops

Nothing in the sources yet.

## Launch ads and growth

Nothing in the sources yet.
