# Visual check for games drawn on a canvas

Board: i_3fw5u0bw. Follows i_4qbny0qa (public checker, PR 180). Cases: Mixdrop (i_wrhbq17g) and
magicsort (i_bmjpy8fc).

## Status

Revised 2026-12-04. Design only, for review before implementation. Nothing here is approved,
built or accepted. The rulings on the board item bind it:

- Measured actual-font evidence stays mandatory. A visual model verdict does not replace it.
- An unsupported canvas path stays `unverified`.
- No Mixdrop or magicsort baseline is approved. A pull request cannot baseline itself.
- Mixdrop and magicsort keep their own owners. This design starts no second writer in either.

## Request

Mixdrop and magicsort draw their screens on canvases. `collectVisualRegion` refuses any region
that holds a canvas: "canvas needs engine adapter". So both games can only report `unverified`.
The card asks for a canvas adapter, a way to lock a `visual-reference/v1`, and the trusted judge
wiring that the Checker contract names.

## Which repository owns what

- `skills/game-verify/visual-quality.mjs` lives in **gamebyte-ai/ongame-cli**. The installed
  `ongame` plugin (1.7.117) ships from this repository. The collector and checker change here.
- Core (gamebyte-ai/ongame) main has no copy. Core PR 1637 (open) bundles a copy at
  `cli/src/game-evidence/visual-quality.mjs`. It also adds reference registration and the judge route.
- So `play_gate` wiring, reference registration and the judge route change in core, after PR 1637.

## The two games (measured from their repositories)

| | Mixdrop, PR 73 head 0d20fe5 | magicsort, PR 2 head 90a79a8 |
| --- | --- | --- |
| Engines | pixi.js 8.22.0, three 0.186.1, gamelabs.js 4.2.2 | pixi.js 8.19.0, three 0.182.0, gamelabs.js 4.2.0 |
| Canvases | `canvas.world3d` (three) under `canvas.hud2d` (Pixi) | the same two canvases |
| Text | Pixi text in Fredoka | Pixi text, stack `Baloo 2, Nunito, Fredoka, system-ui, ...` |
| Fonts | Fredoka woff2 files in the build, loaded with `FontFace` before the art | none shipped and no `FontFace`: text falls back to a host font |
| Art | SVG files through `PIXI.Assets` | PNG and JPG files through `PIXI.Assets` |
| Runner | `tools/visual-check.mjs`; it vendors the checker as `tests/ongame/visual-quality.mjs` | a phone collector on its card; not pushed |
| Refused regions | `guided/level-1`, `home/shop-tab` (whole `canvas.hud2d`) | `tutorial/board` (phone) |

magicsort's newest work on its card is not pushed, so its runner and region list are read from
its board comments, not from code.

## Measured in a browser (2026-12-04)

`2026-12-03-canvas-visual-adapter-probe.mjs`, beside this file, reproduces every claim below. It
uses real pixi.js 8.19.0 in Chromium through Playwright 1.65.1, on a Linux test host. It ran 9 of 9
checks green on an honest page and on a page that lies.

1. A script added with `Page.addScriptToEvaluateOnNewDocument` before navigation parsed before
   every page script. This held on a direct first navigation, as game runners navigate.
2. That script replaces `fillText` and `strokeText` on both 2D context prototypes with
   non-writable, non-configurable wrappers. The wrappers keep the browser's own methods and the
   `font` getter in their closure. The page's attempt to replace `fillText` had no effect.
3. A URL breakpoint inside the wrapper pauses each draw. Its local variables give the exact text
   and font that Pixi draws. The page cannot reach those locals.
4. During the pause, a probe `<span>` in an isolated world gets that font and text.
   `CSS.getPlatformFontsForNode` then names the font Chromium uses. This is the same CDP call the
   DOM adapter trusts today.
5. Text drawn before its web font loaded named a host fallback font. Text drawn after named the
   web font. A pixel control confirmed both: only the named family reproduces the same pixels.
6. The lying page redefined the `font` getter and `Reflect.apply`. Page code then read
   `800 40px GameFont`; the recorder still reported the true font.
7. pixi.js 8.19 loads PNG files inside two image workers. The page's own CDP `Network` domain did
   not see `/a.png` or the 404 `/missing.png`. Playwright's context network events reported both.
8. Each recorded draw paused the page for 10 to 31 ms.

Not measured yet. Implementation must check each before relying on it:

