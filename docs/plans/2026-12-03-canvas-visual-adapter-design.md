# Visual check for games drawn on a canvas

Board: i_3fw5u0bw. Follows i_4qbny0qa (public checker, PR 180). Cases: Mixdrop (i_wrhbq17g) and
magicsort (i_bmjpy8fc).

## Status

Approved 2026-12-04 as revised after an independent review, and built in
`skills/game-verify/visual-quality.mjs` with one measured change to worker watching (see
"Implementation note"). No Mixdrop or magicsort baseline is approved or accepted. The rulings on
the board item bind it:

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
- So `play_gate` wiring, reference collection and registration, and the judge route change in
  core, after PR 1637.

## The two games (measured from their repositories)

| | Mixdrop, PR 73 head 0d20fe5 | magicsort, PR 2 head 90a79a8 |
| --- | --- | --- |
| Engines | pixi.js 8.22.0, three 0.186.1, gamelabs.js 4.2.2 | pixi.js 8.19.0, three 0.182.0, gamelabs.js 4.2.0 |
| Canvases | `canvas.world3d` (three) under `canvas.hud2d` (Pixi) | the same two canvases |
| Text | Pixi `Text` in Fredoka | Pixi `Text`, stack `Baloo 2, Nunito, Fredoka, system-ui, ...`; `letterSpacing` per text, default 0 |
| Fonts | Two Fredoka woff2 files in the build, split by `unicodeRange`, loaded with `FontFace` | none shipped and no `FontFace` |
| Art | 41 SVG files through `PIXI.Assets`; none holds `<text>` or `<foreignObject>` | PNG and JPG files through `PIXI.Assets` |
| Runner | `tools/visual-check.mjs`; it vendors the checker as `tests/ongame/visual-quality.mjs` | a phone collector on its card; not pushed |
| Refused regions | `guided/level-1`, `home/shop-tab` (whole `canvas.hud2d`) | `tutorial/board` (phone) |

Also measured: gamelabs.js 4.2.0 and 4.2.2 create no workers, frames, popups, `OffscreenCanvas`
or service workers. Neither game uses Pixi `HTMLText` or `BitmapText`.
magicsort's newest work on its card is not pushed, so its runner and region list come from its
board comments, not from code.

## Measured in a browser (2026-12-04)

`2026-12-03-canvas-visual-adapter-probe.mjs`, beside this file, runs every check below. It uses
real pixi.js 8.19.0 in Chromium through Playwright 1.65.1, on a Linux test host.

| Run | Result |
| --- | --- |
| Honest page | 11 of 11 checks pass |
| Lying page, with the recorder's defences | 17 of 17 checks pass |
| Lying page, without the defences (red control) | 14 of 17: the `valueOf`, inject and CSS attacks succeed |

What the checks show:

1. A script added with `Page.addScriptToEvaluateOnNewDocument` before navigation parses before
   every page script. This holds on a direct first navigation, as game runners navigate.
2. That script replaces `fillText` and `strokeText` on both 2D context prototypes with
   non-writable, non-configurable wrappers. They keep the browser's own methods in their closure.
3. A URL breakpoint on the wrapper's draw line pauses each draw. Its local variables give the
   text and font about to be drawn. Page code cannot reach those locals.
4. During the pause, a probe element in an isolated world gets that font and text.
   `CSS.getPlatformFontsForNode` then names the font Chromium uses. The DOM adapter trusts the
   same call today.
5. Text drawn before its web font loaded names a host fallback font. Text drawn after names the
   web font. A pixel control agrees: only the named family reproduces the full font string's
   pixels. The control redraws on fresh canvases; it does not read Pixi's own texture.
