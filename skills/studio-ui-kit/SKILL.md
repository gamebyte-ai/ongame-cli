---
name: studio-ui-kit
description: When a web game should wear the studio's Royal Blue and Gold look (approved concept m_rys3xgrp) — apply.mjs copies the palette, the bottom-bar skin (48 px icons, a raised bulge over the selected tab, label only on it) and the Splash, Lobby, Win ("Perfect!") and Fail screens; check.mjs fails stale copies.
---

The Royal Blue and Gold kit is the studio's game-neutral shell look. It is opt-in: use it when the game's
art direction picks it, or when the user asks for the studio look. The kit carries no game's art. The game
drops in its own logo, backdrop, avatar and icons.

Look at `references/screens-reference.jpg` (concept m_rys3xgrp) before you place anything. The bottom-bar
reference is forge asset `m_p1hd3nro`; it shows another studio's game, so it is not copied here.

## 1. Install

```sh
node <this skill's dir>/apply.mjs <gameDir>
```

Writes `src/shell/studioKitTheme.ts`, `src/shell/studioNavSkin.ts` and `src/shell/studioScreens.ts`.
A second run refreshes stale copies. It never overwrites a same-named file without the
`// ongame:studio-ui-kit` marker: it exits 2 and writes nothing.

`studioNavSkin.ts` imports `./BottomNav.js` from the paid `template:shell-bottom-nav`. Install that first
with `skills/menu-icons/SKILL.md`. The kit restyles the bar; it never copies it.
`studioScreens.ts` imports `./rewardSparkle.js` from `skills/studio-effects/SKILL.md`. Run its `apply.mjs` first.

## 2. Palette and parts (`studioKitTheme.ts`)

| token | colour | use |
|---|---|---|
| `navy` | `#0b2a78` | backdrop edge, chips, avatar ring fill |
| `royal` | `#1a55d6` | bar, panels, ribbons |
| `sky` | `#4a95ff` | backdrop centre, selected tab |
| `gold` | `#ffcf3f` | frames, titles, progress bar |
| `green` / `red` / `blue` | `#45cf3d` / `#f0524a` / `#3b93ff` | go, stop and ad buttons |

- `paintStudioBackdrop`, `paintStudioPanel`, `paintStudioRibbon`, `paintStudioBundleCard` and
  `paintStudioBundleRibbon` each draw one shape with one gradient fill (`skills/gradients/SKILL.md`).
- `STUDIO_BUNDLE_THEMES` provides the 4 Shop bundle tier palettes measured from Cube Land
  (`royal-amber`, `magenta-gold`, `cyan-cobalt`, `purple-lavender`) and `STUDIO_KIT.coinGold`
  (`#ffd300`) for hero gold/sparkle accents.
- `studioText(text, size)` is the outlined title font. `StudioButton(label, kind)` is the pill button.
- `STUDIO_COPY` holds the default words. Localise them; keep the win title "Perfect!".

## 3. The four screens and Shop bundle cards (`studioScreens.ts`)

Each class is the look only. Flow, real loading progress, transitions and counters stay in their
templates. Every slot is game-owned art centred on (0, 0). A missing slot shows the kit backdrop.
Call `resize` on every layout change.

| screen / card | class | game-owned slots |
|---|---|---|
| Splash | `StudioSplash` | `logo`, `backdrop`; drive `setProgress` from `template:shell-splash` |
| Lobby | `StudioLobby` | `avatar`, `backdrop`, `levelArt`; mount counters at `chipSlots` |
| Win | `StudioResultCard('win')` | `coin`, `adIcon`; options `stars`, `reward` |
| Fail | `StudioResultCard('fail')` | `coin`, `loss`; options `continueOffer`, `lives` |
| Shop bundle | `StudioShopBundleCard` | `heroArt`, `coinIcon`, `items[]`; options `title`, `priceLabel`, `theme`, `coins`, `badge` |

