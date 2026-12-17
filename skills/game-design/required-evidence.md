# Prepare the required play evidence

Apply [the common game rules](game-rules.md) to new games and later changes. The CLI's play gate collects
its own evidence from the final built files. Do not write a passing report or change a reference to make
an unwanted result disappear. These checks do not add automatic workflow or phase approval gates.

**Store builds only for onboarding and visual-reference suites.** Skip `onboarding.model.json` /
`playOnboarding` runs and `visual_reference_capture` / `visual_reference_register` during normal web builds,
prototypes, and test publishes — they are store-release checks (`store-build` / `store-submit`) or run when
explicitly requested. Normal web builds only need the single `play_gate` + `play_review` pass below.

## Guided play and measured unlocks

Save `onboarding.model.json` at the game root using the schema in [onboarding.md](onboarding.md).
Measure actual seconds with the named keyboard/touch player, then compute feature milestones from cumulative
level times. Record scripted measurements as scripted, not human play-time or retention predictions.

Emit `ongame:onboarding` events at the real state and overlay transition boundaries, before rendering.
The event types are `screen`, `inventory`, `start`, `guidance`, `complete` and `unlock`; the full fields
are in onboarding.md. Set `window.__game.onboardingReady = true` only after initial screen, inventory,
level start and guidance events. Record every transition, including a briefly shown menu or offer.
Never set tutorial completion because a hint was drawn: persist completed tutorial levels and resume an
unfinished guided sequence. Optional features remain locked until their measured milestones.

Write `desktop` and `phone` scripts with the existing play-gate inputs: `key`, `tap`, `tapAt`, `drag`,
`dragAt`, and optional `frames`. The real-clock onboarding pass starts from empty storage, checks the
first game screen before input, then plays through the last required unlock. It does not import a test
module from the game. A separate diagnostic play may seed a save; required evidence may not.

## Freeze the accepted visual audit before edits

Use the already accepted art audit as the reference. Keep its full expected screen/component inventory,
reference crops, actual font/style/asset measurements, and fixed per-region tolerances. Read the capture
and reference format in [visual-quality.md](visual-quality.md). The public helper,
`skills/game-verify/visual-quality.mjs`, exports `collectVisualRegion` for collecting an approved DOM reference. The helper
alone does not approve the reference or pass the play gate.

Save a game-relative JSON file outside `.ongame`, for example `docs/visual-baseline.json`, with this shape:

```js
{
  schema: 'visual-baseline-source/v1',
  reference: {
    schema: 'visual-reference/v1',
    regions: [/* actual approved captures, each with fixed tolerance */]
  },
  captures: [{
    id: 'win/reward-button',
    selector: '#reward',
    steps: [/* real phone inputs from a fresh start to this state */],
    sampleCount: 3,
    sampleMs: 250
  }]
}
```

This is a shape illustration, not valid evidence: replace comments with the measured captures and the
actual input script. Each capture ID must match exactly one reference region. Capture plans use the same
input steps as `play_gate`. Each region starts in its own fresh phone context at 360×640; its script must
reach that state without seeded saves. `sampleCount` is 2–12 and `sampleMs` is 16–2000 milliseconds.
A video mascot uses `mascot: '3d-video'`. Unity and 2D rig evidence need an engine adapter; unsupported
measurements block. DOM fixture evidence does not establish support for those engines.

**A game drawn on a canvas** (Pixi, three.js, a 2D context) needs canvas sessions:

- Give each canvas capture a `session` name. Captures with the same session share one fresh page and one
  navigation, in their listed order. Each capture's `steps` continue from the previous capture's state.
- Crop one component inside the canvas with `area: {x, y, width, height}` in CSS pixels from the region's top left.
- Load every font by URL from a font file in the build, for example `new FontFace(name, 'url(fonts/game.woff2)')`.
  A font from script bytes, a `data:` URL or another site counts as a system font and fails.
- A glyph the shipped font does not cover, such as an emoji or a star, falls back to a system font and fails.
- Do not write a canvas reference yourself. Call `visual_reference_capture({gameDir, outPath, captures,
  tolerances})` on the approved build. It writes the source to `outPath` and one PNG per region beside it.
- The reviewer of the game's review card, who did not write the change, compares those PNGs with the concept
  art. Their approval names the returned `captureHash`.

A canvas session fails on `canvas text used a system font`, `actual font set mismatch`, `missing or failed
art: <path>` and a palette distance over its tolerance. A changed capture plan or region order blocks.

Register the accepted audit:

```js
visual_reference_register({
  gameDir,
  sourcePath: 'docs/visual-baseline.json',
  approvalReference: '<reference to the already accepted art audit>',
  revision: 1
})
```

A canvas reference also passes `captureHash: '<the captureHash the approver compared>'`; registration refuses a
canvas source that `visual_reference_capture` did not write, or that changed since.

Use a real acceptance reference, never an invented ID or `approved: true`. Registration freezes the source,
inventory and tolerances and returns `contentHash`. Keep the source file unchanged. An intentional reference
change needs an explicitly accepted revision: call the same tool with the next `revision` and
`replaces: '<current contentHash>'`. Old results become stale. Registration records existing approval;
it is not another request for permission or an automatic phase gate.

## Run and review this exact build

Build into `dist/`, then call `play_gate({gameDir, buildId, desktop, phone})` with the current `state_init`
build ID. The gate checks fresh onboarding and rendered visual evidence, along with its existing play,
console and layout checks. Required evidence uses only the served build's resources; bundle its runtime
assets instead of relying on unbound remote bytes.

Onboarding (`guided_onboarding`) and visual evidence (`visual_quality`) are store rules. They cannot be
waived. Their failure only returns `storeWarnings`: a test publish goes ahead, and a store release must
clear them first. Tell the user which store rules are not met. A blocked result names the play checks that
must be fixed. A successful collection returns `awaiting_review`: open both footage sheets and use `play_review` to record what they show. The separate
optional likeness comparison remains advisory and cannot replace required visual evidence.

A game's own visual runner may ask for a preview judgment with `ongame-cli visual-judge --build-id <buildId>`.
Use the public checker's `commandJudge` with it. Its best result is `preview-pass`, which completion and
publishing refuse. Only `play_gate` produces `pass`.

Rebuild or change the model/reference after collection and the old evidence is stale. A stale store rule is
a warning; a rebuilt `dist/` needs a new run and review. The CLI refuses `build.done`, `profile_record_build`
and publishing until this exact game build passes its play checks and review.
Only a project with no built `dist/` can record a no-web skip; a skip cannot authorize uploading a game.
These are the installed CLI's checks, not a claim that direct remote calls or edited local files are trusted.