6. Attacks the review named, and their defences:
   - A page that redefines the `font` getter and `Reflect.apply` is ignored.
   - `valueOf` on a coordinate switched the font after a naive record. Fix: turn every argument
     into a plain value first, then read the font, then draw with plain values only.
   - The recorder's URL leaks in error stacks. A page script under that URL planted a forged
     record. Fix: accept only the first script with that URL in each document; a second refuses.
   - Page CSS restyled the probe span. Fix: put the span in a closed shadow root whose host
     resets every property with `!important`, and compare its computed font family.
   - Pixi `HTMLText` draws through an SVG `data:` image. Scanning SVG images for `<text>` or
     `<foreignObject>` caught it.
7. pixi.js 8.19 loads PNG files inside its image workers. The page's own CDP `Network` domain
   misses those loads. Playwright's context network events report them, a 404 included.
8. Each recorded draw paused the page for 10 to 31 ms.

Not measured yet. Implementation must check each before relying on it:

- Real Mixdrop and magicsort builds, and pixi.js 8.22.0.
- Pause cost on real screens. Pixi draws one grapheme per call when `letterSpacing` is not 0.
- A same-origin iframe. An earlier variant did not record a draw made in a new iframe.
- Watching dedicated workers before they run.
- The probe element's language. Font fallback depends on `lang`; the probe must copy the
  canvas's language.
- macOS and Windows hosts.

## Alternatives

Fonts actually used by canvas text:

| Option | Trustworthy? | Cost | Verdict |
| --- | --- | --- | --- |
| A. Draw-time recorder (above) | The browser names the font at the moment of the draw; the measured attacks fail | One pause per draw, 10 to 31 ms | Chosen |
| B. Engine hooks (Pixi and three devtools globals) | No. The page can forge them, and a cached texture can hold an older fallback font | Low | Rejected |
| C. Re-draw expected text and match pixels | Needs text positions from the engine, which are untrusted; strokes, shadows and backgrounds break matching | High | Rejected |
| D. Sandbox fonts (only build fonts on the host) | Shows nothing per text; needs control of the browser host | Medium | Rejected |
| E. A visual model names the font | Ruled out by the board ruling | Low | Rejected |

Art loads:

| Option | Trustworthy? | Verdict |
| --- | --- | --- |
| A. Browser network events for page and workers, each file decoded by the host | Yes; the browser and the host report them | Chosen |
| B. Engine texture lists | No; forgeable, and generated textures and render targets have no file | Rejected |

Judge wiring:

| Option | What it gives | Verdict |
| --- | --- | --- |
| J1. Core `play_gate` collects and judges with its own judge client | The only trusted receipt | Required |
| J2. Core adds a CLI judge command; this module adds `commandJudge` | Game runners get the same judge, marked as a preview | Proposed |
| J3. A judge outside the product | Makers cannot use it; the public module must not depend on it | Rejected |

## Design

### 1. Canvas evidence `chromium-canvas/v1`

**Recorder.** `installCanvasRecorder(page)` must run before the page's first navigation and
before any other init script. It:

- adds the wrapper script under a random source URL and sets the URL breakpoint on its draw line;
- accepts a pause only from the first recorder script of each document;
- disables the browser cache, so every file load is seen;
- refuses a canvas handed to a worker (`transferControlToOffscreen`); see "Implementation note";
- listens to the browser context's network events, for the page and its workers;
- notes where each web font came from (`CSS.fontsUpdated`); see "Implementation note";
- refuses a second main-frame document in one session;
- parses every SVG image, of any URL scheme, with Chromium's XML parser and refuses `<text>` or
  `<foreignObject>`.

Each recorded draw keeps `{text, font, used: [{family, postScriptName}]}`. The recorder resolves
fonts during the pause, as measured above. It stops when the page closes.

**Session.** One navigation of one page is one session. The host runs a fixed navigation script
for each session. The reference and the run must use the same script and visit regions in the
same order. Font and art evidence belongs to the session, not to one region: the recorder cannot
tell which draw is inside a crop without engine data, and engine data is untrusted.

**Collection.** `collectVisualRegion(page, spec, {recorder})` keeps its DOM behaviour. When the
selected element is a canvas or holds a visible canvas, it needs the recorder:

