---
name: caldera
description: Before a 3D game needs seamless PBR surface materials (stone, metal, ceramic, wood, fabric, plaster, glass, foliage) from a single image or a ready-made material library — use gokayfem/caldera to pull its 24 seamless 6-map PBR materials or bake new seamless 6-map PBR sets from a single image, or grow realistic bark, cobble, stone wall, forest ground, pebbles, cracked mud and dark cracked rock with the bundled Matsynth (Node only), and wire them cleanly into Three.js or Unity within phone budgets.
---

Caldera (`https://github.com/gokayfem/caldera`, MIT license) turns a single reference image (for example, a Forge
`2d-static` material or scene still) into seamless, tileable 6-map PBR materials, and ships a 24-material starter
library across 8 families.

## When to use Caldera

- **3D worlds and props that need tileable PBR surfaces** — floors, walls, tiles, stone, masonry, brushed/hammered
  metal, wood grain, plaster, marble, ceramic, cloth, foliage, or optical surfaces under dynamic lighting in Three.js
  or Unity.
- **Matching a concept's exact surface look in 3D** — when a forged `3d-static` mesh has soft/flat albedo or you are
  building modular 3D environments (arenas, rooms, tracks, boards, buildings) from simple geometry and want real
  normal/roughness/metalness/AO response.
- **Fast ready-made surfaces first** — check Caldera's 24 prebuilt materials before baking a custom one. For realistic bark, cobble, stone wall,
  forest ground, pebbles, cracked mud or dark cracked rock, grow the surface instead (Path C).

## When NOT to use Caldera

- **2D games and flat/painted UI** — a 2D PixiJS game or UI chrome uses Forge `2d-static` sprites and
  `skills/gradients/SKILL.md`, not 6-map PBR stacks.
- **Visual-only scenery from a fixed camera** — follow `skills/game-design/visual-quality.md` ("Concept-first
  environment representation"): if a painted/baked texture matches the approved concept from every player view, skip
  full 6-map PBR.
- **Whole outdoor 3D islands/coasts/valleys** — use `skills/terrain/SKILL.md` for macro land height + aerial texture;
  pair Caldera only for close-up ground/rock/architectural materials placed on top of the terrain.
- **Characters or unique hero objects** — use Forge `3d-char` / `3d-static` (`skills/phases/assets/SKILL.md` §3.5), not
  tileable surface synthesis.

## 1. Pick the fastest path

### Path A — Ready-made 24-material library (zero Python / OpenGL setup)

Download `Caldera-Materials.zip` from the latest GitHub release into a local cache outside the game repo (never commit
the full archive into a game):

```bash
if [ ! -d ~/.cache/ongame/caldera-pack/materials ]; then
  mkdir -p ~/.cache/ongame/caldera-pack
  curl -fsSL -o ~/.cache/ongame/caldera-pack/Caldera-Materials.zip \
    https://github.com/gokayfem/caldera/releases/latest/download/Caldera-Materials.zip
  unzip -q -o ~/.cache/ongame/caldera-pack/Caldera-Materials.zip -d ~/.cache/ongame/caldera-pack/materials
fi
```

Available families (24 named materials, seamless 2048×2048):
- **Stone (7):** Rosso breccia (`01`), Cavern basalt (`14`), Waterline basalt (`15`), Cast portal (`19`), Wet flagstone (`20`), Honey terrazzo (`21`), River shingle (`22`)
- **Metal (4):** Planished copper (`02`), Verdigris (`03`), Satin brass (`07`), Blackened steel (`23`)
- **Ceramic (2):** Lagoon zellige (`04`), Celadon crackle (`08`)
- **Finish (1):** Sienna limewash (`05`)
- **Timber (2):** Charred cedar (`06`), Oiled walnut (`10`)
- **Optical (2):** Reeded glass (`09`), Spring water (`24`)
- **Fibre (3):** Basket willow (`11`), Undyed linen (`12`), Ivory terry (`13`)
- **Botanical (3):** Cushion moss (`16`), Elephant ear (`17`), Fern canopy (`18`)

Copy only the materials the game actually uses into the game's asset folder (downscaled for web — see §4).

### Path B — Bake a custom seamless PBR material from a single image

Use this when the game's concept has a bespoke surface not in the 24-material pack (for example, a Forge `2d-static`
top-down flat-lit surface still with no cast shadows).

