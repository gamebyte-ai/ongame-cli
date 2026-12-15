---
name: studio-ui-kit
description: When a web game should wear the studio's Royal Blue and Gold look (approved concept m_rys3xgrp) — apply.mjs copies the 32 forge-generated glossy UI art assets, asset loader, palette, bottom-bar skin (48 px icons, a raised bulge over the selected tab, label only on it) and the Splash, Lobby, Shop, Win ("Perfect!"), Fail ("Out of Space") and No ADS screens; check.mjs fails stale or missing copies.
---

The Royal Blue and Gold kit is the studio's game-neutral shell look. It is opt-in: use it when the game's
art direction picks it, or when the user asks for the studio look. The kit ships finished, glossy,
forge-generated Royal Blue & Gold UI art assets (buttons, ornate frames, curved ribbons, icons, coin piles,
hero graphics and radial backdrop) while leaving game-specific art (logo, backdrop override, avatar override,
level preview) in optional slots.

Look at `references/screens-reference.jpg` (concept `m_rys3xgrp`) before placing anything. The bottom-bar
reference is `m_p1hd3nro`, the Fail / Out of Space layout is adapted from `m_g3n5kwi8`, and the No ADS modal
is adapted from `m_qtbqjiw6`.

## 1. Install

```sh
node <this skill's dir>/apply.mjs <gameDir>
```

Writes:
- `src/shell/studioKitAssets.ts`, `src/shell/studioKitTheme.ts`, `src/shell/studioNavSkin.ts` and `src/shell/studioScreens.ts`
- `public/assets/studio-ui-kit/*.png` (32 studio-grade glossy Royal Blue & Gold PNGs)

A second run refreshes stale copies. It never overwrites a same-named shell file without the
`// ongame:studio-ui-kit` marker: it exits 2 and writes nothing.

`studioNavSkin.ts` imports `./BottomNav.js` from the paid `template:shell-bottom-nav`. Install that first
with `skills/menu-icons/SKILL.md`. The kit restyles the bar; it never copies it.

## 2. Boot & art assets (`studioKitAssets.ts`)

Preload the 32 PNG assets during boot/splash before mounting screens:

```ts
import { loadStudioKitAssets } from './shell/studioKitAssets.js';

await loadStudioKitAssets('./assets/studio-ui-kit', (ratio) => splash.setProgress(ratio));
```

- Bundled assets include: 18 glossy icons (`icon-shop`, `icon-home`, `icon-settings`, `icon-heart`, `icon-coin`,
  `icon-star`, `icon-star-empty`, `icon-broken-heart`, `icon-lock`, `icon-gift`, `icon-plus`, `icon-ad`,
  `icon-close`, `icon-avatar`, `icon-booster-wand`, `icon-booster-magnet`, `icon-no-ads`, `icon-heart-inf`),
  4 9-sliced buttons (`btn-green`, `btn-red`, `btn-blue`, `btn-purple`), 2 curved ribbons (`ribbon-royal`,
  `ribbon-red`), 1 ornate 9-sliced panel (`panel-frame`), 4 coin piles/chest (`coins-small`, `coins-medium`,
  `coins-large`, `coins-chest`), 2 hero graphics (`splash-crest`, `no-ads-hero`) and `backdrop-royal`.
- Every button, panel, ribbon and screen falls back cleanly to single-gradient vector fills (`skills/gradients/SKILL.md`)
  if rendered before `loadStudioKitAssets` resolves.

## 3. Palette and parts (`studioKitTheme.ts`)

| token | colour | use |
|---|---|---|
| `navy` / `navyDeep` | `#0b2a78` / `#071a4f` | backdrop edge, HUD pills, inset cards |
| `royal` | `#1a55d6` | bar, panels, ribbons |
| `sky` | `#4a95ff` | backdrop centre, selected tab highlight |
| `gold` / `goldShine` | `#ffcf3f` / `#fff3b8` | ornate frames, titles, progress bar, bar rim |
| `green` / `red` / `blue` / `purple` | `#45cf3d` / `#f0524a` / `#3b93ff` / `#a64dff` | go, stop, reward-ad and revive-ad buttons |

- `StudioPanelView`, `StudioRibbonView`, `StudioButton`, `StudioCloseButton` and `StudioHudPill` render the
  glossy forge PNG art automatically once loaded.