- **Pixels.** Frames are `page.screenshot({clip})` crops, as for DOM. They are what the browser
  composited: WebGL output, stacked canvases and DOM overlays. The palette comes from frame 0.
- **Area.** An optional `spec.area: {x, y, width, height}` in CSS pixels crops one component
  inside the element. It must lie inside the element. DOM regions refuse `area`.
- **DOM over the crop.** Visible DOM elements that overlap the crop are measured as the DOM
  adapter measures them, and their fonts join the region's fonts.
- **Session reference.** The observation names its session id and its place in the session.

At the end of a session, `recorder.sessionEvidence()` returns:

- `fonts`: every family that canvas text used in the session;
- `systemFonts`: those whose file did not come from the build (see below);
- `art`: the set of build file paths that the page or a worker loaded, each with `loaded`.
  `loaded` is true only when the request succeeded and the host decoded the same build file in a
  separate clean page: an image through `createImageBitmap`, a font through `FontFace`.

**Which fonts the build ships.** The host reads the name table of each font file in the build
directory. A used font counts as shipped only when its family and PostScript name match one of
them. A font from a CDN, from `local()` or from the system counts as a system font. A glyph that
the shipped fonts do not cover, such as an emoji or a star, falls back to a system font too.

**Refusals.** These keep the result `unverified`:

| Case | Reason |
| --- | --- |
| No recorder, or it was installed after navigation or after another init script | `canvas needs the canvas recorder` |
| The recorder's script did not parse first in the document | `canvas recorder armed late` |
| A second script used the recorder's URL | `canvas recorder forged` |
| The probe element's computed font did not match what was set | `canvas font probe restyled` |
| A child frame or a new page (popup) attached during the session | `canvas evidence does not cover frames` |
| A shared or service worker started, or a canvas was handed to a worker | `canvas evidence does not cover this worker` |
| An SVG image holding `<text>` or `<foreignObject>` was drawn | `canvas text path not recorded` |
| A build font file was loaded but no recorded text used its family | `canvas text path not recorded` |
| A draw's font could not be resolved | `canvas font unresolved` |
| `2d-rig` mascot | unchanged: `2d rig needs engine adapter` |

The unused-font rule catches engines that draw text from font files without the 2D context, such
as signed-distance-field text. It also refuses a build that loads a font it never uses.

**Not detectable.** Text drawn as vector paths, or baked into image art, leaves no text record.
The font rules cannot see it. Only the judge sees it. See open decision 3.

The recorder adds and removes one probe element per draw, so a page that watches DOM mutations
can see it. Collection runs in its own browser session, apart from frame-timing checks, because
each draw pauses the page.

### 2. Checker changes

- `validateRegion` accepts both adapters. A canvas observation needs its frames, palette,
  `styles: []`, its session id and its place in the session. A canvas reference region needs
  only `tolerance.paletteDistance`; border tolerances stay DOM-only.
- The checker also takes `sessions`, the session evidence. The reference holds the same.
- Per session: the navigation script id and the ordered region list must match the reference;
  otherwise it blocks (setup error). `systemFonts` must be empty: `canvas text used a system font`.
  `fonts` must equal the reference's: `actual font set mismatch`. Every reference art path must be
  present and `loaded`: `missing or failed art: <path>`. Any failed load fails too.
- Per region: `adapter mismatch` fails; a changed `area` blocks; palette and mascot checks run
  for both adapters; border checks run for DOM only; DOM fonts over the crop must equal the
  reference's.
- The DOM adapter's own rules do not change.

### 3. Reference captures and their approval

**Who collects.** Core collects reference captures, with the recorder, on the same host setup as
J1 (`play_gate`). A game's runner never collects a reference: its font and art fields would be
game-run. The same setup also keeps WebGL colour output comparable.

`lockVisualReference({observations, sessions, tolerances})` returns `visual-reference/v1`. It
refuses duplicate region ids, more than one build identity, a region without its own tolerance,
and any session with `systemFonts`. It then validates the result with the checker's own checks.
It cannot know whether a build was approved.

