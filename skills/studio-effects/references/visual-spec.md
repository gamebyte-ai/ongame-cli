# Studio effects visual spec (Can request 687561, 2026-12-15)

Reference PNGs in this folder:
- `tutorial-finger-reference.png` — ref id `m_qwcwy3bn`
- `tile-shatter-reference.png` — ref id `m_dgxouzrg`

`knowledge_get({ key: 'pattern:studio-tutorial-finger' })` and
`knowledge_get({ key: 'pattern:studio-tile-shatter' })` mirror this text for agents on cloud knowledge.

## Tutorial finger (studio default)

Match the reference almost exactly:

- **Glove:** rounded cartoon hand, white fill (`#f8fafc` → `#e2e8f0` shading), **dark blue outline** (`#1e3a5f`, ~3 px at 390 px width).
- **Pose:** index finger extended toward the tap target; thumb and two lower fingers curled; slight 3/4 view.
- **Tap cue:** three short white **radial tick marks** above the fingertip (not a full circle ripple); they pulse 0.85 ↔ 1.0 scale every ~520 ms while visible.
- **Motion:** entire hand bobs toward the target ~6 px over 400 ms, ease in-out, loop while guidance is active.
- **Layer:** `HudLayer.Overlay`; never blocks input (pointer-events through except optional dim mask elsewhere).
- **Forbidden:** emoji hand, flat monochrome triangle, mouse cursor, tiny 24 px sprite without outline.

Forge or vector trace from `tutorial-finger-reference.png` if the game needs a bitmap; otherwise use
`StudioTutorialFinger` from `src/shell/tutorialFinger.ts` (drawn in code).

## Tile / cell shatter (studio default)

Match the reference nearly one-to-one for breakable tiles, blocks or cells:

| Layer | Look | Timing (from impact frame 0) |
| --- | --- | --- |
| **Fragments** | 4–8 wedges of the tile colour, **thick dark outline** on each shard, slight rotation | Launch 0 ms; fade 280–420 ms |
| **Crack flash** | Brief lighter core at impact, 1 frame | 0 ms |
| **Water droplets** | Saturated blue drops (`#38bdf8` → `#0ea5e9`), highlight blob, gravity + drag | Start 17–50 ms; life 400–600 ms |
| **Smoke puffs** | Soft white circles, low alpha, expand + fade | Start 33–83 ms; life 350–500 ms |
| **Motion streaks** | Optional on fast breaks: 2–3 white speed lines behind mover | With fragments |
| **Screen splash** | When break juice is exaggerated, droplets may reach the HUD; optional full-screen wipe + squeegee is polish-only (`pattern:polish-juice-recipes`) | Rare; cartoon tone |

Use `feel:studio-tile-shatter` and `studioTileShatterRecipe` from `src/shell/tileShatterFeel.ts`.
Wire through `src/feel/` when the game has a feel table; never a single flat particle colour.