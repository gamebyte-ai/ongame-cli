# Changelog

## 1.7.189 — 2027-01-02

- **75 ready-made battle effects (`skills/battle-fx`):** a Three.js game with fights or spells now gets finished explosions,
  bolts, beams, shields, slashes, heals, smoke, portals and attack warnings without you asking. They are bundled, so they
  need no download. Each one is made on the loading screen and reused, so a hit does not stutter.
- **Trees, liquid, random maps and quick sounds (`skills/game-parts`):** the agent can grow trees and bushes, add liquid
  that follows the finger, build road and dungeon maps that always fit together, and play prototype sounds without files.
  The same page names eight checked libraries for physics, joysticks, cameras, online play and more, each with its licence.

## 1.7.188 — 2027-01-02

- **Enemies show where they are hit (`skills/shader-skills`):** a Three.js game with enemies, a boss or targets now gets a
  ready-made effect without you asking. A hit leaves a hole and the enemy flinches. After enough hits a limb comes off
  and falls. It works on rigged models without changing them. A new page tells the agent how to build chunks, slicing,
  slime and crawling when your concept shows them.

## 1.7.187 — 2026-12-31

- **A store build can carry its account's must-haves (`skills/store-build`):** when onGame lists must-haves for your
  account, the agent adds them to every store build and `store-check.mjs` fails while one is missing. An account without
  such a list sees no change and no new question.

## 1.7.186 — 2026-12-31

- **A game that leaves a puzzle genre keeps its ads and No Ads offer until you decide (`skills/game-services`):** when a
  game installed as `puzzle` or its kind is installed again as another genre, the installer now stops until the config
  says what the forced ads and the No Ads offer do. Games already installed keep what they have.

## 1.7.185 — 2026-12-31

- **An upgrade no longer hides the No Ads offer unseen (`skills/game-services`):** when a game from before genres is
  installed again as a genre that is not a puzzle kind, the installer now stops until the config says from which level
  the No Ads offer shows, or that it stays hidden. Games already installed keep what they have.

## 1.7.184 — 2026-12-31

- **More genres start with their own ad numbers (`skills/game-services`):** shooter, tower, cooking, idle, destruction and
  conquest games now start with the first forced ad and the gap that fit their genre. The guide also lists what similar
  games do for 15 genres, puzzle kinds included, with prices and the number of games behind each range. A number that is
  not known stays open, and the agent proposes one to you. Games already installed keep the ads they have.

## 1.7.183 — 2026-12-30

- **A lesson that does not help stops coming back (`commands/make-game.md`, `skills/phases/code`):** the agent now also
  reports when a game that used a lesson failed its review or play. A lesson that fails in many games is no longer
  handed to new games. One bad game never removes a lesson.

## 1.7.182 — 2026-12-30

- **Ready-made water, snow and fireworks (`skills/shader-skills`):** Three.js games now get finished effects without you
  asking. Water comes in nine looks, from realistic to cartoon, lava and ice, with splashes and floating things. Snow keeps footprints
  and tracks. Fireworks play over a night sky or over the game for a big win. Each has a lighter setting for phones. They
  are adapted from the MIT-licensed wobble-fx.

## 1.7.181 — 2026-12-30

- **Three new realistic ground surfaces (`skills/caldera`):** pebbles in sand, dry cracked mud and dark cracked rock for
  3D games. They repeat without an edge, and each seed gives a new variation. The 120 older surfaces look the same and
  grow 15 to 20% faster.

## 1.7.180 — 2026-12-30

- **Ad and pack numbers now belong to a genre (`skills/game-services`):** a puzzle game keeps today's numbers. A game of
  another genre no longer gets them. It shows no forced ads until its owner sets numbers for its own genre. The game
  lessons now tell the agent to research and propose those numbers. The installer now asks for `genre` in the config.
  Games already installed keep their ads as they are.

## 1.7.179 — 2026-12-30

- **Every screen is matched to the approved concept as a standard step (`skills/concept-diff`):** onGame now measures
  the concept's buttons, panels, bottom menu, ribbons, letters, icons and coins before it builds the UI kit. It then
  compares each built screen on zoomed parts and fixes what differs, for web and Unity games. You do not have to ask.
  It lists what the concept draws wrong and skips it. The concept's own letters now come before the default font.

## 1.7.178 — 2026-12-30

- **New games pick mechanics that make them fun (`skills/game-design/mechanics.md`):** a short menu of 15 mechanics, such
  as risk against reward, a combo timer and a real near miss on the fail screen. Each says when it fits, how to build it
  for touch, a starting guess to tune and the mistake to avoid. The concept step picks 1 to 3 that fit the core loop and
  writes them in the design doc. Your request always comes first.

## 1.7.177 — 2026-12-29

- **A busy account is waited out (`skills/phases/polish`):** when onGame says how long to wait, the polish step waits a
  short time and calls again. It tells you the time when the wait is long.

## 1.7.176 — 2026-12-28

- **Firebase event mirroring sends unless consent is denied (`skills/game-services`):** `mirror()` in the analytics
  package now forwards events when onGame consent is `unknown` or `granted`, and skips mirroring only on `denied`.

## 1.7.175 — 2026-12-27

- **Boots that keep their shape (`skills/character-motion`):** the fault table now names why a boot or heel stretches in
  each step, and how to repair the weights.
- **Ankles that fold too far (`skills/character-motion`):** the fault table now has a row for an ankle that closes over
  a flat sole, with the likely cause (inferred, not measured) and the clip repair to try.

## 1.7.174 — 2026-12-27

- **Character motion is built right before it is checked (`skills/character-motion`, `skills/juice`):** the skill now
  starts with how to write a clip: sourced gait numbers for walk, jog, run and sprint, joint limits, planted feet, and
  body and arm timing. `skin-probe.mjs` can follow any bone, and `motion.py --loop` now judges joint angles and moving
  feet correctly.

## 1.7.173 — 2026-12-27

- **One install ID per player (`skills/analytics`, `skills/phases/polish`):** the skills now say to keep one random install
  ID for each player of a general-audience game across launches, so next-day return can be measured. Ask no question
  about it. Children's games still send nothing.

## 1.7.172 — 2026-12-26

- **A new game keeps its one GitHub repository:** the build start now records the repository you name for a game, even
  before its first push.

## 1.7.171 — 2026-12-26

- **A foot that only lowers or lifts no longer counts as sliding (`skills/character-motion`, `skills/juice`):** the walk
  check of a 3D character now judges a planted foot by its movement across the ground. A foot that slides still fails.

## 1.7.170 — 2026-12-26

- **3D characters whose joints and steps look natural:** the new skill `character-motion` finds why a knee collapses, a
  wrist twists, feet slide or a hand misses its prop, and repairs that layer. Its script measures the skin while a clip
  plays and adds a helper bone that keeps a bent joint's width.

## 1.7.169 — 2026-12-26

- **Realistic bark, cobble, stone walls and forest ground without a download (`skills/caldera`):** 120 tileable
  surfaces grow on the maker's machine with Node alone, using Matsynth (MPL-2.0). A 512 set is 130-250 KB as WebP. The
  skill says which presets look good, which to avoid, and when a forge picture or Caldera fits better.

## 1.7.167 — 2026-12-25

- Publishing now passes along Git details when available and follows any extra update step before checking the live game.

## 1.7.166 — 2026-12-25

- Games can opt into Firebase Analytics for events, Firebase Remote Config for settings and Firebase Crashlytics for crash reports.
- Choose Adjust or AppsFlyer for install attribution. The optional native ad adapters support AppLovin MAX, AdMob and Unity Ads.
- On first launch, every game links to the Terms of Service and Privacy Policy and shows **Accept** as the only button.

## 1.7.165 — 2026-12-25

- **The first player snapshot arrives when consent comes after boot (`skills/game-services`):** ad and player events
  made before the consent answer now wait in memory. A yes sends them once, with the device id the player has then. A
  no, or analytics off, drops them. Games call `monetization.flushFeedback()` right after every consent answer.

## 1.7.164 — 2026-12-25

- **Every ad price arrives (`skills/game-services`):** ad income is kept to the millionth, so a view that pays less
  than 0.00005 is no longer 0. A price that `ongameAdsAdapter` reports after the ad closed now names its ad.

## 1.7.163 — 2026-12-25

- **Motion weight, timing guidance, and `motion.py` measurement tool (`skills/juice`, `commands/make-game`, `skills/phases/polish`):**
  extended `skills/juice/SKILL.md` with weight and timing guidance plus `skills/juice/motion.py` (adapted from
  `seeconever/motion-studio` at commit `b9628049fbd71cc316b143e0f7120264e000cf0a`, MIT license preserved in
  `skills/juice/LICENSE` and `NOTICE`). Agents can run `motion.py` during build and polish to measure animation
  position tracks for sudden speed jumps, peak jerk, contact slide, and loop seams before review; it is an author tool,
  not a publish gate.

## 1.7.162 — 2026-12-25

- **Late ad income names its ad (`skills/game-services`):** `recordAdShown` returns the exposure id, and
  `recordAdRevenue` takes it with the ad's decision. The `ad_revenue` event then carries what the caller passed, plus
  `revenueUsd` (0 for income in another currency). The built-in `ongameAdsAdapter` path passes the decision only.
  An `ad_impression` sent before any income report names no currency.

## 1.7.161 — 2026-12-25

- **Boosters open at Cube Land's pace by default (`skills/game-design`, `skills/strategy`, `commands/make-game`):**
  level-based games open in-level boosters one at a time at levels 4, 6, 8, 10 and 12, and pre-level boosters at 20
  and 25. `ui-ux-standards.md` section 6 holds the table with each slot's effect, price and amount per purchase.
  Pre-level boosters are taught on the pick screen, before the level starts. The levels are fixed: they no longer come
  from measured play time and stay out of `onboarding.model.json`.

## 1.7.160 — 2026-12-25

- **Ads package: real adapter contract, ad income in its own currency, consent-gated flow, No Ads owner modes,
  pre-SDK player import, and marked test purchases (`skills/game-services`):**
  - A real ad adapter registers as `globalThis.ongameAdsAdapter` (or the `adAdapter` option) and wins over the legacy
    `ongameAds` bridge. One show reports `opened()`, `paid({ amount, currency, network })` — also after the show
    closed — and closes with `{ closed: 'completed' }` or `{ closed: 'failed' }`. A show that never opened pays
    nothing; a failed close pays no reward.
  - Network income goes out as new `ad_revenue` events, in the network's own currency, never converted on the
    device. `ad_impression` events may carry `revenueAmount` and `revenueCurrency` beside `revenueUsd`; a report in
    another currency leaves `revenueUsd` at 0 instead of inventing a rate.
  - The ads package now follows the analytics consent answer: before the player answers, and while analytics is off,
    it requests no policy and collects, tracks and sends no event. It still asks no consent question of its own.
  - New `monetization.noAdsRewarded` for a No Ads owner: `none` (default, unchanged), `free` (the reward without an
    ad, at most `monetization.noAdsFreeDailyLimit`, default 5, per placement per UTC day) or `watch` (rewarded videos
    stay). Interstitials stay off for an owner under every setting.
  - `monetization.importPlayer({ paid, playTimeMs, sessionsCount })` passes what a game knows about a player who had
    it before this SDK: an already-paid player is a payer at once, and old play time and sessions keep the starter
    and first-session rules from treating them as a newcomer. It only raises numbers.
  - A purchase recorded with `test: true` goes out marked and never counts as real revenue or a payer,
    whatever its `revenueSource` says.

- **One studio base for interstitials (`skills/game-services`):** a game that sets nothing now starts interstitials after
  level 25 and 25 minutes of play, not at level 5, and shows one per 7 wins (5 from level 100, 3 from level 200), at most
  8 a day, only after a win, none in the first session, in a session's first 2 wins or for a player who paid. The rules
  live in the game, so no policy can lift them; adaptive mode moves the start and the pace inside limits. New config
  `monetization.interstitial`. The default gap is 180 s instead of 90 s, 120-300 s per player, and rewarded ads count.
  Before any learning the adaptive mode now gives a typical player the game's own numbers; it gave every player the
  ad-heavy variant. The learning loop needs 0.9 confidence instead of 0.4. The built-in rules are named `v2-baseline`.
  A game that set its own `starter` keeps those numbers but gets the new interstitial rules at its next install.
- **Rewarded-ad buttons show a video icon and a short reward label (`skills/game-design`, `skills/studio-ui-kit`,
  `skills/soft-launch-end-card`, `skills/game-code`, `skills/game-services`, `skills/strategy`, `commands/make-game`):**
  - `ui-ux-standards.md` gains section 10: `FREE`, `+1 Life` or `CLAIM 2X` beside the icon, never `Watch ad`, and never
    `FREE` beside a button that is free without an ad.
  - The studio win card and the end card now say `CLAIM 2X` and draw the video icon when a game passes no art. New
    `drawStudioAdIcon` and the end card's `adIconTexture` slot. `normalizeWatchAdLabel` no longer adds `Watch ad:`.

- **Rate Us subtle top-right close, sequential 5-star fill, and behavioral UX button standards (`skills/studio-ui-kit`, `skills/game-design`, `skills/strategy`, `skills/phases/polish`, `commands/make-game`):**
  - Added themed subtle-close tokens (`popup.closeSubtle*`), `studioCloseButton(..., 'subtle')` / `studioSubtleCloseButton`, `drawStudioStarIcon`, `studioStarNode`, `StudioPopup({ closeStyle: 'subtle' })`, and `StudioRateUsPopup` (sequential 1 → 5 star fill/pop/sparkle animation on open with `onStarStep`, sole breathing `'Rate Us'` CTA active only while open, subtle top-right `×`, zero competing `'Not Now'` / `'Later'` button underneath).
  - Added `skills/game-design/ui-ux-standards.md` section 9 and `skills/strategy/principles.md` `principles/7` codifying behavioral UX button discipline, sequential 5-star animation, multi-game teardown evidence, and iOS `SKStoreReviewController` vs Android Play In-App Review guidance across `game-rules.md`, `studio-ui-kit/SKILL.md`, `phases/polish/SKILL.md`, and `commands/make-game.md`.