- `STUDIO_COPY` holds the default words. Localise freely; keep the win title `"Perfect!"` and keep every
  rewarded-ad button explicitly labelled as an ad (never `"FREE"`).

## 4. The six shared screens (`studioScreens.ts`)

Each class renders the look and interactive hits. Flow, economy, transitions and counters stay in the game
or its templates. Call `resize` on every layout change.

| screen | class | key slots & options |
|---|---|---|
| Splash | `StudioSplash` | `logo` (defaults to `splash-crest`), `backdrop`; drive `setProgress` from `template:shell-splash` |
| Lobby | `StudioLobby` | **No logo on Lobby**; top HUD avatar + Lives (`icon-heart`) + Coins (`icon-coin`) pills, optional `No ADS` badge, ornate level card & `PLAY` above bottom nav |
| Shop | `StudioShop` | Simple uncluttered layout: top featured bundle carousel + 3 or 6 gold coin packs (`packCount: 3 \| 6`) |
| Win | `StudioResultCard('win')` | Darker backdrop (`0.76`), `"Perfect!"` ribbon, 3 glossy stars, large central gold coin pile (**no board preview**) + `playCoinFlyTo(target)` on Claim, `"Watch ad: x2"` |
| Fail | `StudioResultCard('fail')` | Adapted from `m_g3n5kwi8`: `"Out of Space"` red ribbon, `icon-broken-heart`, coin revive + purple `"Watch ad: +3"` button, `"Hold to See Board"` peek, compact Fail-Proof Offer banner |
| No ADS | `StudioNoAdsModal` | Adapted from `m_qtbqjiw6`: `"No ADS"` ribbon, `no-ads-hero` retro TV art, 2 benefit rows (`Remove forced ads forever!`, `Keep the rewarded ads!`), glossy green price button & `X` close |

- Win title is **"Perfect!"** (Can, `i_8alwsuur`). Never `"Level Complete!"`.
- Ads stay explicitly labelled as ads (`"Watch ad: x2"`, `"Watch ad: +3"`), never `"FREE"`.
- On Win Claim, call `winCard.playCoinFlyTo(lobby.getCoinsIconGlobal(), onDone)` and step `winCard.update(dt)`
  in the frame ticker to animate glossy coins flying from the central pile into the Coins HUD pill.

## 5. Bottom tabs (`studioNavSkin.ts`)

The tabs are fixed: Shop, Home, Settings (Home selected on open). Build them with `template:shell-bottom-nav`
using `studioAssetTabIcon` (or `studioTabIcon` wrapping `menu-icons` parted icons), then apply `StudioNavSkin`:

```ts
import { StudioNavSkin, STUDIO_NAV_PALETTE, studioAssetTabIcon } from './shell/studioNavSkin.js';

const nav = new BottomNav([
  { id: 'shop', label: 'Shop', icon: () => studioAssetTabIcon('icon-shop') },
  { id: 'home', label: 'Home', icon: () => studioAssetTabIcon('icon-home') },
  { id: 'settings', label: 'Settings', icon: () => studioAssetTabIcon('icon-settings') },
], 'home', STUDIO_NAV_PALETTE);
const skin = new StudioNavSkin(nav);
// each frame, after nav.update(dt), and after every nav.resize(...):
skin.update();
```

- `studioTabIcon` / `studioAssetTabIcon` draw every icon 48 px wide instead of 36 px. The selected one grows
  and lifts into the raised bulge.
- Only the selected tab shows its label (the template's rule). The skin gives it the kit's outlined font.

## 6. Screen rules

- **First launch goes straight into the tutorial level.** No lobby, no menu first.
  Follow `skills/game-design/onboarding.md`.
- **Rating sheet:** ask once after the level-2 win, before level 3 starts. Use `template:store-review`
  (the native sheet; no question of our own before it; nothing on the web page).
- Every other launch opens the Lobby (no logo) with the standard HUD (Avatar, Lives, Coins) and the fixed tabs.

## 7. Check before done

```sh
node <this skill's dir>/check.mjs <gameDir>
```

Exit 0 when the kit is absent or current (all 4 shell modules and all 32 PNG assets match). Exit 1 lists any
missing or stale kit file; re-run `apply.mjs`.