**Approval.** An approver who did not author the change under test compares each capture with the
game's concept art. The approval records the capture hashes and the source commit. Core's
`visual_reference_register` freezes the approved file.

**Proposed captures.** None is approved.

| Game | Region | Proposed source | Note |
| --- | --- | --- | --- |
| Mixdrop | `launch/card` (DOM) | Mixdrop main build | Its text uses `system-ui`, so it is host-dependent like all DOM text today |
| Mixdrop | `home/shop-tab` | Mixdrop main build, save past the guided start | Check that main has the Shop tab first |
| Mixdrop | `guided/level-1` | none yet | The moving hand is new in PR 73. A fixed `area` cannot cut it out. It stays `unverified` until it has its own approved capture |
| magicsort | `tutorial/board` | magicsort main build, after a separate change ships its font | That font change cannot baseline itself; it stays `unverified` |
| magicsort | guidance overlay | none yet | New in its open card; needs its own approved capture |

Tolerances come from the approved build, before any edit: the largest palette distance across
three captures of the same state, plus a margin the approver sets.

### 4. Judge

Measured gap: core PR 1637's judge route needs a maker token and a core build id. Only the CLI's
`play_gate` calls it. No route lets a game's runner call it.

- **J1, the trusted gate.** Core `play_gate` installs the recorder, runs each session, judges with
  its own client and stores the result. Only this result counts at completion and publishing.
- **J2, the runner preview.** Core adds a CLI command that reads `visual-judge-request/v1` on
  stdin and writes `visual-judge-answer/v1`. It reuses PR 1637's judge client, with its own rate
  limit so previews cannot spend J1's (PR 1637 sets `VISUAL_PER_HOUR = 30`). This module adds
  `commandJudge(command, args, {timeoutMs})`. It runs a command the host names, without a shell.
  It accepts only an answer with the same key and one closed choice per question. A non-zero
  exit, a timeout, malformed output or more than 8 MiB of output makes every choice
  `unclassified`. On timeout it kills the whole process group.
- **A preview never reads as a pass.** A report judged through `commandJudge` has status
  `preview-pass` instead of `pass`. `assertVisualReport` refuses it. Failures and `unverified`
  keep their names.

The module still holds no credentials and no word-based judge.

### 5. Changes by repository

| Repository | Change | When |
| --- | --- | --- |
| ongame-cli | Recorder, sessions, `chromium-canvas/v1`, `area`, checker rules, `lockVisualReference`, `commandJudge`, `preview-pass`; update visual-quality.md "Checker contract"; unit and browser tests | After this design is approved |
| core | Bundle the new module; `play_gate` installs the recorder, runs fixed sessions, decodes build files, reads build font names; reference collection and approval record; capture schema for sessions and `area`; J2 command with its own limit | After PR 1637 merges |
| Mixdrop | Re-vendor the checker; install the recorder before `goto` and before its save-seeding init script; fixed sessions; `commandJudge` for previews | A card for Mixdrop's owner, after i_wrhbq17g |
| magicsort | Ship its font as a web font and load it before any text; a runner with the recorder; a board `area`; fixed sessions | A card for magicsort's owner, after i_bmjpy8fc |

### What magicsort needs beyond Mixdrop

1. **A shipped font.** It names Baloo 2 but ships no font file. On the Linux test host, Baloo 2,
   Nunito and Fredoka are not installed, and `system-ui` maps to a CJK font, WenQuanYi Zen Hei.
   The probe's text in that case used WenQuanYi Zen Hei. So magicsort's text most likely does
   too; this is inferred, not measured on its build. Either way, its sessions fail with
   `canvas text used a system font` until it ships and loads its font.
2. **Worker texture loads.** Its PNG and JPG art loads in Pixi's image workers. Its art evidence
   must come from the context's network events, which include workers (measured).