- **No consent question in a game (`skills/analytics`, `skills/game-services`):** the skills now forbid a consent
  dialog, a country check or a wait for a yes in a game; consent is handled at the store release. The Play Data safety
  answer no longer depends on a consent prompt. A test covers the ads package's policy request and events for a player
  in Germany. The player's own Analytics switch is unchanged.

- **Early levels are gameplay only (`skills/game-design`, `skills/studio-ui-kit`, `skills/soft-launch-end-card`, `skills/phases/polish`, `commands/make-game`):**
  - No lobby through level 11: launch opens the current level and each win goes to the next. `STUDIO_DIRECT_NEXT_UNTIL_LEVEL` and `SOFT_LAUNCH_DIRECT_NEXT_UNTIL_LEVEL` move from 3 to 11, the level Cube Land uses (its lobby opens at level 12); pass `directNextUntilLevel: 3` to keep the old flow. New `isStudioLobbyOpen(level)`.
  - `StudioSettings` gains the `'ingame-no-lobby'` mode: `Continue` + `Retry` (`onRetry`), with Support and Privacy below. The Fail card takes `level` and hides the × and the life text while the lobby is closed.
  - `ui-ux-standards.md` gains section 7 (early levels) and section 8 (level-by-level pacing: boosters, mechanics, hard levels, rating prompt, ads, offers, rewards).
  - The UI kit asks for a rating after levels 16, 21 and 26 instead of after level 2.

- **Universal cross-game UI/UX standards and genre playbooks (`skills/game-design`, `skills/strategy`, `skills/studio-ui-kit`, `skills/soft-launch-end-card`, `commands/make-game`):**
  - Added `skills/game-design/ui-ux-standards.md` covering universal UI/UX defaults (rescue deals, energetic win pre-celebration + coin flight, `onGame Curve` typography, clean ribbons without baked text, centered HUD/Settings/buttons, and level-gated tap-safe pop-out boosters) with `Applies when` / `Why (game goal)` framing, linked from `game-rules.md`, `studio-ui-kit`, `soft-launch-end-card`, and `commands/make-game.md`.
  - Added `skills/strategy/genres/word-puzzle.md` (clean lemma/plural filtering, World Tour chapters, regional rival economy benchmarks, Adaptive Monetization SDK + Dev tab) and `skills/strategy/genres/time-management-cafe.md` (cohesive character rigging + grounded item sockets, contra-lateral walk sync, standing/seated perspective scale, shared bi-directional lobby/in-game character pool, tap-safe boosters), linked from `principles.md` and `game-rules.md`.

- **Caldera PBR materials and shader-skills integration (`skills/caldera`, `skills/shader-skills`, `commands/make-game`, `skills/terrain`, `skills/game-design`, `skills/phases/{assets,code,polish}`):**
  - Added `skills/caldera/SKILL.md` teaching when and how to use `gokayfem/caldera` (24-material ready-made 6-map PBR library or single-image custom seamless PBR bake pipeline, Three.js and Unity channel/colorspace wiring, mobile downscaling budget, and when not to use it).
  - Added `skills/shader-skills/SKILL.md` teaching when and how to use `gokayfem/shader-skills` (`shader-art-coding` + `glsl_tools.py search|examples|bundle|check` for custom WebGL2 / GLSL ES 3.00 shaders beyond `template:shader-effects`, preserving `template:shader-effects` as default and never bypassing gated templates).
  - Wired concise routing triggers across `/make-game`, `terrain`, `visual-quality`, and the `assets`, `code`, and `polish` phases.

- **Build it right the first time from a maker's repeated corrections (`skills/game-design`, `commands/make-game`,
  `skills/intake`, `skills/game-concept`, `skills/asset-anchor`):** new `scene-composition.md` (objects generated at
  the scene angle, never skewed; grounded with contact shadows; covered objects cannot be tapped; a new place per
  level; no cropped background) with the `scene-stack.ts` helper (`drawOrder`, `pickAt`, `blockers`, `floating`);
  new `physics-feel.md` (no interpenetration or jitter, heavy cloth, gentle push-in containers, edge loops on bending
  meshes, continuous pulls); start-loop-stop sound for continuous actions; Forge by default without asking, prototypes
  included. Each rule now states when it applies and why in terms of the game's goal, so makers skip or adapt it when
  the game design wants the opposite.

- **Concept-first environment guidance:** choose the simplest technique that matches the approved
  concept from actual gameplay views. Bake or fake detail for visual-only scenery; preserve
  real depth and behavior where the camera, dynamic lighting, or gameplay needs it. Apply
  the decision before asset creation and verify it in-engine.

## 1.7.159 — 2026-12-17

- **Bundled default coin SFX and haptics (`skills/phases/audio`, `skills/phases/polish`, `skills/game-design`, `commands/make-game`):**
  - Bundled `skills/phases/audio/assets/coin-count-chime.mp3` and `skills/phases/audio/assets/coin-hit-hud.mp3` as default coin reward audio assets so makers can copy them straight into new games instead of regenerating them.
  - Updated `skills/phases/audio/SKILL.md`, `skills/phases/polish/SKILL.md`, `skills/game-design/game-rules.md`, and `commands/make-game.md` to wire `coin-count-chime` during the end-card coin count-up and `coin-hit-hud` with a light haptic pulse (honouring the haptics toggle) when coins arrive at the HUD coin counter.

## 1.7.158 — 2026-12-17

- **Reusable Cube Land Settings modal component (`skills/studio-ui-kit`, `skills/phases/polish`):**
  - Upgraded `StudioToggle` in `skills/studio-ui-kit/shell/studioPopups.ts` to Cube Land proportions (`96 × 48 px` visual, `112 × 56 px` hitArea, 0.15 s ease-out knob slide, bold `ON`/`OFF` labels).
  - Upgraded `StudioSettings` with generous `70 px` full-row tap targets, built-in vector row icon fallbacks (overridable by game icons), arched curved `Settings` header, unclipped overhanging `44 px` raspberry close button, and `setMode('lobby' | 'ingame')` supporting breathing `Continue` + red `Quit` in-game actions and optional `Support`/`Privacy` lobby buttons.
  - Added `createStudioSettingsModule` and `localStorageStudioSettingsStore` for plug-and-play sound URL or custom `AudioPort` wiring with boot-time audio sync, independent Music/Sound/Vibration persistence, and corrupt-storage resilience.
  - Updated `skills/phases/polish/SKILL.md` Sub-phase 3 and `skills/studio-ui-kit/SKILL.md` so every game reuses the standard Settings component instead of hand-rolling custom modals.

## 1.7.157 — 2026-12-17

- **Streamlined build and publish verification (faster `/make-game` and `/publish`):**
  - Removed the per-edit `PostToolUse` `phase-jury` hook (`hooks/hooks.json`, 45 s timeout on every file write/edit/asset write) and per-phase `phase_review` calls during normal direct builds (`commands/make-game.md`).
  - `/publish` now reuses an already-built `dist/` when telemetry and the launch card are already in place (preventing `play_gate_stale` invalidation and a duplicate `play_gate` + `play_review` pass), removes `playOnboarding` desktop+phone runs from web test publishes, and runs `live-diff.mjs` once after upload instead of twice.
  - Moved store-only gates (`onboarding.model.json`, `playOnboarding`, `visual_reference_capture`, `visual_reference_register`, `economy-check.mjs`, `sound-coverage.mjs`) strictly to store builds instead of running them on normal web builds and test publishes (`commands/make-game.md`, `skills/game-design/game-rules.md`, `skills/game-design/required-evidence.md`, `skills/game-verify/SKILL.md`, `skills/phases/polish/SKILL.md`).
  - Collapsed redundant pre-`play_gate` browser walks into one phone-viewport (`390×844`) check plus one `play_gate` + `play_review` pass, kept static `check.mjs` scripts scoped to modules the game actually uses, kept `concept-diff`'s 5 visual standards (including the hidden-label check for `onArt` text) while making extra `motion --expect still` double-captures a targeted diagnostic, and lowered default `criticRounds` in `workflows/build.js` from 2 to 1.

## 1.7.156 — 2026-12-17

- **Studio UI Kit follows Cube Land across every screen (`skills/studio-ui-kit`):**
  - Buttons darken to 78% in 0.1 s on press instead of shrinking; main buttons (PLAY, Continue, extra moves) breathe.
    `setEnabled(false)` shows the measured disabled look.
  - Win and Fail cards: navy dim at 96%, the title types in letter by letter over a one-shot 1 s glow burst
    (gold on a win, red on a fail), and confetti flies 1 s after a win. Nothing loops but the reward sparkles.
    The win card has no stars by default, and Continue and "Watch ad: x2" sit side by side.
  - New `studioPopups.ts`: `StudioPopup` (one card, title in the header band, × on the corner, navy scrim at 98%,
    input held until it opens) and `StudioSettings` (separate Music, Sound and Vibration switches).
  - Lobby: the lives pill shows "Full" or the mm:ss to the next life and is one tap target; `StudioHudFx` slides the
    HUD in over 0.5 s and punches a chip to 1.15 with 5 sparks when a coin lands.
  - `STUDIO_PLAY_ON_PRICES` (900, 1,900, 2,900) and `STUDIO_SCRIM` hold the measured numbers.

## 1.7.155 — 2026-12-17

- **Shop bundle card standard (`skills/game-design/shop-bundles.md`, `studio-ui-kit`):**
  - Codified the two-zone Shop bundle card layout from the Cube Land reference (`com.rotatelab.cubeblast` 0.6.7):
    thick saturated outer frame, luminous upper showcase (`ContentBg`) with masked rotating single-shape radial
    `FillGradient` light rays + 3–4 `StudioRewardSparkle` glints + high-contrast outlined coin readout, deeper or
    warmer lower deck (`BottomPayArea`) with sub-item pills and a high-contrast `>= 44 px` green Buy CTA, overlapping
    top ribbon, and 4 measured Cube Land tier palettes (`royal-amber`, `magenta-gold`, `cyan-cobalt`, `purple-lavender`).
  - Added `STUDIO_BUNDLE_THEMES`, `studioBundleGradients`, `paintStudioBundleCard`, `paintStudioBundleRibbon`,
    and `STUDIO_KIT.coinGold` (`#ffd300`) to `skills/studio-ui-kit/shell/studioKitTheme.ts`, plus the reusable
    `StudioShopBundleCard` class in `skills/studio-ui-kit/shell/studioScreens.ts`.
  - Wired Shop bundle guidance into `skills/game-design/game-rules.md`, `skills/game-design/visual-quality.md`,
    `skills/studio-ui-kit/SKILL.md`, `skills/game-code/SKILL.md`, `skills/phases/polish/SKILL.md`, and
    `commands/make-game.md`.
- **Audio and music transition standard (`skills/game-design/sound.md`, `skills/phases/audio/SKILL.md`):**
  - Codified smooth 400–500 ms Lobby↔Gameplay BGM fade-out→midpoint→fade-in (or crossfade), modal/Shop/Settings
    BGM stability, End-Card audio continuity (never jumping abruptly to `music-menu` while the End Card is open,
    ducking via timed `setMusicVolume` ramp or `stopMusic({ fadeOutMs: 450 })`), win fanfare + 3-beat reward claim
    SFX (`coin-flow-start`, `coin-flow-arrive`, `coin-collect`), SFX tail preservation across transitions (never
    cutting active `playSfx` channels), independent persisted Music/SFX toggles, and seamless loop verification.
  - Wired audio transition rules into `skills/game-design/game-rules.md`, `skills/game-code/SKILL.md`,
    `skills/soft-launch-end-card/SKILL.md`, `skills/scene-transitions/SKILL.md`, `skills/phases/polish/SKILL.md`,
    and `commands/make-game.md`.

## 1.7.154 — 2026-12-16

- `soft-launch-end-card`: upgraded the pre-end-card logo transition and end-card coin physics in
  `shell/endCardChoreography.ts` and `shell/softLaunchEndCard.ts`:
  - Stroke-aware non-overlapping letter kerning (`computeLetterLineLayout`) and guaranteed two-line vertical clearance
    (`computeTwoLineLogoMetrics`) across desktop and mobile viewports.
  - Theme-matched slap-impact splash FX (`vfxTheme: 'splash' | 'slash' | 'shatter' | 'pop' | 'drift'`) with squash-stretch,
    micro-shake, radial gradient flash, shockwave ring, spreading splash blotches, and 20 pooled theme particles before
    rapid staggered letter pop-in ("pıtır pıtır") and a deliberate whip-spin exit burst.
  - Post-splash end-card coin physics (`evaluateCoinDrop`, `evaluateRewardTally`, 10-coin `COIN_STACK_LAYOUT`):
    gravity drop from above, 3-bounce restitution, impact squash-stretch, bottom-to-top pile clinks, bounce sparkle
    glints, and live coin counter tally.
  - Full forged-asset skinning slots (`fontFamily`, `palette`, `cardFrame`, `starTexture`, `emptyStarTexture`,
    `continueButtonTexture`, `watchAdButtonTexture`, `backplateTexture`, `splashTexture`, `particleTexture`) plus
    explicit skill guidance across `soft-launch-end-card`, `make-game`, `phases/code`, `phases/polish`, `game-code`,
    `game-rules`, and `scene-transitions` that the `slice-end-card-demo` look is a motion baseline only and real games
    must customize every element with their own forged assets and custom NB3 font.

## 1.7.153 — 2026-12-16

- New skill `soft-launch-end-card`: standard soft-launch win end-card choreography measured from `com.pg.slice`
  (`v_332x520b`, `v_wro3lhza`) plus a required game-specific pre-end-card dimensional logo transition.
