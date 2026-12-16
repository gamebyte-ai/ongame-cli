# Slice End Card Demo

One tap plays the logo reveal, nine-coin cascade, animated titles, three stars, confetti,
fireworks, reward sparkles and Replay. Space/Enter does the same on desktop. Sound can be muted.
Replay returns to the same one-tap screen; this is a demonstration, with no spendable economy or ads.

## Run

`npm ci`, then `npm run build` and `npm run preview`.
`npm test` checks the timeline's boundaries; the onGame play gate checks real keyboard/touch play.

## Sources and adaptations

Base: onGame 2D gamelabs scaffold and soft-launch shell from ongame-cli PR 235, dd18fd4.
Reference: game-teardowns PR 584, games/com.pg.slice/end-card-spec.md; videos v_332x520b and v_wro3lhza.
The demo uses original procedural visuals and the bundled OFL Lilita One font, not extracted proprietary assets.

Changes from the initial shell: renamed layoutButton to avoid the Pixi layout extension collision;
loaded the bundled font before creating text; measured glyph advances without outline padding;
nine coins including a standing hero coin; 60-spark fireworks; layered fluttering confetti;
gradient coin rays; random StudioRewardSparkle overlays on earned stars and coins.
Source timings: dim 0–250 ms to 0.902; coins start 1667 ms; logo ends 1833 ms;
confetti starts 1933 ms; first title character starts 2163 ms with 50 ms stagger and 350 ms pop;
reward starts 2300 ms; milestone appears 2400 ms; rays start 2717 ms;
CTA starts 2833 ms and finishes 3083 ms; progress starts 2900 ms.
The bespoke SLICE / DEMO logo uses the standard reveal slot. Visual assets and synthesized audio
are adaptations, not pixel-identical copies of the reference. Three stars are included as requested.

## Test-publish scope

This intentionally has one level, no menu, campaign, monetization, or analytics collection.
The guided-onboarding model and independently approved visual baseline are not present; these are
store-release warnings, not test-publish blockers. No unrelated shader scene was added to this focused demo.
The generic layout probe treats the overlapping outlines of individually animated title letters as
text occlusion. Phone screenshots are reviewed, and that prototype finding is reported as a waiver.
