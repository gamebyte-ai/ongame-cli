---
name: shader-skills
description: Before a Three.js game shows water to play in or on, snow on the ground, fireworks for a big win, or an enemy or boss that takes hits — copy the ready-made wobble-fx effect bundled here, without being asked. Also before writing a custom WebGL2 / GLSL ES 3.00 shader for a web game — custom water, caustics, procedural terrain/buildings/materials, bespoke SDF or raymarched VFX, Three.js ShaderMaterial, PixiJS custom filter, or GLSL mobile optimization — use gokayfem/shader-skills (shader-art-coding) and its glsl_tools.py CLI to search, bundle, and check GLSL ES 3.00 instead of writing shaders from memory.
---

`shader-skills` (`https://github.com/gokayfem/shader-skills`, MIT license) packages the `shader-art-coding` skill:
275 modular GLSL ES 3.00 / WebGL2 functions across 25 modules, 43 shader studies, 21 domain reference guides, and a
zero-dependency Python 3 CLI (`scripts/glsl_tools.py`) for searching, bundling, and static-checking fragment shaders.

## Ready-made water, snow, fireworks and breakable enemies: `wobble-fx/`

`wobble-fx/` beside this file holds finished effects for Three.js web games. Pick one without being asked when the
scene matches. It is bundled, so no template and no download is needed.

| The scene | Effect | Copy |
|---|---|---|
| A pond, pool, river bank or shore seen up close; things fall in, float or wade | Realistic water: `look: 'Realistic'`, or `'Swamp'` and `'Bioluminescent'` for those places | `water/` |
| The same in a drawn, print, retro or fantasy game | Stylized water: `'Cel-shaded'`, `'Ukiyo-e'`, `'Pixelated'`, `'Synthwave'`, `'Lava'` or `'Ice'` | `water/` |
| Snow on the ground that a player, ball or sled marks | Snow that keeps tracks, with falling and blowing flakes and a sky | `snow/` |
| A big win: last level, jackpot, new record, season end | Fireworks, over a night sky or over the game itself | `fireworks/` |
| An enemy, boss or target that is shot, hit or cut | Holes where it is hit, a flinch, and limbs that come off and fall | `damage/` |

Chunks, slicing, slime or an enemy that crawls on: read `breakable-enemies.md` beside this file.

**Keep something else for:** a flat backdrop behind a 2D board (`template:shader-effects`), a sea around an island
(`skills/terrain/SKILL.md`), a routine level win (`skills/soft-launch-end-card/SKILL.md`), and Unity.

**Install.** Copy `LICENSE` and the one folder you need into the game's source, for example `src/fx/water/`. Keep the
licence files in it. Use `three` 0.187.0: 0.178 breaks the fireworks and 0.160 breaks the water too. If the game is on an older
version and cannot move, keep its current backdrop. To see an effect first, serve `wobble-fx/` and open
`demo.html?fx=water&look=Cel-shaded`, `?fx=snow&light=Noon` `?fx=fireworks&finale` or `?fx=damage` (tap to shoot); add `&quality=phone` for the phone setting.

**Use.** Make an effect once, on a loading screen, and keep it. Water, snow and fireworks draw the whole picture, so call their `draw`
instead of `renderer.render`, and put the game's own meshes into their scene. Damage works inside the game's own
scene and `renderer.render`. The comments in the four entry files list
every call and setting.

```js
import { createWater } from './fx/water/water.mjs';
const water = createWater(renderer, { quality: 'phone', look: 'Cel-shaded', settings: { swellHeight: 0.5 } });
water.scene.add(boat);
water.float(boat);          // bobs; about 0.5 m wide. steer(x, z) moves it
water.splash(x, z, 1);      // a rock falls in
// on resize, the same for snow and fireworks: const [w, h] = water.fit(innerWidth, innerHeight, devicePixelRatio);
//            renderer.setSize(w, h, false); water.resize(w, h);
// each 1/60 s: water.step();    each frame: water.draw(camera);
```

```js
import { createSnow } from './fx/snow/snow.mjs';
const snow = createSnow(renderer, { quality: 'phone', light: 'Noon', trunks: [[-3, -3, 0.4]] });
snow.add(tree);                       // stands still and throws shade
snow.press(from, to, 0.2);            // a ball rolled from one Vector3 to the next
snow.footprint(spot, heading);        // one boot, left and right in turn
// each frame: snow.step(dt); snow.draw(camera, lookedAt);
```

```js
import { createFireworks, crowdCamera } from './fx/fireworks/fireworks.mjs';
// Over a running game: a second canvas on top, with pointer-events: none and an `alpha: true` renderer.
const show = createFireworks(renderer, { quality: 'phone', transparent: true });
const crowd = crowdCamera(w / h);
show.finale(Math.min(1, w / h));      // about 9 seconds; launch({ shell, at, colors }) sends one
// each frame: show.step(dt); show.draw(crowd);
// on resize, also: crowd.resize(w / h);    stop drawing when show.busy is false
```

