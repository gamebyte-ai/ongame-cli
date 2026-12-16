---
name: studio-effects
description: Before tutorial guidance, breakable tiles or an end card ship — use the studio tutorial finger overlay, the layered tile-shatter feel (references m_qwcwy3bn and m_dgxouzrg) and the random reward sparkles on stars and coins; apply.mjs copies the shell modules, check.mjs fails a gamelabs web game that is missing them.
---

**Every gamelabs web game uses the house tutorial finger, tile-shatter juice and reward sparkles by default.** A
generic cursor, emoji hand, flat burst, one-colour shard stack or a star or coin with no sparkle is not done.

**The tutorial hand is always `assets/tutorial-hand.webp`** (the white glove from our Endless Punchy game).
- Never draw a hand in code: no Canvas or Pixi paths, SVG, CSS shapes or emoji. Code-drawn hands always look wrong.
- Never forge a new hand by default. `StudioTutorialFinger` already shows this file.
- An engine without Pixi (Unity, another web engine) copies `assets/tutorial-hand.webp` itself.
- Use another hand only when the user asks for a different hand. Then make it as a bitmap asset, never in code.

Read `references/visual-spec.md` and the PNGs beside it before tuning.

## 1. Install the shell modules

```sh
node <this skill's dir>/apply.mjs <gameDir>
```

Writes `src/shell/tutorialFinger.ts`, `src/shell/tutorialFingerArt.ts` (`assets/tutorial-hand.webp`, embedded),
`src/shell/tileShatterFeel.ts` and `src/shell/rewardSparkle.ts`. A second run refreshes stale copies.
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
  Its fingertip lands on the target; the finger points up and to the left.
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

## 4. Reward sparkles on stars and coins

**Every star and coin on an end card sparkles** (Can, request 695092). Use them on other big reward moments too:
a coin pile, a chest, a level-up star. Register the moment as `feel:studio-reward-sparkle`
(`STUDIO_REWARD_SPARKLE_FEEL_ID`).

```ts
import { StudioRewardSparkle } from './shell/rewardSparkle.js';

const sparkle = new StudioRewardSparkle({ size: starPx }); // size: the star's or coin's on-screen width
sparkle.position.set(star.x, star.y);                      // centred on the target, above it
cardLayer.addChild(sparkle);
// each frame while the card is open:
sparkle.update(dt); // seconds
```

- Each glint picks a random place on the target, size, wait, life and spin. A glint pops in, turns, fades out and
  comes back somewhere else. **A static glint, a baked shine or glints on a fixed loop are not done.**
- Use 3 glints (`count`) on a star and 2 on a small coin. Sparkle only the earned stars, never the empty ones.
- The studio UI kit's win card already does this (`skills/studio-ui-kit/SKILL.md`). Call its `update(dt)`.
- Honour `prefers-reduced-motion` via `sparkle.setReducedMotion(true)`.
- An engine without Pixi draws the same glint: a four-point star, a random place, size, wait and spin per glint.

## 5. Check before done

```sh
node <this skill's dir>/check.mjs <gameDir>
```

Exit 1 lists missing or stale modules. `/make-game` runs this for store-ready web games.