1. **Bootstrap Caldera once in a local cache** (outside the game directory):
   ```bash
   [ -d ~/.cache/ongame/caldera ] || git clone --depth 1 https://github.com/gokayfem/caldera.git ~/.cache/ongame/caldera
   if [ ! -x ~/.cache/ongame/caldera/.venv/bin/python ]; then
     python3 -m venv ~/.cache/ongame/caldera/.venv
     ~/.cache/ongame/caldera/.venv/bin/pip install -r ~/.cache/ongame/caldera/requirements.txt
   fi
   ```
   Requirements: Python 3 with `moderngl`, `numpy`, `opencv-python-headless`, `Pillow`, `scipy`, and an OpenGL 3.3
   context (on headless Linux, wrap bake commands in `xvfb-run -a`).

2. **Add the custom surface** following Caldera's pipeline (`scripts/atlas.txt`, `scripts/sample.py`, `scripts/forms.glsl`):
   - Place the flat-lit source image in `~/.cache/ongame/caldera/source/` (or crop a chip into `source/chips/`).
   - Add a pipe-delimited row in `scripts/atlas.txt` (`Name|Family|x y w h|scale|depth|note|tag`) so its 1-based row
     index becomes its numeric id.
   - Run `~/.cache/ongame/caldera/.venv/bin/python scripts/sample.py` to regenerate `source/catalog.json` and chip
     samples.
   - Add a `// @surface <tag>` block in `scripts/forms.glsl` (or reuse the closest existing surface shader block).

3. **Bake draft, then final, and verify:**
   ```bash
   cd ~/.cache/ongame/caldera
   SIZE=512  .venv/bin/python scripts/bake.py <id>    # fast draft -> draft/<slug>/
   SIZE=2048 .venv/bin/python scripts/bake.py <id>    # final maps -> materials/<slug>/ (prefix with xvfb-run -a on headless Linux)
   .venv/bin/python scripts/check.py                  # audits channel layout, bit depth, unit normals, and seamless edges across catalog
   ```
   Output lives in `materials/<slug>/` with the 6 standard PNG maps plus `material.frag`.

### Path C — Grow realistic bark, cobble, stone wall or natural ground with Matsynth (Node only)

`matsynth/` beside this file grows 123 tileable surfaces from numbers: 22 bark, 37 ground, 28 masonry, 36 rock. It
needs Node 22.2 or later, or 20.15 or later in the 20 line. It needs no Rust, no Python and no download.

**Choose it** when a realistic 3D game needs one of the good surfaces below, or many variations of one surface.
**Choose something else** for these:

- Stylised, cartoon or painted games: a Forge `2d-static` picture. Every Matsynth preset looks realistic.
- Metal, fabric, ceramic, glass or timber: Path A. Matsynth has none.
- One exact surface from the concept: Path B. Matsynth cannot follow a picture.

```bash
M=<plugin>/skills/caldera/matsynth
node $M/grow.mjs list masonry                                       # presets, with the width of one tile in metres
node $M/grow.mjs cobblestone_square --out /tmp/surface --size 512   # add --seed 11 for a new variation
```

| | Presets |
|---|---|
| Good | `bark_brown_02` and most other bark, `cobblestone_square`, `cobblestone_02`, `mossy_cobblestone`, `stone_wall`, `forest_leaves_04`, `leaves_forest_ground`, `forest_floor`, `gravel_alluvium` (pebbles in sand), `cracked_playa` (dry cracked mud), `fissured_basalt` (dark cracked rock, lava field) |
| Only at a distance | the other rock presets: close up they look synthetic |
| Avoid | `dry_river_pebbles`, `clean_pebbles`, `gravel_stones`, `river_small_rocks`, `sand_01`, `withered_grass` (they look like leaves), `sparse_grass` (purple), `cobblestone_floor_01`, `square_cobblestone`, `sandstone_blocks_04` (flat), plaster and stucco (cell pattern) |

For pebbles, use `gravel_alluvium` instead of the pebble presets under Avoid. There is no wind-rippled sand.
In `cracked_playa` and `fissured_basalt` a few cracks stop short where the tile joins: try another `--seed` if one shows.

Look at the colour picture before you use a surface. `matsynth/sample/` holds one finished set and a lit
three.js scene.

**Ship pictures by default.** Convert the three PNGs to WebP: a 512 set is 130-250 KB, a 1024 set 426-1054 KB.
**Grow at load** only when a game uses many surfaces. Then ship `matsynth.mjs` and `matsynth.wasm` (175 KB gzipped)
and call `loadMatsynth(bytes)` and `grow(name, 512, seed)` inside a Worker. End the Worker after the last
surface, because its memory never shrinks. One 512 surface took 1.4 to 4.2 seconds in headless Chromium on a Linux
server. Phone speed is not measured, so measure it before you choose this.

Wire the maps as §3 says for a packed `orm` picture.

## 2. The 6-map convention

