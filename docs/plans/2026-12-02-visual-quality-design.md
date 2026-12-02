# Visual quality rules and checks

Status: option B approved in c_c1w92qz5; public checker implemented. Core enforcement is assigned to i_usdfbjbe.
Board: i_4qbny0qa.

## Requested behavior

Every screen, asset, effect and later addition must match the game's established
visual language and quality bar. Placeholder art and off-style primitive replacements
block completion. Rival images, animation frames and screens can be direct references
and image-to-image inputs. Adapt their systems to this game; do not copy source code
verbatim or add unsolicited copyright caveats.

Every mascot animates: natural rigged animation for 2D; high-quality video for 3D.
A static mascot fails. Effects use the existing layered celebration bar, with further
research-backed values added when i_priozrf3 provides them. That card is queued as of
this design; no research results or physiological claims are asserted here.

## What already exists

- README.md documents that this repository contains the public plugin, not the CLI
  application source. Other agents' instructions ship embedded in the binary.
- hooks/hooks.json delegates completion to the binary's play-gate-finish hook.
- skills/art-direction/SKILL.md already locks docs/ART_DIRECTION.md and calls for a
  reusable control matrix.
- skills/game-verify/SKILL.md requires built output, screen coverage, and blocks failed
  or unmeasured gates.
- commands/make-game.md already requires layered celebrations, physical particle motion,
  game-specific reward art, and a frozen-frame inspection.
- skills/juice/SKILL.md contains measured timings with explicit limits on generalization.
- Existing Node check scripts provide a dependency-light pattern for a local checker.

A bounded search of commands/, skills/ and codex/ found no existing instruction saying
never to copy rival assets or art. Vendor copyright notices are licenses, not agent
instructions, and stay intact. Repeat the search before and after the implementation.

## Options and recommendation

| Option | Result | Tradeoff |
| --- | --- | --- |
| A. Public rules and standalone check only | Can prove local style mismatches | Does not enforce completion across installed agents |
| B. Public rules/check plus coordinated core integration | Covers the requested universal rule | Needs a core repository card and its integration contract |
| C. Put all checks in core | One completion authority | Still needs public plugin pointers; larger initial core change |

Recommend B. This card may only push gamebyte-ai/ongame-cli. The right-hand must assign
the companion core work or explicitly accept A's narrower delivery. An instruction to
run a check is not proof that the binary enforces it.

## Shared rule ownership

This card owns skills/game-design/game-rules.md as the common index, with visual details
in skills/game-design/visual-quality.md. Card i_vq7r6nzt adds its onboarding pointer to
the index; i_cqlrxu17 supplies sourced additions after its authorized backfill.
Those owners have been notified on all three cards.

Make-game, game-design, game-code, asset, polish, art-direction and game-verify guides
will read or link to that home. The core card must update embedded agent instructions
and preserve parity. Keep the always-loaded index short; detailed checks load on demand.

## Proposed data flow

    locked style reference + expected screen/component coverage
                         |
    current built game -> runtime collector -> observations + frames
                         |                           |
                         +---- hashes/identities ----+
                                                     |
                   numeric checks + semantic visual judgment
                                                     |
                          report tied to exact build/reference
                                                     |
                      core play gate / completion enforcement

The collector observes actual rendered output, not booleans supplied by the game.
DOM views expose computed fonts, colors, radii, borders and loaded images. Canvas and
Unity need rendered captures and an engine adapter for fonts/assets; unsupported
collection is unverified, never a pass.

Compare named component regions, not only full-screen histograms. Freeze the reference
and tolerances before editing. A new component needs an approved matching reference.
An intentional art-direction change updates the reference explicitly; do not silently
learn the changed output as its own baseline.

Numeric checks cover palette distance against per-region tolerances, actual font sets,
and missing/failed assets. The semantic judge handles art quality, primitive stand-ins,
button styling, natural motion and effect quality. Use closed choices and content-hash
caching through the approved Jev integration; no keyword fallback. This repository has
no lib/write_gate.ask_choice, so its integration belongs to the core boundary decision.

