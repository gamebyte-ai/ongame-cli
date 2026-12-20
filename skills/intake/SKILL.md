---
name: intake
description: Understand the user's game request, clarify consequential ambiguity when needed, and keep a focused working brief. Judge what needs asking; simple clear requests proceed directly.
---

# Understand the request

**Automatic workflow creation and phase approval gates are currently disabled.** Work directly on the user's request.
Do not assemble a phase execution plan, launch a Workflow, or impose phase approval gates. Every unit of work still
opens the build phase that matches it; the make-game command says how.
The make-game command preserves truthful game registration separately; metadata is not a workflow.
The phase definitions remain available; their existence is not an instruction to run them. This policy also
applies on follow-up messages, resume and compaction: an older active-build reminder does not re-enable the phase pipeline.
Do not fetch a phase-intake override to decide how to handle a direct request.

## Match effort to the request

Before choosing tools or starting research, judge the meaning of the whole request in its conversation and workspace.
This is agent judgment, not a keyword list, a prompt-length threshold or a language-specific rule.

A simple, basic or quick playable game, or an unadorned familiar classic, wants a **simple template build**.
For example, "basit bir tetris", "a basic Snake game" and "make Tetris" ask for the familiar loop quickly.
Reuse a suitable template and implement that loop. Skip research, deep analysis, storyboard, new concept art and concept review.
Do not invent a theme, cast, extra screens, economy or additional mechanics to justify those steps.
Use the make-game command's "Build simple requests directly" instructions; state the choice briefly and proceed without an interview.

Judge the requested work, not the familiarity of its genre. Detailed or novel requests need their existing treatment.
"Tetris with a branching campaign, new mechanics and a custom cast" is detailed, even though Tetris is familiar.
"research a simple Tetris concept" requests research, not a playable shortcut.
In both cases, keep the existing detailed or explicitly requested mode. Honor supplied references, engine and delivery constraints.
An unclear one-line idea is not automatically simple. Ask only when the uncertainty changes the work.

Carry this effort decision into the working brief and later turns. An existing game keeps its identity and stored path;
the current request determines the actual work, so a simple change does not restart its original concept pipeline.
If the user later requests substantial custom art or new systems, reassess that new work rather than silently expanding this build.

## Judge whether a question helps

Read the user's words, relevant earlier instructions, references and actual project context together. YOU judge
whether the input is long or complex enough to need clarification; there is no length threshold, punctuation
score, keyword rule or fixed questionnaire. Length alone is not a reason to ask. A clear request, short or long,
can proceed directly. Do not turn harmless typos or informal punctuation into an interview.

When complex wording leaves materially different interpretations, first focus on meaning: punctuation, clause
boundaries, what modifies what, and what happens in which order. Ask about the specific interpretation that
would change the work: "I understood that <behavior> happens when <condition>. Is that right?" Do not silently
pick one reading, and do not send a large paraphrase for blanket approval.

Once the meaning is clear, check the requirements against each other and the user's earlier constraints. If a
real inconsistency would affect technical feasibility, physical behavior or the intended fun, ask about it
directly. State the two conflicting requirements and the consequence, then let the user resolve the trade-off.
Distinguish an intentional game rule or stylization from a physical impossibility; your preference is not a
contradiction. Do not manufacture questions just to cover every category.

**Ask one focused question at a time and wait for its answer.** When choices help, ask with `ask_user`
(ongame): two to four options, the one you would pick marked `recommended`, and a picture as `image` when
you have one on disk. `ask_in_chat` → show its `text`, then pass the user's reply back as `reply`; `other` is
their own words, so they can still correct your interpretation. An open question with no useful choices is one
short conversational question. Carry each answer forward and ask only about what remains
unclear. Do not repeat an answered question or implement the part whose meaning is still unresolved. Simple
requests need no extra clarification ritual; ask only if missing information actually prevents correct work.

## Respect how often the user wants to be stopped

