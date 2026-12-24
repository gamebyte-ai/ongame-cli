---
name: studio-ui-kit
description: When a web game should wear one of the studio's starter UI themes — Royal Blue and Gold (approved concept m_rys3xgrp) or Bead Bay Coastal Sand & Driftwood (extracted from src-bead-bay) — apply.mjs copies the palettes, bottom-bar skin (48 px icons, smooth raised bulge + per-tab icon micro-animations, optional Dev tab), Splash, Lobby, Win ("Perfect!" with separate pre-end-card "Amazing!" interstitial, always 3 stars, 6-coin pile + coin-to-HUD-pill flight, direct-next -> Claim-to-Home flow) and broken-heart Fail screens, popups and Settings; check.mjs fails stale copies.
---

The studio UI kit is the game-neutral shell look with two built-in starter themes: **`royal-blue-gold`** (default,
approved concept `m_rys3xgrp`) and **`bead-bay`** (warm coastal sky, sand-parchment panels, driftwood timber rims,
turquoise/amber/mint buttons extracted from `src-bead-bay`). It is opt-in: use it when the game's art direction
picks a starter theme, or when the user asks for the studio or Bead Bay look. The kit carries no game's art. The
game drops in its own logo, backdrop, avatar and icons.

Look at `references/screens-reference.jpg` (concept m_rys3xgrp) before you place anything. The bottom-bar
reference is forge asset `m_p1hd3nro`; it shows another studio's game, so it is not copied here.

## 1. Install

```sh
node <this skill's dir>/apply.mjs <gameDir>
```

Writes `src/shell/studioKitTheme.ts`, `studioNavSkin.ts`, `studioScreens.ts`, `studioPopups.ts` and
`studioCelebration.ts`.
It installs the onGame Curve WOFF2 plus the OnGame Play fallback and its notice in `public/fonts/`.
OnGame Play has Turkish, Spanish and Portuguese accents as well as tabular digits. A missing or slow font uses the fallback stack without preventing the game from starting.

In async game boot, call and await `loadStudioFont()` from `studioKitTheme.ts` before creating any studio
UI (no top-level await). If the game serves assets from another location, pass the resolved OnGame Play fallback URL; Curve is installed at `fonts/onGameCurve-Regular.woff2`.
The kit uses onGame Curve by default and falls back to OnGame Play. UI copy stays owned by the game.
Verify Turkish headings such as “İşlem Başarılı”, “Değiştir” and “Çıkış” on the shipped font;
do not depend on per-letter browser fallback.
A second run refreshes stale copies. It never overwrites a same-named file without the
`// ongame:studio-ui-kit` marker: it exits 2 and writes nothing.

`studioNavSkin.ts` imports `./BottomNav.js` from the paid `template:shell-bottom-nav`. Install that first
with `skills/menu-icons/SKILL.md`. The kit restyles the bar; it never copies it.
`studioScreens.ts` imports `./rewardSparkle.js` from `skills/studio-effects/SKILL.md`. Run its `apply.mjs` first.

## 2. Starter themes and palette (`studioKitTheme.ts`)

Call `setStudioTheme('bead-bay')` at boot (before constructing screens/popups/nav) or pass `{ theme: 'bead-bay' }`
to individual widgets to switch from the default `'royal-blue-gold'` look to the Bead Bay coastal starter theme.

### Royal Blue & Gold (`royal-blue-gold`, default)

| token | colour | use |
|---|---|---|
| `navy` | `#0b2a78` | backdrop edge, chips, avatar ring fill |
| `royal` | `#1a55d6` | bar, panels, ribbons |
| `sky` | `#4a95ff` | backdrop centre, selected tab |
| `gold` | `#ffcf3f` | frames, titles, progress bar |
| `green` / `red` / `blue` | `#45cf3d` / `#f0524a` / `#3b93ff` | go, stop and ad buttons |

### Bead Bay Coastal (`bead-bay`, `BEAD_BAY_KIT`)