- `apply.mjs` copies `src/shell/endCardChoreography.ts` (pure timings, easing, layout and per-frame evaluators)
  and `src/shell/softLaunchEndCard.ts` (PixiJS v8 `SoftLaunchEndCard`, `DimensionalLogoIntro`, `PreEndCardTransition`
  hook, pooled fireworks, 8-coin cascade, concurrent letter-by-letter header, milestone crate + right-to-left bar
  reveal and increment, and bottom-up green Continue CTA with optional ad-labelled multiplier CTA).
- `check.mjs` fails gamelabs web games missing or drifting from the shell modules unless opted out via
  `// ongame:custom-end-card` or `// ongame:studio-ui-kit`.
- `/make-game`, `game-rules`, `game-code`, `phases/code`, `phases/polish`, `scene-transitions` and `studio-ui-kit`
  point at the skill; `test/soft-launch-end-card.test.mjs` and `test/entry-through-symlink.test.mjs` cover it.

## 1.7.152 — 2026-12-16

- `studio-effects`: new `rewardSparkle.ts` (`StudioRewardSparkle`, `feel:studio-reward-sparkle`). Glints twinkle
  over a star or a coin. Each glint picks a random place, size, wait, life and spin. Every earned star and coin on an
  end card must sparkle; a static glint fails. `apply.mjs` copies it and `check.mjs` fails a game without it.
- `studio-ui-kit`: the win card sparkles its earned stars and reward coin. Call its new `update(dt)` each frame.
  `bindDoubleOffer(watch)` shows or hides "Watch ad: x2" as rewarded-ad readiness changes, and stops the watcher
  when the card is destroyed. `setDoubleOffer(shown)` sets it by hand; the `doubleOffer: false` option hides it at first.
- `game-services`: the fake ads take Cube Land's rules. `placements` gives a placement its own first level
  (x2 coins from level 11). `dailyCap` allows 5 rewarded ads a day from level 54. The day's count is saved per
  game and save, so a reload keeps it. `config.example.json` holds the Cube Land values. The SKILL.md table lists
  the full Cube Land ad rule set.
- `make-game`, `polish`, `game-code`, `game-rules` and `visual-quality` name both rules.

## 1.7.151 — 2026-12-16

- New skill `concept-diff`: compares a built game with its approved concept, region by region, and names each
  mismatch. `concept_diff.py` has 7 modes: `screen`, `text`, `edges`, `object`, `clip`, `motion` and `labels`.
- `screen` never slides the live shot to fit. A box off its concept place is `LAYOUT_SHIFT` with the offset in px.
  `--mask` hides level content (pieces, level number, coins), so the fixed-UI score covers only the fixed UI.
- `text` compares letter fill, gradient, outline and plate shine. It finds each side's letters on their own, so a
  changed value (Level 1 against Level 12) is no finding. A shine stripe that reaches the box border is plate, not
  letters. `edges` reports moved, missing and extra frame lines and art cut at a side. `clip` finds asset files
  whose art touches the border.
- `object` compares one item (a bead, an icon) in 6 rings from rim to centre, plus where its highlight sits.
  `motion` reports a carousel that does not move.
- `text-overlap.js` lists Pixi labels drawn on top of each other, and labels drawn on art. `labels` shows each label
  on art with the labels shown and hidden, so a number painted into the art is seen.
- `game-verify` and `/make-game` point at the skill; `test/concept-diff.test.mjs` covers each mode.

## 1.7.150 — 2026-12-16

- `studio-effects`: the tutorial hand is now the white glove from our Endless Punchy game, bundled as
  `skills/studio-effects/assets/tutorial-hand.webp`. `tutorialFingerArt.ts` embeds that file and replaces the
  forge-drawn glove.
- The rules forbid any hand drawn in code (Canvas or Pixi paths, SVG, CSS, emoji). Another hand is made only when
  the user asks for one, and then as a bitmap asset.

## 1.7.148 — 2026-12-15

- New skill `dev-panel`: standard in-game DEV testing panel for every gamelabs web game. `apply.mjs` copies
  `src/dev/DevPanel.ts`; `check.mjs` fails missing or stale copies.
- The panel mounts as a DOM overlay over the canvas with a draggable `DEV` tab (fractional position saved in
  `localStorage` outside the game save), collapsible sections (`level` open by default so nothing scrolls off-screen),
  level/scene jump, win/lose/test-mode controls, a speed slider, resource top-ups, game-specific custom sections and a
  two-tap confirmed save wipe.
- Enabled in dev and web preview builds and stripped from store builds (`if (import.meta.env.MODE !== 'store')` with
  dynamic import). `skills/store-build/store-check.mjs` now FAILs if dev-panel code leaks into shipped store JS.
- `/make-game`, `game-rules`, `game-code`, `phases/code` and `store-build` point at the skill; `test/dev-panel.test.mjs`
  covers it.

## 1.7.147 — 2026-12-15

- New opt-in skill `studio-ui-kit`: the Royal Blue and Gold studio shell look (concept `m_rys3xgrp`). `apply.mjs`
  copies `studioKitTheme.ts`, `studioNavSkin.ts` and `studioScreens.ts`; `check.mjs` fails stale copies and passes
  a game without the kit.
- The bottom-bar skin restyles `template:shell-bottom-nav`: 48 px icons, one bar with a rounded bulge over the
  selected tab, and a label only on the selected tab. The Splash, Lobby, Win and Fail screens take the game's own
  logo, backdrop, avatar and icons. The win title is "Perfect!".
- The skill sets the screen rules: tutorial first on first launch, the rating sheet after the level-2 win, the
  standard lobby HUD and fixed Shop, Home and Settings tabs. `/make-game` points at it.

## 1.7.146 — 2026-12-15

- New skill `studio-effects`: studio tutorial finger (`m_qwcwy3bn`) and layered tile shatter (`m_dgxouzrg`) for every
  gamelabs web game. `apply.mjs` copies `tutorialFinger.ts`, `tutorialFingerArt.ts` and `tileShatterFeel.ts`;
  `check.mjs` fails missing copies.
- The finger is a forge-drawn glove bitmap with a navy outline and three tap ticks; it taps every 0.8 s.
  `StudioTileShatter` plays a hole with cracks, cube chunks in the tile's colour, cyan drops, smoke and speed
  streaks from pooled pieces. The references and the measured spec live under the skill.
- `/make-game`, onboarding, polish, juice and game-rules point at the skill; `test/studio-effects.test.mjs` covers it.

## 1.7.145 — 2026-12-15

- `mascot-video`: every game with a character shows it on its intro or home screen big, mid-stride and waving, with
  the game's prop in its other hand, over the game's own blurred world. The skill gives the size, pose, light and
  wave prompt. `make-game` and the visual-quality rules point every game to it.

## 1.7.144 — 2026-12-12

- `asset-anchor`: a change request redraws only the assets it names, each anchored with `editOf` on the file the
  user approved. Every other approved asset stays as it is. A redraw anchors on the option the user picked, never a
  rejected one.

## 1.7.143 — 2026-12-12

- `/publish` makes player data optional. When a game has no telemetry yet, it asks the maker with `ask_user`
  whether to add it. On no it publishes without it and says the build reports no player data. Telemetry never
  blocks a publish.

## 1.7.142 — 2026-12-11

- A concept-to-game build hands the first level over sooner. After the maker picks a look, `make-game` changes the
  template's level code in place, closes `code` when level 1 plays, runs a short `levels` phase, and moves the
  other tutorial levels, timing checks and the one `play_gate` to `docs`. The 0.2.69 Mac walk waited 14 min between
  level 1 playing in the build and the app showing it.

## 1.7.141 — 2026-12-10

- New skill `terrain`: a 3D landscape from two forge `2d-static` pictures. forge turns a painted layout into a
  top-down aerial photo, then the photo into a height map that lines up with it. `skills/terrain/terrain.three.ts`
  lifts a grid by the height map and adds moving water with sun glint and shore foam, a sky and haze. `make-game`
  points outdoor three.js games and 3D menu backdrops to it. `test/terrain.test.mjs` checks the height smoothing.

## 1.7.140 — 2026-12-10

- Store and desktop checks no longer stop a prototype or a test publish. `skills/game-design/game-rules.md` makes
  the game rules (onboarding, visual quality, sound, phone checks) required only for a polished, store-ready game
  the user asked for, and before a store build. Otherwise they are advice: the agent tells the user and publishes.
- Games are mobile first. `play_gate` desktop checks (`input_keyboard`, desktop-only findings) are waived with a
  reason, and any waivable check the user asks to skip is waived. The desktop script can repeat the phone taps.
- The CLI still requires one `play_gate` run and `play_review` before `publish_upload`; console errors still block.

## 1.7.139 — 2026-12-10

- `/analytics` adds onGame analytics to a Unity project. `skills/analytics/unity.mjs` downloads the package
  `com.ongame.telemetry` from the telemetry host into `Packages/`, adds it to `Packages/manifest.json` and writes its
  config. A children's game gets no config, so nothing is sent. Both get `privacy.html` at the project root, the same
  page web games serve; the command adds the Analytics switch (`OngameTelemetry.SetConsent`) and names the store
  labels. Needs the telemetry host to serve
  `com.ongame.telemetry.tgz` (gamebyte-ai/ongame, i_iwqay0za); until then the script exits 6.

## 1.7.138 — 2026-12-10

- Concept screens follow our game templates. The concept phase takes 2-3 screenshots of the chosen template's
  preview and forges the anchor from them, with the source game's screens for the genre. The prompt keeps the
  template's HUD, menu, buttons and bottom bar. Each screen is checked against the template and re-forged once
  on a clear difference. `test/concept-template-text.test.mjs` checks the text.

## 1.7.137 — 2026-12-09

- `skills/game-services` adds a `liveops` package: daily rewards with a streak, timed offers and timed events.
  One calendar (start, hours, optional repeat) drives all three. Every reward is one wallet `grant` with an id
  per run, so it pays once across restarts. A device clock set back cannot reopen a claimed day.

## 1.7.136 — 2026-12-09

- `/services remote-config` adds `src/remote-config.ts` to a web game. Prices, ad spacing and unlock levels come from
  typed defaults, then the last valid cached revision, then `ongame-config.json` in the game's published folder.
- An invalid file keeps the last valid revision. Offline start uses the cache or the defaults.
  Each session records its revision and cohort and sends one `config_applied` event when analytics is present.

## 1.7.135 — 2026-12-09

- The analytics privacy page and store labels list the device details each event batch carries:
  platform, OS and version, model, language, time zone, country (from the network address) and screen size.
- `events.json` holds them under `device`. The page also says the game never sends age or gender.
- Store labels add Apple **Location → Coarse Location** and Google **Location → Approximate location** for the country. This is our reading of the store forms; no store review has checked it yet.

## 1.7.134 — 2026-12-09

- `skills/game-services` adds a `wallet` package: coins, items, a reward ledger and optional lives.
  Every reward uses one durable grant id and one save write, so a restart neither loses nor doubles it.
  A spend never makes a balance negative. Each game's save key holds its gameId and storageNamespace.

## 1.7.133 — 2026-12-09

- Port onGame PR 1990: `guided_onboarding` and `visual_quality` warn at a test publish through `storeWarnings`.
- Gameplay checks and recorded footage review still block publishing. Store builds require empty `storeWarnings`.
- `skills/game-design/onboarding.md` no longer says a failed onboarding check stops a test publish.
  It warns there through `storeWarnings` and must pass before a store build.

## 1.7.132 — 2026-12-09

- Port the small-edit fast path from merged onGame PR 1974 to `commands/make-game.md`.
  A small edit skips `intake_context`, the analytics and bottom-menu icon checks, and checks one phone size.
  It sends its whole build record in one `trace_emit` at the end, with the later events in `then`.
- Needs ongame-cli 0.2.67 or later. Older releases do not see a `build.done` sent in `then` and leave the build marker set.

## 1.7.131 — 2026-12-09

- `/ongame-statusline` shows only the build marker. It no longer adds a second line about held files.
- `/publish` no longer puts a failed `source` result in the hand-over. The publish recipes no longer describe the source copy.

## 1.7.130 — 2026-12-09

- Port the small-edit play rule from merged onGame PR 1940 to `commands/make-game.md`.
  A text, colour or number change to a built game skips the recorded play with `skip: {reason, smallEdit: true}`.
  Publishing it still needs a full `play_gate` and `play_review`.
- Needs ongame-cli 0.2.63 or later. Older releases refuse the skip on a built game and ask for a full `play_gate`.

## 1.7.129 — 2026-12-09

- Needs ongame-cli 0.2.62 or later, the first release carrying the canvas capture tools and `visual-judge`.
- Port the required onboarding and visual evidence instructions from merged onGame PR 1891.
  Canvas references use `visual_reference_capture`, review of its PNGs and `captureHash` at registration.
  The final play scripts cover guided levels and scheduled unlocks from fresh storage.
- Add `skills/game-design/required-evidence.md` and the installed CLI enforcement contract.
  Keep the public helper at `skills/game-verify/visual-quality.mjs`.
  `ongame-cli visual-judge --build-id <buildId>` gives preview judgments, not completion evidence.

## 1.7.128 — 2026-12-09

- The analytics privacy page now says how long play data is kept: "Raw events are deleted after 90 days. Recovery backups may be kept longer." Games with no analytics (made for children) do not get the line.
- `/analytics` rewrites an existing onGame privacy page on its next run to add the line. A page the maker wrote is still kept as it is.

## 1.7.127 — 2026-12-08

- New skill `character-cloth`: a rigged GLB character gets a cape, apron or skirt that swings in its walk or run,
  on a machine with a CUDA GPU. It points to `knowledge_get pattern:character-cloth` and
  `template_get template:character-cloth`, and carries no code or settings of its own.

## 1.7.126 — 2026-12-08

- The audio phase asks for the menu and play music with `loop: true`, so forge makes each track repeat without a
  seam (ongame PR 1935). A track that comes back with `meta.loop` false is asked for once more.

## 1.7.125 — 2026-12-08

