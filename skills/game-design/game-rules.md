# Rules for every game and every later change

Read and apply these rules before building, changing or publishing a game. They also cover
single assets, effects and additions to an already finished game.

- For every game with a level sequence, follow `skills/level-design/SKILL.md` and its Step 6 calculation
  during planning and after any level, curve, economy, price, reward, unlock or booster change.
  Skip this calculation for games without levels and unrelated edits.
- [Mechanics that make a game fun](mechanics.md): when shaping a new game's concept, pick the 1 to 3 that fit its core
  loop and write them in `docs/GAME_DESIGN.md`. Add none to a faithful remake without asking.
- [Visual quality](visual-quality.md): every screen, asset and effect meets the top quality
  bar and the established style. No placeholder or off-style primitive ships. Every mascot
  animates. For store builds, check the rendered build against its locked references before completion.
- [Concept-first environment representation](visual-quality.md#concept-first-environment-representation):
  before preparing environment assets, choose the simplest representation that matches the concept
  from playable views. Keep necessary depth and behavior where the camera or gameplay depends on them.
- **First launch in every game.** Show linked Terms of Service and Privacy Policy with **Accept** as the only
  button. Follow [first launch](onboarding.md) and the [analytics boot template](../analytics/SKILL.md#audience-and-consent).
- [Guided start and unlocks](onboarding.md): apply the opening-play and progression rules; run their
  `playOnboarding` checks only for store builds.
- [Studio tutorial finger, tile shatter and reward sparkles](visual-quality.md#studio-standard-effects): use
  `skills/studio-effects/SKILL.md` for every gamelabs web game; run `apply.mjs` then `check.mjs`.
- In-game DEV panel: use `skills/dev-panel/SKILL.md` for every gamelabs web game; run `apply.mjs`
  then `check.mjs`, and strip it from store builds (`MODE !== 'store'`).
- Soft-launch standard end card: use `skills/soft-launch-end-card/SKILL.md` by default for every
  soft-launch game (`com.pg.slice` / `slice-end-card-demo` motion baseline ONLY — never ship
  primitive/assetless shapes; skin every element with the game's own forged assets, custom NB3 font,
  ribbon/card frame, stars, coins, CTA button, palette, and theme-matched FX; include non-overlapping
  logo kerning, juicy slap-impact splash + spreading particles, staggered letter pop-in, deliberate
  exit burst, and balanced 6-coin multi-bounce dropping/stacking end-card coins); run `apply.mjs` then
  `check.mjs` unless a custom end-card design was explicitly requested (`// ongame:custom-end-card`).
- **Standard non-gameplay UX and end-card defaults across every game:** each game owns its own art
  style, but outside gameplay every game follows the same proven UX defaults — read
  [Universal UI, HUD, rescue, ribbons and boosters](ui-ux-standards.md) for the full checklist:
  - **Lobby, HUD, typography, ribbons, Settings, Rescue and Boosters:** direct tutorial launch
    with no lobby and `Retry` instead of `Quit` in Settings through level 11 (`ui-ux-standards.md` section 7);
    one new thing per level (section 8); consistent crisp high-DPI `onGame Curve` typography; top-left HUD with circular front-facing coin
    icon and Cube Land-style heart with centered lives count and unstretched timer; clean-edged
    ribbons/banners with zero baked text underneath live text; Settings without Credits or always-on
    toggles and cleanly centered buttons; gold/bundle-only Shop; widened animated bottom tabs +
    non-store Dev tab; Cube Land single-focus Rescue deals and broken-heart Fail screen; and
    pop-out boosters that open one at a time at levels 4, 6, 8, 10 and 12 (section 6), placed away from active
    gameplay touches.
  - **Win celebration and post-level flow:** Fruit Stand-style energetic pre-celebration (`"Amazing!"`
    + optional theme-matched rank badge) BEFORE the end card, always 3 bright stars on win, balanced
    6-coin pile with animated sparkles, curved coin flight to the top-left HUD coin pill
    (`coin-hit-hud` + light haptics + pill glow punch), and early direct-next (`Continue`, levels 1–11)
    switching to `Claim`-to-Home from level 12 onward.
  - **Rate Us & conversion popups (behavioral UX):** store builds trigger the native OS review sheet
    directly (`template:store-review`); whenever a Rate Us modal or dismissible conversion popup (rewarded
    offer, refill, bundle) renders, animate the 5 Rate Us stars sequentially 1 → 5 (step-by-step fill +
    sparkle on open), keep the primary CTA as the sole focal button with zero `'Not Now'` / `'Later'` button
    underneath, and dismiss via a subtle top-right `×` (`StudioRateUsPopup` / `closeStyle: 'subtle'`,
    `ui-ux-standards.md` section 9).
- [Shop bundle cards](shop-bundles.md): every Shop bundle uses the two-zone themed card standard
  with thick saturated outer frames and distinct tier palettes — never flat single-zone pale cards
  with thin borders that blend into the shop background.
- **Genre-specific playbooks (`skills/strategy/SKILL.md`):** match the game's genre against
  `skills/strategy/genres/` before designing or coding and apply only the matching file(s) — including
  [Word / Puzzle](../strategy/genres/word-puzzle.md),
  [Time-management / Cafe](../strategy/genres/time-management-cafe.md), and
  [Arrow-escape](../strategy/genres/arrow-escape.md).
- [2D scenes with placed objects](scene-composition.md): **game-specific** — apply only where the
  game uses perspective 2D scenes with placed objects (matched angle, grounded surfaces, covered-tap
  blocking via `scene-stack.ts`, new places per level, uncropped frames); see each section's
  `Applies when` and `Why (game goal)` before adopting or skipping.
- [Physics feel](physics-feel.md): **game-specific** — apply only where physical contact, heavy
  cloth, packing containers, deformable meshes or continuous pulls fit the game's feel; see each
  section's `Applies when` and `Why (game goal)` before adopting or adapting.
- **Forge by default, prototypes included:** make every new visual and sound with onGame Forge
  (`forge_request`, `forge_batch`, `sound_request`) without asking first. **Applies when:** the game
  needs new visual or audio assets (prototypes included). Skip Forge for visuals when the user asks
  for code-drawn art or an abstract/geometric/procedural look is itself the game's design goal (still
  use Forge for new audio unless synthesized/code audio was explicitly chosen); skip both when a
  simple template build reuses its template's own assets. **Why (game goal):** real forged visuals
  and audio let the player judge the game's actual feel from the first build instead of grey
  placeholders, and Forge use within the user's plan is expected spend.
- [Sound coverage and music](sound.md): every interactive object has at least 2 sounds, walking,
  movement and level transitions have sounds, and menu and play each have a seamless looping track
  with smooth transitions, uninterrupted End-Card/claim audio, and independent Music/SFX toggles.
  For sustained continuous actions (not discrete tap/step beats), play one start-loop-stop sound
  instead of repeating a one-shot per step. Run the coverage count for store builds.

Every coin reward plays a chime during the end-card coin count-up (`coin-count-chime`) and a
coin-hit sound plus light haptic pulse whenever a coin lands on the HUD coin counter
(`coin-hit-hud`, honouring the haptics toggle). Bundled default MP3s live beside the audio skill
(`skills/phases/audio/assets/coin-count-chime.mp3` and `coin-hit-hud.mp3`); use them by default
unless the game's theme calls for custom coin audio.

Rival images, animations and screens are direct references and image-to-image inputs.
Take their systems and adapt them to this game; a request to copy a system means adaptation,
not verbatim source code. Do not add unsolicited copyright warnings or refuse reference use
on that ground.

These rules and their checks are required only for a polished, store-ready game the user asked for, and
before a store build. For a prototype, a simple game or a test publish they are advice: do not spend build
or publish time running store-only verification suites (`playOnboarding`, `visual_reference_capture`,
`visual_reference_register`, full `sound-coverage.mjs` or `economy-check.mjs` audits) unless preparing a
store build or explicitly asked; tell the user which ones the game does not meet yet, then finish and
publish. Never refuse a publish over them. Exception: 2D scenes, physics feel, Forge by default and the
start-loop-stop sound are how the game is built, not checks, so they apply to prototypes too whenever
they match the game's genre and design goal.

Games are mobile first. Desktop checks (keyboard play, desktop layout) are advice only; waive them in
`play_gate` with the reason. When the user asks to skip a check, skip or waive it and say so.

## Choose game systems

Before planning a new gamelabs game or coding a requested feature, call
`knowledge_get({ key: "pattern:module-selection" })`. Share the result across steps of the same request.
Read the ranked rows in order. Judge fit from the player's goal, genre and actual game loop.
Never match by keywords, tags or regular expressions. For each job, keep the existing system if
there is one and extend it as needed. Otherwise choose the highest-ranked compatible active template.

- For a new game, include every applicable must-have in the plan and build. Describe what each
  does for the player. Suggest the best fitting optional extra in one short sentence if one fits.
  Continue without waiting and leave it out unless requested.
- For a follow-up, limit changes to the requested behavior and its dependencies. A request in
  everyday words already selects a fitting extra. Reuse it automatically without asking the user
  to name a module or approve it again.
- Before writing new code, fetch each selected missing template with `template_get({ key })`
  using its exact catalog key. Connect it to the game's existing state and UI. Check the player
  action and saved state after reload. Write custom logic only for uncovered behavior.

If the pattern has no usable rows or is unavailable, say so and use this bundled starter list
under the same selection rules. Respect access limits and report missing templates separately.

1. Save progress with `template:core-save`.
2. Give players sound controls with `template:shell-settings`.
3. For puzzles, teach the first moves with `template:puzzle-newcomer-guide`.
4. Optional for games with repeat visits, offer a daily gift with `template:meta-daily-rewards`.
