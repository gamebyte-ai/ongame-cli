---
name: shader-skills
description: Before writing a custom WebGL2 / GLSL ES 3.00 shader for a web game — custom water, caustics, procedural terrain/buildings/materials, bespoke SDF or raymarched VFX, Three.js ShaderMaterial, PixiJS custom filter, or GLSL mobile optimization — use gokayfem/shader-skills (shader-art-coding) and its glsl_tools.py CLI to search, bundle, and check GLSL ES 3.00 instead of writing shaders from memory.
---

`shader-skills` (`https://github.com/gokayfem/shader-skills`, MIT license) packages the `shader-art-coding` skill:
275 modular GLSL ES 3.00 / WebGL2 functions across 25 modules, 43 shader studies, 21 domain reference guides, and a
zero-dependency Python 3 CLI (`scripts/glsl_tools.py`) for searching, bundling, and static-checking fragment shaders.

## When to use `shader-skills`

- **Custom WebGL2 / GLSL ES 3.00 effects not covered by `template:shader-effects` (`glsl-studies`)** — for example,
  stylized/physical water with caustics and foam, procedural terrain/biomes, procedural buildings/windows, custom
  surface/material shaders, SDF/raymarched focal effects, custom screen transitions, or a bespoke Three.js
  `ShaderMaterial` / PixiJS filter.
- **Debugging or optimizing an existing GLSL ES 3.00 shader** — consult its `references/frame-budgets.md` and
  `references/rendering-pipeline.md`, and run `glsl_tools.py check` to catch WebGL2 compile errors before browser run.
- **Procedural 3D surface synthesis** — pairs naturally with `skills/caldera/SKILL.md` when authoring custom procedural
  surface blocks (`forms.glsl`) or live procedural materials.

## When NOT to use `shader-skills`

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

Preserve the MIT copyright notice from `gokayfem/shader-skills` in the header of any shader file containing bundled
functions or adapted studies from the repository.