| token | colour | use |
|---|---|---|
| `navy` / `royal` | `#186890` / `#3d91c8` | coastal sky backdrop edge, nav caption outline, header bands |
| `sky` / `skyHorizon` | `#83d9fa` / `#f5e6c2` | sunlit coastal sky backdrop, active tab bulge |
| `surface` / `surfaceDeep` | `#fff9e9` / `#f3ddb0` | warm sand-parchment cards and popups |
| `driftwood` / `driftwoodDeep` | `#efcfa4` / `#d9b98c` | driftwood timber nav tray and warm card frames |
| `gold` / `green` / `blue` | `#f7c948` / `#66d44a` / `#4eb0dd` | warm amber/gold accents, coastal mint go, lagoon ad buttons |

- `paintStudioBackdrop`, `paintStudioPanel`, `paintStudioRibbon`, `paintStudioBundleCard` and
  `paintStudioBundleRibbon` each draw one shape with one gradient fill (`skills/gradients/SKILL.md`) and
  respect the active theme (or an explicit `themeId` argument).
- `STUDIO_BUNDLE_THEMES` provides the 4 Shop bundle tier palettes measured from Cube Land
  (`royal-amber`, `magenta-gold`, `cyan-cobalt`, `purple-lavender`) plus `'coastal-sand'` for Bead Bay, and
  `STUDIO_KIT.coinGold` (`#ffd300`) for hero gold/sparkle accents.
- `studioText(text, size)` is the outlined title font. `StudioButton(label, kind)` is the pill button.
- `STUDIO_COPY` holds the default words (including `claim: 'Claim'`, `rateUs: 'Rate Us'`, and `rateUsPrompt: 'Enjoying the Game?'`). Localise them; keep the win title "Perfect!".
- Built-in vector HUD/result icons: `drawStudioCoinIcon` (circular front-facing coin — never a stretched ellipse),
  `drawStudioStarIcon` / `studioStarNode` (5-point gold star), `drawStudioHeartIcon` (crisp heart for lives), and `drawStudioBrokenHeartIcon` (Mosaic Pop broken heart for the Fail screen).
- `STUDIO_SCRIM` and `BEAD_BAY_SCRIM` hold the measured dims (`resolveStudioTheme` selects the matching scrim).
- `paintStudioPopupFrame` draws one popup card (no second card inside). `studioCloseButton(r, onPress, theme?, style?)` draws
  the round × (`'standard'` overhanging disc or `'subtle'` theme-tokened quiet top-right × via `studioSubtleCloseButton`).
- `STUDIO_PLAY_ON_PRICES` is the Fail card's coin ladder: 900, then 1,900, then 2,900. After that, no more moves.

## 2a. Non-gameplay UX parity (Bead Bay standard across every game)

UI art style differs per game, but **UX outside gameplay stays identical across every game**. Apply the full checklist in `skills/game-design/ui-ux-standards.md`; this kit maps it to:
- Direct tutorial launch (`skills/game-design/onboarding.md`) and default **`onGame Curve`** typography via `loadStudioFont()`.
- Lobby HUD with circular front-facing coin icon, Cube Land-style heart with centered lives count, and unstretched `"Full"` / `mm:ss` timer.
- Widened bottom tabs with smooth bulge transitions, icon micro-animations, and optional non-store Dev tab (`STUDIO_DEV_TAB`).
- Top-right Settings (`StudioSettings`) without Credits or always-on toggles, with symmetrically centered action buttons cleanly inset inside the panel.
- Gold/bundle-only Shop (`StudioShopBundleCard`), single-focus Cube Land Rescue deals (`STUDIO_PLAY_ON_PRICES`: `900 -> 1,900 -> 2,900`), and broken-heart Lose screen (Mosaic Pop style).
- Win flow: energetic pre-celebration (`"Amazing!"` + optional theme-matched rank badge) before the end card → always 3 stars → balanced 6-coin pile with animated sparkles → curved coin flight (`StudioCoinFly`) to top-left HUD pill → `Continue` (levels 1–11) switching to `Claim`-to-Home (level 12+).
- No lobby through level 11 (`isStudioLobbyOpen(level)`): launch opens the current level and Settings shows `Retry`, not `Quit`.
- Rate Us & conversion popups (`StudioRateUsPopup`, `StudioPopup({ closeStyle: 'subtle' })`): animate Rate Us stars sequentially 1 → 5 on open, keep the primary conversion CTA sole with zero `'Not Now'` / `'Later'` button underneath, and dismiss via the subtle top-right `×` (`skills/game-design/ui-ux-standards.md` section 9).