- Every game gets 2 looping music tracks by default: one for the menu and result screens, one for play. The audio
  phase builds each track's text from the game's theme, setting and pace, asks for steady energy with no intro and
  no fade-out so it loops, and switches tracks with a short fade. Before, music was one optional track per game.
- New sound coverage rule (`skills/game-design/sound.md`): every interactive object has at least 2 sounds of its
  own, walking, movement and level transitions have sounds, and `skills/game-design/sound-coverage.mjs <gameDir>`
  counts what has none from `audio/coverage.json` and `audio/manifest.json`. `make-game` and the game rules link it, and
  `game-verify` runs the count before a game is done.
- Test: `test/sound-coverage.test.mjs` covers a full pass, each gap and the command's exit codes;
  `test/music-row-rule.test.mjs` checks the menu and play tracks.

## 1.7.124 — 2026-12-07

- The visual check closes three gaps found on onGame PR 1867. A runner that copies or caches a `commandJudge`
  answer (`[...answer]`, `.map`, a JSON round trip) still gets `preview-pass`, never `pass`. A judgment key a
  `commandJudge` answered stays a preview for the rest of that JavaScript thread, also across two loaded copies
  of the checker from 1.7.124 on, and `assertVisualReport` refuses a report for it. A wrapper that changes the key, or replays an
  answer for another key, thread or process, is not caught; the rules now say so. A canvas font with an empty
  PostScript name no longer ships on its family name alone; it counts as a system font. `lockVisualReference`
  names the missing tolerance of a region called `constructor` or another `Object.prototype` key, instead of
  throwing `DataCloneError`.
- Palette distance stays measured both ways, and the larger counts (since commit c96d06a, 2026-12-02). The rules now say
  so. No released CLI up to cli-v0.2.59 bundles this checker, so no maker holds a reference measured one way.
- Test: `test/visual-quality-canvas.test.mjs` covers each case, and a caching wrapper, with a passing control.

## 1.7.123 — 2026-12-05

- Six more plugin scripts now run when started through a symlinked folder: the gradient check, the menu icon
  check and apply, the economy runway check, the game services install and the analytics upgrade. Before, each
  printed nothing and exited 0, which callers read as a pass. Each now compares real paths, as onGame PR 1603 does.
- Test: `test/entry-through-symlink.test.mjs` covers all six by real path and through a symlinked repo folder.

## 1.7.122 — 2026-12-05

- The pre-publish check (`skills/phases/polish/precheck.mjs`) and the reference obligations command
  (`skills/reference/obligations.mjs`) now run when started through a symlinked folder. Before, each printed
  nothing and exited 0, its pass code. Both files are byte-for-byte copies of onGame PR 1603 (merge 7ee05264).
- Test: `test/entry-through-symlink.test.mjs` starts each file by its real path and through a symlinked repo
  folder, and needs the same output and exit code.

## 1.7.121 — 2026-12-05

- Every new web game gets a glsl-studies shader effect by default, including quick prototypes.
  The maker chooses the effect from its scene, materials or biggest moment.
- Port scene guidance into the command and polish skill. Slow effects move off the play screen;
  gated templates and browsers without WebGL2 keep the gradient.

## 1.7.120 — 2026-12-04

- The visual check can judge games drawn on a canvas. `installCanvasRecorder` in
  `skills/game-verify/visual-quality.mjs` names the platform font of each canvas text draw at the moment of the
  draw. It also watches every image and font file that the page and its workers load. `collectVisualRegion` collects
  a canvas region with the recorder, with an optional `area` crop. `recorder.sessionEvidence()` returns the
  session's fonts, system fonts and art.
- The checker fails a session when its canvas text used a system font, its font set changed, or its art failed to
  load or decode. A web font counts as shipped only when it loads by URL from a build font file. The recorder
  refuses a late or forged recorder, a second document in one session, frames, popups, shared and service workers,
  a canvas handed to a worker, SVG images with text or that it cannot read, and a loaded build font that no text
  used. Page text over a canvas crop includes shadow roots, `display: contents` and CSS `content`. Art is found by
  file extension, request type or response type. The font probe uses the canvas's language. That this changes the
  font on macOS or Windows is a guess, not measured; on Linux it changed none.
- Limit: text drawn as vector paths, baked into image art or drawn by a worker leaves no text record. Only the
  semantic judge sees it.
- `lockVisualReference` builds `visual-reference/v1` from one build's captures and sessions. `commandJudge` runs a
  host-named judge command for previews. Its best status is `preview-pass`, also through a wrapping function, and
  `assertVisualReport` refuses it. Helpers the command leaves cannot hold the host open.
- Tests: `test/visual-quality-canvas.test.mjs` (unit) and `test/visual-quality-canvas-browser.mjs` (browser lane,
  with optional pixi.js builds).

## 1.7.119 — 2026-12-04

- Simple playable requests now use a template build without research, storyboard or a concept-review stop.
- The agent judges the whole request. Detailed games and explicit research requests retain their existing flow.
- Template customization must deliver the requested loop and pass the existing play checks.
- Existing games keep their identity and path; template menus and reference images do not restart visual planning.

## 1.7.118 — 2026-12-03

- The fresh first-play check (`playOnboarding` in `skills/game-verify/onboarding.mjs`) no longer refuses a game
  that adds a same-page history entry, such as `history.pushState` at start-up for the phone's back key. It now
  counts new pages, not Playwright's `framenavigated` events, which also fire for a history entry or a hash change.
  A reload and a move to another page still fail the run.
- `test/browser/onboarding.mjs` adds three cases: a history entry at start-up plus a back press passes, a reload after
  that entry fails, and a move to another page fails.

## 1.7.117 — 2026-12-02

- Clarify that only the initial text storyboard costs no generation credits. The later reference-picture step still generates candidates.

## 1.7.116 — 2026-12-02

- A game now locks one reference picture for each recurring character and location. After the concept picture
  exists, the storyboard skill makes 2-3 candidates per subject in one `forge_batch`, each with `editOf` set to the
  concept picture and `gameId` set, and picks one. The pick and the rejected ids go to the "Locked references"
  table in `docs/ART_DIRECTION.md`. A subject the user supplied a picture of keeps that picture.
- The asset-anchor skill takes that table as its anchor source. Columns: subject, library id (`a_<hex>`), file, why
  chosen, rejected ids. Apart from a genuinely first asset, every `forge_request` and `forge_batch` spec names its
  anchor id in `editOf`. A recurring character or location with no row gets its candidates and its row first.
- Cost: 2-3 more generated images per recurring character or location.
- `test/locked-references-text.test.mjs` checks the storyboard step, the table and its columns, and this entry.

## 1.7.115 — 2026-11-30

- A new playable web game now starts with the closest of the six ready starts: runner, puzzle, merge, platformer,
  tower-defense or idle. The agent picks one from the core interaction of the maker's idea and any reference
  picture; no keyword list decides it. A docs-only, concept-only or explicitly different-engine request keeps its
  requested mode, and a web template never lands in another engine's project.
- The chosen start comes from `template_get({ key: "template:genre-<id>" })`: the base64 `source` is materialized in
  a new, empty game folder, the prebuilt `files` are kept in `template-preview/`, and a fresh save id in
  `public/template-config.json` is copied beside the preview's `index.html`. The maker plays the prebuilt preview
  locally before the concept review, without waiting for an install, custom art or a build. An existing game folder
  or an already-opened template is reused, never overwritten.
- If template access is gated, limited or unavailable, the agent reports that result and uses only the documented
  fallback. It never reconstructs withheld template code and never claims a template played when it did not.
- The template setup is recorded as code work with `state_init`, `plan.phases: ["code"]`, its phase events and a
  real play check, on the game's own identity. The concept review that follows keeps that identity and source and
  governs custom game code: a build that produced only review artifacts still calls `play_gate` with
  `skip: {reason}` before `build.done`, and the earlier template play is a separate check.
- `test/concept-to-game-text.test.mjs` checks the template section's place before the concept review, the template
  key, and the no-reconstruct, no-overwrite and engine rules.
- Needs ongame core with the six `template:genre-<id>` ready starts and their prebuilt preview packages.

## 1.7.114 — 2026-11-30

- The assets phase no longer names onGame's 3D models or the order it tries them in. §3 says what `subject` and
  `look` do, what a character can arrive with, and when to use the model override. onGame still chooses the model.
- The `charParams` bullet says the PBR default depends on the model that runs, so the agent sets `pbr` when the look
  needs it. A budget under 30000, `shouldTexture: false` or a `poseMode` skips the first character models.
- `test/three-d-routing-text.test.mjs` no longer holds a copy of onGame's route table. It checks the fields, the
  override and that §3 gives no model id.
- The 1.7.112 and 1.7.113 entries below no longer name the models.

## 1.7.113 — 2026-11-30

- The assets phase now follows onGame's final 3D route table, from all 7 models of its 3D bake-off.
- Characters can arrive with all their clips, with a skeleton and no clips, or with one clip that holds a single
  pose. The agent compares the delivered clips with the game's and rigs what is missing.
- `lowpoly` with no budget gives a low triangle budget where the model takes one.
- Needs ongame core with the final 3D route table (ongame PR 1537). Production core has it since 2026-11-30.

## 1.7.112 — 2026-11-30

- The assets phase now tells the agent to pass `subject` (`structure`, `prop`, `character` or `creature`) and `look`
  (`textured` or `lowpoly`) on every 3D request, at submit. onGame then makes each kind of 3D model with the AI model
  that drew it best in the first round of its 3D bake-off (4 models).
- A request without both words, or a `creature`, keeps the kind's default model.
- The same bullet names the model override, `threeDParams.model` or `charParams.model`. Use it only when the maker
  asks for a model by name, or when a routed result fails its look check. An id that kind cannot use gets a 400 that
  lists the ids it takes.
- A budget under 30000, `shouldTexture: false` or a `poseMode` skips the first character models. On the `character`
  route the job then goes to a model that still asks for a skeleton. Only the default chain falls to a static mesh.
  The agent decides on `forge_rig` from the delivered clips and warnings.
- Needs ongame core with `subject`, `look`, `threeDParams.model` and `charParams.model` on `forge_request` and
  `forge_generate_async` (ongame PR 1505). Production core has it since 2026-11-30.

## 1.7.111 — 2026-11-29

- A second press on an open menu tab no longer jolts its icon. onGame's `template:shell-bottom-nav` now limits each
  part's step in one frame after the idle, the press, the pick and the eases are added up. The rest carries into
  later frames.
  This closes the press during a pick that 1.7.108 left open. The plugin ships no player code: a game with the older
  copy fails `check.mjs` until `apply.mjs` writes the template's new one.
- `test/menu-icons.test.mjs` gets the 4 cases of onGame board item i_ujl6j63j: a press at every frame of a pick on
  the stock rigs; a game's own spin that turns fast from its start (select 0, cancel 26, select 27); a four-turn
  backlog that drains in both directions, with repeated pose reads and a Calm reset; a second press through the
  driver. On the old player they stepped 0.407, 0.447, 0.524 and 0.458 in one frame. Like the other player tests,
  they run only with `MENU_ICONS_TEMPLATE`.

## 1.7.110 — 2026-11-29

- Moving menu icons now come only from onGame's paid `template:shell-bottom-nav`. The plugin no longer ships the part
  player, the role clips or the driver: `skills/menu-icons/shell/` is gone. `apply.mjs <gameDir> --template -` writes
  the three files from a `template_get` answer piped in from `ongame-cli tool-call template_get -`, each its block in
  the template, byte for byte. A free plan's answer is `gated`: it writes nothing and says why. Every refusal writes
  nothing and names one of 9 fixed reasons. There is no copy to fall back to.
- `check.mjs <gameDir> --template -` compares the game's copies with the template's blocks, so a change to the
  server's player never fails a game that took it. Copies it could not compare are not a pass (exit 2). A game with
  no copy needs no template.
- The 19 tests of the player itself load it from a saved paid answer (`MENU_ICONS_TEMPLATE`) and are skipped
  without one.

## 1.7.109 — 2026-11-29

- play-gate-finish now also holds the finish calls of onGame's server wired directly as `ongame`:
  `mcp__ongame__trace_emit` (build.done) and `mcp__ongame__profile_record_build`. Before, it held only
  `mcp__plugin_ongame_ongame__` ones, so a fleet game worker could record a build done without a play on record.
  1.7.106 left it out on purpose: a game played on another host left no play record on the agent's own host.
  The fleet now copies an accepted remote play's record to the worker's host. Measured on 2026-11-29: a Dripway build
  played on another host through `fleet-remote-play` passed this hook, under both names, on the worker's host.
  Not measured yet, so a guess: that a fleet game card's own remote-play finish passes too. Its first one shows it.
- `test/hooks-json.test.mjs` replaces the test that pinned the gate to the plugin's names. The new test checks that
  the gate holds both finish tools under both names, and no other tool or other server's `trace_emit`.

## 1.7.108 — 2026-11-29

- A menu icon picked again soon after leaving it no longer spins its gear twice as fast. A part that still finishes
  the turn its cut-off pick left makes that its new pick's turn when more than 1 rad of it is left; with less left,
  the new pick adds its own turn. Every part stays under 0.4 per frame at 60 fps at every select and cancel time
  swept (it was 0.444 at select, cancel, select on frames 0, 15 and 22); a press during a pick is still open (onGame
  board item i_ujl6j63j). The same bytes are served by onGame's `template:gamelabs-shell-bottom-nav`.
- `test/browser/menu-icons-phone.mjs` times a pick in the seconds the game passes to `icons.update`
  (`test/browser/pick-clock.mjs`), counting the update that ends it. It used the page's frame times capped at 100 ms,
  so a game on a stalled host (frames of 0.25-0.27 s) read a 0.76 s pick as 0.2 s and failed. It also needs the pick to
  have ended, and waits up to 10 s for that.

## 1.7.107 — 2026-11-28

