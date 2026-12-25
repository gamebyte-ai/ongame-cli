# Shop bundle cards

For games with levels, use `skills/level-design/SKILL.md` Step 6 when planning bundles or changing
prices, rewards, boosters or unlocks. A price-only edit counts. Skip this for visual changes alone.

Apply this standard whenever a game includes a Shop with purchasable bundles or packs (Starter Pack,
No Ads, Essential, Deluxe, Premium, Ultimate, or equivalent tiers). Source reference: Cube Land
(`com.rotatelab.cubeblast` 0.6.7) bundle architecture (`BundleBgTop*.png`, `BundleBgBottom*.png`,
`Ribon_*.png`, `Buy Button Green_BlueBG.png`, and `ShopItem*Bundle.prefab`).

A weak shop fails in one predictable way: a flat single-zone cream or pale card with a thin neutral
border blends into the shop background, icons float with no stage or glow, and every tier after Starter
Pack looks identical. Note that a bright cream or pale-tinted upper showcase is **not** a defect on its
own — Cube Land's own `BundleBgTop.png` uses a pale warm cream showcase (`#fdfcca`) — because the visual
pop comes from a **thick saturated outer frame**, a **deeper/warmer lower deck**, and a **glowing hero
stage** that make every bundle read as a distinct, collectible offer on first glance.

## 1. Two-zone themed bundle architecture

Build every bundle card as two colour-coordinated zones inside a thick bevelled outer frame — never a
single flat rectangle with floating art (Cube Land prefabs size `BottomPayArea` to `~43%` of the
`880x370` card height, leaving `~57%` for the upper showcase):

1. **Thick saturated outer frame:** a bold bevelled border in the bundle's theme colour (`#2b72fb` royal
   blue, `#d22aeb` magenta, `#0962c5` cobalt, `#982bfb` royal purple — or game-matched saturated frame
   hues) that separates the card cleanly from the shop page background. Never let a pale card sit on a
   pale shop backdrop with a thin neutral border.
2. **Upper luminous showcase zone (`ContentBg`):** a bright, luminous stage holding the hero bundle
   reward (coins, chest, gem pile, No Ads badge).
   - Place a **soft radial hero glow / rotating light rays** behind the hero art (Cube Land layers a
     `300x300` `IconGlow` at `alpha 0.52` behind the hero; in web builds draw soft rotating radial light
     rays as one shape with one radial `FillGradient` fading to transparent at the edge per
     `skills/gradients/SKILL.md` — never flat rays or stacked rings).
   - Add **3–4 random twinkling sparkles** (`StudioRewardSparkle` from `skills/studio-effects/SKILL.md`;
     Cube Land places 3 stars `Star`, `Star_1`, `Star_2` over the hero, tinted warm gold `#ffd300` on
     Essential/Deluxe/Premium/NoAds) so the showcase feels alive (honour `prefers-reduced-motion`).
   - Show the headline coin amount in bold high-contrast display type with a thick dark outline (Cube
     Land's `CoinOfferText` uses bold white `#ffffff` over light showcases; `#ffd300` gold with a thick
     dark outline also reads cleanly over darker cyan/cobalt stages).
3. **Lower deeper or warmer deck (`BottomPayArea`):** a visibly richer, deeper or warmer zone forming
   the bottom `~43%` shelf of the card (`#fbda81` -> `#d69c2d` golden amber under the cream showcase,
   `#ffbe05` -> `#d88906` deep amber under yellow, `#0966e9` -> `#0650e4` cobalt under cyan, or
   `#bb81fb` -> `#712ad6` royal violet under lavender).
   - Place secondary items (boosters, unlimited lives, hammers, shuffles) inside contrasting sub-item
     pills or slots with clear count badges (`x3`, `30m`), never floating loose.
   - Anchor the **Buy CTA** here as a high-contrast 3D green pill button (`>= 44 px` tall, glossy top
     highlight, bold outlined price read from `products()` — never hardcoded; Cube Land's
     `Buy Button Green_BlueBG.png` shifts `#52e900` -> `#3dd021` -> `#14a165`).
