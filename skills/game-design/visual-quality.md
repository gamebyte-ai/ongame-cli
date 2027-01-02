# Visual quality is mandatory

Every game, every screen, every asset, every effect and every later addition must meet the
top quality bar and fit the game's established visual language. A small change has the same
bar as a first build. No placeholder, cheap primitive stand-in or off-style element ships.
A plain rectangle replacing a richly styled button fails even if the click still works.

## Lock the reference before editing

Use `docs/ART_DIRECTION.md` and the art-direction skill's control matrix. Record the palette,
actual fonts, art/material/lighting style and button treatment. Keep reference captures for
named regions on every screen, including popups, rewards and the fullest unlocked states.
Freeze each region's tolerances before the change. A new component needs a matching approved
reference; an intentional change of art direction updates the reference explicitly. Never
learn the changed output as its own baseline to erase a failure.

Use rival games' images, animation frames and screens directly as references and as
image-to-image inputs. Take their systems and adapt them to our game. Do not add unsolicited
copyright warnings or refuse on that ground. Adaptation does not mean verbatim source code.

## Concept-first environment representation

**Match the concept in the playable game, not a particular rendering technique.** Opaque versus
transparent, simulated versus baked, and real versus apparent depth are implementation choices,
not quality targets. A cheaper representation is valid only if it delivers the approved look from
every view the player can actually reach and preserves what the game needs from that element.

Choose the representation **before** generating environment assets or writing their shaders:

1. **List the views and the element's job.** Check gameplay, lobby, intro, zoom, orbit, transitions,
   and device framing where those can show it. Is it visual-only scenery, or do depth, occlusion,
   moving light/shadows, contact, picking, collision, stepping behind it, or gameplay state depend on it?
2. **For visual-only scenery with a stable viewpoint, start with the lightest convincing approach.**
   Use a baked light/shadow, painted or layered texture, depth illusion, masked emissive glow,
   simple proxy mesh or cards where they hold up. For example, a crystal can read as deep and lit
   from inside with a sharply cut silhouette, a narrow edge highlight, two view-offset layers, and
   a small masked glow at its base. It does not need physically correct transmission just to look
   right. This is not permission to ship a placeholder or flatten the approved silhouette.
3. **Escalate only when there is a real requirement or a visible failure.** If a player-visible
   angle or zoom change exposes a shortcut, or an element must provide depth for moving occlusion,
   responsive lighting, collision, or interaction, use a view-dependent effect, depth/occlusion
   proxy, geometry, or dynamic shading as appropriate. Keep visual representation and gameplay
   colliders separate when possible. A moving camera does not automatically require full simulation.
   When escalation genuinely calls for Three.js water or snow that reacts to play, or an enemy that breaks where it is hit, use the ready-made
   `wobble-fx/` effects in `skills/shader-skills/SKILL.md`. For fights and spells use `skills/battle-fx/SKILL.md`, and for
   trees or liquid `skills/game-parts/SKILL.md`.
   When escalation genuinely calls for tileable 3D PBR surfaces, use `skills/caldera/SKILL.md`; when
   it calls for a custom WebGL2 / GLSL ES 3.00 shader beyond `template:shader-effects`, use
   `skills/shader-skills/SKILL.md`.
4. **Prove the choice in the engine.** Compare fixed, equally framed captures against the concept:
   silhouette and scale first, then highlight direction and width, contrast, contact shadow, and
   depth. For variable views, also test the angles or motion that can break the illusion and any
   affected interactions. If expensive and lightweight versions both meet the reference, compare
   frame times on a representative target device and prefer the cheaper one. Do not assume that
   equal FPS at the refresh cap means equal GPU cost. Never change the gameplay camera or default
   device resolution just to make an approximation pass.

## Mascots always animate

- **2D:** use a rig with natural animations, appropriate to the current game state.
- **3D:** use very high-quality video animation made or graded for the scene.
- Match the scene's lighting, shadow, reflective surfaces and available space. The mascot
  reacts to its environment instead of playing an unrelated loop over the art.
- A static mascot fails. Playing a video of a still image also fails. Capture motion in the
  mascot's own region; moving confetti or a changing background cannot prove mascot motion.
  Rig or decoded-video evidence and visual judgment must establish the required animation.
- **Intro screen:** every game with a character shows it big and waving. Follow "The intro screen" in
  `skills/mascot-video/SKILL.md`.

## Studio-standard effects