- Every bottom menu's icons now move part by part, by default. A new skill, `skills/menu-icons`, says how: each icon
  is cut into at least two parts that move on their own, plus the whole icon. Each part reacts to a press from the
  moment the finger lands and plays in a pick sequence of 0.76 s; every part but a door-like swing also has an idle
  loop. Calm and reduced motion keep them still.
- `apply.mjs` writes three files into the game's `src/shell/`: the part player, ready clips by part role (`flap`,
  `hop`, `spin`, `pop`, `swing`, `glow`, and `hop`, `wobble` or `spin` for the whole icon), and `TabIconMotion`. That
  driver works with today's `template:shell-bottom-nav` unchanged. It never overwrites a game's own file.
- `check.mjs` fails a game whose `BottomNav` (or `BottomTabs` drawn another way) has icons that do not move part by
  part, and names its file and line. A driver counts only for the nav it takes: in the same class, in the scope
  that declares it, or imported from where it is exported. A nav returned straight from a function passes when a
  driver is left over. It also fails a missing, older or edited copy of the three files. It reads a
  syntax tree with the parser the gradients check bundles; a file it cannot read is never a pass.
- `/make-game` names the skill and runs `check.mjs` before a web game is called done. `phone-layout` and the polish
  phase point the tab bar there; the polish phase runs the check before its play gate.
- The part player and its numbers come from a shipped game's reviewed menu. Two changes: its frame loop makes no new
  array or pose, and the role clips reuse one pose each.
- `test/menu-icons.test.mjs` covers the clips (rest at both ends, closed idle loops, under 0.4 per frame at 60 fps
  through presses, picks and cut-off picks; a spin cut off just past its turn settles on that turn), the driver on
  a stand-in nav, and both scripts on fixture games.
- `test/browser/menu-icons-phone.mjs` plays a built game's menu on a 390x844 touch screen: idle, a held press, a
  pick, Calm, and the cost per frame. `test/browser/README.md` says how to build its fresh-game fixture.

## 1.7.106 — 2026-11-28

- The review hooks now also run when onGame's server is wired directly as a server named `ongame`
  (`claude --mcp-config`), whose tools are named `mcp__ongame__<tool>`. Before, `hooks/hooks.json` matched only
  `mcp__plugin_ongame_ongame__<tool>`. So after a direct `state_init` or asset registration, build-marker-write never
  wrote `.ongame/jury.json`, and phase-jury reviewed no code write. Measured in 19 fleet game sessions from
  2026-11-26 to 2026-11-28: none ran build-marker-write, and phase-jury skipped 138 writes for want of `jury.json`.
- Changed: build-marker-write (asset tools and `call_wait`), build-marker-write and skill-integrity (`state_init`), and
  build-marker-clear (`trace_emit`). Each matcher is anchored, so another server's tool of the same name does not match.
- play-gate-finish still holds only `mcp__plugin_ongame_ongame__` finish calls. A game played on another host has
  no play record on the agent's own host, so the gate would refuse that build's finish.
- `test/hooks-json.test.mjs` checks both tool names, another server's tool, and that the finish gate stays on the
  plugin's names. It tests each matcher by Claude Code's own rule: a matcher of plain names is a list of exact names,
  anything else is an unanchored regular expression.

## 1.7.105 — 2026-11-26

- The Analytics boot check rejects helpers whose names have another binding, including a parameter or local
  variable. It also stops reading later statements in the same block after a return, throw, break or continue.
- Uncaught throws from synchronous helpers also stop their callers. Returning helpers, unawaited async helpers,
  caught throws and finally blocks have controls for reachable consent calls.
- Regression tests cover shadowed helpers and unreachable consent calls, with controls for reachable calls.

## 1.7.104 — 2026-11-26

- A game with an **Analytics** switch applies a saved "off" at boot: `if (saved === 'off') setConsent(false);` in
  `src/main.ts`, before the first `await`. The deployed SDK starts after the game's code and sends what an earlier
  visit left queued, so an answer given after an `await` can come too late. `skills/analytics/SKILL.md` states the
  rule, and that a game never writes the SDK's own storage keys (`ongame_consent:*`, `ongame_spool:*`).
- `upgrade.mjs --check` fails such a game when its boot module calls no `setConsent` with an answer before its first
  `await`, when a game file it imports has a top-level `await`, or when its `src/telemetry.ts` drops a
  `setConsent(false)` made before the SDK starts. The upgrade run prints the same lines as notes and keeps its exit
  codes; `/publish` and the polish phase act on them. The boot check reads a syntax tree with the parser the
  gradients check already bundles.
- The shim that keeps that early answer is in onGame's scaffold from onGame commit `ef48b04`. `cli-v0.2.51`, the
  newest CLI release on 2026-11-25, still scaffolds the old shim, which fails the check. `/analytics add` takes the
  new one from a newer CLI. An upgrade never swaps the new shim for an older one.
- `test/analytics-upgrade.test.mjs` covers the call before and after the `await`, helpers, branches, callbacks,
  top-level `await` in the boot module and in what it imports, the boot module `index.html` names, and both shims.

## 1.7.103 — 2026-11-26

- `skills/game-verify/line-check.mjs` now prints a non-English file name in its "touched files differ" line as
  letters, `makegame/sahne-ğ.js`. Before, it printed octal codes in quotes, `"makegame/sahne-\304\237.js"`. That line
  came from `git diff --name-only`, which quotes such a name. The script now reads it with `git diff -z`, as 1.7.102
  did for `git log`.
- `test/game-verify-scripts.test.mjs`: the sub-folder case with `makegame/sahne-ğ.js` now also checks the printed
  name. It failed on 1.7.102.

## 1.7.102 — 2026-11-26

- `skills/game-verify/line-check.mjs` now lists an unmerged branch that changes a file with a non-English name, such
  as `sahne-ğ.js`. Before, it said "HEAD holds ... every other branch" and exited 0. `git log` printed the name in
  quotes with octal escapes, `"sahne-\304\237.js"`, and `git diff` matched no file for that text. The script now reads
  the names with `git log -z`. `core.quotePath=false` was not enough: git still quotes a name with a double quote.
- `test/game-verify-scripts.test.mjs` adds four cases. A branch changing `sahne-ğ.js`, the same with the game in
  `makegame/`, and a branch adding `say-"hi".js` (not on Windows) exit 1 and list the branch; all three exited 0 on
  1.7.101. A branch whose `sahne-ğ.js` change main already has still counts as squash-merged, exit 0.

## 1.7.101 — 2026-11-26

- `skills/game-verify/line-check.mjs` now lists unmerged branches when the game is in a sub-folder of its repository.
  Before, it said "HEAD holds ... every other branch" and exited 0 there. `git log` prints a branch's files from the
  repository root, and `git diff` read them from the game folder, so no file matched. The diff now reads them from the
  root (`:(top)`). Measured on a repository with its game in `makegame/`: the old script exited 0 there; the new one
  lists its unmerged 3-commit branch and exits 1, the same as a run on the repository root.
- `test/game-verify-scripts.test.mjs` adds three cases: a sub-folder game with an unmerged branch (exit 1), a
  sub-folder game whose branch main already has (exit 0), and a root game with an unmerged branch (exit 1).

## 1.7.100 — 2026-11-25

- A 2D web game can use the engine's ready-made main screen, settings popup, UI components and on-screen controls, and stay on the 2D frame with no three.js. The code, polish and audio phases no longer send such a game to the 3D frame. Its App file keeps `GamelabsApp` from `@gamebyte/gamelabsjs/core`; the modules are imported from `@gamebyte/gamelabsjs`.
- This needs gamelabs.js 4.2.4 or later, where the two entries share one copy of each class. On an older engine the phases say to upgrade first. New games get 4.2.4 from the CLI release that carries ongame PR 1356.
- `test/scaffold-dimension-text.test.mjs` checks the new text in the three phases, and that the old one-entry rule is gone.

## 1.7.99 — 2026-11-25

- `store-prep`, `store-build` and `store-submit` each get one line for onGame team members: when `playbook catalog`
  lists `ongame-game-launch`, the team's Google Play launch cycle, read the phase that matches the step (creatives;
  integrations and play-console; play-console and qa). Nothing from that skill is copied here. Without the `playbook`
  command, or before the skill is listed, the line does nothing. `store-build` and `store-submit` keep their limits:
  the agent still uploads nothing and never writes to a store.
- `test/launch-skill-pointer.test.mjs` checks the three lines, that each is conditional on the catalog, and this
  version.

## 1.7.98 — 2026-11-24

- New skill `skills/juice/SKILL.md`: feedback timings in milliseconds for a placement, a line clear, a combo, a big clear, game over and a refused move. They were measured frame by frame from 60 fps play video of a shipped grid puzzle game, with an error of one frame (17 ms). Each number is marked measured or inferred, says what it is for, and says how to scale it from a small event to a big one.
- `/make-game` and the polish phase, Sub-phase 5, point to the skill for timings and sizes. Sub-phase 5 now asks for a screen shake of one size that never grows: a combo makes it longer, not stronger. It no longer asks for a hit-stop on a match.
- `test/juice-skill.test.mjs` checks the marks, the scaling rules, the constants against the tables, the two links and this version. It also checks that the skill names no game.

## 1.7.97 — 2026-11-24

- The build panel's "Play here" link shows only for a preview of this build's game folder: the folder of its
  latest recorded `play_gate` run. A preview of another folder, or one started before this build's first
  recorded run, shows no link. Before, a preview of another game showed under this game's name.

## 1.7.96 — 2026-11-24

- A build panel in Claude Code shows the game being built: its name, its phase, the play check and the play link.
  It reads only what ongame's own tools answered. During a build it opens by itself as a sidebar when the terminal
  is at least 144 columns wide. On a narrower terminal, `/ongame-panel` opens it above the prompt.
  `/ongame-panel off` turns it off for every later session, and `/ongame-panel on` turns it back on.
- Claude Code 2.1.286 or later shows the panel where mods are allowed. An older Claude Code loads the plugin as
  before, without the panel: measured on 2.1.50, 2.1.100, 2.1.150, 2.1.250 and 2.1.280.
- `test/hooks-json.test.mjs` checks that the panel's module path stays inside the plugin, that its state belongs
  to the ongame plugin, and that `plugin.json` keeps to keys Claude Code 2.0.15 to 2.1.75 accept.

## 1.7.95 — 2026-11-24

- `skills/gradients/check.mjs` reads a game's code as a parsed syntax tree, not as text. Its rules are unchanged. Spacing, comments, semicolons, quotes, regex literals, type casts and `!` no longer change what it finds. Before, each new way of writing the same code needed its own fix.
- It parses with `@babel/parser` 7.29.14, bundled in `skills/gradients/vendor/` with its MIT license and listed in `NOTICE`. Nothing is installed: Node alone runs it.
- It now also reads `do ... while` loops, a `for` loop whose counter is declared before it (`for (; i < 20; i++)`), and Canvas styles set with a string key (`ctx['globalAlpha'] = ...`).
- A file it cannot parse is named and not checked. The run then exits 2, or 1 when it found a fade elsewhere. An unchecked file is never a pass.
- `test/gradients-syntax-tree.test.mjs` holds 13 cases the text check got wrong. The old tests and fixtures pass unchanged.

## 1.7.93 — 2026-11-24

- New game plans default to no needed-item coin shortage before 12 completed sessions and three full elapsed days, without purchases or rewarded ads. The starting planning assumption is four 5–6 minute sessions a day, about 66 minutes across 12 sessions.
- The shared economy runway checker rejects early shortages and insufficient simulation coverage for average and light players. A runnable example and tests cover both passing and failing plans.

## 1.7.91 — 2026-11-22

- The code phase asks the agent to pick a frame when it scaffolds a web game: `scaffold_materialize` takes `dimension`, `"2d"` or `"3d"`. A 2D game leaves three.js out. Measured on fresh scaffolds: 249.2 kB of gzipped JavaScript for 2D against 409.5 kB for 3D.
- The code phase states the rule a 2D frame needs: every file imports the engine from the same entry as the game's App file. The polish and audio phases say which ready-made engine modules stop a 2D frame at boot, and what to build instead.
- `dimension` needs the CLI release after `cli-v0.2.50`. An older CLI ignores it and writes the 3D frame, as before; the result then has no `dimension`.
- `test/scaffold-dimension-text.test.mjs` checks these lines and this version.

## 1.7.90 — 2026-11-21

Six skills from games that shipped to the web, Google Play and the App Store. Each rule comes from a failure seen on a
real release. Each script needs only Node and keeps one exit contract: 0 pass, 1 a finding, 2 bad usage or nothing
readable. The checks read the game; `chroma-key.mjs key` writes only the output it is given (atomically, never over
its input), and `line-check.mjs --fetch` updates remote-tracking refs, nothing else.

- `store-build`: turns a finished web game into the uploadable native package — Capacitor shell, native settings, an
  ad-free store build, the purchase key and package list, legal pages, an AAB and an emulator smoke run.
  `store-check.mjs` is the pre-upload gate: placeholder icon, empty purchase key, a remote `server.url`, an invalid or
  test-mode `build-info.json`, Android and iOS shipping different game files, target SDK below 36 (Play's requirement
  as of 2026-11), a missing Gradle wrapper, a release signed with the debug key, a debuggable build.
- `store-submit`: the review step. The agent never writes to a store; it prepares and the owner submits. Covers prices
  proven on the reviewed build, first in-app purchases sent with the version, privacy forms that match every SDK, the
  2.1 and 4.3 rejections, and click-by-click console steps. `check-text.mjs` fails a "no data collected" claim next
  to an analytics, ads or purchases SDK found in `package.json` or the native projects, and warns on level counts that
  go stale.
- `game-verify`: proof before "done" — test counts before and after, a proof run with real input on the built page,
  every screen at its fullest, a verdict only after the run ends. `line-check.mjs` finds local or remote branch work the
  checkout and the default branch lack, and a checkout behind the default branch, before a publish; `live-diff.mjs` hashes every built file against the live game.