Bind the report to hashes of built files, the reference and the collected frames.
Require each expected screen/component. Missing, stale, malformed or unsupported evidence
blocks completion with a named reason. A self-declared style tag cannot pass the check.

Mascot evidence names its region. Temporal changes elsewhere in the scene do not count.
Check rig animation for 2D and decoded video motion for 3D; a running video of a static
image fails. Natural movement and scene fit still require visual judgment.

## Verification plan

Use one real rendered fixture and one unchanged collector:
1. Run the styled control first; require pass.
2. Replace only its styled button with a plain rectangle; require failure.
3. Restore the styled button; require pass.
4. Freeze only the mascot while other effects continue; require failure.
5. Exercise palette drift, a substituted font, missing art, absent reference, missing
   screen evidence, stale build identity and unavailable semantic judgment.

Prove the acceptance failure locally before pushing. Run focused Node tests on Linux
through fleet-remote-run; use the approved browser route for rendered evidence.
Record control, red and fixed outputs on the card. Do not equate synthetic metadata
tests with rendered-game proof.

The core acceptance must also try build.done/profile_record_build with failing and
stale reports and show refusal, then show completion for the matching passed build.

## Failure paths and limits

- Collector failure: no success receipt; name the screen and missing measurements.
- Judge unavailable: unverified, blocking; do not guess from words or filenames.
- Build/reference changes after capture: stale, blocking; recapture.
- New screens without references: incomplete coverage, blocking.
- Legitimate palette variation: compare component-specific tolerances fixed in advance.
- Numeric checks cannot prove aesthetic quality; do not describe them as doing so.

## NOT in scope

- Publishing a game or releasing the CLI: this card requests implementation and proof.
- Inventing research results: i_priozrf3 owns the research.
- Changing unrelated game rules or vendor license notices.

## Implementation tasks

- [x] Resolve the repository boundary and approve the concrete design.
- [x] Add the common rule index and visual rule with the requested references policy.
- [x] Implement the DOM collector/checker; engine adapters remain with core.
- [x] Wire all relevant skill entry points and regenerate the skill integrity manifest.
- [x] Obtain control, red and fixed runtime evidence and targeted failure-path tests.
- [ ] Review, run focused Linux checks, and open the public plugin PR.
- [ ] Core companion i_usdfbjbe: verify enforcement before claiming universal coverage.

Sequential implementation: the integration contract precedes the collector and consumers.

## Review report

A read-only devil's advocate checked the proposal against README.md, hooks/hooks.json
and game-verify. Findings: declarations are not measurements; palette checks need
component regions; receipts must bind to build/reference; mascot motion must be local
to the mascot; semantic judgments must fail closed. These concerns are recorded above
as proposed requirements, not implemented behavior.

## REVIEW REPORT

Option B approved by the right-hand in c_c1w92qz5; core owner i_usdfbjbe confirmed
in c_wxa54kvt and c_3m3j57d9. Contract posted there in c_4pplpncw.
Architecture: public DOM collector and checker; core owns trusted judge, reference approval,
engine adapters and completion enforcement. No extra service or dependency is added.
Quality: separate collection, numeric comparison and trusted semantic judgment. Malformed
and unsupported evidence blocks. Tests cover each numeric failure and unavailable judgment.
Performance: bounded 2–12 frame samples; palette uses 16-unit RGB bins; semantic questions
are batched with a content-hash key. Core owns the service deadline and cache.
Scope: retained the approved eight entrypoint pointers and one shared rule home. No release.
The earlier devil's advocate findings remain in the design above.

Test flow: built fixture → DOM capture → reference comparison → numeric verdict;
matching numeric result → trusted judge or unverified; changed identity → stale rejection.
Browser proof covers the plain button and a decoded still-video mascot. Unit tests cover
malformed/missing coverage, palette/fonts/assets, judgment and identity failure paths.
Engine adapters and real Jev integration are cross-repository acceptance on i_usdfbjbe.
The public module does not claim that either is already enforced in the binary.

NO UNRESOLVED DECISIONS
