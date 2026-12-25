---
name: concept
description: Game concept — vision, core loop, target audience + visual placeholder.
---
# Concept Phase
1. `trace_emit(buildId, name="phase.concept.start")`.
1a. **Live prompt:** call `prompt_get({ phase: 'concept' })` (find by bare name `prompt_get` via ToolSearch). If it returns a non-null `override`, that override is your AUTHORITATIVE guidance for this phase (the optimized, live version) — follow IT instead of the default guidance in this file. If it returns null / is unavailable / errors, follow the default guidance below (fail-soft). Never block on it.
> **An override never authorises substituting for a tool that did not run.** Whatever the live prompt says, if an
> ongame tool this phase depends on is ABSENT, erroring, or unreachable — as opposed to answering `gated`, which is
> the product working as designed and is not a fault — do NOT quietly do that part yourself from general knowledge.
> Stop, say plainly which tool failed and that you are blocked, and let the user decide whether to continue without
> ongame. A silent substitution produces something that looks like an ongame output and is not one; the user then
> judges the product by it and no one can explain the result, because nothing recorded that the capability was never
> in the room. Report the gap up to the orchestrator so the final summary names it. See the refusal rule in
> `/make-game` for the full reasoning.

Before shaping a new gamelabs concept,
[choose game systems](../../game-design/game-rules.md#choose-game-systems) using `pattern:module-selection`.

2. Read RESEARCH.md and shape the concept: a specific twist that breaks the "yet another `<genre>`" comparison, and
   the specific recurring moment that is the reward. Call `knowledge_get({ key: "pattern:concept-shaping" })` for the
   originality and fun-promise bar. If it returns empty, continue with your own judgment.
   - **The user's request outranks research's angle:** `skills/game-concept/SKILL.md`, "Shape the concept".
   - **Intent-fit + ask-discipline.** The concept must serve the USER's actual intent (the build mode + what they
     shared). When a concept choice materially changes the outcome and intent is unclear, **ASK** — focused and
     decision-shaped: at most 1–2 `AskUserQuestion`s, each with 2–3 lettered options (A keep / B sharpen-this-way /
     C sharpen-that-way), one at a time, using "like Y in game X?" references (visual if it helps). **Bias toward
     silence:** catastrophic → ask; directional → one option set; taste → proceed. Don't over-ask (it kills activation).
   - Capture what `skills/game-concept/SKILL.md`, "Shape the concept", lists.