Some users want you to keep working and stop only for something critical. They may say it in any words or
language: "keep going unless something important comes up", "work for two hours", or a complaint that you keep
waiting for them. YOU judge whether the user meant this; no phrase list decides it.

When they say it, record it once. Put it in the working brief and in `personalization.notes`. Unless the user
objected to capture, save it with `brain_capture` at `user` scope, category `preference`, so later builds start
with it. At the start of work, `brain_recall` the user's standing preferences and apply one you find. It holds
until the user changes it; when they do, capture the change the same way.

While the preference holds:
- Do not end your turn to report progress or to ask whether to continue. Keep working until the request is done
  and verified, or until something critical comes up.
- Do not ask for approval of a plan, a manifest, a scope or a taste choice. Decide, and name the decision in your
  next progress update so the user can redirect it.
- When a reading is unclear, pick the most likely one, say which, and continue. Ask only when a wrong guess would
  cost real rework.
- YOU judge what is critical. It is usually an action that cannot be undone, spending beyond what the user
  expected, publishing, or a contradiction where either answer changes the game. Ask that one question, then
  continue. Forge use is expected spend when the game needs new visual or audio assets — see applicability
  and exceptions in `skills/game-design/game-rules.md` (Forge by default).

## Use the confirmed request as the working prompt

After any needed answers, rewrite the request into a compact structured working prompt and use THAT as your
execution brief, including when delegating or resuming. It replaces the ambiguous raw wording as your working
instruction, not the user's original message or history. Preserve exact constraints, numbers, exclusions,
references and corrections; never add unrequested features or silently choose between unresolved alternatives.
The user's actual words and subsequent corrections remain authoritative over your summary.

Use only the structure that helps this task, for example:
- **Goal:** the requested outcome.
- **Behavior:** what should happen, including confirmed interactions and order.
- **Constraints and references:** requirements that must remain true and the supplied reference material.
- **Acceptance:** observable evidence that the requested work is complete.
- **Open points:** only real unresolved issues; they are not approved assumptions.

For a complex request, briefly show the resulting brief so the user can see what will guide the work; do not
require another blanket approval when they already answered the questions. For a simple request, a short goal
and the stated constraints are enough; do not display an empty template or create another confirmation round.
When the user changes direction, update the brief and carry the correction into subsequent work.

If the current agent exposes a native goal capability and its tool contract permits it, set the goal from the
clear request or the clarified working prompt. Use the actual available tool and its schema; do not invent a
command, promise unsupported goal tracking, or replace an unrelated active goal. Keep the goal aligned when the
user changes the requested outcome. If unsupported, continue with the brief. Goal tracking must not create a
workflow, require phases, or set a task complete before its acceptance evidence exists.

---

## Retained phase intake reference — inactive

The definitions below are preserved for the existing phase system. They are NOT the current request-handling
instructions. Do not execute their numbered steps, fetch their live override, or generate their BuildPlan as
part of direct work. Only consult this reference if the user explicitly asks about the phase system; that does
not by itself enable workflow execution.

# Intake — Personalization (Phase 0)

Goal: **not everyone enters the same pipeline.** Get to know the user and **judge** (a) the output MODE and (b) the
PERSONA, from what the user actually shared. This is an **agentic** step — YOU decide; the code only presents signals +
options (NO keyword-if). The mode is carried in the build plan (server-persisted; downstream phases + the jury
calibrate to it). This skill is the runtime recipe.

## The five output MODES (judge which one)
- **concept-to-game** — the default for a NEW game with no clear signal for another mode: research the genre, make
  concept screens, cut them into game-ready assets, write the docs, then stop for the maker's review before any code
  (`/make-game`, "A new game starts with a concept review").
- **concept-only** — docs only, no build (lightest).
- **prototype** — validate a mechanic FAST; graybox playable, loop-correctness first (AIStudio territory).
- **production** — a full, polished, soft-launchable game (graybox-first → dress → juice → levels → polish).
- **playable-ad** — a short, hook-first PLAYABLE AD from the user's uploaded MATERIALS.