## 2b. Buttons (measured from Cube Land)

- A press darkens the button to 78% in 0.1 s. It never shrinks. `setEnabled(false)` shows 78% at half alpha.
- Main buttons breathe: pass `{ breathe: true }` (PLAY, Continue, the extra-moves offer). Call
  `setBreathe(false)` when the player asks for reduced motion. Buttons animate on `PIXI.Ticker.shared`.

## 3. The four screens and Shop bundle cards (`studioScreens.ts`)

Each class is the look only. Flow, real loading progress, transitions and counters stay in their
templates. Every slot is game-owned art centred on (0, 0). A missing slot shows the kit backdrop.
Call `resize` on every layout change.

| screen / card | class | game-owned slots |
|---|---|---|
| Splash | `StudioSplash` | `logo`, `backdrop`; drive `setProgress` from `template:shell-splash` |
| Lobby | `StudioLobby` | `avatar`, `backdrop`, `levelArt`; mount counters at `chipSlots` |
| Win | `StudioResultCard('win')` | `coin`, `coinTexture`, `adIcon` | options `reward`, `stars` (default `3`), `level`, `flowMode`, `hudCoinTarget`, `onCoinFlySfx`, `onHudCoinImpact` |
| Fail | `StudioResultCard('fail')` | `coin`, `loss` (default `drawStudioBrokenHeartIcon`) | options `continueOffer`, `lives` |
| Popup | `StudioPopup(title, { contentHeight, curvedTitle, closeStyle })` | game content in `popup.content` |
| Rate Us | `StudioRateUsPopup(options)` | optional `starTexture` (default `studioStarNode` 5-star row with sequential 1 → 5 fill + sparkle on open); sole breathing `'Rate Us'` CTA + subtle top-right `×` (no `'Not Now'` button) |
| Settings | `StudioSettings(values, icons, options)` / `createStudioSettingsModule(options)` | optional row `icons` (built-in vector fallbacks); `sounds` URLs or `audio` port; `mode: 'lobby' \| 'ingame' \| 'ingame-no-lobby'` |
| HUD motion | `StudioHudFx` | none; `slideIn(nodes)`, `arrive(chip, x, y, opts?)` (1.18x punch + single-shape radial glow + 6 glints) |
| Coin flight | `StudioCoinFly` | optional `coinTexture`; `launch({ fromX, fromY, toX, toY, count, onPlaySfx, onArrive, onComplete })` |
| Shop bundle | `StudioShopBundleCard` | `heroArt`, `coinIcon`, `items[]`; options `title`, `priceLabel`, `theme`, `coins`, `badge` |

- **Shop bundle cards (`StudioShopBundleCard`):** implements the two-zone bundle standard in
  `skills/game-design/shop-bundles.md`. Pass either a `STUDIO_BUNDLE_THEMES` key (distinct per stacked
  tier) or a custom `StudioBundleTheme` object matched to `docs/ART_DIRECTION.md`. Call `card.update(dt)`
  each frame while the Shop is open, `card.setReducedMotion(true)` when reduced motion is enabled, and
  wire `card.onBuy` to the store purchase flow.

- Win title is **"Perfect!"** (Can, i_8alwsuur). Never "Level Complete!".
- **Separate `"Amazing!"` interstitial before the end card (`studioCelebration.ts`, Juicy Sort standard):**
  on win, `StudioResultCard('win')` plays `StudioCelebrationShout` (`"Amazing!"`) as its own full-screen
  interstitial (`~1.45 s` with `StudioFireworks` behind it) **before** `cardLayer` opens — never crammed
  into the end-card header. `StudioFireworks` keeps firing smoothly across both phases.
  Override via `StudioResultCard('win', slots, { fireworks: false, celebrationShout: 'Awesome!', celebrationPalette: 'coastal-sky', interstitialDurationSec: 1.45 })`
  or pass `celebrationShout: false` to open the card immediately.
  Both classes can also be mounted standalone on any custom win screen or combo burst, honour
  `setReducedMotion(true)`, and allocate zero objects inside `update(dt)`.