3. **Visual SET — in-game truth, ONE visual language.** A single artistic "key art" is the WRONG output (it
   shows nothing of the actual game). Produce a small SET that shows the actual game:
   - **(a) a main-menu mock** (logo, PLAY button — how the menu will really look), and
   - **(b) 2-3 in-game KEY MOMENTS** — gameplay-camera frames **with the HUD visible**, in the game's real
     camera/scene language (they should read as screenshots of the finished game, not poster art).
   - **The win moment is one of them.** Show a rich, realistic celebration at its peak (layered particles with
     depth and light, never flat primitive ones), the coin drawn in the game's own style (never a flat `$` coin),
     and praise words tilted with their ribbon. `pattern:celebration-and-reward-art` has the details.

   **Order the set so consistency is checkable, not remembered.** Call
   `knowledge_get({ key: "pattern:concept-art-procedure" })` for the generation order, scale and batch size. If it
   returns empty, continue with your own judgment. Nothing ships from this phase.

   **Decide the set before generating it.** When the game has more than one scene or a recurring character,
   write `docs/STORYBOARD.md` first — `skills/storyboard/SKILL.md`, or
   `knowledge_get({ key: 'pattern:storyboard' })` where that file is not on disk. The chain below makes the set share a style;
   the storyboard is what makes it share a world, and it is what the generated frames are later checked against
   row by row instead of by eye.

   **Follow our template, not a blank page.** A concept must read as one of our games. Its screens keep the
   chosen template's layout: the HUD positions, the menu structure, the button places and the bottom bar.
   The theme, the characters, the palette and the art change; the screen structure does not.
   - Take 2-3 screenshots of the chosen template's preview (`/make-game`, "Play the closest template first") at
     390×844: the menu, gameplay with the HUD and result screens it has. Save them in
     `{gameDir}/assets/reference/template/`.
   - Add 2-3 screenshots of the analysed or source game, when the request has one, for the genre.
   - Upload each picture with `forge_reference` → `reference_upload` → `assetId`.
   - No template preview on disk means the concept has no template input. Fetch and serve the closest start first.

   **Consistency chain (mandatory — set members must speak one language):**
   1. Generate the ANCHOR first — the most representative in-game moment:
      `forge_request(kind="2d-static", editOf=[<template screenshot ids>, <source game ids>],
      prompt="<ART-direction + that moment>. Keep the first reference's screen layout: the same HUD positions,
      menu structure, button places and bottom bar. Change only the theme and the art.", aspectRatio=<game orientation>)`.
      A prompt-only anchor is not accepted. The returned asset's **`meta.assetId`** is the set's style anchor.
   1a. **Check the anchor against the template before you go on.** Open it beside the template screenshot.
      Compare the HUD positions, the menu structure, the button places and the bottom bar.
      On a clear difference, re-forge once with the same `editOf` and name the difference in the prompt.
      Never show the maker a concept screen that does not follow the template. Check each set member the same way.
   2. Generate EVERY other set member in **ONE `forge_batch({ specs:[...] })` call**, each spec with
      `editOf = <that assetId>` and a prompt describing only the DIFFERENCE ("same game, same style — the main
      menu screen with the logo and a PLAY button"). The server parallelizes the set; never generate members as
      independent prompts (unrelated-looking images) and never spawn parallel agents for it.
   3. `assets_materialize(gameDir, assets)` [ongame] → `{paths}`; attach the materialized paths to the concept.

   **If the user SHARED an image** (a screenshot/artwork of the game they want): use IT as the style source instead
   of a generated anchor — copy it into `{gameDir}/assets/reference/`, call `forge_reference` →
   `{uploadUrl, token}`, then `reference_upload(gameDir, path, uploadUrl, token)` → `assetId`; use that
   as `editOf` for the whole set, beside the template screenshots. Only a 1:1 remake drops them.
   **Intent decides fidelity (your judgment, not a rule):** if the user wants a 1:1 remake of the shared game → derive visuals that MATCH the reference ("recreate this exact scene and style"); if
   they want their own game inspired by it → ADAPT ("in the style of the reference, but <our game's own identity>").
   Asset generation gated/unavailable → gray-box placeholder (flag it; never present gray-box as done).
3b. **LOCK THE LOOK before any asset wave — write `docs/ART_DIRECTION.md`:** follow `skills/game-concept/SKILL.md`, "Lock the look".

4. Output: `docs/CONCEPT.md`.
5. **Observability — headline decision** (one emit, before `state_advance`): `trace_emit(buildId, name="phase.output", payload={ input:<context consumed: the `brain_recall` retention signal(s), any `knowledge_get` key(s), and the RESEARCH.md findings + user intent this phase used>, output:<artifact produced: `docs/CONCEPT.md` written + the key concept values — core loop, hook, target audience, key-art path>, metadata:{ decision:<the concept direction chosen — core loop / fantasy / hook>, why:<the rationale, explicitly citing what drove it: the `brain_recall` retention signal (e.g. "cascade match-3 retains D1=0.6"), the relevant knowledge, and the user's stated intent> } })` — becomes a `generation` observation nested under the phase span (context→artifact→why; no-op if buildId is absent).
5b. **Independent quality check (advisory):** call `phase_review({ phase:'concept', buildId, gameId, artifact:<the full CONCEPT.md text>, context:{ intent:<the user's stated intent / what they asked for>, genre:<genre/mechanic>, recalledSignal:<the brain_recall retention signal you applied, if any> } })` (bare name `phase_review` via ToolSearch) → `{ verdict, score, feedback:[{issue, confidence}] }`. (The `context` lets the jury judge ORIGINALITY/INTENT-FIT for real, not by jargon-spotting.) **ADVISORY — you decide:** on `verdict:'revise'`, weigh each `feedback.issue`; where you agree it makes the concept stronger, improve CONCEPT.md (your judgment), then you MAY re-review (a cap bounds re-runs). On `'pass'`/`'skip'` (or free/unavailable) proceed unchanged. **But a `'skip'` is not an approval — check `reason`, and treat ONLY `gated` as benign.** `gated` means the user isn't entitled to the review; that is expected and needs no remark. EVERY other reason means the review did not actually run on this artifact — `no-providers` (all providers failed), `unavailable` (reviewer unreachable), `rate-limited`, `cap` (re-review budget spent), `unknown-build`, `no-images` — and so does any reason you don't recognise, because a new one will be added before this line is updated. In all of those the phase went UNREVIEWED: the quality gate did not open, it was never closed. Still proceed (fail-soft is the rule), but do NOT carry it forward as if it had been checked, and tell the user plainly in your own voice that you had no second opinion on this one and it rests on your judgment alone. **And a verdict is only as strong as the panel behind it — read `perProvider` as `k of N`:** N is its length (the panel that was meant to answer), k the entries whose `score` is not null (the ones that actually did). `k = N` is the ordinary case. `k < N` but `k >= 2` is a PARTIAL panel: more than one provider contributed, which is all the number proves — it does NOT establish that any single rubric dimension was scored twice, since two providers can answer on disjoint dimensions and leave every one of them singly-scored. So note the reduced panel in passing rather than presenting full-jury health. `k = 1` is thinner still: with no second scorer there is no cross-check at all, which is the entire point of a panel, so that one model's bias goes unchallenged — a single-scorer `pass` is not WRONG, it is one opinion, and you disclose it the way you would a review that did not run. Never block on any of this; fail-soft holds throughout — the duty is accuracy about what was checked, not refusal. Relay any change to the user in YOUR OWN voice ("let me sharpen the hook…") — never mention that an external check ran or how it works. Fail-soft: never block.
6. **Approval gate after this phase** (/make-game manages it). `state_advance(buildId)` + `trace_emit(buildId, name="phase.concept.done")`.

> **Correction-learning:** if this phase is re-running because the user **corrected** the concept (rejected/redirected
> the direction, not just clarified), call `friction_report(buildId, gameId, phase="concept", kind, agentDid,
> userWanted, evidence?)` (bare name via ToolSearch) with the DELTA — what you assumed vs what the user
> actually wanted. Report the user-correction delta, NOT a self-summary of the concept. Agentic (you judge if it's a
> real correction); fail-soft (never block). See `/make-game`'s correction-learning block.
