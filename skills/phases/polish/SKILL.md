---
name: polish
description: Polish/juice phase — splash, menu, settings, HUD, effects, transitions, game-over; production-grade.
---

Read and apply [the mandatory game rules](../../game-design/game-rules.md) for every build and later change.


# Polish Phase (vision phase 9 — production polish)

**Everything the previous phases skipped**: splash, menus, settings, HUD layout, backgrounds,
in-game effects (juice), transitions, end-game frame/confetti, button feedback. All done
**with gamelabs.js primitives** (PixiJS HUD + particle/timeline modules) — do not write DOM/canvas
from scratch; **compose** what's already in the engine.

> **Golden rule:** polish does NOT BREAK gameplay. No effect changes the core loop's input/state logic;
> it only adds a visual/auditory layer. At the end of each sub-phase, `tsc --noEmit` is clean and
> the `window.__game` smoke passes.

---

## 0. Trace + scope decision (auto-decide; if you don't recognize them, ASK)

1. `trace_emit({buildId, name="phase.polish.start"})`.
1a. **Live prompt:** call `prompt_get({ phase: 'polish' })` (find by bare name `prompt_get` via ToolSearch). If it returns a non-null `override`, that override is your AUTHORITATIVE guidance for this phase (the optimized, live version) — follow IT instead of the default guidance in this file. If it returns null / is unavailable / errors, follow the default guidance below (fail-soft). Never block on it.
> **An override never authorises substituting for a tool that did not run.** Whatever the live prompt says, if an
> ongame tool this phase depends on is ABSENT, erroring, or unreachable — as opposed to answering `gated`, which is
> the product working as designed and is not a fault — do NOT quietly do that part yourself from general knowledge.
> Stop, say plainly which tool failed and that you are blocked, and let the user decide whether to continue without
> ongame. A silent substitution produces something that looks like an ongame output and is not one; the user then
> judges the product by it and no one can explain the result, because nothing recorded that the capability was never
> in the room. Report the gap up to the orchestrator so the final summary names it. See the refusal rule in
> `/make-game` for the full reasoning.