- **Win and Fail open the Cube Land way.** Once the `"Amazing!"` interstitial exits (or immediately on Fail),
  the title types in, one letter every 0.03 s, each shrinking from 2x over 0.3 s. A glow burst plays once
  behind it in 1 s (gold on a win, red on a fail). On a win, confetti flies from both sides alongside the
  fireworks. Call `update(dt)`.
- **Always 3 stars on win:** `StudioResultCard('win')` defaults to `stars: 3` and awards all 3 bright stars
  on every win (never 1 or 2 partial dimmed stars). Use crisp, cleanly cut high-res star assets (pass `slots.star`
  or `starFactory`). Pass `stars: 0` only when a non-star game explicitly hides stars.
- **Balanced 6-coin pile + animated sparkles + coin-to-HUD-pill flight:** the win reward displays a balanced
  6-coin pile with circular front-facing coin icons and real animated `StudioRewardSparkle` glints (never static
  painted sparkles). Pass `hudCoinTarget: { x, y, chip? }` (or call `card.flyCoinsToHud({ x, y, chip? }, onComplete)`)
  to launch pooled `StudioCoinFly` coins in curved arcs with trailing 4-point glints to the top-left HUD coin
  pill, firing rapid pitir-pitir `onCoinFlySfx` (`'coin-count-chime'` / `'coin-hit-hud'`) and `onHudCoinImpact`
  callbacks and punching the HUD pill via `hudFx.arrive(chip, x, y)` (1.18x scale punch + single-shape radial
  `FillGradient` glow + glints) on each hit.
- **Early direct-next → Claim-to-Home flow (`resolveStudioWinFlow`, `studioWinCtaLabel`):**
  `STUDIO_DIRECT_NEXT_UNTIL_LEVEL = 11`. For levels `1..11`, `flowMode` resolves to `'direct-next'`
  with CTA `"Continue"` (advance straight to the next level). From level `12+`, `flowMode` resolves to
  `'claim-to-home'` with CTA `"Claim"` (collect coins to the HUD pill and return to Home, matching Cube Land).
  Pass `level` (or explicit `flowMode`) to `StudioResultCard('win')` and wire `onContinue`. Pass `level` to the
  Fail card too: while the lobby is closed it hides the × and "You will lose a life"; wire `onGiveUp` to restart.
- **The same switch everywhere (`isStudioLobbyOpen(level, directNextUntilLevel?)`):** ask it at launch and for Settings:
  `settings.open(isStudioLobbyOpen(level) ? 'ingame' : 'ingame-no-lobby')`. While it is false, spend no life
  and show no lives pill (`skills/game-design/ui-ux-standards.md` section 7).
- Win buttons sit side by side: `Continue` (or `Claim` from level 12+), and **"CLAIM 2X"** with the video icon, which
  doubles the coin reward. The icon marks it as an ad (`skills/game-design/ui-ux-standards.md` section 10).
  Show x2 by the Cube Land rule: from level 11, while a rewarded ad is ready (`skills/game-services/SKILL.md`).
  Keep the button live: `card.bindDoubleOffer(cb => watchRewardedReady(cb, 'double'))`. The ads package holds the
  level-11 gate (`placements.double`). The card shows or hides the button as readiness changes, and stops the watcher on destroy.
  `setDoubleOffer(shown)` sets it by hand; the `doubleOffer: false` option hides it at first.
- The earned stars and the reward coins sparkle at random (`StudioRewardSparkle`). Call the card's `update(dt)`
  every frame while it is open, and `setReducedMotion(true)` when the player asks for less motion.
- **Interaction with `skills/soft-launch-end-card/`:** soft-launch web games default to `soft-launch-end-card`
  for the post-win pre-end-card logo transition and animated end-card choreography. When this kit is installed
  (`// ongame:studio-ui-kit`), `soft-launch-end-card/check.mjs` treats `StudioResultCard('win')` as an explicit
  end-card choice automatically (or you can run `SoftLaunchEndCard` with `titleLine1: 'Perfect!', titleLine2: ''`).
