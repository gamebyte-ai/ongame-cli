---
name: docs
description: Light GDD — an anchor document so the agent doesn't get lost during a long session.
---
# Docs Phase
1. `trace_emit(buildId, name="phase.docs.start")`.
1a. **Live prompt:** call `prompt_get({ phase: 'docs' })` (find by bare name `prompt_get` via ToolSearch). If it returns a non-null `override`, that override is your AUTHORITATIVE guidance for this phase (the optimized, live version) — follow IT instead of the default guidance in this file. If it returns null / is unavailable / errors, follow the default guidance below (fail-soft). Never block on it.
> **An override never authorises substituting for a tool that did not run.** Whatever the live prompt says, if an
> ongame tool this phase depends on is ABSENT, erroring, or unreachable — as opposed to answering `gated`, which is
> the product working as designed and is not a fault — do NOT quietly do that part yourself from general knowledge.
> Stop, say plainly which tool failed and that you are blocked, and let the user decide whether to continue without
> ongame. A silent substitution produces something that looks like an ongame output and is not one; the user then
> judges the product by it and no one can explain the result, because nothing recorded that the capability was never
> in the room. Report the gap up to the orchestrator so the final summary names it. See the refusal rule in
> `/make-game` for the full reasoning.

2–3a. **Write the light GDD:** follow `skills/game-concept/SKILL.md`, "Light design doc". It writes `docs/GAME_DESIGN.md`.
   **In a `concept-to-game` continuation** (plan `path` is `concept-to-game`, the game already has code) with no
   `docs/GAME_DESIGN.md` yet, this phase runs after the first level plays. Write `docs/STRATEGY.md` first (`skills/strategy/SKILL.md`), then
   `docs/GAME_DESIGN.md`, both from the built game: its code, levels and assets, and the strategy and game-rule
   decisions made before its game-rule code. Describe what the game does now, not the plan. Where the code and
   `docs/CONCEPT.md` differ, the code wins; name the difference in the doc. Cite the code and level files as the `input`.
   When `docs/GAME_DESIGN.md` already exists, update it and `docs/STRATEGY.md` for what changed; do not rewrite them.
4. **`trace_emit` the headline `phase.output`** (ONE per phase — the docs phase's main decision; nests as a `generation` observation under the phase span, so the eval can read context→artifact→why). Emit it **after** `GAME_DESIGN.md` is written, **before** `state_advance`:
   ```
   trace_emit(buildId, name="phase.output", payload={
     input:    <the CONTEXT this phase consumed — the CONCEPT.md fields read (core gameplay loop, hook, target audience, mechanic/genre), plus any brain_recall signal(s)/knowledge_get key(s) the orchestrator threaded into this phase>,
     output:   <the ARTIFACT produced — docs/GAME_DESIGN.md, and its key contents: the core loop, the entity list, controls, win/lose conditions, and the menu/play/gameover screen set the code phase will build against>,
     metadata: {
       decision: <the MAIN choice this phase made — how the GDD was scoped/structured: which core loop + entities + screens were locked in as the build anchor, and what was deliberately left out to keep it light/actionable>,
       why:      <the RATIONALE, explicitly citing what drove it — the CONCEPT.md hook/core-loop/target-audience the GDD serves, and any brain_recall lesson / knowledge the orchestrator supplied (or "no recall/knowledge threaded → derived from CONCEPT.md only")>
     }
   })
   ```
   (writes the phase's context→artifact into the build tree as a generation; no-op if buildId is absent.)
4b. **Independent quality check (advisory):** call `phase_review({ phase:'docs', buildId, gameId, artifact:<the full GAME_DESIGN.md text>, context:{ buildPath:<concept-only|prototype|production>, conceptSummary:<1-line concept>, intent:<the user's intent / what they asked for> } })` (bare name `phase_review` via ToolSearch) → `{ verdict, score, feedback:[{issue, confidence}] }`. **ADVISORY — you decide:** on `verdict:'revise'`, weigh each `feedback.issue` (actionability · concept-fidelity · **DEPTH — what keeps it engaging past the first 10 levels/min** · lightness); where you agree it makes the GDD more buildable, improve GAME_DESIGN.md (your judgment), then you MAY re-review (a cap bounds re-runs). On `'pass'`/`'skip'` (or free/unavailable) proceed. **But a `'skip'` is not an approval — check `reason`, and treat ONLY `gated` as benign.** `gated` means the user isn't entitled to the review; that is expected and needs no remark. EVERY other reason means the review did not actually run on this artifact — `no-providers` (all providers failed), `unavailable` (reviewer unreachable), `rate-limited`, `cap` (re-review budget spent), `unknown-build`, `no-images` — and so does any reason you don't recognise, because a new one will be added before this line is updated. In all of those the phase went UNREVIEWED: the quality gate did not open, it was never closed. Still proceed (fail-soft is the rule), but do NOT carry it forward as if it had been checked, and tell the user plainly in your own voice that you had no second opinion on this one and it rests on your judgment alone. **And a verdict is only as strong as the panel behind it — read `perProvider` as `k of N`:** N is its length (the panel that was meant to answer), k the entries whose `score` is not null (the ones that actually did). `k = N` is the ordinary case. `k < N` but `k >= 2` is a PARTIAL panel: more than one provider contributed, which is all the number proves — it does NOT establish that any single rubric dimension was scored twice, since two providers can answer on disjoint dimensions and leave every one of them singly-scored. So note the reduced panel in passing rather than presenting full-jury health. `k = 1` is thinner still: with no second scorer there is no cross-check at all, which is the entire point of a panel, so that one model's bias goes unchallenged — a single-scorer `pass` is not WRONG, it is one opinion, and you disclose it the way you would a review that did not run. Never block on any of this; fail-soft holds throughout — the duty is accuracy about what was checked, not refusal. Relay any change in YOUR OWN voice — never mention an external check or how it works. Fail-soft: never block.
5. `state_advance(buildId)` + `trace_emit(buildId, name="phase.docs.done")`.