- Real Mixdrop and magicsort builds, and pixi.js 8.22.0.
- A same-origin iframe. An earlier variant did not record a draw made in a new iframe.
- Text drawn inside a worker.
- Pixi `HTMLText` and pre-made bitmap fonts.
- macOS and Windows hosts.

## Alternatives

Fonts actually used by canvas text:

| Option | Trustworthy? | Cost | Verdict |
| --- | --- | --- | --- |
| A. Draw-time recorder (above) | The browser names the font at the moment of the draw; page code cannot change the record | One pause per draw, 10 to 31 ms | Chosen |
| B. Engine hooks (Pixi and three devtools globals) | No. The page can forge them, and a cached texture can hold an older fallback font | Low | Rejected |
| C. Re-draw expected text and match pixels | Needs text positions from the engine, which are untrusted; strokes, shadows and backgrounds break matching | High | Rejected |
| D. Sandbox fonts (only build fonts on the host) | Shows nothing per text; needs control of the browser host | Medium | Rejected |
| E. A visual model names the font | Ruled out by the board ruling | Low | Rejected |

Art loads:

| Option | Trustworthy? | Verdict |
| --- | --- | --- |
| A. Browser network events, page and workers | Yes; the browser reports them | Chosen |
| B. Engine texture lists | No; forgeable, and generated textures and render targets have no file | Rejected |

Judge wiring:

| Option | What it gives | Verdict |
| --- | --- | --- |
| J1. Core `play_gate` collects and judges with its own judge client | The only trusted receipt | Required |
| J2. Core adds a CLI judge command; this module adds `commandJudge` | Game runners get the same judge; the result is a preview, not a receipt | Proposed |
| J3. A judge outside the product | Makers cannot use it; the public module must not depend on it | Rejected |

## Design

### 1. Canvas evidence `chromium-canvas/v1`

**Recorder.** `installCanvasRecorder(page)` must run before the page's first navigation. It adds
the wrapper script under a random source URL and sets the URL breakpoint. It listens to the
browser context's network events. Each recorded draw keeps `{text, font, used: [{family, web}]}`.
The recorder resolves fonts in the pause, as measured above. It stops when the page closes.

**Collection.** `collectVisualRegion(page, spec, {recorder})` keeps its DOM behaviour. When the
selected element is a canvas or holds a visible canvas, it needs the recorder:

- **Pixels.** Frames are `page.screenshot({clip})` crops, as for DOM. They are what the browser
  composited: WebGL output, stacked canvases and DOM overlays. The palette comes from frame 0.
- **Area.** An optional `spec.area: {x, y, width, height}` in CSS pixels crops one component
  inside the element, such as magicsort's board or Mixdrop's shop tab. It must lie inside the
  element. DOM regions refuse `area`.
- **Fonts.** `fonts` lists every family that canvas text used in this document since navigation.
  `systemFonts` lists the ones that were not web fonts.
- **Art.** `images` lists every image, font and fetch request to the build's origin since
  navigation, as `{src, loaded}`. `src` is the path; `loaded` is false for a failed request or a
  status of 400 or more.
- **Scope.** Font and art evidence is per document, not per region. The recorder cannot tell
  which draw is inside a crop without engine data, and engine data is untrusted.
  Each observation says `evidenceScope: 'document'`.

**Refusals.** These keep the result `unverified`:

| Case | Reason |
| --- | --- |
| No recorder, or it was installed after navigation | `canvas needs the canvas recorder` |
| The recorder's script did not parse first in the document | `canvas recorder armed late` |
| A child frame attached during the session | `canvas evidence does not cover frames` |
| A worker drew canvas text, or a worker could not be watched | `canvas text in a worker` |
| `HTMLText`-style SVG images or bitmap-font files were loaded | `canvas text path not recorded` |
| A draw's text or font was not a string, or resolution failed | `canvas font unresolved` |
| `2d-rig` mascot | unchanged: `2d rig needs engine adapter` |

Workers: the recorder attaches to each dedicated worker before it runs, through
`Target.setAutoAttach` with `waitForDebuggerOnStart`, and installs the same wrapper there. A worker
has no document to resolve fonts, so any text draw there refuses. Pixi's image workers draw no
text. This path is not measured yet; if it cannot be built, a page with workers stays `unverified`.

Bitmap fonts and `HTMLText` are found by file structure: a BMFont header, or an SVG image that
holds `<foreignObject>`. This is structure parsing, not a judgment of meaning.

