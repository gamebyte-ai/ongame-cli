# Blok Eşle: shared soft-launch concept

Two builds follow this one concept:

1. A Bevy build (Rust, WebGL2 or WebGPU output).
2. A `/make-game` web build (Vite, PixiJS for 2D, three.js for the 3D object), ready for soft launch.

Both builds use the same rules, numbers, layout, art, text and end card.
When the two builds disagree, this folder wins.
Change a number here first, then in both builds.

| file | what it fixes |
|---|---|
| [GAME_DESIGN.md](GAME_DESIGN.md) | rules, numbers, levels, economy, states |
| [ART_DIRECTION.md](ART_DIRECTION.md) | palette, layout ratios, HUD, fonts, motion, end card |
| [art/](art/) | the 5 concept screens (portrait 9:16) |

## The game in one line

A 3D object made of coloured cubes sits under 4 colour slots.
Tap a block that can slide straight out; it flies to the slot of its colour.
3 blocks of one colour clear the slot. Take the whole object apart to win.

Source of the rules: the shipped Blok Eşle web game on the Shelf (game `g347902af2694`).

## Concept screens

| # | screen | file | status |
|---|---|---|---|
| 1 | Gameplay + HUD | [art/01-gameplay.jpg](art/01-gameplay.jpg) | IMPLEMENTED in the shipped game; restyle only |
| 2 | Splash / loading | [art/02-splash.jpg](art/02-splash.jpg) | CONCEPT-ONLY |
| 3 | Lobby | [art/03-lobby.jpg](art/03-lobby.jpg) | CONCEPT-ONLY |
| 4 | Level win end card | [art/04-win.jpg](art/04-win.jpg) | CONCEPT-ONLY (standard `com.pg.slice` end card) |
| 5 | Fail ("Bekleme Doldu!") | [art/05-fail.jpg](art/05-fail.jpg) | IMPLEMENTED as rules; restyle only |

IMPLEMENTED means the shipped game already has the behaviour.
CONCEPT-ONLY means both builds must add it.

## References used for the art

- Template: studio UI kit `skills/studio-ui-kit/references/screens-reference.jpg` (approved concept `m_rys3xgrp`).
- Source game: 3 screens of the shipped Blok Eşle (home, level start, mid-level), 390x844.
- House style: the live Twin Tiles map screen.

## Build notes for both teams

- Apply `ongame:studio-ui-kit` for the palette, pills, bottom bar, Splash, Lobby, Win and Fail.
- Apply `ongame:soft-launch-end-card` for the win card and its pre-end-card logo transition.
- Apply `ongame:studio-effects` for the tutorial finger and the end-card sparkles.
- Bevy has no Pixi shell to copy.
  Port the timing table from `skills/soft-launch-end-card/shell/endCardChoreography.ts` and the ratios in
  ART_DIRECTION.md by hand, value for value.
- Ads and purchases stay fake in both builds.
  Any ad button shows the video icon and a short reward label, such as "BEDAVA" (Turkish UI) or "FREE" (English UI).
- Run `ongame:concept-diff` on each build against these 5 screens before calling a screen done.