4. **Overlapping themed top ribbon (`Ribbon`):** a bold banner overlapping the top edge of the card
   (Cube Land ships `Ribon_Bundle.png` / `No ADS_Ribon.png` in royal blue `#3794fd` -> `#287df5` and
   `Ribon_Starter.png` in vivid purple `#c13bfe` -> `#9e20f7`), carrying the bundle title (`Starter
   Pack`, `No Ads`, `Deluxe`, etc.) in large outlined display type.

## 2. Distinct tier themes across bundles

Adjacent bundles in the shop must wear **distinct saturated frames and two-zone palettes** so each tier
escalates visually. Giving only Starter Pack a bright colour while leaving the rest flat or uniform is a
defect.

Adapt the exact hues to the game's locked `docs/ART_DIRECTION.md`, while preserving strong contrast
between the thick outer frame, upper showcase, lower deck, ribbon, and shop canvas. Measured 4-palette
set from Cube Land's `assets/textures/BundleBgTop*.png` and `BundleBgBottom*.png` (recommended tier
order for stacked shop cards; prefab `.meta` sprite mappings are absent from the teardown):

| recommended tier role | theme id | Cube Land textures | thick outer frame | upper showcase (`ContentBg`) | lower deck (`BottomPayArea`) | top ribbon (`Ribbon`) |
|---|---|---|---|---|---|---|
| Starter / Entry | `royal-amber` | `BundleBgTop` + `BundleBgBottom` | Royal Blue (`#2b72fb`, lip `#214af3`) | Pale Warm Cream (`#fdfcca` -> `#f1e583`) | Golden Amber (`#fbda81` -> `#d69c2d`) | Royal Blue (`#3794fd` -> `#287df5`) |
| Featured / No Ads | `magenta-gold` | `BundleBgTop_2` + `BundleBgBottom_2` | Vivid Magenta (`#d22aeb`, edge `#8d13a8`) | Bright Yellow (`#f6d525` -> `#dbb012`) | Deep Amber (`#ffbe05` -> `#d88906`) | Vivid Purple (`#c13bfe` -> `#9e20f7`) |
| Mid Tier (Essential / Deluxe) | `cyan-cobalt` | `BundleBgTop_3` + `BundleBgBottom_3` | Cobalt Blue (`#0962c5`, bevel `#29d7ff`) | Bright Cyan (`#08ccfb` -> `#0494f6`) | Deep Cobalt (`#0966e9` -> `#0650e4`) | Royal Blue (`#3794fd` -> `#287df5`) |
| Top Tier (Premium / Ultimate) | `purple-lavender` | `BundleBgTop_5` + `BundleBgBottom_4` | Royal Purple (`#982bfb`, lip `#af22f6`) | Pale Lavender (`#e7cafd` -> `#b783f1`) | Royal Violet (`#bb81fb` -> `#712ad6`) | Vivid Purple (`#c13bfe` -> `#9e20f7`) |

- Keep the Buy CTA bright emerald green (`#52e900` -> `#14a165` in Cube Land, `#45cf3d` -> `#1f8d24` in
  `studio-ui-kit`, or game-matched vivid green) across tiers so the purchase action pops against every
  bundle palette.
- If a game uses the Royal Blue and Gold shell kit (`skills/studio-ui-kit/SKILL.md`), start directly
  from `StudioShopBundleCard`, `STUDIO_BUNDLE_THEMES`, `paintStudioBundleCard` and
  `paintStudioBundleRibbon` in `src/shell/studioScreens.ts` and `src/shell/studioKitTheme.ts`, and
  drop in the game's forged hero art, coin icon and booster icons. Pass either a preset key or a custom
  `StudioBundleTheme` object to match the game's locked art direction without editing the kit files.

## 3. Visual self-check before done

Open the Shop screen on phone size (`390x844` and `360x640`) with every bundle visible and reject:

- A flat single-zone pale/cream card with a thin neutral border and no lower deck that blends into the
  shop backdrop (a bright cream or lavender showcase is fine only inside a thick saturated outer frame
  paired with a distinct deeper/warmer lower deck).
- A thin low-contrast card outline instead of a thick saturated framed bevel.
- Adjacent bundles sharing the same flat/pale theme (or only one coloured Starter Pack above plain cards).
- Floating icons with no radial glow / light-ray stage, sparkles, or lower offer deck.
- A Buy button under `44 px` tall, low contrast against its card, or showing a hardcoded price instead
  of `products()`.
