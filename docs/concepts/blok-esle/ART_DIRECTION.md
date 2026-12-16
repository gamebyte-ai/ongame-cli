# Blok Eşle: art direction

One visual language for both builds: the studio Royal Blue and Gold kit (`ongame:studio-ui-kit`, concept `m_rys3xgrp`).
The 3D object and its blocks keep the shipped game's 12 block colours (GAME_DESIGN.md).
The screens in [art/](art/) are the target. Run `ongame:concept-diff` against them.

## Palette (UI)

From `skills/studio-ui-kit/shell/studioKitTheme.ts`:

| role | hex |
|---|---|
| background top / panels | navy `#0b2a78` |
| background mid / pills | royal `#1a55d6` |
| background glow / open slot 1 | sky `#4a95ff` |
| frames, coins, title fill | gold `#ffcf3f`, deep `#c9820f`, shine `#fff3b8`, edge `#8a5208` |
| main button ("OYNA", "Devam", "Ücretsiz Devam Et") | green `#45cf3d`, deep `#1f8d24` |
| ad button ("Reklam izle: 2x") | blue `#3b93ff`, deep `#1650bf` |
| danger ("Yeniden Dene", close X, tray warning) | red `#f0524a`, deep `#ae2222` |
| text / text outline | `#ffffff` / `#0a2160` |
| end-card scrim | `#060912` at alpha 0.86 |

The background is a radial royal-to-navy fill with soft light rays behind the object.
Draw it as one shape with one gradient fill (`ongame:gradients`).

## Play screen layout (portrait, ratios of the safe-area height)

Measured from [art/01-gameplay.jpg](art/01-gameplay.jpg):

| element | y from | y to | notes |
|---|---|---|---|
| HUD row | 0.035 | 0.10 | pause (left), "Bölüm N • <object>" + progress bar, coin pill (right) |
| 4 colour slots | 0.14 | 0.28 | 4 equal gold-framed cards; each holds 3 rounded wells |
| locked slot | same | same | royal card, gold padlock, coin + "150" |
| "BEKLEME n/5" label | 0.30 | 0.32 | white, kit outline; turns red at 4/5 |
| waiting tray | 0.33 | 0.44 | gold-framed royal panel, 5 wells; shows the block's real cube shape |
| 3D object | 0.47 | 0.97 | 3/4 view from above, object centred, fills the width |

- Slot fill colour = the colour it wants (open slot tinted, e.g. sky blue for C, gold for Y).
- Tap targets are at least 44 px. The object is the only tap area for blocks.
- Lay the HUD out with layout components that reflow on resize (`ongame:phone-layout`).

## 3D object

- Cubes are glossy, bevelled, with a light top and a darker side (fill / light / dark per colour).
- A soft key light from the top-left. A contact shadow under the object. No hard black outlines.
- A free block shows a short gold glint. A blocked tap nudges by 0.16 s and slides back.
- Bevy: one instanced mesh per cube with a colour attribute.
  Web: three.js `InstancedMesh` with the same bevelled cube.

## Font plan (NB3 family)

The concept letters are one chunky rounded display face: Lilita One, the kit font (`STUDIO_FONT`).
Turn it into one font family, named `BlokEsle-NB3`, with 3 styles. Both builds ship the same files.

| style | use | fill | outline | shadow |
|---|---|---|---|---|
| NB3 Title | "Bölüm 1 / Tamamlandı!", "Bekleme Doldu!", logo letters | gold gradient `#fff3b8 → #ffcf3f → #c9820f` | 2 layers: `#8a5208` inner, `#0a2160` outer | 4 px down, 40 % black |
| NB3 Button | "OYNA", "Devam", "Yeniden Dene", "Reklam izle: 2x" | white | the button's deep colour | 3 px down |
| NB3 HUD | numbers and labels: "300", "3/108", "BEKLEME 4/5", "150" | white | `#0a2160` | 2 px down |

- Base file: Lilita One TTF (SIL Open Font License), with Turkish glyphs: ç ğ ı İ ö ş ü Ç Ğ Ö Ş Ü.
- Web: load the TTF with `FontFace`. Draw Title as Pixi text with the gradient, 2 strokes and drop shadow.
- Bevy: bake an MSDF atlas from the same TTF (msdf-atlas-gen).
  Draw the fill, the 2 outlines and the shadow in one text shader with the same widths.
- No text is painted into art. Every label is live text, so numbers can change.

## Splash and logo

- The logo is "BLOK" over "EŞLE". Each letter sits on its own glossy cube.
  BLOK is red, orange, yellow, green. EŞLE is sky, blue, purple, pink. All sit on a gold crest with a crown and a ribbon.
- Splash: the logo, "Yükleniyor..." and a gold loading bar ([art/02-splash.jpg](art/02-splash.jpg)).

## Win end card

Use the standard `com.pg.slice` end card from `ongame:soft-launch-end-card`, unchanged.
Timeline (ms from the last block clearing):

| beat | start |
|---|---|
| scrim `#060912` to 0.86 | 0 |
| pre-end-card logo transition (below) | 0 to 1833 |
| coin cascade (8 coins into 3 stacks) | 1833 |
| "Bölüm N" / "Tamamlandı!" letter by letter, both lines together | 2200 |
| "+100" count and coin sparkles | 2300 |
| chest pops (right) | 2500 |
| milestone bar "n/10" grows from the chest | 2700 |
| "Devam" green button | 2833 |
| "Reklam izle: 2x" blue button, level 11 and up only | 2913 |
| milestone bar fills one step | 3333 |

- The milestone icon is a gold-trimmed wooden chest ([art/04-win.jpg](art/04-win.jpg)). Never a cube.
- Pass the game's coin and chest art to the end card (`coinTexture`, `milestoneIcon`).
- Bevy: copy every start, duration, easing and y ratio from `shell/endCardChoreography.ts`.

### Pre-end-card logo transition (Blok Eşle theme)

The core action is "a block slides straight out", so the logo builds from sliding cubes:

1. 0-167 ms: the gold crest pops from scale 0.25 to 1.00 (easeOutBack).
2. From 100 ms: each BLOK letter cube slides in from off-screen along one straight axis.
   The letters arrive one by one, 38 ms apart, 140 ms each.
   Each cube stops with a small bevel flash and a dust puff.
3. From 433 ms: the EŞLE letter cubes slide in the same way, with a 2.25 overshoot.
4. 567-866 ms: a gold ring and glint sweep the logo.
5. From 1667 ms: the logo pulses to 1.16, then collapses into the coin cascade at 1833 ms.

Web: pass this as `logo.mechanicVfx` on `DimensionalLogoIntro`.
Bevy: one system that runs the same keyframes.

## Fail card

A royal panel over the dimmed board ([art/05-fail.jpg](art/05-fail.jpg)).
- Header: "BEKLEME DOLDU!" in NB3 Title on a blue ribbon, with a red close X.
- Body: the full waiting tray (5 blocks), then "Blokları geri koy, devam et".
- Buttons: "Ücretsiz Devam Et" (green, once per level), then "Yeniden Dene" (red).

## Lobby

[art/03-lobby.jpg](art/03-lobby.jpg). There are no lives.
- Top: avatar with a level badge (left), coin pill with "+" (right).
- Centre: a gold-framed card with the "BÖLÜM N" ribbon, the level's 3D object and "<object> · <blocks> blok".
- Below: a big green "OYNA".
- Bottom: the kit bottom bar with shop, home (selected, raised) and settings icons.
The bottom bar follows `ongame:menu-icons`.
