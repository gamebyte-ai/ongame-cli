# Visual check for games drawn on a canvas

Board: i_3fw5u0bw. Follows i_4qbny0qa (public checker, PR 180) and i_wrhbq17g (Mixdrop).

## Status

Draft only. Independent review on 2026-12-03 found the blockers below.
The proposed implementation is not approved or verified.

## Request

Mixdrop draws every screen on canvases. `collectVisualRegion` refuses any region that holds
a canvas ("canvas needs engine adapter"), so Mixdrop's visual check can only say
`unverified`. The card asks for three things:

1. A canvas adapter for Pixi and three.js games.
2. A way to lock a `visual-reference/v1`.
3. A way to wire a trusted judge, as the Checker contract names.

Done when Mixdrop's `node tools/visual-check.mjs` collects `guided/level-1` and
`home/shop-tab` and returns `pass` or `fail`, not `unverified`.

## What already exists (measured 2026-12-03)

- `skills/game-verify/visual-quality.mjs`: DOM collector `chromium-dom/v1`, numeric
  checks, a judge the host supplies, and identity hashes.
- Mixdrop (PR gamebyte-ai/mixdrop#73, ff30a5d) stacks two canvases: `world3d` (three
  0.186.1) under `hud2d` (pixi.js 8.22.0).
- pixi.js 8 calls `globalThis.__PIXI_APP_INIT__(app, VERSION)` and
  `globalThis.__PIXI_RENDERER_INIT__(renderer, VERSION)` by default
  (`lib/utils/global/globalHooks.mjs`). Each display object has a `renderPipeId`
  (`text`, `htmlText`, `bitmapText`, `sprite`, `nineSliceSprite`, `tilingSprite`).
  `Texture.EMPTY` and `Texture.WHITE` carry those labels. Loaded textures carry their URL
  as `source.label`.
- three.js 0.186 dispatches `observe` on `globalThis.__THREE_DEVTOOLS__` for each
  `Scene` and `WebGLRenderer` it constructs (`build/three.core.js`, `three.module.js`).
- Core PR gamebyte-ai/ongame#1637 (i_usdfbjbe, not merged) already has:
  - `visual_reference_register`, which freezes a game-relative
    `visual-baseline-source/v1` file `{schema, reference, captures}`. Its zod schemas
    are strict: no extra keys in `reference` or in a capture.
  - The trusted judge: `POST /jev/v1/visual-quality` with the maker token. The CLI
    calls it from play_gate; no route lets a game's own script call it.
  - Its own bundled copy of `visual-quality.mjs`, which still refuses canvas.
- The fleet's `fleet-look` asks Jev one closed question per picture.

## Design

### 1. Canvas adapter `chromium-canvas/v1`

`collectVisualRegion(page, spec)` keeps its signature. When the selected element is
a canvas, or holds a visible canvas, it uses the canvas adapter:

- **Pixels.** Frames are `page.screenshot({clip})` crops, as for DOM. The crop is what
  the browser composited: WebGL output, stacked canvases and DOM overlays. The game
  cannot forge these bytes except by drawing them. Palette bins come from frame 0, as
  for DOM.
- **Area.** An optional `spec.area: {x, y, width, height}` in CSS pixels, relative to
  the selected element's box, crops one component, such as a shop tab. A canvas has no
  child elements to select, and a small bad button must not vanish in a whole-screen
  palette. The area must lie inside the element. DOM regions refuse `area`.
- **Engine probe.** `installVisualProbe(contextOrPage)` adds an init script before
  navigation. It records Pixi apps and renderers from the two Pixi hooks. It records
  three.js scenes and renderers from `__THREE_DEVTOOLS__`. The collector reads the
  probe in the page's own world: engine objects live there. These are engine
  observations from a world the game can patch, so the checker validates their shape
  and size. Pixels and font loads stay the authority.
  - Pixi 8: walk the stage of each renderer whose canvas meets the crop. Skip
    invisible, non-renderable and fully transparent subtrees. Map each leaf's
    `getBounds()` to page pixels and keep leaves that meet the crop. Text and
    HTMLText give their `fontFamily` stack; BitmapText gives `bitmap:<name>`. Sprites
    give `{src, loaded}` for their texture; `EMPTY` and `WHITE` are skipped.
  - three.js: for each renderer whose canvas meets the crop, list the textures of
    visible objects in every observed scene, plus scene background and environment.
    three.js has no link from a scene to its renderer, so this list is scene-wide,
    not cropped. A texture whose image is missing reports `loaded: false`.
  - A walk stops at 20,000 objects and refuses, rather than report a partial list.
- **Fonts actually used.** For each font stack, the isolated world resolves the first
  family that renders: a generic family; a `FontFace` with status `loaded`; or a system
  font that measures differently from two generic fallbacks. A stack where nothing
  renders reports `unresolved:<stack>`. A web font that failed to load therefore
  changes the font set, and the existing font check fails.
- **Refusals.** A canvas region refuses, and the result stays `unverified`, when the
  probe was not installed, or when no Pixi 8 or three.js renderer draws into the crop.
  `2d-rig` mascots still refuse.

Observation fields: `adapter: 'chromium-canvas/v1'`, `engines` (names, sorted),
`area` (or `null`), `fonts`, `images`, `styles: []`, `palette`, `frames`, `mascot`,
`motion`.

### 2. Checker changes

