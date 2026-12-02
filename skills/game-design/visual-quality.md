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