- `mobile-ready`: the phone behaviour `/make-game`'s phone check does not list — pixel-ratio cap values, safe-area
  values that arrive after load, pause, backgrounding, the Android back-key order. `check.mjs` reads the source for
  what it can show.
- `forge-assets`: measure a generated asset before it goes in — painted checkerboards instead of alpha (key a flat
  magenta plate with `chroma-key.mjs`), sliced sprite sheets, the returned sound length, the character's pose and arm
  joints before and after rigging.
- `unity-port`: the release gates of a web-to-Unity port — visual and behaviour parity that block, save migration,
  the minimum Android API, per-face colour before theories.
- `/make-game` names `forge-assets`, `mobile-ready` and `game-verify` where their work starts; `/publish` runs
  `line-check.mjs` before and `live-diff.mjs` after a publish; `store-prep` hands off to `store-build` and
  `store-submit`; `unity` points to `unity-port`.
- `/publish` step 3 now uploads with `publish_upload({gameDir, publishId})`, as the polish phase already did. It
  told the agent to pass raw `uploads` and `source` by hand; on a build of about 100 files those slots are too large to
  pass on, which led to uploading to the signed URLs directly and skipping the boot check and the source copy. The
  slot form stays only for an older client that returns raw slots.
- `test/shipped-lessons-skills.test.mjs` checks the six skills load, are named and this version;
  `test/store-build-check.test.mjs`, `test/game-verify-scripts.test.mjs` and `test/check-scripts.test.mjs` hold each
  script's pass, finding and unreadable cases on fixtures (temporary git repos and a localhost server, no network).

## 1.7.89 — 2026-11-20

- `/make-game` says how to write the play script for a game played by dragging a finger, such as connect letters, draw a line or pull a slingshot: it uses a `drag` step through hit-area ids. The `drag` step needs the CLI release after `cli-v0.2.49`; that release is being prepared.
- `test/play-gate-text.test.mjs` checks the line and this version.

## 1.7.88 — 2026-11-20

- `/make-game` takes the flag `--no-concept`. It turns off the concept review default for a new game, and the agent judges the mode from the rest of the request. The flag stays out of the game's concept.
- `concept-to-game` now names its target: it registers `plan.target: "production"` with its phases.
- `test/concept-to-game-text.test.mjs` checks both lines and this version.

## 1.7.87 — 2026-11-20

- `/make-game` now tells the agent what to do with a teardown's `mechanics.json`. It copies the sheet into the game, starts the tuning from its numbers and writes `mechanics.bind.json`. `play_gate` then reports each bound number as `match`, `drift` or `unread`. It never blocks. The CLI release `cli-v0.2.49` has this `play_gate` result.
- The concept phase's look step names the file it writes, `docs/ART_DIRECTION.md`.
- The polish phase names the two session events the telemetry SDK sends, `session_start` and `session_end`.
- `test/source-parity-text.test.mjs` checks the three lines and this version.

## 1.7.86 — 2026-11-20

- The launch credit is now the onGame logo alone on a dark screen (`#0e121b`), with no caption and no motion: it holds for 1.2 s after the page loads, then fades. The "Built with" caption and the first-screen pill are gone, so nothing of onGame stays on the game's screens after the card.
- `/publish` and `skills/credit/apply.mjs` turn an older v1/v2 block into the v3 card in place and keep its `--wait` choice. A `--wait ready` card stays until the game calls `ready()` (whether or not the page has finished loading) and shows LOADING past 6 s, instead of lifting onto an empty stage on a slow first launch.
- If the card's script fails while setting up (a native bridge that throws), the CSS-only exit still lifts it at 6.5 s. `--check` now also fails a block that lost its logo or its `ready()` hook.
- `--badge` and `window.ongameCredit.leave()` are still accepted so older games keep building and running; neither does anything now.

## 1.7.85 — 2026-11-20

- `skills/gradients/check.mjs` keeps two canvases on one owner apart, such as `canvases.a` and `canvases.b`. A translucent fill on one no longer makes the other's shapes a fade. `test/fixtures/gradients/not-fades.ts` holds that case as a passing one.
- `skills/gradients/check.mjs` no longer flags a plain outline when the loop has a local named `alpha` or `color`. In `{ alpha: 1, color: 0xffffff }` both names are read as style keys. `test/fixtures/gradients/not-fades.ts` holds both loops as passing ones.

## 1.7.84 — 2026-11-20

- `/analytics add` no longer refuses a game that keeps its own helper named `telemetry`, such as `src/utils/telemetry.ts`. A relative import counts as an import from the shim only when it lands on `src/telemetry.ts`. An alias such as `@/telemetry` still counts as the shim.
- `test/analytics-upgrade.test.mjs` checks the helper, its re-exports, the alias and a `src/telemetry/` folder.
- Works with every ongame-cli release: the change is one script with no dependency.

## 1.7.83 — 2026-11-20

- `/make-game` starts a new game in the new `concept-to-game` mode unless the maker clearly asked for a prototype, a full game, a playable ad or docs only. The build researches the genre, makes concept screens, cuts them into game-ready assets and writes the docs. Then it stops for the maker's review before any code. The code work that follows is a continuation that keeps `concept-to-game`.
- Needs the ongame server that accepts `path: "concept-to-game"` (ongame card i_81m80wlu). Until then `state_init` refuses the new path.
- In `concept-to-game` the assets phase now cuts the concept screens into assets and wires no code. It runs before the docs and the code, so it builds its list from the concept screens, not `docs/GAME_DESIGN.md`. It records the cut assets in `docs/ASSETS.md`.
- The first code build after the concept review is a continuation with no game code yet. The build runner and the code phase now tell the agent to scaffold the engine in that case, then wire in the cut assets. A continuation of a game that has code still never scaffolds.
- First lessons: `genres/arrow-escape.md` (23 lessons on arrow escape puzzles: a fail state, sectioned levels, a schedule of new mechanics, late interstitials, purchases and launch ads), `studios/grand-games.md` (8 lessons) and `principles.md` (5 lessons for every genre). `TEMPLATE.md` is the shape for the next genre or studio.
- `genres/arrow-escape.md` also carries what our teardown of the Maze Out Android build shows, next to the podcast's lessons. Lessons 1, 2, 6, 7, 8 and 10 gain observed numbers: 5 lives at 30 minutes each, the obstacle levels, the hard-level beat and the timer. Each one keeps its label: *Observed:*, *Estimated by the source:* or *Our inference:*.
- Six new lessons, `arrow-escape/18` to `arrow-escape/23`: grow the board as the clock shrinks, boosters per fail state, rising continue prices, quick-clear combos, what plays after the last level, and a daily level with its own rules.
- `test/strategy-layer.test.mjs` checks every strategy file's shape, ids and wording, every lesson number's label, the `/make-game` section, the teardown's lessons and this version line.
- `skills/gradients/check.mjs` no longer reports a fill whose alpha changes just because shapes are drawn beside it on another object. A fill now counts as a fade only when a shape in the loop is drawn on the same object. Rings on one Graphics beside fading Canvas text pass.
- `test/fixtures/gradients/not-fades.ts` holds that case as a passing one.
- `skills/gradients/check.mjs` judges each growing shape only by the fills and Canvas style sets on its own drawing target, by its whole path. Plain rings beside see-through text on another object pass. `test/fixtures/gradients/not-fades.ts` holds that case as a passing one.
- `skills/gradients/check.mjs` no longer reports rings whose line width grows when their style is declared in a local variable. A style changed between its declaration and the drawing keeps the old handling, so a real fade is still reported.
- `/analytics add` now checks a game's own helper files named `telemetry`, such as `src/utils/telemetry.ts`. Only the shim itself, `src/telemetry.ts`, is skipped.
- The privacy page promises "you can turn analytics off in the game's settings" only when the maker says the player has that switch: `upgrade.mjs --opt-out yes`. The answer is kept in `.ongame/analytics.json`, and `--check` reads the page against it.
- A `setConsent` call in the game's code no longer counts as a switch. A game that calls `setConsent(true)` at start gets no such promise. When the code calls `setConsent` and no answer is on file, the run prints the `--opt-out` question.
- `test/analytics-upgrade.test.mjs` checks both cases and this version line.
- `skills/gradients/check.mjs` reads a call's object correctly when its name has a space before the bracket (`.stroke (`, `ctx.fillRect (`). Before, such a call matched no object, and a real fade was missed.
- `test/fixtures/gradients/strips.js` holds both spaced cases as reported fades.
- `/make-game` now reaches the game-making rules that lived only inside phase skills it does not open. They moved,
  word for word, into five skills Claude Code loads by their description, and `commands/make-game.md` points to each:
  `game-concept`, `game-code`, `difficulty-curve`, `asset-anchor` and `phone-layout`. The phase skills point to the
  same files, so a phase run reads the same text.
- `test/phase-rules-reachable.test.mjs` lists those 19 rules and checks that each is in a skill with a description
  that `/make-game` names.
- Works with every ongame-cli release: the change is skill text only.
- Works with every ongame-cli release: the change is one script with no dependency.

## 1.7.82 — 2026-11-20

- `/make-game` reads a strategy layer before designing a game: lessons on what made successful games work, by genre and by studio. Each lesson is applied, adapted or marked not used, and the decisions go to `docs/STRATEGY.md` before `docs/GAME_DESIGN.md`.
- The new `skills/strategy/SKILL.md` says how to pick the matching files, decide each lesson, check an existing game against them, and add a new source as lessons in our own words.
- First lessons: `genres/arrow-escape.md` (17 lessons on arrow escape puzzles: a fail state, sectioned levels, a schedule of new mechanics, late interstitials, purchases and launch ads), `studios/grand-games.md` (8 lessons) and `principles.md` (5 lessons for every genre). `TEMPLATE.md` is the shape for the next genre or studio.
- Every lesson number says where it came from: *Observed:* in the reviewed game, *Estimated by the source:*, or *Our inference:* when we chose it. Agents copy that label into `docs/STRATEGY.md` and `docs/GAME_DESIGN.md`, so our own thresholds never read as the source's facts.
- `test/strategy-layer.test.mjs` checks every strategy file's shape, ids and wording, the `/make-game` section and this version line.
- Works with every ongame-cli release: the change is skill text only.
- `skills/gradients/check.mjs` no longer reports rings whose line width grows while their colour stays the same. That is line art, not a fade. The check now looks only at a fill's colour and alpha for a fade; `width` and other style keys are ignored, and so is the width in a v7 `lineStyle(width, color, alpha)`.
- `test/fixtures/gradients/not-fades.ts` holds both ring cases as passing ones.
- Works with every ongame-cli release: the change is one script with no dependency.
- `skills/gradients/check.mjs` no longer reports a line whose alpha changes just because rings are drawn beside it on another object. A stroke now counts as a ring fade only when it strokes growing rings on its own object. Two Graphics kept on one owner (`layer.rings`, `layer.path`) count as two objects.
- `test/fixtures/gradients/not-fades.ts` holds both cases as passing ones.
- `skills/gradients/check.mjs` now reports a Canvas fade that sets a see-through `fillStyle` and then `globalAlpha = 1` before each growing shape. The check judges the two together, as the canvas paints with both; before, it read only the last one set.
- `test/fixtures/gradients/strips.js` holds it as a reported case.
- `skills/gradients/check.mjs` no longer blames one canvas for another canvas's colour. A growing shape is now judged only by the fills and Canvas style sets on its own object. Before, a see-through `a.fillStyle` made `b.fillRect` on another context count as a stacked fade.
- `test/fixtures/gradients/not-fades.ts` holds it as a passing case.
- `skills/gradients/check.mjs` no longer reports a Canvas line drawn in a loop with a changing `ctx.globalAlpha` and only `ctx.stroke()`. A tapered stroke along a path is line art. `globalAlpha` now counts as the fill or the stroke that the next paint call makes, so a stroke-only loop is a fade only when it strokes growing rings. Only paint calls on the same context count: a fill on another canvas beside the line does not make it a fill.
- `test/fixtures/gradients/not-fades.ts` holds the tapered stroke, alone and beside a fill on another context, as passing cases. `test/fixtures/gradients/strips.js` holds a `globalAlpha` glow on growing filled arcs and `globalAlpha` rings as reported cases.

## 1.7.81 — 2026-11-20

- New games report how they are played: `/make-game` and the code phase write analytics shim v2 calls (`screen()`, `levelStart()` / `levelEnd()`, `economy()`, a `label` on every interactive object). The polish phase checks them, as it checks level events.
- `/analytics add` upgrades an existing web game to shim v2. Every call the game already makes keeps working, and telemetry is wired into `index.html` again. A second run changes nothing.
- `skills/analytics/upgrade.mjs` does the file work: it swaps the shim (the old one is kept in `.ongame/archive/`), refuses when the game imports a name v2 lacks, and writes `public/privacy.html`.
- The maker is asked once whether the game is aimed at children. A children's game gets no analytics tag and no id; its privacy page says nothing is collected.
- The privacy page and `skills/analytics/store-labels.md` list exactly the 17 events in `skills/analytics/events.json`, with the App Store and Google Play answers.
- `/publish` writes the privacy page before it builds.
- Shim v2 itself comes from the bundled game template. With an older onGame CLI, `/analytics add` says to update it and leaves the shim as it was.
- `test/analytics-upgrade.test.mjs` checks these steps and this version line.

## 1.7.80 — 2026-11-20