```js
import { createDamage } from './fx/damage/damage.mjs';
// Once per enemy, after its model is loaded. Name the bones as they are in the model.
const damage = createDamage(enemy, { scene, limbs: { armL: 'LeftArm', head: 'Head' }, health: { armL: 3, head: 5 }, flinch: 'Spine' });
const hit = damage.hit(raycaster.ray);   // null, or { part, bone, point, normal, distance, lost }
damage.sever('armL', push);              // takes a limb off without a shot; push is a Vector3
// each frame: mixer.update(dt); damage.step(dt);
damage.heal();                           // whole again: a restart, or an enemy from the pool
damage.dispose();                        // before you remove the enemy
```

**Settings.**

- **Water:** the look sets everything; `water/settings.mjs` lists each number and colour to change with `settings` or
  `set()`. The pool is 9 m wide at `y = 0`. For the game's own land pass `ground: (x, z) => height`; that land must
  hide the edge of the water. The waves also run on the CPU in each step.
- **Snow:** `light` is `'Golden hour'`, `'Noon'`, `'Sunset'`, `'Moonlight'`, `'Whiteout'` or `daylight(turn, lift)`.
  Set `wind` and `snowfall` after the light. `snow/layers.mjs` lists the parts to switch off. Tracks last within 7 m
  of the middle, so keep play there. `clear()` brings fresh snow on a restart.
- **Fireworks:** `settings` takes `trails`, `glitter`, `smoke`, `bloom` and the rest of `defaults`, each 0 to 1. Bursts
  start at no more than three moments in any second, across `launch`, `finale` and the automatic show. `launch` and
  `finale` return the seconds until the (first) burst, so time the sound to that.
- **Damage:** set `fill` and `rim` to what the enemy is made of; the defaults are orange. `radius` is the size of a hole in
  world units: keep it under half the thickness of what you hit. The game keeps the enemy's total health, plays the
  sounds and decides what a lost limb changes. Use `SkeletonUtils.clone` for each enemy. Two kinds of enemy may share
  a model and lose different limbs. List single sheets such as hair or a cape in `thin`. At most 8 limbs, and 12 holes on each
  mesh. A model without bones gets holes only. A helmet or a sword hung on a
  bone goes with its limb, and a hit on it counts for that limb. It needs `WebGLRenderer`, not `WebGPURenderer`.

**Phones.** Start with `quality: 'phone'` on every touch device; damage has no such setting. It uses smaller maps, fewer particles and, for water,
no second drawing of the scene. The numbers are in each `quality.mjs`. It was not timed on a real phone: measure it in
your game. Below 55 fps at `390×844`, lower the canvas size first, then switch off layers. If it is still slow, move
the effect to the menu, the result screen or a short moment. Without WebGL2, keep a painted or gradient backdrop.

**Source.** Adapted from `https://github.com/dxu/wobble-fx` (MIT), imported at commit
`e0d4f9c363c3f3f4b617d8ed5cc71d0ea4950ecf` (2026-12-29T22:31:23Z, Three.js r187). `damage/` is
adapted from its "Zombie orange" lab at commit `95181f0c740e040d5098ba4bd544576ea6c3b387`. Left out of that lab: the
orange itself, its walk (CC BY 4.0), the forest scans and the page. Left out of the others: the scanned sand and rock
from Poly Haven, whose licence was not checked (numbers draw the sand and stones here), the demo pages with their
icons, and the forest, mountain, city and bridge scenery.

## When to use `shader-skills` for a custom shader

Check `wobble-fx/` above first. The rest of this file is about shaders you write with the gokayfem library.

- **Custom WebGL2 / GLSL ES 3.00 effects not covered by `template:shader-effects` (`glsl-studies`)** — for example,
  water that `wobble-fx/` does not cover, procedural terrain/biomes, procedural buildings/windows, custom
  surface/material shaders, SDF/raymarched focal effects, custom screen transitions, or a bespoke Three.js
  `ShaderMaterial` / PixiJS filter.
- **Debugging or optimizing an existing GLSL ES 3.00 shader** — consult its `references/frame-budgets.md` and
  `references/rendering-pipeline.md`, and run `glsl_tools.py check` to catch WebGL2 compile errors before browser run.
- **Procedural 3D surface synthesis** — pairs naturally with `skills/caldera/SKILL.md` when authoring custom procedural
  surface blocks (`forms.glsl`) or live procedural materials.

## When NOT to use `shader-skills` for a custom shader

- **Standard living shader backdrops on new web games** — keep `template:shader-effects` (`glsl-studies`) as the
  default (`commands/make-game.md`). Use `template:shader-effects` for standard sea, river, rain, night sky, aurora,
  and shockwave backdrops.
- **Never use `shader-skills` to bypass a gated `template_get` response** — if `template:shader-effects` answers gated,
  keep the gradient as `commands/make-game.md` requires.