The recorder adds and removes one probe element per draw, so a page that watches DOM mutations
can see it. Collection runs in its own browser session, apart from frame-timing checks, because
each draw pauses the page.

### 2. Checker changes

- `validateRegion` accepts both adapters. A canvas observation needs `fonts`, `systemFonts`,
  `images`, `evidenceScope`, `styles: []` and the frames. A canvas reference needs only
  `tolerance.paletteDistance`; border tolerances stay DOM-only.
- `prepareVisualQuality` fails an adapter change (`adapter mismatch`). A changed `area` is a setup
  error and blocks. Font, art, palette and mascot checks run for both adapters. Border checks run
  for DOM only.
- A canvas observation with any `systemFonts` fails: `canvas text used a system font`. A system
  font depends on the host, so it cannot match a locked reference on another host.
- The font and art rules stay as they are: font set equality and the loaded-art count.

### 3. Lock a reference

`lockVisualReference({observations, tolerances})` returns `visual-reference/v1`. It refuses
duplicate region ids, observations from more than one build identity, a region without its own
tolerance, and a canvas region with `systemFonts`. It then validates the result with the
checker's own checks. It cannot know whether a build was approved. Approval is recorded outside
the module; core's `visual_reference_register` freezes the approved file.

**Proposed reference captures.** None is approved. Each needs an approver who is not the author
of the change under test. The approver compares each capture with the game's concept art and
records the capture hashes and the source commit.

| Game | Region | Proposed source | Note |
| --- | --- | --- | --- |
| Mixdrop | `launch/card` (DOM) | Mixdrop main build | DOM; the collector already reads it today |
| Mixdrop | `home/shop-tab` | Mixdrop main build, save past the guided start | Check that main has the Shop tab before capture |
| Mixdrop | `guided/level-1` | Board style: main build, level 1, with an `area` that excludes the hand | The hand is new in PR 73. It needs a separately approved capture; until then it stays `unverified` |
| magicsort | `tutorial/board` | magicsort main build, level 1 board, with a board `area` | Capture only after magicsort ships its font; today the lock would refuse it |
| magicsort | guidance overlay | none yet | New in its open card; needs a separately approved capture |

Tolerances come from the approved build, before any edit: the largest palette distance across
three captures of the same state, plus a margin the approver sets.

### 4. Judge

Measured gap: core PR 1637's judge route needs a maker token and a core build id. Only the CLI's
`play_gate` calls it. No route lets a game's runner call it.

- **J1, the trusted gate.** Core `play_gate` installs the recorder, collects the regions on the
  build it serves, judges with its own client and stores the result. Only this result counts at
  completion and publishing.
- **J2, the runner bridge.** Core adds a CLI command that reads `visual-judge-request/v1` on stdin
  and writes `visual-judge-answer/v1`. It reuses PR 1637's judge client. This module adds
  `commandJudge(command, args, {timeoutMs})`. It runs a command the host names, without a shell.
  It accepts only an answer with the same key and one closed choice per question. A non-zero exit,
  a timeout, malformed output or more than 8 MiB of output makes every choice `unclassified`. On
  timeout it kills the whole process group. The module still holds no credentials and no
  word-based judge.

A runner's result through J2 is a preview. It is never a trusted receipt.

### 5. Changes by repository

| Repository | Change | When |
| --- | --- | --- |
| ongame-cli | `installCanvasRecorder`, `chromium-canvas/v1`, `area`, checker rules, `lockVisualReference`, `commandJudge`; update visual-quality.md "Checker contract"; unit and browser tests | After this design is approved |
| core | Bundle the new module; `play_gate` installs the recorder and collects canvas regions; capture schema accepts `adapter`, `area`, `systemFonts`, `evidenceScope`; J2 command; approval record on registration | After PR 1637 merges |
| Mixdrop | Re-vendor the checker; install the recorder before `goto`; add `area` for the shop tab; pass the approved reference and `commandJudge` | A card for Mixdrop's owner, after i_wrhbq17g |
| magicsort | Ship its font as a web font and load it before any text; a runner with the recorder; a board `area` | A card for magicsort's owner, after i_bmjpy8fc |

### What magicsort needs beyond Mixdrop

1. **A shipped font.** It names Baloo 2 but ships no font file. On the Linux test host, Baloo 2,
   Nunito and Fredoka are not installed, and `system-ui` maps to a CJK font, WenQuanYi Zen Hei.
   The probe's text in that case used WenQuanYi Zen Hei. So magicsort's text most likely does
   too; this is inferred, not measured on its build. Either way, the check fails with
   `canvas text used a system font` until magicsort ships and loads its font.