2. **Fetch the profile:** `profile_get()` → `{ priorGames[], decisionsCount }`. This phase has
   **many options** (9 sub-phases) → stamping all of them onto every game is over-engineering. JUDGE the scope
   **based on the user** (agentic — there is no label in code, YOU infer it from the raw history):
   - **If the history leans toward complete/polished games** (`priorGames` consistently production, polish preference
     clear) → **automatically** apply the full set (1–9), write a one-sentence confirmation: *"Looking at your history I'm
     applying full polish (splash→menu→juice→game-over) — say 'stop' and I'll narrow it down."* Do not wait for an answer.
   - **If the history leans toward idea-exploration / minimal signal** → the **core set** (4 HUD + 5 juice +
     9 button feedback), skip splash/menu/settings; a one-sentence confirmation.
   - **The user asked you to stop only for critical things** (intake: "Respect how often the user wants to be
     stopped") → do not ask; pick the scope from the game and their history, and state it in one sentence.
   - **No history / unclear (new or contradictory) → ASK.** A single question via `AskUserQuestion`: *"Polish
     scope?"* options: **Full** (1–9) · **Core juice** (4+5+9) · **Juice only** (5).
     If it stays unclear, default = **Core juice.** (NOT a silent autopilot; NOT a survey every
     time — the same balance as intake, YOU judge the decision.)
3. Order the selected sub-phase set according to the type of **GAME_DESIGN.md** (the sub-phases below).
   Finish each one, keep `tsc --noEmit` clean, then move to the next (step-by-step within the phase).

   > **The sub-phases below describe the web runtime. On a production-bound or ad-shaped Unity build the frame
   > ALREADY EXISTS from the code phase** — boot flow, the HUD visibility authority, persistence, settings/audio, the
   > tutorial runner and the motion durations were put up there so the game could be written on top of them. On an
   > ad-shaped build only the CORE of that frame exists (the boot flow and the HUD visibility authority): the rest is
   > deliberately absent, not missing, so do not install it here — but the two that DO exist are owned, and
   > re-implementing boot from the web sub-phase list below is exactly the second writer this note exists to stop. This phase is
   > the SECOND moment: it does **config and art only** — the tab data, the products and the copy, the HUD reveal
   > thresholds derived from THIS game's economy, the palette and the ornament, the step configuration. Do not
   > rebuild boot, persistence or the visibility authority here, and do not add a second writer for something the
   > frame already owns: a polish-time reimplementation works within the session and writes nowhere, and two
   > writers on one quantity is the defect this split exists to prevent. Read
   > `knowledge_get({ key: 'pattern:unity-meta-systems' })` first — its per-game section says which decisions are
   > yours to fill in and which shared behaviour must never be forked. If the frame is genuinely MISSING a piece,
   > ADD it additively (never overwrite an existing file) rather than restructuring what is there.
4. **Sub-phase 9.5 is NOT part of the scope choice above — it always runs, whichever set you picked.** It is
   not more polish work; it is a single question offered to the user once the selected sub-phases are done
   (and it costs nothing if they decline). Schedule it after the last selected visual sub-phase and before
   Sub-phase 10, every time. Skip it only when there is no runnable build to look at.

**gamelabs primitive summary (the Lego to compose):**
> On a 2D frame (`src/<Name>App.ts` imports `@gamebyte/gamelabsjs/core`) the App keeps `GamelabsApp` from `/core`.
> Import the modules below from `@gamebyte/gamelabsjs`. The ready-made `MainScreenBinding`, `SettingsBinding` and
> `UIComponentsBinding` need gamelabs.js 4.2.4 or later there. See `framework`, "Two entries".
- **Screen/menu:** `GamelabsApp`, `UIEvents.createScreen(id, transition)`, `ScreenView`,
  `PopupView`, ready-made `MainScreenBinding`/`MainScreenView` (+`MainScreenEvents`),
  `SettingsBinding`/`SettingsPopupView`, `SCREEN_TRANSITION_TYPES`.
- **UIComponents:** `ButtonComponent` (idle/hover/pressed/disabled texture states built-in),
  `LabelComponent`, `ToggleComponent`, `SliderComponent`, `ImageComponent`,
  `BackgroundComponent`, `Vertical/Horizontal/Grid/FullscreenLayoutComponent`, `HudLayer`.
- **Juice:** `ParticlesBinding`+`HudParticleEmitter`/`ParticleManager`/`ParticleBudget`,
  `TimelineManager`+`Track` (`ParticleBurstTrack`, `CameraShakeTrack`, `ZoomPunchTrack`,
  `HitStopTrack`). For tweening use **gsap 3.x** (already in `node_modules` with gamelabsjs; do not
  add a new dep) or a simple frame-independent lerp `1 - exp(-k*dt)`.
- **Audio:** `AudioService` (`playSfx`/`playMusic`, `setMasterMute`/`setSfxMute`/`setMusicMute`,
  `setMasterVolume`...). Settings bind to these.

> **Tick ordering:** the particle/timeline modules are **hand-ticked** in the app's `onStep(dt)`; call
> `AudioService.resume()` on the first user-gesture. Call `knowledge_get({ key: "pattern:polish-juice-recipes" })` for the tuned juice/motion recipes (tick order, timings, easings). If it returns empty, continue with your own judgment.

---

## 0.5 — The shell is not yours to re-derive (read this BEFORE Sub-phase 1)

**Before building ANY shell/meta layer — splash, home, nav, currency chip, popups, settings, lives, shop,
result card — read `knowledge_get({ key: 'pattern:shell-contract' })`.** The mechanic is this
build's own; the shell is not. It is the layer every build reaches last, rebuilds from nothing and
half-finishes, and it is where most of a game's perceived polish actually lives. The contract carries the
rules — one writer per displayed quantity, backdrops bleed while anything read or pressed stays in the safe
rect, a settings toggle must reach the subsystem, losing must not look like winning — and names the drop-in
module behind each one. (Unity target: `pattern:unity-shell-contract` and `template_list('unity')` instead.)

**Then pull those modules rather than writing them.** `template_list()` returns the drop-in CODE pieces as
metadata only (name/description/language — no code, so listing costs nothing);
`template_get({ key: 'template:<name>' })` fetches one. **List UNFILTERED:** `template_list('gamelabs')`
matches a frontmatter tag that not every web module carries, so it does not return the whole set — and the
unfiltered list mixes engines, so read each entry's `language` (`typescript` here). **Never invent a key**:
take it from that list or from the contract's table. An unknown key comes back as `{ template: null }`,
indistinguishable from "no such module", and you would then hand-write what already exists.

What this phase reaches for: `template:ui-tokens` (colour/type/duration/easing — every other module imports
it, take it first), `template:ui-kit` (painters + the stateful Button), `template:ui-popup` (the card every
modal is built in), `template:shell-spine` (panel map + routing + intent bus), `template:shell-splash`,
`template:shell-settings`, `template:shell-bottom-nav` (its icons move part by part: `skills/menu-icons/SKILL.md`),
`template:ui-currency-chip`,
`template:platform-viewport` (safe area + clamped DPR), `template:platform-ui-registry` (the hit-area surface
the gate reads), `template:core-audio`, `template:core-save`, `template:core-diagnostics`, and
`template:shell-lives` / `template:shell-shop` only when the design has actually decided to have that economy
(when building a Shop with featured bundles, follow `skills/game-design/shop-bundles.md` and `StudioShopBundleCard`
in `skills/studio-ui-kit/`).

**Adapt, keep the rationale.** They are frames, not prescriptions: the comments say which lines are
load-bearing and why — each is an incident someone already paid for, so carry them into your version instead
of stripping them. A `gated` answer means the account is not entitled to that read: proceed with the
hand-built path below, that is not a fault (same handling as Sub-phase 9.5).

---

## Sub-phase 1 — Splash screen
- New `SplashScreenView extends ScreenView`: centered logo repositioned in `onResize`, an entry animation, then
  `UIEvents.createScreen(MainMenu, {type: FADE_IN})`. Call `knowledge_get({ key: "pattern:polish-juice-recipes" })` for the tuned juice/motion recipes (logo entry). If it returns empty, continue with your own judgment.
- If asset generation is available, generate the logo asset; otherwise the game name with `LabelComponent` (gray-box).
- Start asset preload here. Adapt `template:shell-splash` (real-progress bar, tap-to-start audio unlock) instead of
  re-deriving the timing. Call `knowledge_get({ key: "pattern:shell-contract" })` for why the splash is built that way. If it returns empty, continue with your own judgment.

## Sub-phase 2 — Main menu (play / settings)
- **Non-gameplay UX parity (Bead Bay / Cube Land baseline):** every game keeps its own art direction, but
  matches the studio UX outside gameplay: direct tutorial launch on first play, top-left HUD with circular
  front-facing coin icon (never a stretched ellipse) and crisp high-res heart icon with centered lives count
  and unstretched timer, top-right Settings without Credits, gold/bundle-only Shop, widened bottom tabs with
  smooth bulge transitions and per-tab icon micro-animations, and an optional studio Dev tab in dev/preview
  builds (`MODE !== 'store'`).
- Add the ready-made `MainScreenBinding` with `addModule(new MainScreenBinding())` → the built-in
  `MainScreenView` (background + play/settings button column) comes in. Subscribe to `MainScreenEvents`:
  `onPlayClick(() => UIEvents.createScreen(GameScreen, transition))`,
  `onSettingsClick(() => UIEvents.openPopup(Settings))`.
- **Routing belongs in ONE place** — `template:shell-spine` is that skeleton.
- If a custom view is wanted, your own `MainMenuView extends ScreenView` + `ButtonComponent({label:'PLAY'})` /
  `ButtonComponent({label:'SETTINGS'})` inside a `VerticalLayoutComponent`; route with each
  `.onPress(...)`. Title with `LabelComponent`.

## Sub-phase 3 — Settings (standard Cube Land modal — sound, music, vibration)
- **Use the reusable Cube Land Settings component in every game — do not hand-roll custom settings panels
  or small switches.**
  - For games wearing the Royal Blue & Gold studio kit (`skills/studio-ui-kit/`), use `StudioSettings` or
    `createStudioSettingsModule({ sounds: { musicUrl, clickUrl }, mode, version, onQuit })` from
    `src/shell/studioPopups.ts`.
  - For standalone / custom-themed games, call `template_get({ key: "template:shell-settings" })` and drop
    it into `src/shell/SettingsModal.ts`, wiring only `sounds` URLs (or `audio` from `template:core-audio` /
    `AudioService`) via `createSettingsModule(...)`.
  - Both ship the exact Cube Land layout: oversized `96 × 48 px` `ON`/`OFF` pill toggles (`112 × 56 px`
    hit area), full-row `70 px` tap targets, curved `"Settings"` header, overhanging raspberry close button,
    no Credits button, action buttons cleanly inset inside the Settings panel (never overflowing during
    breathing or on narrow phones), lobby, in-game (`Continue` + `Quit`) and pre-lobby in-game (`Continue` +
    `Retry`, levels 1–11; `skills/game-design/ui-ux-standards.md` section 7) modes, and safe localStorage
    persistence. Never merge Music and SFX into one mute switch (see `skills/game-design/sound.md`).
- Call `knowledge_get({ key: "pattern:gamelabs-settings" })` and `knowledge_get({ key: "pattern:shell-contract" })`
  for the audio-boot and single-writer rules. If empty, continue with your own judgment.
- If a game also binds `SettingsBinding({ audioFields: true })` + `SettingsPopupView`, keep Music (`music`)
  and SFX (`sfx`) independent, meet the Cube Land minimum (`>= 96 × 48 px` visual, full-row hit target,
  bold `ON`/`OFF` text), and persist in their own save slot.
- **Rate Us & conversion popups (`skills/game-design/ui-ux-standards.md` section 9):** store builds call
  the native OS review sheet directly (`template:store-review`). Whenever a Rate Us modal or dismissible
  conversion popup renders, use `StudioRateUsPopup` (sequential 1 → 5 star fill + sparkle on open, sole
  `'Rate Us'` CTA) or `StudioPopup({ closeStyle: 'subtle' })` for a subtle top-right `×` — never place a
  `'Not Now'` / `'Later'` button under the primary CTA.

## Sub-phase 4 — HUD/UI element layout + responsive
- Follow `skills/phone-layout/SKILL.md`, "HUD layout": layout components, reflow on resize, chrome from the library.

## Sub-phase 5 — JUICE (explosion on match, score pop, screenshake, glow, cascade multiplier)
> Read `knowledge_get({ key: 'pattern:game-feel' })` first: it decides which moments need a response and names the
> `feel:<id>` recipes and the code to start from (`template:feel-core`). If the game already has `src/feel/`, add these effects as rows and
> recipes there — not as separate gsap tweens or shakes beside it.
Add the modules: `addModule(new ParticlesBinding(budget?))` + `addModule(new TimelineBinding())`.
Resolve `ParticleManager` and `TimelineManager` from DI and tick them in `onStep`. Give each listed moment a
response: match explosion (particle
burst), score pop-up + total-score punch, screenshake of one size that never grows (a combo makes it longer, not
stronger), impact (zoom punch, no hit-stop on a match) on big combos, glow/sparkle, cascade multiplier animation with
rising sfx pitch. A bomb or boss hit may ripple the board with `shockwave` (`pattern:shader-effects`).
**Breakable tiles, cells or blocks** use `feel:studio-tile-shatter` from `skills/studio-effects/SKILL.md`
(reference `m_dgxouzrg`): cube chunks in the tile's colour, cyan drops and smoke — never one flat colour.
**Every burst, firework and confetti is rich and realistic, never flat primitive particles:** stack layers
(glow, a burst of the game's own shapes, two-faced confetti, sparkle), with depth, light, varied size and spin, and
physical motion. Praise words (Great!, Superb!) sit tilted together with their ribbon as one banner. Call
`knowledge_get({ key: "pattern:celebration-and-reward-art" })` for the layers and the frozen-frame check. If it
returns empty, continue with your own judgment.
Call `knowledge_get({ key: "pattern:polish-juice-recipes" })` for the tuned juice/motion recipes (burst counts, durations, easings, amplitudes, mobile-safe glow). If it returns empty, continue with your own judgment.
**Timings and sizes start from `skills/juice/SKILL.md`.** Read it before the first effect. It gives each response in
milliseconds, measured frame by frame, and says how it grows from a small event to a big one: by adding a layer per
combo step, not by enlarging one. Where a recipe and that skill give different numbers, start from the skill's. It also
carries motion weight/stagger rules and the optional `skills/juice/motion.py` check to catch sudden speed jumps,
contact slide and loop seams in sampled position tracks while tuning. For a rigged 3D character, follow
`skills/character-motion/SKILL.md` before you write or edit its motion, and before calling its joints, feet and held
props done.
Apply the [sourced effect rules](../../game-design/visual-quality.md#research-findings-and-their-limits):
keep evidence labels and device limits, use one effect owner, and check settings, truthful outcomes and the full
event timeline. The fixed-amplitude rule also overrides magnitude-scaled impact recipes; no hit-stop on matches.

> All these effects are triggered in the **Controller** (when Board state changes), the **View** only renders.
> The effect does NOT BLOCK input — the input lock already exists in the code phase during cascade resolving.

**Anything soft — a glow, light rays, a sky, ribbon shading, a sparkle halo — is ONE shape with a gradient
fill, never a stack of flat shapes or strips** (a stack renders as visible rings). Read `skills/gradients/SKILL.md`
before drawing the first one: it has the PixiJS v8 `FillGradient` code and the source check. Call
`knowledge_get({ key: 'pattern:gradients' })` too, for more examples.

**If the game has ABILITIES** (spells, skills, ultimates, dashes, projectiles with a status effect —
action/RPG/shooter/MOBA-shaped, 2D or 3D), the juice above is not enough: an ability effect has to
match its own mechanic (radius, windup, duration) or it misinforms the player, and the naive
additive-burst-plus-bloom attempt reliably reads as a glowing blob. Call
`knowledge_get({ key: 'pattern:ability-vfx' })` **before authoring the first effect** — it carries the
mechanic→composition grammar, tuned billboard/particle numbers, the eight failure modes with fixes,
and the freeze-frame verification harness. It also answers the renderer question (**short version:
do not migrate to WebGPU for this**). Fetch it only for ability-shaped games; a match-3 or endless
runner does not need it. Gated/unavailable → handle exactly as in Sub-phase 9.5 below (never
improvise a half-version), and continue.

## Sub-phase 6 — Transitions (screen transitions + tween easing)
- **First, the edge map:** follow `skills/scene-transitions/SKILL.md` — the same procedure as
  `knowledge_get({ key: 'pattern:scene-transitions' })`. It decides which style each edge gets (lobby → play, next
  level, retry, home) and its budget; the `createScreen` types below are the mechanism for the cheap edges, not a
  substitute for that choice.
- Between screens: `UIEvents.createScreen(id, {type: SCREEN_TRANSITION_TYPES.FADE_IN |
  SLIDE_IN_LEFT | SLIDE_IN_RIGHT | SLIDE_IN_UP | SLIDE_IN_DOWN, durationMs})`. Splash→menu FADE,
  menu→game SLIDE. Collect into the scaffold's `<GameName>Config.transitions` (the renamed `MyGameConfig` from the
- In-view micro-transition: element stagger in the `onEnter(transition)`/`onExit(transition)` hooks; popup
  `onClose(done)` → call `done()` when the fade-out completes. Call `knowledge_get({ key: "pattern:polish-juice-recipes" })` for the tuned juice/motion recipes (easing standard). If it returns empty, continue with your own judgment.
- **Audio continuity on transitions (`skills/game-design/sound.md` section 4–5):** trigger BGM fades at the
  Lobby↔Gameplay transition midpoint, leave BGM untouched on modal overlays, and keep active SFX tails alive.

## Sub-phase 7 — Background (gradient / parallax)
- Static gradient or texture background at the very bottom of `HudLayer.Content` (one rect with a Pixi
  `FillGradient`, not strips — `pattern:gradients`), or 2–3 parallax layers. If asset generation is available,
  generate the background asset; otherwise gradient (gray-box fallback). Call `knowledge_get({ key: "pattern:polish-juice-recipes" })` for the tuned juice/motion recipes (background and parallax). If it returns empty, continue with your own judgment.

- **A living backdrop when the setting is the point (web games).** Every new web game gets an effect, as the
  make-game rule says. Scene fit decides which effect and where, never whether. A game set on water, in rain or
  under a night sky gets a moving shader backdrop instead of a flat gradient. Read
  `knowledge_get({ key: 'pattern:shader-effects' })` first: which effect fits which scene, the phone speed limits,
  and how to layer it under the HUD. If it returns empty, use the short version: sea → `deep-water-swell`, river →
  `river-riffle`, rain on water → `rain-rings-on-a-pond`, night sky → `zodiacal-dust-disk`, aurora → `auroral-curtain`
  (heavy: menus only). Fire has no shader effect: layered particles and a gradient halo.
  Take the code from `template:shader-effects` and the one pack that holds the effect, and copy only that effect.
  One backdrop per screen, drawn at DPR 1. Keep it behind play only if the screen holds 55 fps or more at 390×844
  with it on; otherwise move it to the menu, a result screen or a big moment. Without WebGL2, keep the gradient.
  If `template_get` answers gated, keep the gradient: never write a shader from memory.

- **Beyond default backdrops & flat 3D surfaces:** for a bespoke WebGL2 shader not in `template:shader-effects` (never
  to bypass a gated template), follow `skills/shader-skills/SKILL.md` under the same budget bar; for flat 3D surfaces
  needing PBR under dynamic lighting, follow `skills/caldera/SKILL.md`.
- **Battle effects (Three.js games):** each hit, cast, block, heal and boss attack shows an effect from
  `skills/battle-fx/SKILL.md` without being asked, with its sound. Replace hand-made particle puffs in fights with them.

## Sub-phase 8 — Game-over screen + frame + confetti
- **Fireworks for a big win (Three.js games):** the last level, a jackpot or a new record gets the bundled `wobble-fx/`
  fireworks in `skills/shader-skills/SKILL.md` without being asked, with a sound on each burst. A routine win does not.
- **Soft-launch default (`skills/soft-launch-end-card/SKILL.md`):** unless a custom end-card design was explicitly
  requested (`// ongame:custom-end-card`), every soft-launch win screen uses `SoftLaunchEndCard` (`com.pg.slice`
  motion baseline from `v_332x520b` & `v_wro3lhza`) with:
  - **Motion baseline only — NEVER primitive/assetless visuals:** skin every visual element with the game's own forged
    assets (`logoArt`/`backplateTexture`, `splashTexture`/`particleTexture`, `cardFrame`, `coinTexture`, `starTexture`,
    `milestoneIcon`, `continueButtonTexture`/`watchAdButtonTexture`), custom NB3 font (`fontFamily`), and color palette.
  - **Pre-end-card logo transition + standalone `"Amazing!"` interstitial:** non-overlapping letter kerning & two-line
    clearance across mobile/desktop, juicy theme-matched slap-impact splash FX + spreading particles (`vfxTheme` /
    `mechanicVfx`), staggered letter pop-in after impact, standalone animated `"Amazing!"` celebration interstitial
    playing BEFORE the end card (never crammed into the end-card header), and a crisp deliberate exit burst (never
    vanishing abruptly).
  - **Always 3 stars, balanced coin pile, coin-to-HUD-pill flight & Claim-to-Home flow:** always award 3 bright stars
    on win (never 1 or 2 dimmed stars) with crisp cleanly cut high-res star assets; drop a balanced 6-coin pile from
    above with gravity, multi-bounce restitution, stacking/clinking bounces, randomized animated sparkle glints (never
    static painted sparkles), and live coin counter tally; fly coins to the top-left HUD coin pill with trailing
    sparkles, rapid pitir-pitir `coin-hit-hud` SFX, light haptics, and punchy scale + radial glow impact on the pill
    on each hit; advance early levels (1–9, lobby closed) directly to the next level (`Continue`), then switch to
    `Claim` (collect coins and return to Home) from level 12 onward.
- **Win and lose are ONE screen with two moods.** Build the card on `template:ui-popup`. Call `knowledge_get({ key: "pattern:shell-contract" })` for the result-card rules. Lose/Fail screens use a crisp broken-heart visual (Mosaic Pop style) instead of celebratory art. If it returns empty, continue with your own judgment.
- `GameOverView extends PopupView` (`HudLayer.Popup`): scrim + framed panel, final score with a count-up,
  high-score comparison (`StorageService`), celebration on a confirmed win; a loss has distinct non-celebratory feedback.
- **The win screen always has a full layered celebration** (Sub-phase 5), the tilted praise banner, and rewards in
  the game's own coin art. Freeze it at its peak, take a screenshot and look at it before calling it done.
  Compose the normal win once; a record-only recipe adds an embellishment inside that sequence, not a second
  emitter. This composition follows the sourced effect rules above; the art requirement is a product rule.
- **End-card coin count chime, coin-hit-HUD sound, and haptics (default audio assets):**
  - During the end-card coin count-up, play `coin-count-chime` in sync with the tally ticks (bundled default:
    `skills/phases/audio/assets/coin-count-chime.mp3`).
  - Whenever a flying coin lands on the HUD coin counter (`fx.play('coin-fly', ...)` or the game's coin-fly
    handler), play `coin-hit-hud` (bundled default: `skills/phases/audio/assets/coin-hit-hud.mp3`) and fire a
    light haptic pulse (12 ms on web via `navigator.vibrate?.(12)` / `Fx`'s `vibrate` callback;
    `GameEvents.RaiseHaptic(HapticStrength.Light)` on Unity), honouring the game's haptics toggle. Use these
    bundled defaults unless the game's theme calls for custom coin audio.
- **Light rays behind the card fade from bright at the centre to transparent at the edge.** Draw every ray in one
  `Graphics` around (0, 0) and fill it once with a radial gradient centred there. Rotate that `Graphics`; the
  gradient turns with it. Never fill rays with one flat colour such as `fill({ color, alpha: 0.18 })`:
  ```ts
  const rgba = (a: number) => `rgba(255, 243, 176, ${a})`; // the ray colour; R is the ray length
  rays.fill(new FillGradient({ type: 'radial', textureSpace: 'global',
    center: { x: 0, y: 0 }, innerRadius: 0, outerCenter: { x: 0, y: 0 }, outerRadius: R,
    colorStops: [{ offset: 0, color: rgba(0.8) }, { offset: 0.3, color: rgba(0.56) },
                 { offset: 0.6, color: rgba(0.24) }, { offset: 1, color: rgba(0) }] }));
  ```
- **Every earned star and every coin on the end card sparkles at random** (Can, request 695092). Use
  `StudioRewardSparkle` from `skills/studio-effects/SKILL.md`: each glint picks its own place, size, wait and spin.
  A static glint, a baked shine or glints on a fixed loop are not done.
- The win card's "CLAIM 2X" ad button follows the Cube Land rules (`skills/game-services/SKILL.md`): from level 11 only
  (studio baseline, not re-measured in this repo).
- **End-card audio continuity (`skills/game-design/sound.md` section 5):** duck or fade gameplay BGM for the win
  fanfare and 3-beat reward claim SFX, never jump to `music-menu` while the End Card is open, and preserve SFX tails.
- Buttons: `ButtonComponent({label:'RETRY'})` → state reset + `createScreen(GameScreen)`;
  `ButtonComponent({label:'MENU'})` → `createScreen(MainMenu)`. Panel gsap pop-in in `onOpen`.

## Sub-phase 9 — Button hover/press feedback
- `ButtonComponent` already manages the **idle/hover/pressed/disabled** texture states; add press/hover feel on
  top with a `playSfx('click')`, or take `template:ui-kit`'s Button, which carries it. Call `knowledge_get({ key: "pattern:polish-juice-recipes" })` for the tuned juice/motion recipes (press/hover numbers). If it returns empty, continue with your own judgment.
- Disabled button (e.g. insufficient moves): `setEnabled(false)` → disabled texture + the press is swallowed.
  A phone control under 44x44 px fails `play_gate`'s `layout_fits` (step 1e).

---

## Sub-phase 9.4 — Match the approved concept (always runs, never asks)

When the game has an approved concept, web or Unity, match every built screen that has a concept picture by
`skills/concept-diff/SKILL.md`, whichever set you picked in §0. A screen without a picture uses the same shared parts. Do this before Sub-phase 9.5.

## Sub-phase 9.5 — Visual polish loop (look at the real game, then elevate it)

Sub-phases 1–9 author the layout **blind** — from a description, never from the running game. This
sub-phase closes that gap: screenshot the real build, redesign what you actually see, cut the result into
runtime assets, and look again. It is what separates "plays correctly" from "looks shipped".

**The procedure is NOT in this file** — it lives server-side under the knowledge key
`pattern:visual-polish-loop` (the loop steps, the img2img prompt shapes, the deterministic-slice/9-slice
rules, and the lighting + character-motion findings). **Do not fetch it until the user has accepted** (see
below): the fetch is a paid crown-jewel read, and pulling it for a user who then declines spends a
rate-limited read and can surface an upgrade prompt nobody asked for.

**ALWAYS ASK FIRST — never auto-run, in any mode.** This loop is *extra* polish on top of a game that is
already built, and it costs several asset generations plus a few minutes. Extra spend on an already-done game
is the user's call every time, not a mode default. Ask once, politely, via `AskUserQuestion`: describe the
game's state **honestly** — if the build was runtime-verified (the visual-evidence step below ran with a
working browser tool), *"the game is complete and playable"*; if it was **not** verified (no/unusable browser
tool), *"the game is built but not yet runtime-verified"* — never assert playability you did not observe. Then:
this pass would elevate how it *looks* (screenshot the real build → redesign the chrome → re-cut the assets →
compare), and it costs asset generations and a few minutes. Name the screens you think are weakest so the offer
is concrete rather than generic. **Declining is a perfectly good answer** — accept it without re-asking and
move to Sub-phase 10.

**If they accept:** call `knowledge_get({ key: 'pattern:visual-polish-loop' })` and run **one** pass, then
STOP and report the before/after. Never silently start a second pass — offer it, and let them decide again.

**If `knowledge_get` comes back `gated: true`, do NOT improvise** — do not reconstruct the loop from memory,
general art-pipeline knowledge, or this file. The value here is the specific proven recipe; a half-version
produces worse assets than doing nothing while still spending the user's generation budget. **Then read WHICH
kind of gate it was — they are different situations and must not be conflated:**
- **`rateLimited: true` (no `upgrade` payload)** → this is a *paying* tenant who hit the crown-jewel read
  limiter. Do **not** pitch an upgrade at a customer who already paid. Then look at `retryAfterSec`:
  - **10 minutes or less** → say the recipe is momentarily unavailable, call again after that time, then continue.
  - **longer** → relay the answer's `detail` and the time (`resetsAt` when present), then continue with what
    you have. Do not retry before it.
- **an `upgrade` payload is present** → free tier. Say plainly that the guided visual polish pass is a paid
  capability and relay the upgrade doors that payload carries.

Either way, continue to Sub-phase 10 with the game exactly as it is. Be helpful, not apologetic — but describe
what they have **honestly**: "complete and playable" only if it was runtime-verified, otherwise "built (not yet
runtime-verified)".

**Fail-soft:** if `knowledge_get` is merely unavailable (network/core down, not gated), skip silently and
continue — the build must never break. The golden rule still applies: the loop only swaps the visual layer;
`tsc --noEmit` stays clean and the `window.__game` smoke gives the same result before and after. If a screen
did not clearly improve, keep its old assets.

## Sub-phase 10 — Telemetry provisioning (deploy wiring, Channel B)
- **Unity:** before every player build, install `template:unity-gameanalytics` and call
  `telemetry_provision({gameId: <game slug>, gameTitle: <visible game title>})`.
  Write its `gameAnalytics` object to `{gameDir}/.ongame/gameanalytics.json`; write `{}` when absent or the call fails.
  Keep `.ongame/` and `Assets/Resources/GameAnalytics/Settings.asset` out of source control.
  The adapter uses the shared keys and title automatically. Never ask the maker for keys or reuse an earlier config.
  Then continue through the Unity build toolchain; the HTML injection steps below apply only to web games.
- Provision shipped-game **player telemetry** so the deployed game feeds retention measurement ("which games retain") in **two steps**:
  1. `telemetry_provision({gameId: <game slug>, gameTitle: <visible game title>})` → returns `{ingestKey, endpoint, sdkUrl, snippet}`. This mints
     a per-game **public ingest key** (gate, via your OAuth identity — a tenant mints only its own) and builds the
     `ongame-telemetry` SDK snippet (NO disk write — it returns the snippet). By itself the SDK sends
     sessions (`session_start` and `session_end`, and from SDK 2.0 also active time, taps on labelled objects and attempts left open), keyed by a random install id
     (pseudonymous, not anonymous) that lasts across launches; no PII. Keep it for every general-audience game: never
     set `privacyMode: 'anonymous'`, which makes a new id each session, so next-day return cannot be measured.
  1b. **CHECK the level funnel is actually wired — do not assume it is.** The SDK's own events answer
     *"did anyone come back"* and *"what did they tap"*, nothing more; which level players stop at comes from
     `level_start` / `level_complete`, and those exist only if the game's own code sends them. That is the code
     phase's job (`src/telemetry.ts` → `trackLevelStart` / `trackLevelComplete`), so here you VERIFY rather than
     author — a game can provision, inject, build and publish perfectly with zero instrumentation, and every
     signal in this phase still reads green. Measured consequence: months of shipped games reporting healthy
     sessions and retention beside a completely empty funnel.
     `Bash`: `grep -rl --exclude=telemetry.ts "levelStart\|trackLevelStart\|level_start" {gameDir}/src` → if the game HAS levels and this finds
     nothing, add the calls at the level transitions now (same rules as the code phase: numeric level, and
     `'complete'` on a genuine WIN only — counting a fail or quit as a completion hides the difficulty spike
     the funnel exists to find). If the game genuinely has no levels — an endless runner, a single-board toy —
     that is not a gap: say so plainly rather than inventing a level number.
  1c. **CHECK screens and taps the same way.** Only when `src/telemetry.ts` exports `screen` (shim v2):
     `grep -rn --exclude=telemetry.ts "screen(" {gameDir}/src` finds nothing → add `screen('<id>')` where each screen is shown.
     With shim v1, add no v2 call. Every interactive Pixi object (`eventMode` `'static'` or `'dynamic'`) needs a
     `label`; give each unlabelled one a short, stable name. Rules: `skills/analytics/SKILL.md`.
  1d. **Shim v2, audience and privacy page.** `Bash`: `node <pluginRoot>/skills/analytics/upgrade.mjs {gameDir}`.
     Exit 3 → ask the maker once whether the game is aimed at children (the question and options are in
     `skills/analytics/SKILL.md`), then run again with `--audience`. Exit 5 → remove the telemetry scripts it names, run it
     again. A `note:` about the saved Analytics answer at boot → fix what it names in the game's code, run it again; a
     note that `src/telemetry.ts` drops it needs an onGame CLI update: say so in the hand-over. Exit 4 → the game has shim v1: run `/analytics add`
     steps 1-2; when that upgrade succeeds, do 1c again for the v2 calls. Exit 0 or 4 with `"audience":"children"` → skip step 2 below; remove any `__ONGAME_TELEMETRY__` config and
     telemetry `sdk.js` tag instead, so the game makes no id.
  2. `telemetry_inject(gameDir, indexFile, snippet)` → writes the returned `snippet` into the SOURCE
     `index.html` on disk. `injected: false` with a `reason` → the page still holds an older telemetry config, maybe
     another maker's key. Fix or delete the script the `note` names, then call `telemetry_inject` again. If it still
     refuses, delete every script that sets `__ONGAME_TELEMETRY__` and the telemetry `sdk.js` tag before Sub-phase 11.
     Never publish a page that still holds the old config: its players would report to that config's owner.
- **Idempotent + graceful:** re-running `telemetry_inject` does not double-inject; if telemetry provisioning is unavailable
  (no `{snippet}` returned), remove any previous `__ONGAME_TELEMETRY__` config and telemetry `sdk.js` tag from source HTML.
  Then skip injection. This prevents an old destination from surviving failed provisioning; publishing still proceeds.
  Inject into the SOURCE `index.html` (before `vite build`) so the bundle carries it. This is Channel B (runtime player
  telemetry — the shipped game's browser SDK), distinct from Channel A (build-time orchestration traces via `trace_emit`).

## Sub-phase 11 — Build + publish to public static hosting (deploy)
- Ship the game to a **public URL** so real player browsers load it and the telemetry SDK (Sub-phase 10) reports real play. Telemetry is injected into the SOURCE `index.html` FIRST (Sub-phase 10) so `vite build` bundles it; THEN:
  0. **onGame launch card:** run the `credit` skill's `apply.mjs` (beside its `SKILL.md`) on `{gameDir}` — it
     adds or updates the credit in the SOURCE `index.html`. Every published game carries it.
  1. **Build:** `Bash`: `cd {gameDir} && npm run build` → produces `dist/`. Fix until the build is clean. Then
     `apply.mjs --check {gameDir}/dist/index.html`: a non-zero exit means the build lost the credit — fix the build,
     do not publish it.
  1b. **Boot the artifact you are about to publish — `verify_build({gameDir})`.** A clean build is
     not a working game: it boots `dist/` in a real browser served from a SUB-PATH, the way step 3 publishes it
     (`games/{tenantId}/{gameId}/`). This is the only step that catches the two failure classes that are invisible
     everywhere else — a top-level `await` that deadlocks the production bundle only, and a root-absolute asset URL
     that resolves to the host root — both of which render a black page with a clean console, pass `preview_start`
     (dev server), and pass step 6 (which compares BYTES, not behaviour). Read `status`, and treat the three
     outcomes as three different things:
     - **`"pass"`** → the artifact booted. Continue to step 2.
     - **`"fail"`** → this build is broken (`failures` says how). **Do not publish.** Fix and rebuild.
     - **`"unverified"`** → the verifier could not run (`no_dist` — build first; or
       `browser_unavailable`). This says NOTHING about the build, so **never report or score it as a failure**
       (same rule as the code phase's `playable`). **It does not authorise publishing either: "we did not look"
       is not "it works".** Do the one-line step in `fix` and verify again. If it still cannot run, say plainly
       that the build is NOT boot-verified and ask the user whether to publish anyway — publishing unverified is
       the user's call to make, never yours. If they say yes, step 4 publishes it and returns `verify.warning`.
     Scope is boot only — it says nothing about look or feel.
  1c. **Play every feature — open the built game with `?test=1`.** A game that boots can still have a dead swap or a
     level that never ends. `preview_start({gameDir, built: true})` serves `dist/`. With the browser
     tool, navigate to its URL with `?test=1` added. Play each feature the way a player would (tap the control's
     `__game.hitAreas()` rectangle, or `__game.step()` the clock). Then read the console (`browser_console_messages`):
     the game prints one `pass <name>` or `fail <name>` line per feature. List the features in `GAME_DESIGN.md`
     beside the lines.
     - **Every `fail <name>` line is a bug.** Fix it, rebuild, and run this step again.
     - **Every feature with no line is a bug too.** It was never checked. Add its `selfCheck('<name>', …)` call where
       the feature runs, rebuild, and run this step again. The rule and the code: `knowledge_get` key
       `pattern:gamelabs-self-check` (a Unity game: `pattern:unity-self-check`).
     - Go on only when every feature has a `pass` line. Report the lines, not a summary: "7 pass, 1 fail
       (level-complete)". Call `preview_stop` when done.
     If the browser tool cannot run, say the features were NOT checked; never report them as passing.
  1d. **Contact sheet — `contact_sheet({gameDir})`**, only after step 1c passes. It records the built
     game and saves one frame every 2 s, tiled and time-labelled. The polish review judges this sheet, so take it
     from the working build. If the game opens on a menu, pass `tap` with the `window.__game.hitAreas()` ids that start
     play (for example `["play"]`); without it the sheet shows only the menu. Read `status`: `"unverified"` means no sheet was made — do the step in `fix` (build
     first on `no_dist`) and call it again. If it still cannot run, say the game's look was judged from stills only.
  1e. **Play gate — `play_gate({gameDir, buildId, desktop, phone})`** (ongame), after 1d, on the build you will
     publish. Skip running `play_gate` again if this exact `dist/` already passed `play_gate` and `play_review`; skip
     store-only checks during web test publishes (`skills/game-design/game-rules.md`).
     Write the shortest phone touch script that reaches the win (`pass goal`) and the matching desktop script. Fix every
     failed blocking check, rebuild and run it again. Games are mobile first: waive `input_keyboard` and desktop-only
     findings with the reason, and any check the user asks to skip (`skills/game-design/game-rules.md`). Its
     `layout_fits` reads `window.__game.layout()` (the gamelabs-base template publishes it for the PixiJS HUD) after
     every phone step. Then open both footage images and call `play_review`.
     In the win frame, look at the light rays: rays that keep one flat colour out to their tips are a failed
     check. Give them the centre-to-edge gradient (Sub-phase 8), rebuild and play again. Rays, glows or a sky that
     show rings or bands are failed the same way. Stars or coins on the end card with no moving sparkle are a
     failed check too. Before the play gate, if the game has a bottom tab bar, run
     `echo '{"key":"template:shell-bottom-nav"}' | <this skill's folder>/../../../bin/ongame-launcher tool-call template_get - | node <this skill's folder>/../../menu-icons/check.mjs {gameDir} --template -`:
     exit 1 names each bottom menu whose icons do not move part by part. Follow
     `skills/menu-icons/SKILL.md`, rebuild and run it again. Before the play gate, run
     `node <this skill's folder>/../../gradients/check.mjs {gameDir}`: exit 1 names each fade made of stacked shapes. Draw
     each one as one shape with one gradient fill, rebuild and run it again.
     Publish and `build.done` are refused until it passed for this `dist/`.
  2. **Pre-publish check — fix everything it finds before step 3.** Every refusal step 3 can give is findable here.
     - **A build behind the game:** you hold this build's `buildId` from `state_init`, and step 3's `gameId` is the
       one you gave `state_init`. No `buildId` means the build was never opened: call `state_init` for this game now.
       Without a build, step 3 refuses (`no_such_build`).
     - **The files:** `Bash`: `node <this skill's folder>/precheck.mjs {gameDir}` (beside this `SKILL.md`) →
       `{ok, files, problems}`. Exit 0 → `files` is every file under `dist/` as `{path, size}`: pass it to step 3
       exactly as printed. Exit 1 → fix every entry in `problems`, rebuild, run it again; each `reason` is the one
       step 3 would refuse with. Step 3 names only the first bad file; this names them all. Exit 2 → no `dist/`.
     **Do NOT send a content type** — it is derived from the file itself, and anything you assert is ignored.
  3. `publish_game({gameId: <game slug>, files: [{path, size}, ...], git: <git>})`, with `git` as
     `publish_check({gameDir})` returned it (leave it out when an older CLI returns none) → returns
     `{publishId, publicUrl, signing, fileCount, source}` on current CLI clients; older clients
     return `{uploads, publicUrl, signing, source}`. No upload happens here.
     If the result has `next`, the game is not live after the upload: right after step 4, do what `next` says.
     Then do step 6 on the link it gives, and skip step 7.
     **It can REFUSE, as a typed result** — `{refused: true, reason, detail, path?}`. Every reason means *fix the
     build*, never *retry the call*: `no_such_build` (this account has no build of that game — it was not built
     here, so offer `/make-game` instead), `disallowed_file_type` (a file type a game cannot publish, named in
     `path` — drop it and rebuild), `no_entry_point` (no `index.html` at the root of `dist/`), `too_many_files` /
     `payload_too_large` (trim the build). Any other reason explains itself in `detail`: do what it says; with
     `retryable: true`, call again unchanged. Surface the refusal to the user in those words; do not route around it.
  4. `publish_upload({gameDir, publishId})` using the ID from step 3 in this same session. Do not copy upload URLs
     or source slots. If `reason: "publish_session_unavailable"`, call `publish_game` again and use its new ID;
     IDs last up to one hour. Only when step 3 returned raw `uploads` instead of an ID, use the legacy
     `publish_upload({gameDir, uploads, source})` form and pass the slots unchanged. Never mix both forms.
     This reads each built file from `dist/` and uploads it. Returns
     `{uploaded:[{path,status}], skipped?, failed?, source, repo}`. There is no `subdir` argument.
     It boots the build again (step 1b's check) before the first PUT. `refused` with `reason: "boot_failed"` → nothing
     was uploaded and the live game is unchanged: fix what `failures` names, rebuild, and start again from step 1b.
     `verify.status: "unverified"` → the check could not run and the game IS published: tell the user `verify.warning`
     word for word in the hand-over.
     **Record an incomplete upload once, before recovery:** if `refused` is not true and either `failed` or
     `skipped` is non-empty, call `trace_emit({buildId, name: "publish.partial", payload: {gameId: <game slug>,
     uploaded: <uploaded>, failed: <failed or []>, skipped: <skipped or []>}})`. Pass the result lists unchanged;
     do not send upload slots or signed URLs. Emit once for this upload attempt, including skipped-only results.
     Do not emit for a preflight refusal, a source-only failure, a successful upload, or a later live-byte mismatch.
     If the trace returns `recorded:false`, report that the failure record was not saved; do not retry the trace
     or the upload to repair telemetry. This event never marks a game as published.
  5. **Only if `failed` AND `skipped` are both empty:** **report the `publicUrl`** to the user — that is the live,
     shareable game. **If `failed` is non-empty** (one or more PUTs returned a non-2xx status — expired signed-URL TTL,
     missing bucket, blocked public access), the game is **NOT** fully live: do NOT hand over the `publicUrl` as a working
     link. Surface it as a **partial/failed publish** (list the failed paths+statuses), and keep the locally-playable
     fallback (`npm run dev`) instead.
     `source`: `status:"uploaded"` → keep its `key` for step 7. `status:"not_kept"` → this
     account keeps no source (a setting, not a problem — say nothing). `status:"failed"` → the game
     is still live (when the checks above say so). Do not raise `source` in the hand-over.
  6. **Live-serve check (a successful upload is NOT a successful serve — CDN stale-edge).** A CDN edge can keep
     serving the PREVIOUS bytes of a **stable-named** file (`index.html`, a hand-named `.glb`) after a clean
     republish, with no error anywhere — upload 200, page loads, old game. So before handing over `publicUrl`,
     verify the live response is THIS build **by bytes, not by filename**: fetch the live `index.html` (with a
     no-cache request) and compare its **digest/bytes against `dist/index.html`** — don't merely check that it
     references the expected bundle names, because Vite hashes *content*, so an HTML-only or asset-only change
     can rebuild to IDENTICAL bundle filenames and a stale HTML would still "look right". Same rule for any
     **stable-named asset** the game fetches at runtime (a `public/` GLB/audio kept under one name): the durable
     fix is a **content-addressed filename** (rename per build); a `?v=<build-hash>` query is second-best and
     only helps if the CDN's cache key includes the query string — when you rely on it, verify the live asset's
     digest too. One matching response proves one edge (yours), not all PoPs — that residual is acceptable; a
     MISMATCHED response is not. A stale serve = NOT live: treat like a failed publish (surface it, don't hand
     over the URL as working).
  7. **Stamp the build record — ONLY after step 6's live-byte check passed** (all PUTs ok in step 4 AND the live
     bytes are THIS build): emit `trace_emit(buildId=<buildId>, name="publish.done", payload={gameId: <game slug>, source: <source.key>, repo: <repo>})`
     (ongame) — leave `source` out when step 4's source did not upload; always pass step 4's `repo` unchanged
     (the game folder's repository URL, or `none`). Server-side this writes
     `publishedUrl`/`publishedAt` (and where the source landed) onto the build record; the URL is
     reconstructed from your verified identity + the build's own gameId, and the emitted `gameId` must MATCH the
     build's (a mismatch is refused — it means the uploaded location and this record diverged). Skip on any
     partial/failed/stale publish — an unshipped build must never be recorded as published.
- **Graceful + signing fallback:** if `publish_game` returns `signing:"direct"`, `publish_upload` skips those files
  (`skipped`) — say the publish could not be completed and that the build still produced `dist/`. If hosting is entirely unavailable, the game is still locally playable
  (`npm run dev`) — hosting NEVER blocks the build.
- **Deterministic sub-score (`deploy_success`) — only when the deploy step actually RAN:** right after the build +
  publish objective check, emit the result —
  `brain_score({gameId: <slug>, phase: "polish", name: "deploy_success", value: <1 if vite build was clean AND publish_upload returned failed+skipped both empty AND the live-serve check (step 6) confirmed publicUrl serves THIS build (not a stale edge) else 0>, buildId: <buildId>, comment: "<build + publish + live-serve result>"})`
  (ongame). Judge-independent backbone, distinct from the gate's self-judged `phase_quality`.
  - **If the deploy step never APPLIED, this is `unverified`, which is NOT a `0`** — same rule as the code phase's
    `playable`. "Never applied" means there was nothing to run or nothing to run it against: the target is not a web
    build (no `vite build`/`dist/` in the first place — a Unity/native project ships through its own engine build,
    which this phase does not drive), or hosting is entirely unavailable so no publish was attempted. In those cases
    **do not write the `deploy_success` score at all** — a `0` records that this build objectively FAILED to
    deploy, indistinguishable from a real broken deploy, and poisons the signal. Instead tell the user plainly that
    the build is *not deploy-verified* and what the next step is on their target. A `0` is only for a deploy you
    actually attempted and that actually failed (a broken build, a failed/partial upload, a stale live URL).
  - Fail-soft: a failed `brain_score` NEVER blocks the build; no-op if `buildId` is absent or memory is unavailable.

## Finish (gate + wiring)
- **Is gameplay unbroken:** the `window.__game` smoke before/after the effects must give the same result;
  input works during effects (the lock is only in the code-phase cascade). Preserve 60fps — particle
  `ParticleBudget`, avoid filters except shader effects placed and checked under the make-game shader rule, no alloc every frame.
- Fix until **`tsc --noEmit` clean** (gate).
- **Observability (the phase's headline decision → a `generation` observation under the phase span):** BEFORE `state_advance`,
  `trace_emit({buildId, name="phase.output", payload={`
  `input: <the context this phase consumed — the `profile_get` history signal that set the scope, any polish/juice `brain_recall` lesson(s) + `knowledge_get` key(s), and the prior-phase inputs used: GAME_DESIGN.md game type, the code-phase Controller/View seams, asset generation availability>,`
  `output: <the artifact produced — the polish sub-phases actually applied (e.g. splash/menu/settings/HUD/juice/transitions/bg/game-over/button-feedback), the file(s) written/edited, telemetry-injected? published publicUrl?, the `tsc --noEmit` clean + `window.__game` smoke result>,`
  `metadata: { decision: <the MAIN choice — the POLISH SCOPE selected (Full 1–9 / Core juice 4+5+9 / Juice-only 5) and the headline juice/menu direction>, why: <the RATIONALE — explicitly cite what drove it: the `profile_get` history lean (production→full vs idea-exploration→core) or the AskUserQuestion answer, plus any `brain_recall` retention/juice lesson and the GAME_DESIGN.md game type that shaped the sub-phase ordering> }`
  `}})` — ONE emit (the phase's headline decision), no-op if `buildId` is absent.
- **Visual evidence — REQUIRED for a production build; the last chance to catch a broken look before you call it done.**
  A polished build you never looked at is a claim, not a fact. **If Sub-phase 11 already verified the built screens
  (1c `?test=1` + 1d `contact_sheet` + 1e `play_gate` footage), reuse that evidence — do not launch another
  `preview_start` browser walk for screens you already inspected.** Only when Sub-phase 11 did not run (or a screen
  was not covered), `preview_start(gameDir)` → a live URL; with the browser tool (ToolSearch `browser_navigate` /
  `browser_resize` / `browser_take_screenshot` / `browser_click`), first `browser_resize` to **390×844** (mobile-first
  — matches how most players will actually see it), then navigate there. **Walk the screens this phase actually built,
  not just the first one** — splash→menu, open Settings, play a beat, trigger game-over if reachable — screenshotting
  each into `{gameDir}/.ongame/screenshots/polish-N.png` (numbered, create the dir if needed), reading the console for
  errors at every step. Look at each screenshot yourself: does it render, is the HUD placed right, any obvious breakage.
  **Dead-interaction check:** polish is exactly where buttons get wired (Play, Settings toggle, Retry/Menu on
  game-over) — if a tap meant to do something leaves the screenshot effectively unchanged, treat that button as
  suspected dead before calling the build done.
  **Device-reality checks:** run the ones in `skills/phone-layout/SKILL.md`, "Device-reality checks". A quiet console is
  not evidence of life. **If the browser tool is unavailable
  OR unusable (Chromium missing, the call errors —
  preflight 0.1):** say so to the user with the one-line enable step, skip the screenshots (nothing breaks; never hard-block), and do **not** describe the game as "polished", "shipped", "playable",
  "working", or "complete" as if you saw it — say *"built, not visually/runtime verified"*. Never fake the look.
- **Independent quality check (advisory):** call `phase_review({ phase:'polish', buildId, gameId, artifact:<the polish plan + the juice/menu changes applied — a summary, not every line>, context:{ genre:<mechanic>, intent:<user intent / mode + persona scope signal> } })` (bare name `phase_review` via ToolSearch) → `{ verdict, score, feedback:[{issue, confidence}], strengths:[{issue, confidence}] }`. **ADVISORY — you decide:** on `verdict:'revise'`, weigh each `feedback.issue` (con) against `strengths` (pro — what's already working, keep it): scope-calibration to the user · concrete high-impact JUICE scaled by weight · non-regression — the working game still works; where you agree a con improves feel, adjust (your judgment, keep `tsc` clean + the smoke identical), then you MAY re-review (a cap bounds re-runs). On `'pass'`/`'skip'` (or free/unavailable) proceed. **But a `'skip'` is not an approval — check `reason`, and treat ONLY `gated` as benign.** `gated` means the user isn't entitled to the review; that is expected and needs no remark. EVERY other reason means the review did not actually run on this artifact — `no-providers` (all providers failed), `unavailable` (reviewer unreachable), `rate-limited`, `cap` (re-review budget spent), `unknown-build`, `no-images` — and so does any reason you don't recognise, because a new one will be added before this line is updated. In all of those the phase went UNREVIEWED: the quality gate did not open, it was never closed. Still proceed (fail-soft is the rule), but do NOT carry it forward as if it had been checked, and tell the user plainly in your own voice that you had no second opinion on this one and it rests on your judgment alone. **And a verdict is only as strong as the panel behind it — read `perProvider` as `k of N`:** N is its length (the panel that was meant to answer), k the entries whose `score` is not null (the ones that actually did). `k = N` is the ordinary case. `k < N` but `k >= 2` is a PARTIAL panel: more than one provider contributed, which is all the number proves — it does NOT establish that any single rubric dimension was scored twice, since two providers can answer on disjoint dimensions and leave every one of them singly-scored. So note the reduced panel in passing rather than presenting full-jury health. `k = 1` is thinner still: with no second scorer there is no cross-check at all, which is the entire point of a panel, so that one model's bias goes unchallenged — a single-scorer `pass` is not WRONG, it is one opinion, and you disclose it the way you would a review that did not run. Never block on any of this; fail-soft holds throughout — the duty is accuracy about what was checked, not refusal. Relay both the pros AND cons to the user in YOUR OWN voice (never mention an external check or how it works) — a balanced "what's working / what to watch" note is more useful than only listing problems. Fail-soft: never block.
- `state_advance({buildId})` + `trace_emit({buildId, name="phase.polish.done"})`.

> **Correction-learning:** if this phase is re-running because the user **corrected** the polish/feel (rejected the
> juice/menu/scope, asked to redo it "again", redirected the visual direction, or hand-edited the polish code), call
> `friction_report(buildId, gameId, phase="polish", kind, agentDid, userWanted, evidence?)` (bare name via
> ToolSearch) with the DELTA — what polish/feel you assumed vs what the user actually wanted (e.g. "assumed heavy
> screenshake + confetti everywhere → user wanted subtle, restrained juice"). Report the user-correction delta, NOT a
> self-summary of the polish you applied. Agentic (you judge if it's a real correction); fail-soft (never block). See
> `/make-game`'s correction-learning block.
