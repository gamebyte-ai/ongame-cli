# Shop bundle cards

Apply this standard whenever a game includes a Shop with purchasable bundles or packs (Starter Pack,
No Ads, Essential, Deluxe, Premium, Ultimate, or equivalent tiers). Source reference: Cube Land
(`com.rotatelab.cubeblast` 0.6.7) bundle architecture.

A weak shop fails in one predictable way: a flat cream or pale card with a thin border blends into the
shop background, icons float with no stage or glow, and every tier after Starter Pack looks identical.
Every bundle card must read as a distinct, high-contrast, collectible offer on first glance.

## 1. Two-zone themed bundle architecture

Build every bundle card as two colour-coordinated zones inside a thick bevelled outer frame — never a
single flat rectangle with floating art:

1. **Thick coloured outer frame:** a bold bevelled border in the bundle's theme colour (or gold accent)
   that separates the card cleanly from the shop page background. Never let a pale card sit on a pale
   shop backdrop with a thin neutral border.
2. **Upper luminous showcase zone (`ContentBg`):** a brighter, saturated gradient stage holding the hero
   bundle reward (coins, chest, gem pile, No Ads badge).
   - Place **soft rotating radial light rays** behind the hero art, drawn as one shape with one radial
     `FillGradient` fading to transparent at the edge (`skills/gradients/SKILL.md` — never flat rays or
     stacked rings).
   - Add **3–4 random twinkling sparkles** (`StudioRewardSparkle` from `skills/studio-effects/SKILL.md`)
     over the hero reward so the showcase feels alive (honour `prefers-reduced-motion`).
   - Show the headline coin amount in bold warm gold (`#ffd300`) with a thick dark outline.
3. **Lower deeper saturated deck (`BottomPayArea`):** a visibly darker shade of the same theme forming
   the bottom shelf of the card.
   - Place secondary items (boosters, unlimited lives, hammers, shuffles) inside contrasting sub-item
     pills or slots with clear count badges (`x3`, `30m`), never floating loose.
   - Anchor the **Buy CTA** here as a high-contrast 3D green pill button (`>= 44 px` tall, glossy top
     highlight, bold outlined price read from `products()` — never hardcoded).
4. **Overlapping themed top ribbon (`Ribbon`):** a bold banner overlapping the top edge of the card,
   carrying the bundle title (`Starter Pack`, `No Ads`, `Deluxe`, etc.) in large outlined display type.

## 2. Distinct tier themes across bundles

Adjacent bundles in the shop must wear **distinct saturated themes** so each tier escalates visually.
Giving only Starter Pack a bright colour while leaving the rest pale or uniform is a defect.

Adapt the exact hues to the game's locked `docs/ART_DIRECTION.md`, while preserving strong contrast
between the card frame, upper showcase, lower deck, ribbon, and shop canvas. Reference 4-tier
progression from Cube Land:

| tier role | theme id | outer frame & showcase (`ContentBg`) | lower deck (`BottomPayArea`) | top ribbon (`Ribbon`) |
|---|---|---|---|---|
| Starter / Entry | `royal-amber` | Royal Blue (`#3b82f6` -> `#1d4ed8`) | Deep Navy (`#163487` -> `#0c1f59`) | Warm Amber / Gold (`#ffcf3f` -> `#d97706`) |
| Featured / No Ads | `magenta-gold` | Rich Magenta (`#f43f8e` -> `#be185d`) | Deep Plum (`#831843` -> `#4c0928`) | Warm Gold (`#ffcf3f` -> `#ea580c`) |
| Mid Tier (Essential / Deluxe) | `cyan-cobalt` | Bright Cyan (`#38bdf8` -> `#0284c7`) | Deep Cobalt (`#0e4d7a` -> `#082f49`) | Bright Sky (`#7dd3fc` -> `#0284c7`) |
| Top Tier (Premium / Ultimate) | `purple-lavender` | Royal Purple (`#a855f7` -> `#6d28d9`) | Deep Violet (`#4c1d95` -> `#2e1065`) | Luminous Lavender (`#e879f9` -> `#9333ea`) |

- Keep the Buy CTA emerald green (`#45cf3d` -> `#1f8d24` or game-matched bright green) across tiers so
  the purchase action pops against every bundle palette.
- If a game uses the Royal Blue and Gold shell kit (`skills/studio-ui-kit/SKILL.md`), start directly
  from `StudioShopBundleCard`, `STUDIO_BUNDLE_THEMES`, `paintStudioBundleCard` and
  `paintStudioBundleRibbon` in `src/shell/studioScreens.ts` and `src/shell/studioKitTheme.ts`, and
  drop in the game's forged hero art, coin icon and booster icons. Pass either a preset key or a custom
  `StudioBundleTheme` object to match the game's locked art direction without editing the kit files.

## 3. Visual self-check before done

Open the Shop screen on phone size (`390x844` and `360x640`) with every bundle visible and reject:

- A flat single-colour or washed-out cream/white card that blends into the shop backdrop.
- A thin low-contrast card outline instead of a thick framed bevel.
- Adjacent bundles sharing the same pale theme (or only one coloured Starter Pack above plain cards).
- Floating icons with no radial light-ray stage, sparkles, or lower offer deck.
- A Buy button under `44 px` tall, low contrast against its card, or showing a hardcoded price instead
  of `products()`.