- **Broken-heart Fail screen (Mosaic Pop style):** `StudioResultCard('fail')` defaults to `drawStudioBrokenHeartIcon`
  when `slots.loss` is omitted (or pass a forged broken-heart sprite in `slots.loss`). Fail buttons: the extra-moves
  offer, Give Up and (once the lobby is open) the × close. Pass `lives: false` for a game with no lives.
  Price the offer from `STUDIO_PLAY_ON_PRICES` by how many times the player bought moves this level.
- **Coins to the HUD:** use `StudioCoinFly` (`studioCelebration.ts`) or `card.flyCoinsToHud(...)`. When each coin
  lands on the top-left HUD coin pill, call `hudFx.arrive(chip, chip.anchor.x, chip.anchor.y)`: the chip punches
  to 1.18x, pulses a single-shape radial `FillGradient` glow, and bursts 6 glints for 0.5 s alongside `coin-hit-hud`
  SFX and a light haptic pulse. The count-up stays the chip's own (`setTarget`); the trail writes nothing.

## 3a. Popups and Settings (`studioPopups.ts`)

- `StudioPopup`: one card with a darker header band and the title in it (pass `curvedTitle: true` for the
  arched Cube Land ribbon header; on by default for `StudioSettings`). By default (`closeStyle: 'standard'`),
  the 44 px × sits on the top-right corner, half over the edge and unclipped. For dismissible conversion
  popups (Rate Us, rewarded offers, refills, bundles), pass `closeStyle: 'subtle'` to mount the theme-tokened
  subtle top-right × instead of adding a competing `'Not Now'` / `'Later'` button under the CTA.
  The scrim is navy at 98% and takes every tap behind it.
- `StudioRateUsPopup(options)`: ready-made 5-star Rate Us popup using `closeStyle: 'subtle'`, sequential
  1 → 5 star fill + pop + sparkle glint animation on `open()` (with optional `onStarStep(starNumber)` chime /
  haptic hook and `setReducedMotion(true)` support), and one sole green `'Rate Us'` CTA (`onRate`, breathing
  only while open) with zero `'Not Now'` / `'Later'` secondary dismiss button
  (`skills/game-design/ui-ux-standards.md` section 9). Pass `gameName` or `title`, optional `starTexture`,
  and wire `onRate`, `onStarStep`, and `onClose`.
- `open()` fades the popup in while the card slides up; taps wait until it settles. `close()` fades it out and
  then calls `onClose`. The Android back key calls `close()` on the top popup. Call `update(dt)` while shown.
- `StudioToggle`: Cube Land pill switch (96 × 48 px visual, 112 × 56 px hitArea), green ON / navy OFF track,
  flat cream knob sliding in 0.15 s with ease-out.
- `StudioSettings`: Music, Sound and Vibration rows (70 px full-row tap targets with built-in vector icons
  when game `icons` are omitted). Leave `vibration` out where the platform has none. Save each value on its own;
  music off never mutes sound (`skills/game-design/sound.md`). **Never add a Credits button** in Settings.
  Action buttons sit cleanly inset inside the Settings panel (no horizontal overflow even during CTA breathing
  or on narrow 360 px phones). Switch context with `setMode('lobby' | 'ingame' | 'ingame-no-lobby')`:
  lobby omits Quit (and shows optional `Support`/`Privacy` buttons), while in-game shows breathing `Continue`
  and red `Quit` buttons. `'ingame-no-lobby'` shows `Continue` and red `Retry` with `Support`/`Privacy` below; wire
  `onRetry` to restart at once, without a confirmation. `setValue(key, on)` sets a switch without firing `onChange`.
- `createStudioSettingsModule(options)`: plug-and-play wrapper that loads saved settings via
  `localStorageStudioSettingsStore`, syncs audio/haptics immediately at boot before the modal opens, wires
  `sounds` URLs (`musicUrl`, `clickUrl`, `sfxUrls`) or a custom `audio` port, persists every tap, and exposes
  `open(mode?)`, `close()`, `update(dt)`, `resize(w, h)`, `playSfx(name)`, `startMusic()`, `stopMusic()`.
- Wire `onPlay`, `onContinue`, `onQuit`, `onRetry`, `onDouble`, `onBuyMoves`, `onGiveUp` and `onClose` to the game's intents.

## 4. Lobby HUD

