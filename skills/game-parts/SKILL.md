---
name: game-parts
description: When a web game needs trees or bushes in 3D, liquid, ink or smoke that swirls under the finger, a random map, dungeon or road network that fits together, a quick sound before the real one exists, or physics, a joystick, a camera, two players online, photo-real 3D scans or one-file packing — use the part or the library named here instead of writing it from zero.
---

Small parts from open projects, free for commercial games. Copy one folder into the game's source with the licence
in it. To look first, serve this folder and open `demo.html?part=fluid`, `tiles`, `sounds` or `trees&name=Oak%20Small`.

| The game needs | Part | Works with |
|---|---|---|
| Trees and bushes | `trees/` | Three.js 0.187 |
| Liquid, ink, smoke or magic that follows the finger | `fluid/` | any web game, on its own canvas |
| A map from tiles: dungeon, cave, road, river, island | `tile-maps/` | any engine; it returns names and turns |
| A coin, hit or jump sound for a first playable | `sounds/` | any web game |

## Trees

```js
import { growTree, plant, names } from './parts/trees/forest.js';
const oak = growTree('Oak Small', { height: 4, seed: 12, leafColor: '#6f9c3f' });
const wood = plant(oak, spots, { far: true });      // spots: [{ x, z, turn, scale }]; many trees in 2 draw calls
scene.add(oak, wood);                               // each frame: oak.update(seconds) moves the leaves of both
```

There are 15 names: Ash, Aspen, Oak and Pine in Small, Medium and Large, and Bush 1 to 3. One tree has 3,600 to
22,600 triangles; `far` copies have about a fifth. Grow two or three seeds and turn the copies. On a phone keep full
trees to the few beside the player. `leaf: 'blossom'` with `leafColor: '#ffc4d6'` gives a cherry tree. The look is
semi-real: when the concept shows round toy trees, use forged models (`skills/forge-assets/SKILL.md`). For the land
itself use `skills/terrain/SKILL.md`.

## Fluid

```js
import { createFluid } from './parts/fluid/fluid.js';
const fluid = createFluid(canvas, { TRANSPARENT: true });       // null: this phone cannot run it, so leave it out
fluid.push(x, y, dx, dy, [1, 0.35, 0.1]);                       // 0 to 1 from the top left, on each finger move
fluid.burst(x, y, [0.2, 0.6, 1]);                               // each frame: fluid.update(dt);  at the end: fluid.dispose()
```

Good for a menu background, a potion or paint game, a merge flash. Over the game, give its canvas `pointer-events:
none`. One per screen. On a slow phone set `DYE_RESOLUTION: 256`, `BLOOM: false` and `PIXEL_RATIO: 1`. Water in a 3D
scene is `wobble-fx/water/` in `skills/shader-skills/SKILL.md`.

## Tile maps

```js
import { tileMaker } from './parts/tile-maps/wfc.mjs';
const make = tileMaker({ tiles: {
  grass: { edges: ['g', 'g', 'g', 'g'], weight: 6 },            // up, right, down, left
  road: { edges: ['r', 'g', 'r', 'g'], weight: 3 }, bend: { edges: ['r', 'r', 'g', 'g'], weight: 2 },
} });
const map = make(12, 20, { seed: level, edge: 'g', fixed: [{ x: 4, y: 5, tile: 'road', turn: 1 }] });   // map[y][x] = { tile, turn }
```

Edges that touch carry the same name. The same seed gives the same map, so save the seed. It returns `null` when
nothing fits. Every edge fits, but the map is not always one piece: walk it from start to goal, and try the next seed
when the goal cannot be reached. Puzzle levels with a difficulty curve come from `skills/level-design/SKILL.md`.

## Sounds

`zzfx(...[, , 1675, , .06, .24, 1, 1.82, , , 837, .06])` plays a coin from numbers, without a file. Design sounds at
`https://killedbyapixel.github.io/ZzFX/`. Use them in a prototype and for small pitch changes. They do not
replace the game's sounds: `sound_request` still makes every sound of a finished game. Call it after the first tap.
For a sound that repeats, make it once with `const coin = new ZZFXSound([...])` and call `coin.play()`.
So that mute works, give ZzFX the game's own audio context and gain node before the first sound. A gain node from
another context throws an error:

```js
ZZFX.audioContext = effectsGain.context;
ZZFX.output = effectsGain;                                      // the gain node that the game's mute turns to 0
```

## Libraries to install, not to copy

Checked on 2027-01-02. Pin the version and keep the licence notice. Add one only when the game needs it.

| The game needs | `npm i` | Licence | Know this |
|---|---|---|---|
| Real 3D or 2D physics: piles, ragdolls, vehicles | `@dimforge/rapier3d-compat@0.21.0`, `@dimforge/rapier2d-compat@0.21.0` | Apache-2.0 | `await RAPIER.init()` first; load it lazily; step at a fixed 1/60 s |
| A photo-real scanned place or object in Three.js | `@sparkjsdev/spark@2.5.0` | MIT | needs three 0.180 or newer; scans are large, so keep them for one showpiece |
| Bloom, depth of field, outlines in Three.js | `postprocessing@6.39.7` | Zlib | three below 0.189; merge effects into one `EffectPass` |
| A thumb joystick | `nipplejs@1.0.4` | MIT | keep it inside the safe area |
| A camera that orbits, follows and frames | `camera-controls@3.1.2` | MIT | call `CameraControls.install({ THREE })` once |
| Two to eight friends online without a game server | `trystero@0.27.1` | MIT | players connect directly; anyone can cheat, and some networks block it; not for money or rankings |
| One HTML file, for a playable ad | `vite-plugin-singlefile@2.3.4` | MIT | first follow `skills/playable-ads/SKILL.md` |
| Endless hills made from numbers | `procedural-terrains@2.1.0` | MIT | made for three 0.185; try `skills/terrain/SKILL.md` first |

Keep GSAP for animation and the engine the game already has. Do not take code from LYGIA: its licence limits
commercial use.

## Source

`trees/` is ez-tree (commit `dcf309bd86bd521083d9c70f01f2de45fdc7c457`), `fluid/` is WebGL-Fluid-Simulation
(`a2d292931f19d9b3b9f564e23e6c32729d2121c3`), `tile-maps/` is WaveFunctionCollapse
(`de7d22e705e816b62b4d613199d0463820fcaef3`) and `sounds/` is ZzFX (`7e0cd48da2c1cb6b16b4a7ad7e87bf3f0cf321b8`). All are MIT.