3. **A board crop.** `tutorial/board` needs `area` inside `canvas.hud2d`.
4. **A pushed runner and region list.** Its collector is on its card, not in its repository.
5. **References after the font fix.** See the table in section 3.

Mixdrop also needs a glyph check: its Fredoka files cover Latin ranges and general punctuation
only. Any arrow, star or emoji it draws falls back to a system font and fails. Implementation scans both games' strings
for such glyphs before the first run.

## Implementation note (2026-12-04)

Watching dedicated workers before they run is not reliable through Playwright. Measured on Linux
(Playwright 1.65.1): a worker does not wait for the recorder's resume. A worker started at page
load ran the recorder first; a worker started 500 ms later ran its own script first in 4 of 4
runs. The cause is a guess, not measured: Playwright's own session may resume the worker first.
A race cannot give a stable verdict, so the module does not arm workers. Instead:

- File loads by dedicated and nested workers stay in the session art (measured, nested included).
- A canvas handed to a worker through `transferControlToOffscreen` is refused.
- Any other text a dedicated worker draws reaches the page only as an image: an `ImageBitmap`,
  `ImageData` or `Blob` that page code draws. That is the accepted baked-image limit: the font
  rules cannot see it, and only the judge does.

Review round, same day. An independent review and a Codex review found seven attacks. Each one is
now a test in `test/visual-quality-canvas-browser.mjs` or `test/visual-quality-canvas.test.mjs`.

- A font made from script bytes, with FreeSerif glyphs under FreeSans names, counted as shipped
  FreeSans. Measured: `CSS.fontsUpdated` reports each web font's source, and `''` for script
  bytes. A web font counts as shipped only when its source is a font file in the build. Any other
  source makes its whole family a system font. Mixdrop and Pixi load fonts by URL, so this holds.
- A regex missed SVG text under a non-ASCII namespace prefix, in UTF-16, or in a nested image
  behind a character reference. Chromium's own XML parser now reads each SVG image.
- Page text in shadow roots, under `display: contents` or from CSS `content` was missed over a
  crop. A CDP walk with `pierce: true` now reads each text node's own fonts and boxes.
- A reload inside a session merged two documents' evidence. A second main-frame document is
  refused.
- U+1680 counted as whitespace and left no record. Only ASCII whitespace is skipped now.
- The judge command could hold the host open through a helper, and a wrapping function turned
  `preview-pass` into `pass`. Both are fixed. A crafted font name table could exhaust memory;
  name records are now capped.
- A second Codex review: art was known only by file extension, so an extensionless texture escaped
  the art checks; the request and response types now count too. The probe ignored a `lang` on the
  canvas; it now uses the canvas's language. On this Linux host the fallback for 星 is the same
  font under en, ja, zh and ko, so that change is not measured here.
- Two more Codex reviews: text inside a container with `opacity: 0` counted toward the overlay
  fonts (a false fail), and text drawn while the page had `display: none` gave the probe no font,
  so the draw was dropped (a bypass). Ancestor opacity is checked now, and a probe with no font is
  refused.

## Data flow

    installCanvasRecorder(page) -> page.goto(build) -> wrapper parses first -> game draws
        each text draw: plain-value arguments -> font read -> pause -> locals {text, font}
            -> shadow-root probe in an isolated world -> platform fonts
        each request (page and workers) -> {path, status}; SVG images scanned for text
    collectVisualRegion(page, spec, {recorder}) -> compositor crops (+ area) -> palette, DOM fonts
    recorder.sessionEvidence() -> fonts, systemFonts (build font names), art (host-decoded)
    lockVisualReference(core-collected, approved captures) -> visual-reference/v1
    checkVisualQuality(reference, observations, sessions, judge) -> pass / fail / unverified
        judge: J1 in play_gate (receipt) or commandJudge -> J2 (preview-pass at best)

## Failure paths

