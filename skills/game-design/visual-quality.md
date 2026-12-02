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

## Mascots always animate

- **2D:** use a rig with natural animations, appropriate to the current game state.
- **3D:** use very high-quality video animation made or graded for the scene.
- Match the scene's lighting, shadow, reflective surfaces and available space. The mascot
  reacts to its environment instead of playing an unrelated loop over the art.
- A static mascot fails. Playing a video of a still image also fails. Capture motion in the
  mascot's own region; moving confetti or a changing background cannot prove mascot motion.
  Rig or decoded-video evidence and visual judgment must establish the required animation.

## Effects have the same quality bar

Use the existing celebration and reward rules in `commands/make-game.md` and
`skills/juice/SKILL.md`. Wins, explosions, fireworks and confetti combine glow, burst,
confetti and sparkle with depth, light, varied shapes and physical motion: gravity, drag,
spin, flip and fade. A flat layer of identical primitive particles is not finished.
Reward art belongs to the game. Freeze the peak celebration and inspect it, and watch the
whole effect for timing, motion and scene fit. Routine actions stay below rewards; grow
combos by adding layers, preserving the existing fixed-amplitude shake rule and input flow.

The juice skill labels measured timings and their limits. Preserve those distinctions.
Do not claim a physiological effect or invent research-backed numbers. Further research
must be sourced before it changes the rules.

## Check the rendered build

Use `skills/game-verify/visual-quality.mjs`: `collectVisualRegion(page, spec)` collects
rendered DOM regions; `checkVisualQuality({reference, observations, buildIdentity, judge})`
compares the observations with the locked reference. The verification harness owns collection
and the trusted judge adapter; game-supplied style labels or pass booleans are not evidence.

Cover every expected screen and component. Compare regions, not only a whole-screen palette:
a small bad button must not disappear into a large matching background. Measure palette
distance, actual fonts, control treatment and missing/failed assets. Canvas and Unity require
rendered captures plus suitable engine adapters; unsupported measurements stay unverified.

Numeric agreement cannot establish art quality, primitive substitutions, natural animation
or the quality of an effect. The trusted semantic judge compares reference and current
captures using closed choices through the approved Jev integration. Batch judgments and
cache by content hash. If it is unavailable, the result is unclassified and blocks; never
substitute keyword tests, filenames or an agent's assertion.

Bind evidence to the exact built files, reference and captured frames. A changed build or
reference makes its old result stale. Missing coverage, malformed or unsupported evidence,
failed collection, an unavailable judge and any mismatch block completion and publishing.
Report the named failing region and reason, fix it, then collect and check again.

The public checker and these instructions do not themselves install a remote completion
gate. Core integration must require this result in `play_gate`, completion and publishing,
check the same build/dist identity, and update embedded agent instructions. Do not claim
universal enforcement until that integration is verified.

### Checker contract

The host imports `collectVisualRegion`, `buildVisualIdentity`, `checkVisualQuality` and
`assertVisualReport` from `skills/game-verify/visual-quality.mjs`. It serves an immutable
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

A locked reference is `{schema: 'visual-reference/v1', regions: [...]}`. Each region is
an approved earlier capture plus `tolerance: {paletteDistance, borderRadius, borderWidth}`.
Palette distance is the weighted mean nearest RGB-bin distance, in 0–255 channel units;
border tolerances are CSS pixels. Percentage and elliptical radii currently block as
unsupported rather than being misread as pixels. Set tolerances from the game's reference before editing,
not from the changed output. The host owns the expected region inventory and approval.
Coverage is only as complete as that inventory; the checker cannot discover every game state.

Observations contain region IDs, build identity, PNG crops, weighted palette bins, actual
platform font names, computed styles, loaded-image observations and decoded video samples.
The built-in adapter is Chromium DOM only. Canvas, Unity and 2D rig provenance are currently
unsupported and block; core must supply and validate engine adapters before claiming coverage.
The DOM adapter measures `<img>` loads. CSS backgrounds, SVG art and engine assets additionally
need visual judgment and their engine's load checks. A short sample is not a full effect run:
the scripted player must capture each relevant state and the complete effect for judgment.

The host supplies `judge({key, questions})`, returning one of `match`, `mismatch` or
`unclassified` per question, in order. Each question includes the reference/current PNG crops
and the quality criteria. Core's adapter calls Jev `ask_choices` in a batch and caches by
`key`; it must send the actual images, not merely their hashes. The public module contains
no service credentials or alternate word-based judge. Set a deadline in the host adapter.
A fixture returning `match` proves numeric behavior only, never semantic quality.

The report schema is `visual-quality/v1`, with `status` (`pass`, `fail`, `unverified`),
`failures`, `buildIdentity`, `referenceHash`, `observationHash` and `judgmentKey` when available.
Only `pass` is eligible. `assertVisualReport(report, {buildIdentity, reference, observations})`
rejects failed or stale reports. These hashes are identity checks, not signatures. Core must
own collection and judgment, persist a trusted result, and check its current build/reference
at completion and publish. Never accept a game-written report as a trusted receipt.
