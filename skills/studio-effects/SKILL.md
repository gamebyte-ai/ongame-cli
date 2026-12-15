---
name: studio-effects
description: Before tutorial guidance or breakable tiles ship — use the studio tutorial finger overlay and the layered tile-shatter feel (references m_qwcwy3bn and m_dgxouzrg); apply.mjs copies the shell modules, check.mjs fails a gamelabs web game that is missing them.
---

**Every gamelabs web game uses the house tutorial finger and tile-shatter juice by default.** A generic
cursor, emoji hand, flat burst or one-colour shard stack is not done.

Read `references/visual-spec.md` and the PNGs beside it before tuning.

## 1. Install the shell modules

```sh
node <this skill's dir>/apply.mjs <gameDir>
```

Writes `src/shell/tutorialFinger.ts`, `src/shell/tutorialFingerArt.ts` (the glove bitmap) and
`src/shell/tileShatterFeel.ts`. A second run refreshes stale copies.
It never overwrites a same-named file without the `// ongame:studio-effects` marker: it exits 2 and writes nothing.

## 2. Tutorial finger

```ts
import { StudioTutorialFinger } from './shell/tutorialFinger.js';

const finger = new StudioTutorialFinger({ scale: layout.scale });
overlayLayer.addChild(finger);
// each frame while guidance is active:
finger.aimAt(targetX, targetY, dt);
```

- The glove is 110 px tall at `scale: 1` on a 390 px wide layout. It loads from the embedded WebP; no asset file.
- Mount on `HudLayer.Overlay`.
- Emit `ongame:onboarding` `guidance` when the finger is visible (`skills/game-design/onboarding.md`).
- Honour `prefers-reduced-motion` via `finger.setReducedMotion(true)`.

## 3. Tile shatter

On tile/cell/block destruction in the **controller**, play the burst and register the moment as
`feel:studio-tile-shatter` (`STUDIO_TILE_SHATTER_FEEL_ID`):

```ts
import { StudioTileShatter } from './shell/tileShatterFeel.js';

const shatter = new StudioTileShatter({ tileSize: cellPx });
boardFxLayer.addChild(shatter); // above the board, below the HUD
// when a tile breaks; pass the breaker's velocity only for a fast break (it adds speed streaks):
shatter.burst(tileX, tileY, tileTopColor, breakerVelocity);
// each frame:
shatter.update(dt); // seconds
```

- `tileSize` is the tile's on-screen size in px. Every piece is sized from it.
- `tileTopColor` tints the chunks, the hole's wall and the cracks. Water drops default to the reference cyan;
  set `dropColor` for another liquid.
- Up to `maxBursts` (default 4) play at once; a new burst reuses the oldest. Pieces are pooled: a burst and a
  frame create no display objects.
- The hole covers the tile's centre for 0.6 s. Keep the tile under it until then to match the reference, or hide
  it at once.
- For exaggerated cartoon splashes that reach the HUD, add a separate full-screen wipe only in polish. Do not
  block input.

## 4. Check before done

```sh
node <this skill's dir>/check.mjs <gameDir>
```

Exit 1 lists missing or stale modules. `/make-game` runs this for store-ready web games.