Every Caldera material (Paths A and B) outputs six tileable PNG files:

| File | Format | Color space | Notes |
|---|---|---|---|
| `BaseColor.png` | RGB8 | **sRGB** | Albedo without baked directional shadows |
| `Normal.png` | RGB16 | **Linear** | Tangent space, **OpenGL +Y** |
| `Height.png` | Gray16 | **Linear** | Centered at `0.5` (`< 0.5` recessed, `> 0.5` raised) |
| `Roughness.png` | Gray8 | **Linear** | `0` smooth/mirror, `1` rough/matte |
| `Metallic.png` | Gray8 | **Linear** | `0` dielectric, `1` metal |
| `AO.png` | Gray8 | **Linear** | Ambient occlusion |

## 3. Wire into Three.js or Unity

### Three.js (`gamelabs` 3D)

```ts
const maps = [map, normalMap, roughnessMap, metalnessMap, aoMap]; // add displacementMap only if geometry is subdivided
for (const t of maps) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
}
map.colorSpace = THREE.SRGBColorSpace; // keep all other maps linear (NoColorSpace)

// Three.js aoMap defaults to uv1/uv2: bind channel 0 or copy uv -> uv1 on meshes without a second UV set.
aoMap.channel = 0;

const material = new THREE.MeshStandardMaterial({
  map,
  normalMap,
  roughnessMap,
  metalnessMap,
  aoMap,
  aoMapIntensity: 0.45,
  roughness: 1, // let roughnessMap drive the value directly
  metalness: 1, // set 0 and omit metalnessMap for pure non-metals to save texture memory
  // If using Height.png as displacementMap on a subdivided mesh:
  // displacementMap,
  // displacementScale: 0.04,
  // displacementBias: -0.02, // always -0.5 * displacementScale (Height is centered at 0.5)
});
```

**Packed `orm` picture (Path C):** use the one texture as both `aoMap` and `roughnessMap`, with `orm.channel = 0`,
`roughness: 1`, `metalness: 0` and no `metalnessMap`. R is occlusion, G is roughness and B (metalness) is always 0.

Use `MeshPhysicalMaterial` only for hero optical/glazed/fabric surfaces (`Optical` → `transmission`/`ior`, `Fibre` →
`sheen`, glazed ceramic/wet stone → subtle `clearcoat`). On standard gameplay meshes, prefer `MeshStandardMaterial`.
Include an environment map (`PMREMGenerator` + `RoomEnvironment` or a light HDRI/cubemap) — metallic and glossy PBR
surfaces look dark or plastic without IBL.

### Unity (URP Lit / Standard)

- `BaseColor.png` → Base Map (`sRGB` enabled).
- `Normal.png` → Normal Map (`Texture Type: Normal map`; Unity uses OpenGL +Y tangent normals natively — do not invert G).
- `AO.png` → Occlusion Map (`sRGB` off).
- `Height.png` → Height Map (`sRGB` off, optional parallax).
- **Important — Roughness vs Smoothness:** Unity Lit expects **Smoothness = `1 - Roughness`** in the Alpha channel of
  the Metallic map (`Metallic (R)` + `1 - Roughness (A)`). Invert `Roughness.png` into the Metallic map's alpha channel
  (or pack a mask map for URP/HDRP) instead of wiring raw Roughness directly.
- **Path C pictures:** `-color` and `-normal` go to the Base and Normal maps. Split `-orm`: R is occlusion, and `1 - G`
  is Smoothness.

## 4. Phone and web bundle budget

Raw 2048×2048 16-bit PNGs are desktop-grade and too heavy for mobile web games:
- **Downscale for web:** resize maps to `512×512` (mobile gameplay surfaces) or `1024×1024` (close-up hero surfaces)
  and convert to 8-bit WebP/PNG before shipping in `public/assets/`.
- **Drop unused maps:** skip `Height.png` on low-poly meshes without displacement; skip `Metallic.png` (use scalar
  `metalness: 0`) on non-metallic materials like stone, wood, plaster, and fabric.
- **Verify on phone viewport (`390×844`):** keep `>= 55 fps` with DPR capped per `skills/mobile-ready/SKILL.md`.

## 5. Attribution

Preserve Caldera's MIT copyright notice (`gokayfem/caldera`, MIT License) when shipping materials or shader/bake code
from the repository.

Matsynth (`xirtus/mapsynth`, now named MapSynth) is MPL-2.0. A game that ships only the pictures ships none of its code. A game that ships `matsynth.wasm`
must ship `matsynth/LICENSE` and say that the source is at `https://github.com/gamebyte-ai/ongame-cli` in
`skills/caldera/matsynth/source/`.