- `validateRegion` accepts both adapters. Canvas needs a non-empty `engines` list of
  known names. DOM keeps its style checks. A canvas reference needs only
  `paletteDistance`; border tolerances stay DOM-only.
- `prepareVisualQuality` fails an adapter change (`adapter mismatch`) and an engine
  change (`engine set mismatch`). A changed `area` is a setup error and blocks. Font,
  art, palette and mascot checks run for both adapters. Border checks run for DOM only.

### 3. Lock a reference

`lockVisualReference({observations, tolerances})` returns `visual-reference/v1`. It
refuses duplicate region ids, observations from more than one build identity, and a
region without its own frozen tolerance. It then validates the result with the same
checks the checker runs. It cannot know whether the build was approved: approval stays
with the host. A game wraps the result as core's `visual-baseline-source/v1` with its
captures and registers it with `visual_reference_register`.

### 4. Judge transport

`commandJudge(command, args, {timeoutMs})` returns a `judge` function. It runs a
command that the host names (never one read from the game), without a shell. It writes
`{schema: 'visual-judge-request/v1', key, questions}` to stdin. It accepts only
`{schema: 'visual-judge-answer/v1', key, choices}` with the same key and one closed
choice per question. A non-zero exit, a timeout, malformed output, or output over
8 MiB makes every choice `unclassified`. On timeout it kills the whole process group
(`taskkill /T` on Windows). The module still holds no credentials and no word-based
judge.

## Data flow

    installVisualProbe(context) -> page.goto(build) -> game creates Pixi/three
                                                         |
    collectVisualRegion: isolated DOM measure -> canvas? -> clip (+ area)
        compositor crops -> palette     probe walk -> fonts/textures     isolated font resolve
                                                         |
    lockVisualReference(approved observations, frozen tolerances) -> visual-reference/v1
                                                         |
    checkVisualQuality(reference, observations, judge = commandJudge(host command))

## Failure paths

| Case | Result |
| --- | --- |
| Canvas without `installVisualProbe` | Collection refuses; report `unverified` |
| Canvas with no Pixi 8 / three.js renderer in the crop | Collection refuses |
| Engine walk over 20,000 objects | Collection refuses |
| Web font failed to load | `actual font set mismatch`, `fail` |
| Texture 404 or never loaded | `missing or failed art`, `fail` |
| Palette drift in the crop | `palette distance`, `fail` |
| Region moved from DOM to canvas | `adapter mismatch`, `fail` |
| Area changed between reference and run | blocks, `unverified` |
| Judge command missing, slow, malformed or wrong key | all `unclassified`, `unverified` |
| Lock with mixed builds, duplicate ids, or no tolerance | `lockVisualReference` throws |

## Verification

- Unit tests (CI on Linux, macOS, Windows): canvas observation validation and each
  failure above; `lockVisualReference` refusals; `commandJudge` with a fixture command
  for answer, wrong key, malformed output, non-zero exit and timeout.
- Browser test, on this host: a canvas page without the probe refuses. With real
  pixi.js 8 and three.js bundles (paths from the environment), a control passes the
  numeric checks; a failed web font, a 404 texture and a palette change each fail;
  restoring the control passes again.
- Mixdrop, on a scratch clone of PR 73's branch: the runner uses the new module,
  installs the probe, locks a reference from the PR's build, and runs the check with a
  real Jev judge. Control: `pass` or a named `fail`. Red: a recoloured build fails.
- The semantic stub in tests proves numbers only, never visual quality.

## NOT in scope, filed as cards

- Mixdrop's own runner and its locked reference: a Mixdrop card.
- Core: bundle this module, call `installVisualProbe` before navigation in play_gate,
  and accept `area` in its capture schema: a core card after PR 1637.
- A fleet judge command that speaks `visual-judge-request/v1` through Jev: a fleet card.
- Pixi 7, Unity, Phaser and plain 2D canvas games: they still refuse.

## Independent design review: unresolved blockers

The compositor crop approach remains the proposed pixel source. These findings block implementation:

1. Acceptance requires a real trusted judge and a Mixdrop runner integration.
   Both are outside the proposed implementation boundary. Resolve their owners and execution route first.
   A numeric failure that bypasses judgment does not prove that integration.
2. PR 73 captures cannot approve themselves as the baseline for PR 73.
   Identify approved captures and fixed tolerances before comparison.
   The proposed lock helper validates structure; it cannot grant approval.
3. Font availability does not prove which font Pixi rasterized into a cached texture.
   A loaded web font can coexist with an earlier fallback texture.
   The proposed width heuristic must not claim actual font evidence.
4. Game-owned hooks and getters can forge valid-shaped engine metadata.
   Shape validation does not authenticate font use or successful texture loads.
   Keep such metadata advisory unless independently verified.
5. Observed three.js scenes do not establish which scene rendered the captured frame.
   Inactive scenes must not fail the visible scene's asset check.
6. Image textures, generated textures and render targets need distinct supported contracts.
   A missing image property alone does not establish missing art.

Required design decision: retain pixel capture, but resolve trusted measurements, approved
baseline provenance and the real Jev route before choosing the adapter contract.
The existing Checker contract requires unsupported evidence to remain unverified.
Do not silently remove that requirement to obtain a pass.

Additional planned regressions: delayed-font cached Pixi text, forged engine metadata,
missing art replaced by primitives, inactive three.js scenes, and generated/render-target textures.
No runtime code or acceptance result is delivered by this draft.