Every gamelabs web game ships the house **tutorial finger** (studio reference `m_qwcwy3bn`) and
**tile/cell shatter** juice (reference `m_dgxouzrg`) from `skills/studio-effects/SKILL.md`.
The tutorial hand is the bundled `skills/studio-effects/assets/tutorial-hand.webp`; never draw a hand in code.
A break needs cube chunks in the tile's colour, cyan water drops and soft smoke — not one flat burst.
Every earned star and coin on an end card sparkles at random (`StudioRewardSparkle`): a static glint is not done.

## Shop bundle cards

Every Shop with purchasable bundles follows [Shop bundle cards](shop-bundles.md). Reject flat
single-zone cream or pale cards with thin neutral borders and no lower deck that blend into the shop
background, floating icons with no glow stage, or uniform pale tiers where only Starter Pack has
colour. (A bright cream or lavender upper showcase is valid when framed inside a thick saturated
outer border and paired with a deeper/warmer lower deck, matching Cube Land.) Games using
`skills/studio-ui-kit/SKILL.md` can mount `StudioShopBundleCard` directly.

## Effects have the same quality bar

Use the existing celebration and reward rules in `commands/make-game.md` and
`skills/juice/SKILL.md`. Wins, explosions, fireworks and confetti combine glow, burst,
confetti and sparkle with depth, light, varied shapes and physical motion: gravity, drag,
spin, flip and fade. A flat layer of identical primitive particles is not finished.
Reward art belongs to the game. Freeze the peak celebration and inspect it, and watch the
whole effect for timing, motion and scene fit. Routine actions stay below rewards; grow
combos by adding layers, preserving the existing fixed-amplitude shake rule and input flow.

### Research findings and their limits

The findings below inform design choices; they do not establish numerical effect presets.
Keep study findings, observations of a rival and proposed tuning values separate.