- Avatar top left, in a gold ring. The ring shows only when an avatar is given.
- Lives and coins come from `template:ui-currency-chip`. Place each chip's left edge at `chipSlots.lives`
  and `chipSlots.coins`; both points sit on the avatar's centre line.
- **Lives (Cube Land):** use the chip's `on-icon` layout, so the count sits inside the heart. The lobby draws the
  pill behind it with "Full" or the mm:ss to the next life: call `lobby.setLivesCaption(studioLivesCaption(lives,
  max, msToNext))` once a second. The whole pill is one tap target: wire `lobby.onLives` (refill offer).
- Every chip is one tap target and carries the template's "+" badge. Call `chip.clearBadge()` on the Shop screen.
- Slide the HUD in on lobby entry: `hudFx.slideIn([avatar, livesChip, coinsChip])` (0.5 s, OutCubic).
- The level card and PLAY sit above the bar: pass the bar's `nav.contentBottom` to `lobby.resize`.

## 5. Bottom tabs

The player-facing tabs are fixed: Shop, Home, Settings (Home selected on open). Unselected icons draw at about
0.8 of the selected one, with no label, as in Cube Land. In dev and web preview builds (`import.meta.env.MODE !== 'store'`),
pass `studioBottomTabs(baseTabs, devTab, import.meta.env.MODE !== 'store')` (with `STUDIO_DEV_TAB`) to expose the
studio Dev tab for testing; strip it completely from store builds. Build tabs with `template:shell-bottom-nav` and
moving icons from `skills/menu-icons/SKILL.md`, then:

```ts
import { STUDIO_DEV_TAB, StudioNavSkin, studioBottomTabs, studioNavPalette, studioTabIcon } from './shell/studioNavSkin.js';

// shop, home, settings (and optional dev) are the menu-icons partedIcon(...) results
const tabs = studioBottomTabs(
  [
    { id: 'shop', label: 'Shop', icon: () => studioTabIcon(shop.view) },
    { id: 'home', label: 'Home', icon: () => studioTabIcon(home.view) },
    { id: 'settings', label: 'Settings', icon: () => studioTabIcon(settings.view) },
  ],
  { ...STUDIO_DEV_TAB, icon: () => studioTabIcon(dev.view) },
  import.meta.env.MODE !== 'store',
);
const nav = new BottomNav(tabs, 'home', studioNavPalette()); // returns STUDIO_NAV_PALETTE or BEAD_BAY_NAV_PALETTE for the active theme
const skin = new StudioNavSkin(nav);
// each frame, after nav.update(dt), and after every nav.resize(...):
skin.update(dt);
```

- `studioTabIcon` draws every icon 48 px wide instead of 36 px. The selected one grows and lifts.
- The skin draws one bar whose top edge rises in a rounded bulge over the selected tab, with a light rim and
  dividers between the unselected tabs. `skin.update(dt)` smoothly interpolates the bulge across tab changes
  and runs per-tab icon-specific micro-animations (Shop bag sway, Home spring bounce, Settings gear turn, Dev
  wrench pulse), honouring `skin.setReducedMotion(true)`.
- Only the selected tab shows its label (the template's rule). The skin gives it the kit font.

## 6. Screen rules

- **First launch goes straight into the tutorial level.** No lobby, no menu first.
  Follow `skills/game-design/onboarding.md`.
- **Rating sheet:** ask after the wins on levels 16, 21 and 26, never earlier. These levels are our
  *inference* from Cube Land's config (`skills/game-design/ui-ux-standards.md` sections 8 and 9). On store builds,
  use `template:store-review` (Cube Land's `RateUsManager` calls the native OS sheet directly; no question of our
  own before it; nothing on the web page). Whenever a game renders a custom Rate Us popup (for example a web
  preview or explicit custom 5-star dialog), use `StudioRateUsPopup` — one sole `'Rate Us'` CTA and a subtle
  top-right `×`, never a `'Not Now'` / `'Later'` button underneath.
- Launches while the lobby is closed open the current level (section 7 there). Later launches open the Lobby
  with the standard HUD (section 4) and the fixed tabs (section 5).

## 7. Check before done

```sh
node <this skill's dir>/check.mjs <gameDir>
```

Exit 0 when the kit is absent or current. Exit 1 lists a missing or stale kit file; re-run `apply.mjs`.
