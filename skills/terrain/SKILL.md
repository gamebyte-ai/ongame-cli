---
name: terrain
description: Before a game needs a 3D landscape — an island, a coast, a valley, a world map to fly over, or a living 3D backdrop behind a menu — make it from two forge pictures (an aerial photo and a height map) and draw it with terrain.three.ts, which adds moving water, a sun glint, shore foam, a sky and haze.
---

A whole landscape costs two forge images, not a 3D model: forge paints a top-down aerial photo, then turns that photo
into a height map that lines up with it pixel for pixel. `terrain.three.ts` lifts a three.js grid by the height map,
colours it with the photo and adds water and sky shaders. It worked on the first try for an island with a peak, a
river and a lake (two `2d-static` requests).

**Use it** for a three.js game set outdoors, or as the moving 3D backdrop of a lobby, world map or level picker (a slow
camera orbit). **Do not use it** for a 2D game's play screen: there a `template:shader-effects` backdrop is cheaper.

## 1. The layout

Draw the land as flat colour regions on a square: ocean, beach, grass, forest, rock, snow, river, lake. A few
polygons in any image tool are enough. Put it in `assets/reference/` and upload it (`forge_reference`, then
`reference_upload`). The layout fixes where everything is, so the gameplay places (a harbour, a pass, a goal) land
where the game needs them.

## 2. The aerial photo

```
forge_request({ kind: "2d-static", purpose: "background", aspectRatio: "1:1", editOf: <layout assetId>, gameId,
  prompt: "Turn this colour layout map into a realistic top-down orthographic satellite photo of the same <island>,
  straight down from above. Keep every region exactly where it is: blue = ocean, beige = sandy beach, ... Flat even
  daylight, no cast shadows, no clouds, no perspective, no text, no labels, no map border." })
```

Name each colour's meaning in the prompt. "No cast shadows" matters: the shader lights the ground itself, and a
painted shadow would stay on the wrong side. For a stylised game, add the game's look and pass its concept art in
`editOf` too (`skills/asset-anchor/SKILL.md`).

## 3. The height map

```
forge_request({ kind: "2d-static", purpose: "background", aspectRatio: "1:1", editOf: <aerial assetId>, gameId,
  prompt: "Convert this top-down satellite photo into a grayscale elevation height map of the same land,
  pixel-aligned with it. Brightness is altitude: the snowy peak pure white, ... beaches dark grey just above sea
  level, and the ocean, the river and the lake pure flat black. Smooth continuous gradients with fine ridge and
  valley detail. No colour, no lighting, no shading from a sun, no texture of trees or rocks, no outlines, no text." })
```

Water must be pure black: `waterLevel` then floods exactly the water the photo shows. Open both pictures before you
go on: the height map's peaks and rivers must sit on the photo's.

## 4. Draw it

Copy `terrain.three.ts` into the game. Read the height map's pixels once (draw it on a 2D canvas, `getImageData`):

```ts
const heights = heightGrid(pixels.data, pixels.width, pixels.height, 256);
const terrain = createTerrain({ aerial, heights, grid: 256, size: 400, heightScale: 55, waterLevel: 0.05 });
scene.add(terrain.group);           // every frame: terrain.update(seconds); on leave: terrain.dispose()
```

- `aerial` is a `THREE.Texture` with `colorSpace = THREE.SRGBColorSpace`.
- forge's height map comes back with about 35 grey levels, so it climbs in steps. `heightGrid` blurs them away;
  keep its default smoothing unless ridges look soft.
- `heightAt(x, z)` gives the ground height for placing a building, a path or the player.
- The sky sphere's radius is `size × 3`: keep the camera's far plane beyond it.
- Keep the camera at least 15 m above the ground. Closer, one photo pixel covers a hand's width and looks soft.
- For close-up 3D architectural, stone, wood, or ground materials placed on top of the terrain, use `skills/caldera/SKILL.md` instead of stretching the macro aerial photo.

## 5. Phone budget

Grid 256 is 130 k triangles; the water and sky are one quad and one sphere. Cap the pixel ratio at 2
(`skills/mobile-ready/SKILL.md`) and measure on a phone. At 390×844 the game must hold 55 fps; below that, drop to grid 128.
A WebGL2 browser is needed (the water reads half-float heights); without it, show the aerial photo as a flat backdrop.

## 6. Prove it

Screenshot the scene from the game's real camera at 390×844 and look at it: the coast where the photo's coast is, no
square seam on the sea, no stepped slopes, the sun glint on the water. Name the two forge assets in your summary.