- **Shop bundle cards (`StudioShopBundleCard`):** implements the two-zone bundle standard in
  `skills/game-design/shop-bundles.md`. Pass either a `STUDIO_BUNDLE_THEMES` key (distinct per stacked
  tier) or a custom `StudioBundleTheme` object matched to `docs/ART_DIRECTION.md`. Call `card.update(dt)`
  each frame while the Shop is open, `card.setReducedMotion(true)` when reduced motion is enabled, and
  wire `card.onBuy` to the store purchase flow.

- Win title is **"Perfect!"** (Can, i_8alwsuur). Never "Level Complete!".
- Win buttons: Continue, and **"Watch ad: x2"**, which doubles the coin reward. Ads stay labelled as ads.
  Show x2 by the Cube Land rule: from level 11, while a rewarded ad is ready (`skills/game-services/SKILL.md`).
  Keep the button live: `card.bindDoubleOffer(cb => watchRewardedReady(cb, 'double'))`. The ads package holds the
  level-11 gate (`placements.double`). The card shows or hides the button as readiness changes, and stops the watcher on destroy.
  `setDoubleOffer(shown)` sets it by hand; the `doubleOffer: false` option hides it at first.
- The earned stars and the reward coin sparkle at random (`StudioRewardSparkle`). Call the card's `update(dt)`
  every frame while it is open, and `setReducedMotion(true)` when the player asks for less motion.
- **Interaction with `skills/soft-launch-end-card/`:** soft-launch web games default to `soft-launch-end-card`
  for the post-win pre-end-card logo transition and animated end-card choreography. When this kit is installed
  (`// ongame:studio-ui-kit`), `soft-launch-end-card/check.mjs` treats `StudioResultCard('win')` as an explicit
  end-card choice automatically (or you can run `SoftLaunchEndCard` with `titleLine1: 'Perfect!', titleLine2: ''`).
- Fail buttons: the extra-moves offer, Give Up and the × close. Pass `lives: false` for a game with no lives.
- Wire `onPlay`, `onContinue`, `onDouble`, `onBuyMoves`, `onGiveUp` and `onClose` to the game's intents.

## 4. Lobby HUD

- Avatar top left, in a gold ring. The ring shows only when an avatar is given.
- Lives and coins come from `template:ui-currency-chip`. Place each chip's left edge at `chipSlots.lives`
  and `chipSlots.coins`; both points sit on the avatar's centre line.
- The level card and PLAY sit above the bar: pass the bar's `nav.contentBottom` to `lobby.resize`.

## 5. Bottom tabs

The tabs are fixed: Shop, Home, Settings (Home selected on open). Build them with `template:shell-bottom-nav`
and moving icons from `skills/menu-icons/SKILL.md`, then:

```ts
import { StudioNavSkin, STUDIO_NAV_PALETTE, studioTabIcon } from './shell/studioNavSkin.js';

// shop, home and settings are the menu-icons partedIcon(...) results
const nav = new BottomNav([
  { id: 'shop', label: 'Shop', icon: () => studioTabIcon(shop.view) },
  { id: 'home', label: 'Home', icon: () => studioTabIcon(home.view) },
  { id: 'settings', label: 'Settings', icon: () => studioTabIcon(settings.view) },
], 'home', STUDIO_NAV_PALETTE);
const skin = new StudioNavSkin(nav);
// each frame, after nav.update(dt), and after every nav.resize(...):
skin.update();
```

- `studioTabIcon` draws every icon 48 px wide instead of 36 px. The selected one grows and lifts.
- The skin draws one bar whose top edge rises in a rounded bulge over the selected tab, with a light rim and
  dividers between the unselected tabs. The bulge follows the template's sliding plate.
- Only the selected tab shows its label (the template's rule). The skin gives it the kit font.

## 6. Screen rules

- **First launch goes straight into the tutorial level.** No lobby, no menu first.
  Follow `skills/game-design/onboarding.md`.
- **Rating sheet:** ask once after the level-2 win, before level 3 starts. Use `template:store-review`
  (the native sheet; no question of our own before it; nothing on the web page).
- Every other launch opens the Lobby with the standard HUD (section 4) and the fixed tabs (section 5).

## 7. Check before done

```sh
node <this skill's dir>/check.mjs <gameDir>
```

Exit 0 when the kit is absent or current. Exit 1 lists a missing or stale kit file; re-run `apply.mjs`.