| Case | Result |
| --- | --- |
| Any refusal in section 1 | Collection refuses; `unverified` |
| Text drawn before its web font loaded, or a web font failed | `canvas text used a system font`, `fail` |
| A glyph outside the shipped fonts | `canvas text used a system font`, `fail` |
| Page forges the font getter, `valueOf`, a recorder script or probe CSS | Measured: ignored or refused |
| Texture 404, failed request or undecodable file, page or worker | `missing or failed art`, `fail` |
| Palette drift in the crop | `palette distance`, `fail` |
| Region moved from DOM to canvas | `adapter mismatch`, `fail` |
| Area, navigation script or region order changed | blocks, `unverified` |
| Judge command missing, slow, malformed or wrong key | all `unclassified`, `unverified` |
| Lock with mixed builds, duplicate ids, no tolerance or system fonts | `lockVisualReference` throws |

## Verification

Red first, on a Linux host, never on GitHub. A known-good control runs before each failure case.

- Unit tests (CI on Linux, macOS and Windows): canvas observation and session validation and
  each failure above; `lockVisualReference` refusals; `commandJudge` with a fixture command for an
  answer, a wrong key, malformed output, a non-zero exit and a timeout; `preview-pass` refused by
  `assertVisualReport`.
- Browser test (explicit lane, like `test/visual-quality-browser.mjs`): the probe's honest, lying
  and red-control runs, with pixi.js 8.19.0 and 8.22.0. Add: late recorder, child frame, popup,
  canvas handed to a worker, undecodable image, unused build font, a glyph outside the font, and a
  `lang` case. Restoring the control passes again.
- Mixdrop and magicsort: each runner, on a scratch clone, collects its canvas sessions. With an
  approved reference and J2 under a maker session, each returns `preview-pass` or a named `fail`.
  The trusted `pass` comes only from J1 in core.
- A fixture judge that returns `match` proves numeric behaviour only, never visual quality.

## How this revision answers the reviews

2026-12-03 review:

1. **Judge and runner outside the boundary.** Each change has a named repository and owner
   (section 5). This card alone cannot meet its done line; see open decision 6.
2. **PR 73 cannot approve itself.** Proposed captures come from main where the state exists, and
   core collects them. New states stay `unverified` until separately approved.
3. **Font availability is not the font used.** The recorder measures at draw time (measured).
4. **Game hooks can forge metadata.** No engine metadata is used. Five page attacks were measured.
5. **Inactive three.js scenes.** No scene data is used; art evidence comes from the network.
6. **Generated textures and render targets.** Only fetched build files count as art loads. A
   generated texture is never "missing art". Its look is the judge's question.

2026-12-04 review, blockers: the `valueOf` switch, forged recorder scripts and probe CSS are fixed
and measured (red without the fixes, green with them). Text outside the 2D context is refused
where it is detectable (SVG text, unused build fonts, workers, frames, popups); paths and baked
text remain a stated limit. Major findings: evidence is per session with a fixed script; art must
decode; shipped fonts are matched by name to build files; core collects references; previews
cannot read as a pass. Minor findings are in "Not measured yet" and in Verification.

## Open decisions

1. Approve the draw-time recorder, session evidence and host-decoded art as the canvas contract.
2. Canvas text must use fonts the build ships. This fails magicsort until it ships its font, and
   fails any game that draws an emoji or symbol outside its fonts.
3. Text drawn as vector paths or baked into image art is not detectable. Accept the judge as its
   only check, or rule that canvas results can never `pass`.
4. Font and art evidence is per session, not per region. Accept this, or name another trusted
   source for per-region attribution.
5. Who approves reference captures, and how the tolerance margin is set.
6. The card's done line says the Mixdrop runner returns `pass` or `fail`. A runner can only reach
   `preview-pass` through J2; a trusted `pass` comes only from core J1. Proposed: this card
   delivers the ongame-cli module and its tests; the Mixdrop card owns the runner's preview; core
   owns J1 and J2.

## NOT in scope

- Pixi 7, Unity, Phaser and engines that draw text without the 2D context: they refuse where
  detectable, as above.
- A visual model verdict on fonts.
- Any change to the DOM adapter's rules.