- `skills/gradients/check.mjs` now finds two fades it missed. A Canvas glow that sets a see-through `fillStyle` and then calls a bare `ctx.fill()` on growing arcs is reported. A fade whose alpha is declared over two lines (`const t =` then `i / 20;`) is reported too.
- `test/fixtures/gradients/strips.js` holds both as reported cases.
- Works with every ongame-cli release: the change is one script with no dependency.
- Anything in a game that fades (a glow, light rays, a sky, a vignette, shading) is drawn as one shape with one gradient fill. The rule now has its own skill, `gradients`, which loads whenever a game draws one, in a new game or a change to a finished one. It gives the PixiJS v8 `FillGradient` code.
- `skills/gradients/check.mjs` finds fades faked with stacked rings, bands, strips or discs in a game's source and prints each as file:line. `/make-game` and the polish review run it before a game is called done. A colour picked per item (`palette[i]`, `colorOf(i)`, page dots, a segmented bar) and a new shape per pass are not fades and are not reported.
- `test/gradients-rule.test.mjs` checks it: stacked-ring rays fail, the same rays with one `FillGradient` pass.
- Works with every ongame-cli release: the change is skill text and one script with no dependency.

## 1.7.79 — 2026-11-20

- The audio phase adds a `music` row only when the game's design has a music slot, such as background music or an ambient track. A game without one gets no music.
- The music row calls `sound_request({ text, music: true, durationSeconds?, gameId? })`: one background track per game, 3–60 s. `text` names the mood, instruments and tempo.
- `test/music-row-rule.test.mjs` checks these lines and this version line.
- Needs ongame core with `music: true` on `sound_request`. Production core has it since 2026-11-20.

## 1.7.78 — 2026-11-20

- `/make-game` applies six game-design rules by default, to every new game and every change to a game's rules, levels, layout or economy: a capacity for every container, when a piece waits or is blocked, caps on what is in play, an odds model before the levels, phone sizes and readability, and a rival study of looks, sizes and economy that changes the game.
- The new `skills/game-design/SKILL.md` gives each rule's steps and defaults. The answers go to `docs/GAME_DESIGN.md` before the first level or game-rule code.
- `test/game-design-rules.test.mjs` checks these lines and this version line.
- Works with every ongame-cli release: the change is skill text only.

## 1.7.76 — 2026-11-19

- Light rays behind the end card now fade from bright at the centre to transparent at the edge. The polish phase's Sub-phase 8 gives the radial gradient code; `/make-game` points to it.
- The play review checks the win frame: rays that keep one flat colour out to their tips are a failed check. The maker adds the gradient, rebuilds and plays again.
- `test/end-card-rays-rule.test.mjs` checks these lines and this version line.
- Works with every ongame-cli release: the change is skill text only.

## 1.7.75 — 2026-11-19

- The assets skill's rig step says when a `forge_rig` job pays off: a character with no rig, or one missing a clip the game needs. It no longer calls `forge_rig` rig-only. The rigged GLB carries `idle`, `walk`, `run`, `attack`, `cast`, `hit` and `death`, and `clips: [names]` adds library clips.
- The step says to ask for every clip the game uses, because the rig builds a new skeleton. When the mesh cannot be rigged, the game code skips the missing clip.
- After the rig, the step compares `measurement.animations` with every clip the game needs, even when `warnings` is empty. A clip name the library does not know never reaches the warnings. The game code skips each missing clip.
- `test/rig-clip-gate.test.mjs` checks these lines and this version line.
- Works with every ongame-cli release: the change is skill text only.

## 1.7.74 — 2026-11-19

- The assets skill's rig step says to skip `forge_rig` when the delivered `measurement.animations` already has the clips the game needs. A 3d-char now arrives rigged with `idle`, `walk`, `run` and `jump`, so a rig job after every mesh cost a job for nothing.
- `test/rig-skip-when-animated.test.mjs` checks this line and this version line.
- Works with every ongame-cli release: the change is skill text only.

## 1.7.73 — 2026-11-19

- 3D character drafts are fast. In the assets phase, `charParams.speed: "fast"` gives a rigged character in about 45 s instead of about 3 minutes, at lower colour quality and with PBR off. The agent sets it for a preview, a draft or a placeholder, never for the hero the player looks at. `pbr: true` turns PBR back on for a draft.
- The same `charParams` entry says a 3d-char arrives rigged, and names the settings that give a static mesh instead: a `targetPolycount` under 30000, `shouldTexture: false` or a `poseMode`.
- The `3d-char` kind entry now says the same as ongame's: a character normally arrives rigged with `idle`, `walk`, `run` and `jump`, and `forge_rig` is for an empty `measurement.animations` or for more clips. The kind stays async-only.
- `test/char-speed-draft.test.mjs` checks these lines and this version line.
- Works with every ongame-cli release: ongame's server reads `charParams`, not the CLI.

## 1.7.72 — 2026-11-16

- `/make-game` and the polish phase say the phone layout is checked by `play_gate`'s `layout_fits` at 360x640 and 390x844. It fails cut-off or covered text and phone controls under 44x44 px, read from `window.__game.layout()`. The polish phase no longer restates those rules itself.
- A recalled lesson is reinforced with `brain_reinforce` only after its phase passes `phase_review`, or after `play_gate` passes. A `revise`, a `skip`, or a blocked or skipped play reinforces nothing. This is in `/make-game` and the code phase.
- `test/phone-layout-play.test.mjs` checks these lines and this version line.
- Needs ongame-cli 0.2.43 or later, the first release whose `play_gate` has `layout_fits`. On an older CLI, `play_gate` runs without the layout check.

## 1.7.71 — 2026-11-16

- `/make-game` plays a Unity game from its WebGL build in `{gameDir}/dist` (`-buildTarget WebGL`). The game prints `pass boot` when its first scene is ready, and taps use `tapAt`.
- `test/unity-webgl-play.test.mjs` checks the Unity play lines and this version line.
- Needs ongame-cli 0.2.42 or later, which plays Unity WebGL builds in `play_gate`.

## 1.7.70 — 2026-11-15

- Game icons get the icon model. The assets phase tells the agent to set `purpose: "icon"` on a 2d-static UI or HUD icon drawn from the prompt alone. ongame then draws it with the model that scored best on icons; an icon anchored with `editOf` keeps its anchor.
- `test/icon-purpose.test.mjs` checks that the assets skill carries the field and when to set it.

## 1.7.69 — 2026-11-13

- `/make-game`'s build workflow reads each builder's answer as a structured report. A phase counts as blocked only when a builder sets `ok` to false, or gives no report. The word "blocked" in a builder's text no longer marks a phase blocked. A blocked phase now names the ongame tool that failed.
- `test/build-report.test.mjs` runs `workflows/build.js` with fake builders and checks that rule.

## 1.7.68 — 2026-11-13

- Wins look rich and rewards look like the game. `/make-game` and the concept, assets and polish phases ask for layered, realistic celebration particles (glow, burst, confetti, sparkle, with depth, light and physical motion), never flat primitive particles. Coins and rewards are drawn in the game's own style with depth and shine, never a flat `$` coin, and the same coin art is used everywhere. Praise words sit tilted with their ribbon as one banner. The agent freezes the win celebration at its peak and looks at it before calling it done.
- `test/celebration-reward-rule.test.mjs` checks that all four files carry the rule.
- Sound effects fit the game and feel good. `/make-game` and the audio phase ask for soft, tactile, short sounds (taps, pops, slides, chimes) that name the game's material. 8-bit beeps and chiptune are used only for a retro or pixel game.
- The polish phase follows `skills/scene-transitions/SKILL.md` for the screen-to-screen edges. Its contact sheet can tap past a start menu. Publishing uses the `publishId` from `publish_game` instead of copying upload slots.
- New skills: `scene-transitions` (map and style every edge between big screens) and `store-prep` (get a finished game ready for the App Store and Google Play).
- Needs ongame-cli 0.2.40 or later, which has the contact sheet's `tap`.

## 1.7.67 — 2026-11-12

- The final `phase_review` of the code phase now names the source files for each engine: gamelabs, everything under `src/`; Unity, the C# scripts under `Assets/`; Godot, the `.gd` and `.cs` scripts under the folder that holds `project.godot`; native, the files the project's own build compiles. A Godot or native game no longer goes to review with an empty or partial artifact.
- `test/code-review-artifact.test.mjs` checks that rule: it names all four engines, and a Godot game with `project.godot` and `scripts/main.gd` sends that script, not zero files.

## 1.7.66 — 2026-11-12

- The code phase installs a new game's packages with `deps_install` instead of a shell `npm install`, so a sandboxed agent without network can still build. On a lost level the game now calls `trackLevelFail(n)`.
- At the end of a phase the agent confirms each recalled lesson that held up with `brain_reinforce`.
- `/make-game` asks for the scene-transitions procedure for games with more than one big screen. It writes `docs/TRANSITIONS.md`. Where `skills/scene-transitions/SKILL.md` is not on disk, the agent reads `pattern:scene-transitions` through `knowledge_get`.
- Needs ongame-cli 0.2.35 or later, which has `deps_install` and `brain_reinforce`.

## 1.7.65 — 2026-11-12

- In the code phase the agent no longer sends its own notes or a few picked files to `phase_review`. Each code write is already reviewed on the game's whole source. The agent calls `phase_review` once at the end, with every source file, only when code changed after the last feedback. `/make-game` asks for `phase_review` only for concept, docs and levels.

## 1.7.64 — 2026-11-12

- `/make-game` intake, the assets phase's art-style question and `/publish`'s game choice now ask with `ask_user`. The user picks from two to four options, with a picture beside each when one is on disk. A user with one game is asked Publish this game or Cancel. Needs ongame-cli 0.2.40 or later, which has `ask_user`.

## 1.7.63 — 2026-11-12

- A paying account that reached its daily limit of know-how entries is now told when the limit resets, instead of being told to retry shortly.

## 1.7.62 — 2026-11-12

- The phase skills are shorter. Tuned recipes (art prefix, asset sizes, sound timings, juice timings, level profiles, phone checks, Unity setup failures) now come from `knowledge_get` when a phase needs them. If that returns nothing, the agent continues with its own judgment.

## 1.7.61 — 2026-11-12

- When the user corrects a phase's work, the agent now reports that correction once with `friction_report`: what it did and what the user wanted instead. onGame learns from these reports. It skips a plain clarification, and it skips the report when the user objected to capture.

## 1.7.60 — 2026-11-12

- When a user says to stop only for critical things, the agent records it once and stops asking for routine approvals. It saves the wish with `brain_capture`, so later builds start with it. The asset manifest and the polish scope no longer wait for a yes while it holds.

## 1.7.59 — 2026-11-10

- The polish step's play gate line now names the public `ongame` server, like every other shipped line.

## 1.7.58 — 2026-11-10

- A game is now done only after it was played on record. `/make-game`, `/publish` and the polish step call `play_gate`: it plays the built game by keyboard as a desktop and by touch as a phone, to the win. The agent then looks at the footage and calls `play_review`. A new hook holds `build.done` and `profile_record_build` until that passed. Needs an ongame-cli release that has `play_gate`. An older one has no such hook: it logs a non-blocking hook error and the build finishes as before.

## 1.7.57 — 2026-11-10

- The polish step now plays every feature before the game is reviewed. It opens the built game with `?test=1` and reads one `pass` or `fail` line per feature. It fixes every failing feature and every feature with no line. Then it calls `contact_sheet`, so the review judges a working build as it plays.

## 1.7.56 — 2026-11-10

- The levels quality check now also reads the files that set prices, earnings and upgrade effects, not only the level curve. It can now tell when the levels and the economy do not fit together.

## 1.7.55 — 2026-10-31

- The design doc now says where each number came from: measured, set by the user, or a starting guess with the range to tune within. A guess no longer reads like a measurement, so it gets tuned.

## 1.7.54 — 2026-10-30

- The mascot player no longer stops a character for good. A tap on a character with no programme now ends on the idle still, a hold of 0 goes straight to the next clip, and a failed download tries again after a second. A clip whose download fails part way now frees the pages it did get.

## 1.7.53 — 2026-10-28

- A game's character can now perform on its menus and cards: `/make-game` follows a mascot video step that makes an idle still on a green screen, asks forge for short takes one at a time, checks each take (too still, cut off by the frame, no green screen), and packs the kept takes into transparent WebP pages with a ready player for Pixi. A video call that times out is no longer treated as failed: the step waits and looks in the library before anything is sent again.

## 1.7.52 — 2026-10-26

- Rigged characters, and asset requests that take longer than 45 seconds, now get the same quality review as every other generated asset. Needs ongame-cli 0.2.35 or newer, which updates itself at session start.

## 1.7.51 — 2026-10-26

- When the user asks to change work a phase already produced, the build now records the redo before repeating that phase.

## 1.7.50 — 2026-10-26

- New playable ads step: ask for playable ads for a game that already plays and the agent builds three short ads from the game's own code, art, sounds and mascot, checks with the game's own simulation that each one is a real challenge, shows them on a review page, and then makes one file per ad network (AppLovin, Unity Ads, Meta, Google) with your store link.

## 1.7.49 — 2026-10-22

- Before the agent hands game code over, it now reads and runs four code checks: layers kept apart, nothing allocated per frame, a core action that answers on three channels, and recalled lessons that show in the code. This holds for web and Unity games.

## 1.7.48 — 2026-10-20

- New art direction step: when an existing game should look like one consistent world, or you ask the agent to work as an art director, it audits every screen, writes the visual rules down before changing anything, and checks the result on phone and desktop, in every theme and on every screen.
- Animated mascots now breathe and blink while they wait between animations instead of freezing on a still frame.

## 1.7.47 — 2026-10-18

- After the browser check, the build now closes the game browser, so an open game no longer drains the battery.

## 1.7.45 — 2026-10-16

- Asset instructions now cover animated mascots made from video: either a crop of a finished screen, or the character on a green backdrop that is removed afterwards so the same clips play on every screen.
- Characters that move inside gameplay still use sprite animation.

## 1.7.44 — 2026-10-13

- Game-writing instructions now cover tap-triggered ads, delayed reward offers, privacy choices, store prices, pending purchases and restores.
- Older games check their helper exports before wiring these features. Reward readiness polling stops when its screen closes.
- This updates plugin instructions. The new scaffold watcher reaches makers in a future CLI release.

## 1.7.43 — 2026-10-13