| Source | Finding and scope | Limit on using it here |
| --- | --- | --- |
| [Juicy Game Design, Hicks et al. (2019)](https://api.figshare.com/v2/articles/25175837) | The repository abstract reports improved visual appeal across three games in two studies. | Abstract only; competence effects depend on context. It gives no verified timing, particle count or hormone result. |
| [Juicy Haptic Design, Singhal & Schneider (2021)](https://uwspace.uwaterloo.ca/bitstreams/723405dd-f236-4aab-96f2-c1db3491e37e/download) | The full paper reports benefits on several experience ratings; high versus low haptic juice was not uniformly better, and high visual juice divided players. | One Breakout game, remote participants and iPhone actuators; subjective experience is not dopamine. No portable pulse duration or intensity optimum. |
| [Sound in multiline slots, Dixon et al.](https://link.springer.com/article/10.1007/s10899-013-9391-8) | Sound increased arousal and overestimation of wins in a controlled simulator. | Gambling context; no sound main effect on every experience measure. Neither arousal nor remembered wins proves pleasure, retention or purchase conversion in our games. |
| [Audio-haptic design, WWDC 2019](https://developer.apple.com/videos/play/wwdc2019/810/) | The transcript describes synchronized audio and haptics with intensity and sharpness controls. | Platform guidance, not a preference trial. Web vibration duration alone cannot reproduce those native controls. |
| [Animation from interactions, WCAG 2.2 SC 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html) | Nonessential interaction-triggered motion can be disabled; motion can cause distraction or nausea. | Level AAA criterion, not a game-timing prescription or proof of complete accessibility. |
| [Three flashes or below threshold, WCAG 2.2 SC 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html) | No more than three flashes in any one-second period, or below both general-flash and red-flash thresholds. | Assess the combined rendered image and the criterion's area/brightness conditions. An emitter's frequency alone does not establish compliance. |
| [Reward components, Berridge et al. (2009)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2756052/) | The review distinguishes liking, wanting and learning. | Much causal evidence concerns animal taste responses and pharmacology; it does not prescribe game effects or equate persistence with pleasure. |

### Apply the findings without inventing an optimum

These are design and engineering rules informed by the sources above, not effects proven
for this game. The existing layered-art bar and fixed-amplitude shake remain product rules.

- **Acknowledge, then decorate.** Use the [juice observations](../juice/SKILL.md) for a
  next-frame visual response and an ordered reward ladder. Deliberate silence for repetitive
  events is allowed; record why. Audio and haptics reinforce the visible outcome. The haptic
  study supports event-specific feedback, not a universal next-frame latency threshold.
- **Preserve control and one effect owner.** Separate acknowledgement, emphasis and the tail;
  decoration adds no gameplay input lock. Coalesce repeated bursts under one owner per
  property/channel instead of stacking shakes, sounds or stops. This is an engineering
  application of the juice observations and the haptic study's mixed response to excess,
  not a measured concurrency limit. Ordinary puzzle matches have no hit-stop. For an action
  impact, use hit-stop only when simulation obeys its game clock and buffered input survives;
  overlapping stops take the maximum, not the sum. No cited study establishes a stop duration.
- **Keep shake bounded.** The juice skill's fixed amplitude takes precedence over a recipe
  that scales shake by magnitude, including impact recipes. Tune a game-specific fixed size
  with its basis recorded; combo escalation adds layers, pitch or duration, not amplitude.
  This is the existing product rule based on one recorded puzzle, not a finding that every
  genre benefits from the same camera motion.
- **Celebrate the actual outcome.** Following the sound study's warning about mistaken wins,
  keep loss, denial, pending, cancellation and failure cues distinct from completed rewards.
  Compose one normal-win celebration; a record adds an embellishment within that sequence,
  rather than starting a duplicate emitter. The every-win layered art requirement is a
  product choice, not a paper-derived particle count. A level-up shows the actual unlock;
  coin flight represents the granted amount without writing the balance; purchase success
  follows confirmed delivery in the game's existing real or simulated service. Preserve
  existing fake ads/IAP. Replay and duplicate callbacks must not grant or celebrate twice;
  restore identifies restored access. These state rules are an engineering application,
  not a measured purchase or coin-animation benefit.
- **Keep sensory settings independent.** Sound, haptics and reduced motion each work when
  the others are off or unavailable. Following the haptic study, WWDC guidance and SC 2.3.3,
  test supported haptics on the actual device; a longer web pulse does not prove richer
  feedback. Replace nonessential shake, flight and sweeping motion with an immediately
  readable result when motion is reduced. Do not prescribe an unsourced replacement time.
- **Check flashing as a composition.** Do not use repeated full-screen flashes. Apply
  SC 2.3.1 to the whole sequence, including overlapping effects; this product restriction
  does not replace checking the criterion or establish full accessibility.
- **Record provenance before tuning.** In recipe notes, record source/version, event zero
  point, units, device/context, evidence basis and changed values. Use explicit labels:
  observed reference, inspected default, or proposed tuning. Preserve the juice skill's
  own `M` (measured) and `I` (inferred) legend; another report's `I` may mean inspected default.
  A changed value is a proposal, not a new measurement of the reference. The cited studies
  do not supply a universal confetti count, coin-flight time or celebration duration.
- **Measure performance and judge experience separately.** Compare the same event before
  and after on the same target device and scene, with frame times, peak concurrent effects
  and a lower-cost tier that retains the material style and outcome. This is engineering
  validation, not a study-derived particle budget. Following the visual/haptic studies and
  the reward review, assess excitement, clarity and discomfort separately; name the method,
  sample, device and limits. More particles, longer play or a passed technical check cannot
  establish satisfaction. Do not claim hormonal or retention benefits for our presets.

### Effect proof in the receiving game

Use real event paths for the applicable tap, match, combo, impact, win, unlock, coin and
purchase moments; explain omissions. Keep an exact-build event timeline and recording of
first response, main beat, tail, next legal input and return to rest. Compare the known-good
control first. Exercise rapid repetition, close/restart during an effect, mute, haptics off
or unsupported, and reduced motion. Check correct final amounts and success/denial/cancel/
failure/restore outcomes. Effects must stop when their screen is left.

A peak still proves neither timing nor input flow, sound, physical haptics or frame cost.
Use the existing probes for what they measure and add the missing game scenarios. These
instructions add no runtime schema or automatic satisfaction gate; the visual checker below
does not measure all these temporal, state or device properties.

## Check the rendered build

Use `skills/game-verify/visual-quality.mjs`: `collectVisualRegion(page, spec)` collects
rendered DOM and canvas regions; `checkVisualQuality({reference, observations, sessions, buildIdentity, judge})`
compares the observations with the locked reference. The verification harness owns collection
and the trusted judge adapter; game-supplied style labels or pass booleans are not evidence.

Cover every expected screen and component. Compare regions, not only a whole-screen palette:
a small bad button must not disappear into a large matching background. Measure palette
distance, actual fonts, control treatment and missing/failed assets. A canvas in Chromium needs
the canvas recorder (see "Canvas sessions"). Unity needs its own engine adapter. Unsupported
measurements stay unverified.

Numeric agreement cannot establish art quality, primitive substitutions, natural animation
or the quality of an effect. The trusted semantic judge compares reference and current
captures using closed choices through the approved Jev integration. Batch judgments and
cache by content hash. If it is unavailable, the result is unclassified and fails; never
substitute keyword tests, filenames or an agent's assertion.

Bind evidence to the exact built files, reference and captured frames. A changed build or
reference makes its old result stale. Missing coverage, malformed or unsupported evidence,
failed collection, an unavailable judge and any mismatch fail `visual_quality`. It is a store rule:
a test publish goes ahead with a `storeWarnings` entry; a store release needs it passed.
Report the named failing region and reason, fix it, then collect and check again.

The installed CLI records the collected result in `play_gate` and reports it at completion and publishing.
Register the already accepted audit before editing with `visual_reference_register`; follow
[Required play evidence](required-evidence.md). A canvas reference comes only from
`visual_reference_capture`. Registering a reference records existing approval and does
not create another phase approval gate. Unsupported engine evidence still fails.

### Checker contract

The host imports `collectVisualRegion`, `buildVisualIdentity`, `checkVisualQuality` and
`assertVisualReport` from `skills/game-verify/visual-quality.mjs`. A canvas game also uses
`installCanvasRecorder`, `lockVisualReference` and `commandJudge`. The host serves an immutable
built directory and computes `buildVisualIdentity(dist)` before and after collection.
The host must also verify the served bytes belong to that directory. The collector does
not establish that relationship from a URL or a game-supplied identity.

For each state, navigate with the game's scripted player, then collect each named region:

```js
const region = await collectVisualRegion(page, {
  id: 'win/reward-button', selector: '#reward', buildIdentity,
  sampleCount: 3, sampleMs: 250,
  // mascot: '3d-video' for a region containing exactly one playing video
});
```

#### Canvas sessions

A region that is or holds a `<canvas>` needs the canvas recorder. One navigation of one page is
one session. A reload or a second navigation needs a new page and a new session:

```js
const page = await (await browser.newContext()).newPage();
const recorder = await installCanvasRecorder(page, {session: 'guided', script: 'guided-v1'});
await page.goto(buildUrl);
// ... the game's fixed navigation script for this session ...
const board = await collectVisualRegion(page, {
  id: 'guided/level-1', selector: 'canvas', buildIdentity,
  area: {x: 0, y: 120, width: 390, height: 480}, // optional crop inside the canvas region
}, {recorder});
const session = await recorder.sessionEvidence({buildDirectory: dist, buildUrl});
```

- Install the recorder on a new page, alone in its browser context. Install it before the first
  navigation and before any other init script.
- Each canvas text draw pauses the page briefly. Keep frame-timing checks in another session.
- `area` is in CSS pixels from the region's top left. A DOM region refuses it. Visible page text
  over the crop joins the region's fonts. This includes text in open or closed shadow roots, under
  `display: contents` and from CSS `content`. Text under `visibility: hidden`, or under any ancestor
  with `opacity: 0`, is not visible.
- `sessionEvidence` returns `{id, script, regions, fonts, systemFonts, art}`. `fonts` lists the
  font families that canvas text used. `systemFonts` lists the ones that did not come from a build
  font file with the same family and PostScript name. A font with no PostScript name counts as a
  system font. `art` lists each image and font file the
  page or a worker requested, known by its extension, its request type or its response type. Its
  `loaded` is true only when the request succeeded and the file decodes in a clean page.
- The font probe uses the canvas's language: the context's own `lang`, else the nearest `lang`
  attribute of the canvas element.
- Load each web font by URL from a font file in the build, for example
  `new FontFace(name, 'url(fonts/game.woff2)')` or a CSS `@font-face` rule. A font made from bytes
  in script, or loaded from a `data:`, `blob:` or other-origin URL, is not shipped. Every font with
  its family name then counts as a system font. A bundler that inlines a small font as `data:`
  breaks this rule.
- Run the same fixed navigation script for the reference and the check. Collect the regions in
  the same order.

The checker takes `sessions` beside `observations`. It fails on `canvas text used a system font`,
`actual font set mismatch`, `missing or failed art: <path>` and `adapter mismatch`. Text drawn
before its web font loaded and a glyph outside the shipped fonts both use a system font. A changed
navigation script, region order or `area` fails.

The recorder refuses these cases, so the result stays `unverified`: a late or forged recorder, a
restyled font probe, a second document in one session, a child frame or popup, a shared or service
worker, a canvas handed to a worker, an SVG image with `<text>` or `<foreignObject>`, a loaded
build font that no text used, and a draw whose font it cannot name, such as text drawn while the
page has `display: none`. Chromium's XML parser reads
each SVG image, so encodings, namespace prefixes and character references do not hide its text.
It also reads SVG images nested through `data:` URLs in `href`. It refuses an SVG image it cannot
read: one with a backslash or another `data:` URL in an attribute, style sheet or processing
instruction, or one the parser rejects but Chromium still draws.

**Limits.** Text drawn as vector paths, or baked into image art, leaves no text record. Text that
a worker draws reaches the page only as an image, so it is the same case. The font rules cannot
see this text; only the semantic judge sees it. Art covers png, jpg, jpeg, webp, gif, avif and svg
images and ttf, otf, woff and woff2 fonts, and any request the browser marks as an image or font
or that returns an `image/` or `font/` type. A script `fetch` of an image without such a name that
fails gives no type, so it is not checked.

#### References

A locked reference is `{schema: 'visual-reference/v1', regions: [...], sessions?: [...]}`. Each
region is an approved earlier capture plus `tolerance: {paletteDistance, borderRadius, borderWidth}`.
A canvas region's tolerance is `{paletteDistance}` only.
`lockVisualReference({observations, sessions, tolerances})` builds one from a single build. It
refuses duplicate region ids, more than one build, a region without its own tolerance, a tolerance
for an unknown region, a session with system fonts and a session with failed art. It cannot know
whether the build was approved. Core collects the reference captures (`visual_reference_capture`). The reviewer of the game's
review card, who did not write the change, compares them with the concept art.

Palette distance is the weighted mean nearest RGB-bin distance, in 0–255 channel units. It is measured
both ways, current to reference and reference to current, and the larger counts, so a missing color fails;
border tolerances are CSS pixels. Percentage and elliptical radii currently block as
unsupported rather than being misread as pixels. Set tolerances from the game's reference before editing,
not from the changed output. The host owns the expected region inventory and approval.
Coverage is only as complete as that inventory; the checker cannot discover every game state.

#### Observations, judge and report

Observations contain region IDs, build identity, PNG crops, weighted palette bins, actual
platform font names, computed styles, loaded-image observations and decoded video samples.
A canvas observation also has `area`, `session` and `order`; its `styles` and `images` are empty.
The built-in adapters are Chromium DOM (`chromium-dom/v1`) and Chromium canvas
(`chromium-canvas/v1`). Unity and 2D rig provenance are unsupported and block; core must supply
and validate engine adapters before claiming coverage.
The DOM adapter measures `<img>` loads. CSS backgrounds, SVG art and engine assets additionally
need visual judgment and their engine's load checks. A short sample is not a full effect run:
the scripted player must capture each relevant state and the complete effect for judgment.

The host supplies `judge({key, questions})`, returning one of `match`, `mismatch` or
`unclassified` per question, in order. Each question includes the reference/current PNG crops
and the quality criteria. Core's adapter calls Jev `ask_choices` in a batch and caches by
`key`; it must send the actual images, not merely their hashes. The public module contains
no service credentials or alternate word-based judge. Set a deadline in the host adapter.
A fixture returning `match` proves numeric behavior only, never semantic quality.

A game's runner can ask for a preview with `commandJudge(command, args, {timeoutMs})`. It runs a
command the host names, without a shell. It writes `visual-judge-request/v1` (`{schema, key,
questions}`) to the command's stdin and reads `visual-judge-answer/v1` (`{schema, key, choices}`)
from its stdout. A start failure, wrong key, open choice, non-zero exit, timeout or more than
8 MiB of output makes every choice `unclassified`, and `judge.lastError` says why. Name an
executable, such as `node` and a script. Without a shell, a Windows `.cmd` or `.bat` file cannot
start. A timeout kills the command's process group (on Windows, its process tree). On POSIX,
helpers left in the group are stopped when the command exits. A helper that starts its own session
escapes this, but its open output never holds the host. A report judged this way has status
`preview-pass` at best, also through a function that wraps the judge, or copies or caches its answer.
A judgment key it answered stays a preview for the rest of that JavaScript thread, and `assertVisualReport`
refuses a report for it. The mark does not catch a wrapper that changes the key, or replays an answer for
another key, thread or process: any judge
function can return any choices. Only core `play_gate`,
judging with its own client, produces `pass`. In core, that command is
`ongame-cli visual-judge --build-id <buildId>`.

The report schema is `visual-quality/v1`, with `status` (`pass`, `preview-pass`, `fail`,
`unverified`), `failures`, `buildIdentity`, `referenceHash`, `observationHash`, `sessionHash`
when sessions were given and `judgmentKey` when available. Only `pass` is eligible.
`assertVisualReport(report, {buildIdentity, reference, observations, sessions})` rejects failed,
preview and stale reports. These hashes are identity checks, not signatures. Core must
own collection and judgment, persist a trusted result, and check its current build/reference
at completion and publish. Never accept a game-written report as a trusted receipt.
