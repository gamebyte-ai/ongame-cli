# Rules for every game and every later change

Read and apply these rules before building, changing or publishing a game. They also cover
single assets, effects and additions to an already finished game.

- [Visual quality](visual-quality.md): every screen, asset and effect meets the top quality
  bar and the established style. No placeholder or off-style primitive ships. Every mascot
  animates. For store builds, check the rendered build against its locked references before completion.
- [Concept-first environment representation](visual-quality.md#concept-first-environment-representation):
  before preparing environment assets, choose the simplest representation that matches the concept
  from playable views. Keep necessary depth and behavior where the camera or gameplay depends on them.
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
  exit burst, and multi-bounce dropping/stacking end-card coins); run `apply.mjs` then `check.mjs`
  unless a custom end-card design was explicitly requested (`// ongame:custom-end-card`).
- [Shop bundle cards](shop-bundles.md): every Shop bundle uses the two-zone themed card standard
  with thick saturated outer frames and distinct tier palettes — never flat single-zone pale cards
  with thin borders that blend into the shop background.
- [2D scenes with placed objects](scene-composition.md): generate every object at the scene's camera
  angle and never skew a flat sprite; ground each object on a real surface with a contact shadow;
  covered objects cannot be tapped (`scene-stack.ts`); every level is a new place; never crop the background.
- [Physics feel](physics-feel.md): nothing passes through or shakes at rest; cloth is heavy and settles;
  containers push an item gently in and show what they hold; bending meshes get edge loops; pulls flow
  as one continuous stream.
- **Forge by default, prototypes included:** make every new visual and sound with onGame Forge
  (`forge_request`, `forge_batch`, `sound_request`) without asking first. Draw art in code only when
  the user asks for that, or a simple template build reuses the template's own assets. Forge use within
  the user's plan is expected spend, not a question.
- [Sound coverage and music](sound.md): every interactive object has at least 2 sounds, walking,
  movement and level transitions have sounds, and menu and play each have a seamless looping track
  with smooth transitions, uninterrupted End-Card/claim audio, and independent Music/SFX toggles.
  A continuous action plays one start-loop-stop sound, never a one-shot per step.
  Run the coverage count for store builds.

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
start-loop-stop sound are how the game is built, not checks, so they apply to prototypes too.

Games are mobile first. Desktop checks (keyboard play, desktop layout) are advice only; waive them in
`play_gate` with the reason. When the user asks to skip a check, skip or waive it and say so.