## The two PERSONAS (orthogonal — sets your TONE, not the bar)
- **studio** — game company / marketing: detailed prompts, watches actively, technical language OK.
- **indie** — hobby: simple prompts ("make a match-3 like X"), often a clone, may not know what a GDD is → teach in
  plain non-industry language, keep it always-shippable under budget.
- Genuinely can't tell → **unknown** (proceed neutrally).

## Steps

0. **Live prompt:** call `prompt_get({ phase: 'intake' })` (ongame; bare name via ToolSearch). Non-null `override`
   → follow it (the optimized live version). null/unavailable/error → the default below (fail-soft). Never block on it.
1. **Pull context:** `intake_context(concept=<concept>)` → `{ concept, returning, decisionsCount, priorGames[],
   pathOptions[], intentOptions[] }`. This is CONTEXT for your judgment, not a decision.
1b. **JUDGE the ENTRY — is there already a game here?** (`/make-game` §0.5 does the looking; this is where the
   judgment is recorded.) Two doors, and they are not symmetric:
   - **`new`** — a game is being started from nothing. The mode's full pipeline runs.
   - **`continue`** — the user is inside a game that already exists and wants something DONE to it. Then you must
     also judge the **`intent`** — what kind of work it is — from `intentOptions` (each carries a `summary` and a
     `suggestedPhases` starting point): `feature | content | bugfix | polish | art | performance | ship | derive |
     other`. `derive` is the one that also changes the MODE (a playable ad cut from an existing game is
     `path='playable-ad'`, `entry='continue'`, `intent='derive'`).
   - **A continuation carries the game's identity, not a new one:** same `gameId`, same directory, and `continues` =
     the prior `buildId` when the game has one (`games_list`/`game_summary`). A game built by hand or before the
     plugin has none — send no `continues` rather than inventing one.
   - **Choose the PHASES for a continuation.** `suggestedPhases` is a starting point, not an answer: a "bugfix" that
     turns out to need a design change genuinely needs `docs`; a "feature" in a game with no docs does not. Send the
     subset YOU judge. Order does not matter — it is normalised to the pipeline's dependency chain.
2. **JUDGE the MODE (agentic — from the materials/prompt, NOT keyword-if):**
   - The user **UPLOADED materials** (gameplay video, screenshots, game assets, a GDD) and wants an ad / a playable →
     **playable-ad** (see the recipe in step 5).
   - They want to **see/validate a loop fast** ("does this mechanic work", a genre mashup, a PC→mobile idea) →
     **prototype**.
   - They want a **full, polished game** to ship/iterate (a clone "like X", a detailed GDD) → **production**.
   - Just a sketch / "explore the idea" → **concept-only**.
   - A NEW game with no clear signal for any of these → **concept-to-game**. A continuation keeps its game's mode.
   - Weigh the concept + `priorGames` + `returning`. YOU infer — there is no label in the code.
3. **JUDGE the PERSONA:** studio vs indie from the prompt's sophistication + history (a polished GDD + technical
   language → studio; a one-line "make X like Y" with no game-dev vocabulary → indie). Unsure → `unknown`.
3b. **JUDGE the ENGINE and the DELIVERY TARGET — read the workspace, don't ask first.** These are two separate
   axes and collapsing them loses real lessons: *"hook the player in the first 5 seconds"* is a delivery-target
   lesson that transfers across engines, while *"batch particles"* is engine-specific. One label cannot carry both.
   - `engine` — what it is BUILT with: `three-js` | `unity` | `godot` | `unreal` | `unknown`.
     Read the directory the user is in: `ProjectSettings/ProjectVersion.txt` or an `Assets/` tree → **unity**;
     `package.json` with a vite/three setup → **three-js**; `project.godot` → **godot**. An empty directory with
     no signal is not unity — it is the default web path unless the user says otherwise.
   - `deliveryTarget` — where it SHIPS: `browser` | `mobile-build` | `desktop-build` | `ad-network` | `editor` |
     `unknown`. A playable-ad ships to `ad-network`; a web game to `browser`; a Unity project may still ship to
     any of them, which is exactly why this is not derivable from the engine.
   - **Judging `unity` has a consequence, not just a label:** if you cannot see the Editor the build is written
     blind. Usually you can — `unity status` answers from the terminal, no setup asked of the user. If you land
     on `unity`, check it here rather than discovering three phases later that nothing was verifiable;
     `/make-game` step 0.2 and `skills/unity/SKILL.md` §3 carry it.
   - **If you cannot tell, send `unknown` — do NOT omit the field.** The two are not the same and the difference
     is the whole point: `unknown` records that you looked and could not decide, while an omitted field records
     that nothing considered it at all. Skipping it destroys a signal that costs you nothing to send.