- **Unity / HLSL / ShaderLab / Compute / non-WebGL2 backends** — `shader-skills` targets GLSL ES 3.00 / WebGL2 only.
- **Simple 2D UI fades, glows, skies, or vignettes** — use one shape with one `FillGradient` (`skills/gradients/SKILL.md`),
  not a custom fragment shader.
- **Visual-only scenery where baked/painted art already matches the concept** — follow `skills/game-design/visual-quality.md`
  ("Concept-first environment representation") and pick the lightest representation that holds up from gameplay views.

## 1. Bootstrap `shader-skills` once

Use either of these two clean setups (never clone the whole repo inside a game directory):

- **Option A — Local cache clone (works in any shell or CI environment):**
  ```bash
  [ -d ~/.cache/ongame/shader-skills ] || git clone --depth 1 https://github.com/gokayfem/shader-skills.git ~/.cache/ongame/shader-skills
  ```
  Set `SHADER_SKILLS=~/.cache/ongame/shader-skills/skills/shader-art-coding`.

- **Option B — Claude Code plugin install (interactive sessions):**
  ```bash
  claude plugin marketplace add gokayfem/shader-skills
  claude plugin install shader-art-coding@shader-skills
  ```

## 2. Standard workflow (never write complex GLSL from memory)

1. **Route by subject first:** open only the matching guide below (check `$SHADER_SKILLS/references/subject-routing.md`
   only for unlisted topics; rely on `glsl_tools.py search` instead of loading the full library index):
   - Water, waves, caustics, foam → `references/water-quality.md`
   - Procedural terrain, erosion, biomes → `references/terrain-production.md`
   - Procedural architecture, facades, windows → `references/procedural-buildings.md`
   - Surface shading, PBR/material response → `references/material-sampling.md`
   - Noise selection (FBM, Worley, curl, domain warp) → `references/noise-use-cases.md`
   - SDF geometry & boolean blending → `references/sdf-library-guide.md`
   - Mobile GPU frame budgets & quality tiers → `references/frame-budgets.md`

2. **Search modules and working studies** (Python 3 stdlib only, run with `-I`):
   ```bash
   python3 -I "$SHADER_SKILLS/scripts/glsl_tools.py" search <term...>
   python3 -I "$SHADER_SKILLS/scripts/glsl_tools.py" examples <function_or_study>
   ```

3. **Write your shader calling library functions by name, then bundle exact transitive dependencies:**
   Write your shader calling library helpers directly (e.g. `sdRoundBox`, `fbm`, `softShadow`) without pasting them by
   hand, then let `bundle` inline only the functions your shader actually uses in declaration order:
   ```bash
   python3 -I "$SHADER_SKILLS/scripts/glsl_tools.py" bundle path/to/your_shader.frag -o path/to/bundled.frag
   ```

4. **Static-check before running the browser:**
   ```bash
   python3 -I "$SHADER_SKILLS/scripts/glsl_tools.py" check path/to/your_shader.frag
   python3 -I "$SHADER_SKILLS/scripts/glsl_tools.py" check --standalone path/to/bundled.frag
   ```
   `check` lints (and compiles when a GLSL validator is present) against the library; `check --standalone` verifies the
   bundled output needs no missing helpers. For standalone visual iteration outside the game,
   `$SHADER_SKILLS/scripts/build_viewer.py` wraps a fragment shader into a single-file WebGL2 preview page.

## 3. Game integration & phone performance rules

- **Engine wiring:**
  - **Three.js:** mount in `THREE.ShaderMaterial` or `THREE.RawShaderMaterial` (`glslVersion: THREE.GLSL3`), passing
    `uTime`, `uResolution`, and any gameplay uniforms from the single game loop with zero per-frame object allocation.
  - **PixiJS v8 / WebGL2 backdrop:** mount in a WebGL2 canvas/filter layered cleanly behind or over the scene with a
    scrim whenever play pieces sit on top.
- **Phone budget (`390×844`):** follow `references/frame-budgets.md` and `skills/mobile-ready/SKILL.md`:
  - Draw full-screen backdrops at **DPR 1** (`devicePixelRatio = 1`).
  - Keep gameplay at **55 fps or higher** at `390×844`; if a shader drops below 55 fps behind play, reduce raymarch
    steps/octaves or move the effect to the menu, result screen, or a short impact beat.
  - Always keep a clean **non-WebGL2 fallback** (static gradient or painted backdrop) and dispose GPU resources on
    scene leave/restart.
- **Visual verification:** capture a live screenshot at `390×844`, confirm zero WebGL console errors, and verify the
  effect matches `docs/ART_DIRECTION.md` and keeps gameplay elements readable.

## 4. Attribution

For `wobble-fx/`, ship its `LICENSE` and the `*-LICENSE.txt` files of the folder you copied.

Preserve the MIT copyright notice from `gokayfem/shader-skills` in the header of any shader file containing bundled
functions or adapted studies from the repository.
