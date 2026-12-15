# Studio effects visual spec (Can request 687561, 2026-12-15)

Reference PNGs in this folder:
- `tutorial-finger-reference.png` — ref id `m_qwcwy3bn`
- `tile-shatter-reference.png` — ref id `m_dgxouzrg`

Colours below were measured on the reference pixels.

## Tutorial finger (studio default)

`StudioTutorialFinger` in `src/shell/tutorialFinger.ts` matches the reference:

- **Glove:** the house bitmap in `tutorialFingerArt.ts`, a 234×288 WebP that forge drew from `m_qwcwy3bn`
  (library id `a_420242ca7f428f87`). Soft white glove with lilac-grey shading and a **navy outline** (`#2c4c7e`;
  the reference line measures `#2b5589` to `#304978`). Never redraw it from circles and boxes.
- **Size:** 110 px tall and 89 px wide at `scale: 1` on a 390 px wide layout.
- **Pose:** index finger up and slightly right; thumb and the other fingers curled. The fingertip is the anchor.
- **Tap cue:** three short white ticks above the tip at -136°, -90° and -44°. Each runs from 0.078 to 0.17 of the
  glove height, 0.03 of it wide, with round caps. They scale 0.85 → 1 and fade 0.4 → 1 with each press.
- **Motion:** a 0.8 s tap loop on a cosine. The tip touches the target, pulls back 7 px along the finger and taps
  again. With reduced motion the tip rests on the target and the ticks stay full.
- **Layer:** `HudLayer.Overlay`; it never takes input.
- **Forbidden:** emoji hand, mouse cursor, flat vector hand, a tiny sprite without the outline.

## Tile / cell shatter (studio default)

`StudioTileShatter` in `src/shell/tileShatterFeel.ts` draws these layers, back to front. Sizes are fractions
of the tile.

| Layer | Look | Timing (from the burst) |
| --- | --- | --- |
| **Hole** | Charcoal hole (`#36383d`), the tile's far wall (tile colour ×0.6) and 5 dark cracks (tile colour ×0.54) | 0 ms; fades from 390 ms, gone at 600 ms |
| **Smoke** | 5 puffs in 3 greys (`#c6c9d4`, `#dcdce3`, `#f0eff1`), 0.45–0.7, grow and fade | Start 33–83 ms; life 350–500 ms |
| **Chunks** | 7 cubes, wedges and rocks, 0.1–0.42. Top face tile colour ×1.08, side faces ×0.72 and ×0.58 of the top. Gravity and spin | Launch 0 ms; life 360–520 ms |
| **Water drops** | 6 teardrops (0.28–0.45) and 4 beads (0.1–0.2), cyan `#22bdce` with a lighter band and a white shine. Gravity | Start 17–50 ms; life 400–600 ms |
| **Speed streaks** | 3 white streaks behind the impact, only when `burst()` gets the breaker's direction | 0 ms; life 150–220 ms |

The reference has no outlines and no flash, so the effect draws neither. A single flat particle colour fails.
Exaggerated splashes that reach the HUD are polish-only (`pattern:polish-juice-recipes`) and rare.