- Web and Unity build instructions now provision shared GameAnalytics automatically, with each game identified by its title.
- Failed provisioning clears the previous config. Makers no longer supply analytics keys.

## 1.7.42 — 2026-10-12

- When a game upload fails or skips files, the agent now records it once, so failed publishes can be counted. Uploads work as before.
- Ships with CLI 0.2.27.

## 1.7.41 — 2026-10-09

- The publish texts now say who can read the kept copy of a game's source: every member of the gamebyte-ai organization. Before, they said it was kept "for your team".
- Ships with CLI 0.2.23.

## 1.7.40 — 2026-10-08

- `/ongame-statusline` now says the statusline also names a file the backup leaves out because it holds a key. Before, it said the marker shows only during a build. The file name shows from the first CLI release after 0.2.23.
- Ships with CLI 0.2.23.

## 1.7.39 — 2026-10-08

- In Claude Code, paid asset work started outside a build now really gets its jury review. 1.7.36 said so, but the plugin never ran the step that saves the review access after an image, 3D or sound request.
- Ships with CLI 0.2.23.

## 1.7.38 — 2026-10-08

- When an agent rigs or makes a 3D model, it now names the game when it starts the job, not only when it collects the result. The rig then counts toward that game's build.

## 1.7.37 — 2026-10-08

- Publishing a game with a large source folder no longer freezes. The source is packed as it is read and stops at the limit. A kept source may now be up to 400 MiB after compression (was 200 MiB).
- When a build's upload fails, publish no longer says the game is published. The result lists each failed file with its status. If the source upload failed too, its note says this build was not published. If the host refused index.html, that is true and the previous page stays live. If the connection dropped while sending index.html (status 0), the note can be wrong: either page may be live.
- On a Mac, login no longer hangs when the Keychain is unavailable. It stops and asks you to unlock or create your login Keychain.
- At a Mac desktop, login and tool startup wait up to 120 seconds while you type your Keychain password. Remote (SSH) sessions keep a 5-second limit. An SSH login waits while a desktop login on the same Mac unlocks the Keychain.
- A failed Mac Keychain write no longer prints your login tokens.
- When a source is over the limit, the source file is closed before the limit is reported, so Windows can clean it up.
- Ships with CLI 0.2.23.

## 1.7.36 — 2026-10-07

- A publish now boots the game first and refuses one that fails to start. It catches broken asset paths and boot errors; it does not judge whether a game is drawn. When the check cannot run, the game is published and you are told so.
- The publish boot check no longer refuses a real game drawn in two colours on one canvas. A hung page letterboxed in flat colours is still refused.
- A publish refuses a page whose HTML points at a file the build does not contain, before any file is sent.
- Paid asset work started outside a build now gets its jury review.
- Claude Code publishes keep the game source again.
- A kept game source never includes a file a .gitignore hides. A publish run from a folder inside the game no longer keeps only part of its source. Without git, no source is kept.
- Ships with CLI 0.2.22.

## 1.7.35 — 2026-10-07

- Glows, light rays, skies and ribbon shading in new games are now drawn as one shape with a smooth gradient fill, so they no longer show visible rings or bands. The polish phase reads the gradient guide before drawing the first one.

## 1.7.34 — 2026-10-06

- Every publish now records the game's GitHub repository on its build, or `none` when the game folder has no remote. Only the host and repository path are sent; a user name, token or port in the remote is dropped on your machine.
- The CLI now downloads a new release in the background and runs it on the next start, so a slow line no longer drops the update. A new release that fails to start falls back to the previous one.
- On Windows, a self-update now waits out a brief lock on the running `ongame` program instead of failing.
- Ships with CLI 0.2.21.

## 1.7.33 — 2026-10-04

- `/publish` and the polish phase now check before publishing: they confirm a build exists for the game and run `precheck.mjs` on `dist/`, which lists every file a publish would refuse at once.
- An imported game that still holds another maker's telemetry config is no longer published with it: the publish stops until that config is removed.
- Every unit of work in `/make-game` opens its build steps, so each build's time and review are recorded.
- Large Unity web games, including `.br` and `.gz` files, publish in one go. Unity builds start from the Unity project.
- A failed upload no longer puts a broken page live: `index.html` goes up last.
- Ships with CLI 0.2.20.

## 1.7.32 — 2026-10-02

- The "Built with onGame" credit is now checked as a phone: the pill leaves when play starts (`window.ongameCredit.leave()`), stays on one line at 360 px, and a game can place it above its own bottom bar. `/make-game` runs the credit and a phone check (pause, background audio, back key, pixel ratio, safe area) before calling a web game done.
- `/publish` and the polish phase pass the new `source` slot through and report it. Keeping a game's source is off for accounts unless it has been turned on for them; when it is off, nothing changes and nothing is said.

## 1.7.31 — 2026-10-02

- Before the levels of a level-based game (puzzle, casual or hybrid-casual stages) are generated or written, `/make-game` now runs a level design step: it decides where the game is hard, where it rests and where a booster is offered, measures the levels against that, has the result reviewed, and keeps it in `docs/LEVEL_DESIGN.md`.

## 1.7.30 — 2026-10-01

- Before writing a game rule (a hit, a match, a merge, a spawn, a jump, a state change), `/make-game` now looks in the mechanics library for verified code first, reads when each one does not fit, and carries the licence note with anything it copies.

## 1.7.29 — 2026-09-28

- Every published game now carries a "Built with onGame" credit: an animated card at launch and a small pill on the first screen that leaves on the first tap. `/publish` adds it before the build and checks the built page for it; `--badge top|off` moves the pill off a game's own UI, and `--wait ready` lets a game with a late first screen say when it is drawn.
- Ships with CLI 0.2.18.

## 1.7.28 — 2026-09-28

- Before writing movement for more than one moving thing (walkers, crowds, units, traffic), point the build at the agent-space guidance: what is floor, wall or a reserved zone, who collides with whom, how routes go round what they must not cross, and how to keep a crowd apart without changing the game's pace.

## 1.7.26 — 2026-09-24

- Add a storyboard step: before the first visual of a multi-scene game or a recurring character, settle the scenes and cast in `docs/STORYBOARD.md` and show it before generating anything. A replica fills it from the reference instead of skipping it.
- Point feel work at the game-feel guidance: which player moments need a response, the recipe for each, and how to check it frame by frame.
- Ships with CLI 0.2.18.

## 1.7.25 — 2026-09-16

- Temporarily suspend automatic workflow creation and phase routing; keep the phase definitions available.
- Let the agent clarify consequential ambiguity and contradictions one question at a time, then work from a structured brief and use a native goal when supported.
- Keep clear requests lightweight and preserve existing game identity and publishing.

All notable changes to `ongame-cli` are documented here. Distribution/plugin-manifest changes
(this repo) and CLI binary releases (tagged `cli-v*`) are both tracked in this one file since
they're released together conceptually, even though the CLI binary's own build lives in a
separate private repo.

## [1.7.24] - Mechanics guidance and instruction integrity

- The code phase and its implementation tasks now consult the mechanics library before writing
  gameplay rules, check each candidate's limits and evidence, and retain attribution when using it.
- Builds check the loaded plugin's instructions against its versioned content lock and report stale
  or incomplete installations with reinstall guidance that preserves the installation scope.
- Requires CLI binary `cli-v0.2.16` or newer; the launcher self-updates.

## [1.7.19] - Boot the build before publishing

Two generated games were published as a black page with a clean console, and no step in the
pipeline had ever opened the file being published. The dev server hides both causes by construction,
and the publish check compares bytes, not behaviour.

- **New:** the polish phase's deploy step now calls `verify_build({gameDir})` between `npm run build`
  and publish. It boots `dist/` in a real browser served from a sub-path, the way a published game is
  served, and answers `pass` / `fail` / `unverified` — three different things. `fail` blocks the
  publish; `unverified` ("we did not look") never counts as a failure and never authorises publishing
  either. Requires CLI binary `cli-v0.2.12` or newer (the launcher self-updates).

## [1.5.0] - Concept-driven assets

The `concept` phase already produced a menu mock and in-game frames with the HUD, and the `assets`
phase never looked at them — it built its manifest from the design doc and the approved pictures went
unused. The gap is now closed by asking.

- **New:** before building the asset manifest, the assets phase finds the concept visuals (reading
  `docs/CONCEPT.md`, checking the files exist and are real generations rather than gray-box
  placeholders) and asks whether the game should look like them. Plain language, in the agent's own
  voice — never pipeline vocabulary.
- Partial answers are honoured per group: "keep this menu" sources the menu from the concept and the
  rest from the doc. An unanswered question is unresolved, not consent — asked once more, then it
  falls back to the doc and says so, that being the cheaper and reversible path.
- When a group is sourced from the concept, the visual is copied into `assets/reference/`, uploaded
  via `forge_reference` / `reference_upload`, and the returned `assetId` becomes that group's `editOf`
  anchor — so "it will look like the concept" is wired, not just promised. Sprite sheets are carved
  out explicitly (they generate from the prompt and ignore `editOf`) and reported as style-matched by
  description.
- Backed by the gated `pattern:concept-deconstruction` knowledge: types and a placement table rather
  than one asset per visible object, and a shared frame extracted once instead of baked into every
  item.

## [1.4.x] - Not documented at the time

Shipped without changelog entries; recorded here for continuity: phase-skill sync from source (1.4.0),
the build-record instructions customers had never received (1.4.1), and the telemetry level-event
correction (1.4.2).

## [1.3.0] - Windows x64 support

First-class Windows support. Nothing in the payload is platform-specific any more: one manifest, one
launcher name, one implementation of every piece of logic.

- **New:** `install.ps1` (served at `https://cli.ongame.ai/install.ps1`, run with
  `irm https://cli.ongame.ai/install.ps1 | iex`). Windows PowerShell 5.1 and PowerShell 7, WoW64-correct
  architecture detection, checksum-verified download, rename-aside install over a running binary,
  non-truncating registry PATH update (never `setx`), then the same `ongame-cli install` handoff
  `install.sh` uses. `-NoPathUpdate` / `-NoPluginSetup` (also readable from `$env:ONGAME_NO_PATH_UPDATE` /
  `$env:ONGAME_NO_PLUGIN_SETUP`, since `irm | iex` cannot pass parameters).
- **New:** `bin/ongame-launcher.exe` — the Windows twin of `bin/ongame-launcher`, a ~10KB C trampoline
  built reproducibly from `bin/win/ongame-launcher.c`. Both are reached through the SAME manifest string:
  an extensionless spawn path resolves to its `.exe` sibling on Windows.
- **Changed:** `hooks/hooks.json` now uses Claude Code's **exec form** (`command` + `args`) and points every
  hook at `bin/ongame-launcher` with `["hook", "<name>"]`. Exec form spawns a real executable with no shell
  on any platform, which removes three whole failure classes at once: the Git-Bash-vs-PowerShell dispatch,
  `${CLAUDE_PLUGIN_ROOT}` backslashes eaten as shell escapes, and a space in the user's name splitting the
  command into words.
- **Changed:** the `playwright` MCP server now goes through `bin/ongame-launcher playwright` instead of bare
  `npx`. `npx` is `npx.cmd` on Windows and a `.cmd` shim cannot be spawned without a shell — and neither a
  plugin's `mcpServers` block nor Codex's `[mcp_servers]` has a per-platform override, so one command string
  has to work everywhere.
- **Removed:** `hooks/*.sh` and `scripts/*.sh`. Every one of them was silently dead on a Windows machine
  without Git for Windows, where Claude Code registers no Bash tool at all. They now live inside the binary
  as `ongame-cli hook <name>` / `ongame-cli statusline`, with real unit tests — one implementation, not a
  POSIX copy and a Windows copy.
- **New:** `test/mock-release-server.mjs` — a dependency-free stand-in for the two GitHub hosts the install
  path talks to, plus the `ONGAME_LAUNCHER_API_ROOT` / `ONGAME_LAUNCHER_DOWNLOAD_ROOT` seams in `install.sh`
  and `install.ps1` that reach it (the launcher and the binary's updater already honoured those two names).
  Both installers were previously the one production path nothing could test end to end; the release gate now
  runs each of them against a real HTTP server and asserts checksum verification, idempotency, and that a
  corrupt release leaves no partial install. Unset in production, the seams change nothing — and they cannot
  weaken the trust chain, because `checksums.txt` is fetched from the same root as the binary and the sha256
  check stays unconditional.

## [1.2.3] - CRLF install fix

- **Fix:** add `.gitattributes` (`* text=auto eol=lf`) so shell scripts are ALWAYS checked out with LF,
  regardless of the user's `git config core.autocrlf`. Without it, a user whose git has
  `core.autocrlf=true` received CRLF line endings on `claude plugin install`, which broke the script
  shebangs and silently killed the plugin:
  - `bin/ongame-launcher` → `bad interpreter: /bin/sh^M` — the MCP server never started, so **none of the
    ongame tools appeared** in the session.
  - `hooks/browser-check.sh` → `env: bash
: No such file or directory` — the SessionStart hook error.
  Repo blobs were already LF; the corruption happened at checkout on the user's machine. `.gitattributes`
  overrides `core.autocrlf`, fixing it at the source for every install. Version bumped so the version-gated
  auto-update pulls the fix into a fresh, LF-clean plugin cache.

## [1.0.0] - Unreleased

Initial public release of the ongame-cli distribution.

- `install.sh`: one-line curl\|sh installer — OS/arch detection, checksum-verified binary
  download, PATH setup, Claude Code + Codex CLI MCP registration.
- `.claude-plugin/plugin.json` + `marketplace.json`: static Claude Code plugin manifest — a thin
  shim (`bin/ongame-launcher`) in front of the self-updating `ongame-cli` binary.
- `bin/ongame-launcher`: dependency-free Node.js launcher — checks GitHub Releases for a newer
  `ongame-cli` build at every process start, verifies its checksum, swaps it in place, then execs
  into it.
- `codex/config-snippet.toml`: MCP server registration for OpenAI Codex CLI.