2. **Worker texture loads.** Its PNG and JPG art loads in Pixi's image workers. Art evidence must
   come from the context's network events, which include workers (measured).
3. **A board crop.** `tutorial/board` needs `area` inside `canvas.hud2d`.
4. **A pushed runner and region list.** Its collector is on its card, not in its repository.
5. **References after the font fix.** See the table in section 3.

## Data flow

    installCanvasRecorder(page) -> page.goto(build) -> wrapper parses first -> game draws
        each text draw: pause -> locals {text, font} -> isolated probe span -> platform fonts
        each request (page and workers) -> {src, status}
    collectVisualRegion(page, spec, {recorder}) -> compositor crops (+ area) -> palette
        + document fonts, systemFonts, images, evidenceScope
    lockVisualReference(approved observations, tolerances) -> visual-reference/v1
    checkVisualQuality(reference, observations, judge) -> pass / fail / unverified
        judge: J1 in play_gate (receipt) or commandJudge -> J2 (preview)

## Failure paths

| Case | Result |
| --- | --- |
| Canvas without the recorder, or armed late | Collection refuses; `unverified` |
| Child frame, worker text, `HTMLText` or bitmap font | Collection refuses; `unverified` |
| Text drawn before its web font loaded | `canvas text used a system font`, `fail` |
| Web font failed to load | `canvas text used a system font`, `fail` |
| Page forges the font getter | Ignored; the recorder reports the real font |
| Texture 404 or failed request, page or worker | `missing or failed art`, `fail` |
| Palette drift in the crop | `palette distance`, `fail` |
| Region moved from DOM to canvas | `adapter mismatch`, `fail` |
| Area changed between reference and run | blocks, `unverified` |
| Judge command missing, slow, malformed or wrong key | all `unclassified`, `unverified` |
| Lock with mixed builds, duplicate ids, no tolerance or system fonts | `lockVisualReference` throws |

## Verification

Red first, on a Linux host, never on GitHub. A known-good control runs before each failure case.

- Unit tests (CI on Linux, macOS and Windows): canvas observation validation and each failure
  above; `lockVisualReference` refusals; `commandJudge` with a fixture command for an answer, a
  wrong key, malformed output, a non-zero exit and a timeout.
- Browser test (explicit lane, like `test/visual-quality-browser.mjs`): the probe's cases with
  pixi.js 8.19.0 and 8.22.0. Control passes the numeric checks. Delayed font, failed font, 404
  texture in a worker, forged getter, late recorder, child frame, worker text and `HTMLText` each
  give their row above. Restoring the control passes again.
- Mixdrop and magicsort: each runner, on a scratch clone, collects its canvas regions. With an
  approved reference and J2 under a maker session, each returns `pass` or a named `fail`.
- A fixture judge that returns `match` proves numeric behaviour only, never visual quality.

## How this revision answers the 2026-12-03 review

1. **Judge and runner outside the boundary.** Each change now has a named repository and owner
   (section 5). This card alone cannot meet its done line; see the open decisions.
2. **PR 73 cannot approve itself.** Proposed captures come from main where the state exists.
   New states need a separate approver. None is approved.
3. **Font availability is not the font used.** The recorder measures at draw time (measured).
4. **Game hooks can forge metadata.** No engine metadata is used. A lying page was measured.
5. **Inactive three.js scenes.** No scene data is used; art evidence comes from the network.
6. **Generated textures and render targets.** Only fetched files count as art loads. A generated
   texture is never "missing art". Its look is the judge's question.

## Open decisions

1. Approve the draw-time recorder and network evidence as the canvas contract.
2. Canvas text must use web fonts the build ships. This fails magicsort until it ships its font.
3. Canvas font and art evidence is per document, not per region. Accept this, or name another
   trusted source for per-region attribution.
4. Who approves reference captures, and how the tolerance margin is set.
5. Approve J2, the core CLI judge command, and its owner after PR 1637.
6. The card's done line needs J2 and a Mixdrop card. Proposed: this card delivers the ongame-cli
   module and its tests; the Mixdrop card owns the runner's end-to-end `pass` or `fail`.

## NOT in scope

- Pixi 7, Unity, Phaser and engines that draw text without the 2D context: they still refuse.
- A visual model verdict on fonts.
- Any change to the DOM adapter's rules.