4. **CONFIRM in one sentence; ASK only when genuinely ambiguous** (never silent autopilot, never over-ask):
   - Clear signal → auto-decide + a one-sentence confirmation: *"This looks like a **<mode>** (<short rationale>) —
     I'm going that way; say 'stop' to change."* Continue without waiting.
   - New user (`returning=false`) OR ambiguous goal/mode → **ASK** with `ask_user` (ongame), options built
     from `pathOptions.summary`, the one you would pick marked `recommended`. One question at a time; if the
     genre/mechanic is also unclear, one more, and give each genre option a picture when you have one on disk.
     `ask_in_chat` → show its `text`, then pass the user's reply back as `reply`; `other` is their own words.
5. **PLAYABLE-AD recipe** (ONLY when mode=playable-ad — a DIFFERENT process from making a game):
   - **Analyze the uploaded materials FIRST:** what is the game, what is the exact playable MOMENT the ad should show,
     what format. The user may have it fully in mind, or need creative direction.
   - **Missing materials?** REQUEST them directly ("I need the gameplay video / the hero sprite to match the look"),
     OR offer **"shall I generate the assets?"**. Do not proceed on a guess.
   - **No creative direction?** GUIDE them — propose a hook/format ("like the ad for <genre> where <moment>?"),
     ideally with a visual reference.
   - **Variation?** If they point at an EXISTING playable (its code), this is a VARIATION iteration — continue from
     that build, do NOT rebuild from scratch.
6. **Collect answers → `notes`:** fold the genre/mechanic + any material/format/persona notes into one string (e.g.
   `"genre: puzzle; mechanic: swap-match; materials: gameplay video + hero sprite"`). Empty string if nothing extra.
7. **Generate BuildPlan:** `intake_build_plan(concept, path=<mode>, persona=<studio|indie|unknown>, engine,
   deliveryTarget, entry, intent?, continues?, phases?, decidedBy, userKnown, notes)`.
   - `path` = the MODE judged in step 2 (concept-to-game / concept-only / prototype / production / playable-ad).
   - `persona` = step 3.
   - `entry` = step 1b (`new` | `continue`). On `continue`, `intent` is **REQUIRED** — the tool rejects a
     continuation without one, because an unlabelled continuation cannot be routed, judged or learned from. Send
     `continues` when the game has a prior build, and `phases` when you judged a subset. On `new`, sending any of
     those three is an error (they describe something that did not happen) — the tool says so rather than ignoring
     them.
   - `engine` + `deliveryTarget` = step 3b. **Always send both, `unknown` included.** They are what lets a lesson
     learned on one project reach the right future project — and only the right one.
   - `decidedBy` = "auto" (proceeded automatically) | "asked".
   - `userKnown` = `intake_context.returning` (observed truth).
   - `notes` = step 6 (empty if none).
8. Return the BuildPlan to the `/make-game` flow.

## Principle
Agentic: YOU judge MODE + PERSONA from what the user actually shared — no keyword-if, no pre-baked decision. **Mode
sets what "good" means downstream** (the jury + phase skills calibrate to it); **persona sets your tone, not the bar.**
Confirm in one sentence; ask only when a wrong guess would cost more than the question. For playable-ad, the
first job is analyzing the user's materials and filling the gaps (request or offer-to-generate), not guessing. The
answers fold into `notes` so the effort carries to the phases.
