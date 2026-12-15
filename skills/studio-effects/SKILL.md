---
name: studio-effects
description: Before tutorial guidance or breakable tiles ship — use the studio tutorial finger overlay and the layered tile-shatter feel (references m_qwcwy3bn and m_dgxouzrg); apply.mjs copies the shell modules, check.mjs fails a gamelabs web game that is missing them.
---

**Every gamelabs web game uses the house tutorial finger and tile-shatter juice by default.** A generic
cursor, emoji hand, flat burst or one-colour shard stack is not done.

Read `references/visual-spec.md` and the PNGs beside it before tuning. When `knowledge_get` is available,
`pattern:studio-tutorial-finger` and `pattern:studio-tile-shatter` repeat the same rules.

## 1. Install the shell modules

```sh
node <this skill's dir>/apply.mjs <gameDir>
```

Writes `src/shell/tutorialFinger.ts` and `src/shell/tileShatterFeel.ts`. A second run refreshes stale copies.
It never overwrites a same-named file without the `// ongame:studio-effects` marker (exit 2).

## 2. Tutorial finger

```ts
import { StudioTutorialFinger } from './shell/tutorialFinger.js';

const finger = new StudioTutorialFinger({ scale: layout.scale });
overlayLayer.addChild(finger);
// each frame while guidance is active:
finger.aimAt(targetX, targetY, dt);
```

- Mount on `HudLayer.Overlay`.
- Emit `ongame:onboarding` `guidance` when the finger is visible (`skills/game-design/onboarding.md`).
- Honour `prefers-reduced-motion` via `finger.setReducedMotion(true)`.

## 3. Tile shatter

On tile/cell/block destruction in the **controller**, register `feel:studio-tile-shatter`:

```ts
import {
  STUDIO_TILE_SHATTER_FEEL_ID,
  defaultStudioTileShatterRecipe,
  spawnStudioTileShatter,
} from './shell/tileShatterFeel.js';

const recipe = defaultStudioTileShatterRecipe(tileColor);
spawnStudioTileShatter(mapToParticleEmitter, recipe, worldX, worldY, isFastBreak);
```

Map `ShatterSpawn` to `ParticleManager` / `HudParticleEmitter` with game-shaped textures for shards and
droplets. Keep outlines on fragments. For exaggerated cartoon splashes that reach the HUD, add a separate
full-screen wipe only in polish — do not block input.

## 4. Check before done

```sh
node <this skill's dir>/check.mjs <gameDir>
```

Exit 1 lists missing or stale modules. `/make-game` runs this for store-ready web games.