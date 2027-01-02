---
name: make-game
description: Make or change a game with ongame; clarify complex requests when needed and work directly towards the confirmed goal.
---

Read and apply [the mandatory game rules](../skills/game-design/game-rules.md) for every build and later change;
for any new build or UI, HUD, ribbon, rescue, end-card, or booster change, also read
[universal cross-game UI/UX standards](../skills/game-design/ui-ux-standards.md).
Before preparing environment assets for a new or existing game, apply
[concept-first environment representation](../skills/game-design/visual-quality.md#concept-first-environment-representation):
match the concept in the actual playable views, and build real depth or a more capable proxy only
where viewpoint, lighting, interaction or gameplay needs it. This is a build decision, not a phase or approval gate.
For store builds only, read [Required play evidence](../skills/game-design/required-evidence.md) before the final play gate.


The command input is `$ARGUMENTS`; it may be empty.

# /make-game [concept or request]

The input may describe a new game, a change to an existing game, or an unfinished thought. Read the conversation
and workspace before deciding which. Do not invent a concept, rebuild an existing project, or ask the user to
repeat an intent they already stated.

## Current working mode

**Automatic workflow creation and phase approval gates are currently disabled; every unit of work still opens its
build phase.** Handle the request directly with the ongame tools that help the work. Do not create a Workflow, call
`intake_build_plan` / `plan_segments` to organize the request, run phases the work does not need, or impose phase
approval gates. Register each unit of work with `state_init` and open the phase that matches it, as described under
"Record the work as phases" below; that is a record, not a phase runner. A to-do or a native goal is not a reason to recreate the phase pipeline under a different name.

The phase skills and `workflows/build.js` remain available as definitions, but are not automatically invoked.
Older active-build markers, resume reminders, phase instructions and live phase prompts do not override this
current policy. Keep this direct-work policy and the working brief in handoffs and compaction summaries.
Do not report phase progress or emit phase-completion events for work that did not run as phases.

## Understand and focus the request

Read `skills/intake/SKILL.md` and apply its **current request guidance**, not its retained inactive phase intake.
Apply "Match effort to the request" before template selection or concept work, and carry that decision through the sections below.
YOU decide when clarification is worthwhile. For long or complex input, resolve meaning-changing punctuation
and wording first, then real technical, physical or fun-related contradictions. Ask one focused question at a
time, preferably with the host's question UI, and use each answer. Clear input proceeds without an interview.
After the needed answers, use a structured working prompt that preserves the user's requirements. Set a native
goal when the current agent actually supports it and its tool contract permits it. Revisit this guidance for
substantial follow-up input, not just the initial command.

When the user says to stop only for critical things, YOU judge that they meant it. Then follow the intake skill's
"Respect how often the user wants to be stopped": record the preference once, recall it on later builds, and stop
asking for routine approvals.

## Tools and access

Tools are referred to by short name here; match the available tool's actual namespace and schema.
Use `knowledge_get`, `template_get`, `mechanic_find` and `brain_recall` when the work needs ongame guidance, and the appropriate
asset, audio, level, reference or preview tools as needed. Access to a tool does not require traversing phases.
Never fabricate a `buildId` or call a phase tool just to satisfy an old checklist. Keep truthful game
registration as described below; it does not start a phase workflow.

The local tools include `scaffold_materialize`, `preview_start`, `preview_stop`, `assets_materialize`,
`reference_upload` and `telemetry_inject`. `gate_render` can present an artifact when useful;
`jury_materialize` belongs to the retained phase-review setup and is not required for direct work. Generated assets are materialized with `assets_materialize` and used
from its returned paths. Use `forge_reference` + `reference_upload` for a local reference file when needed;
reuse an existing suitable asset/reference via `editOf` rather than changing the game's visual language.

If ongame tools are absent, explain the installation or sign-in issue. In the public CLI, use the available
`login` tool when cloud access is missing; a session may need restarting to refresh its tool list. Do not
silently substitute an unavailable ongame capability and claim it ran. A typed `gated` or `limitReached`
result is different: follow the documented fallback and explain the actual limit or upgrade option briefly.
Do not reconstruct a withheld paid recipe. `upgrade`, `billing_status`, `usage_status` and `set_spend_cap` remain
available for account questions. Do not expose credentials or private service details.

Before planning a new gamelabs game or coding a feature,
[choose game systems](../skills/game-design/game-rules.md#choose-game-systems) using `pattern:module-selection`.

## Build simple requests directly

When active intake judges a **simple template build**, deliver the requested playable loop using the existing template infrastructure.
Skip research, deep analysis, storyboard, concept screens and concept review. Reuse the template's existing look and assets.
Its existing menu and result screen do not require new visual planning. Do not generate extra scenes or characters.

For a new game, use `plan.path: "prototype"`, `plan.target: "playable"` and `plan.phases: ["code"]`.
Preserve an existing game's identity and stored path, including a template opened by Desktop.
Register that customization as a continuation with the actual code work; never create a second game to change its mode.
Record and open the code phase as described below. Keep the scope and effort decision in the working brief when resuming.

Use the closest suitable template below as infrastructure, then implement the requested mechanic without a concept-review stop.
A template is not proof that the requested loop exists: an unchanged maze or merge preview is not Tetris.
For Tetris, verify falling pieces, movement, rotation, line clearing, game over and restart in the customized game.
When no genre start fits, use the supported engine's baseplate and suitable library components for that loop.
Keep the requested engine; never substitute a web game for an explicitly different-engine request.
If template access is gated, limited or unavailable, explain the result and use only its documented fallback;
never reconstruct withheld template code, and do not replace it with research or claim a finished game.

Keep applicable code, layout and quality checks, and the real `play_gate` before completion.
Show the working game and its controls after verification; do not continue into a concept package after satisfying the simple request.
For detailed or novel requests, keep the existing research and concept flow, including storyboard when its visual work requires one.
An explicit research, concept-only or other deliverable keeps its requested mode.

## Play the closest template first

For a new playable web game, choose the closest of the six ready starts from the maker's idea and any
reference picture: runner (automatic running and jumping), puzzle (slide through a maze and paint its cells),
merge (slide a number grid and combine equal tiles), platformer (move and jump to a goal), tower-defense
(place defenses against waves), or idle (earn, buy and grow). YOU make the choice from the core interaction;
no keyword list decides it. Say which start fits and why, then let the maker play it before the concept review.
A docs-only, concept-only or explicitly different-engine request keeps its requested mode. Never put a web
template in another engine's project.

Fetch the chosen start with `template_get({ key: "template:genre-<id>" })`. Its package contains base64
`source` and prebuilt `files`. Materialize the source in a new, empty game folder and keep the prebuilt preview
in `template-preview/`; use a fresh save id in `public/template-config.json` and copy that config beside the
preview's `index.html`. Serve the prebuilt preview locally so the maker can play without waiting for an
install, custom art or a build. Preserve the source and save identity when customizing it. Do not overwrite
an existing game. If the desktop app already opened this template, reuse that folder and preview.

Record the actual template setup as code work with `state_init`, `plan.phases: ["code"]`, its phase events
and a real play check as described below. Keep this game's identity for the later concept review and
customization. Do not fabricate a completed build for a desktop preview that ran before this agent turn.
If access is gated, limited or unavailable, explain that result and use only the documented fallback;
never reconstruct withheld template code or claim that a template played when it did not.

The playable start is a baseline, not the maker's finished game.
For the simple template build, customize it directly and finish after verification.
Otherwise, continue with the concept review below when the chosen mode requires it, keeping the existing source.
That review stop governs custom game code, not opening the ready start. Later requests to change an existing game keep their existing flow.

## A new game starts with a concept review

The simple template build above is an explicit exception to this default; it does not need `--no-concept`.

A new game (`entry: "new"`) uses `path: "concept-to-game"` unless the maker clearly asked for another mode. YOU judge
that from their words; no phrase list decides it. A clear ask for a quick prototype, a full game, a playable ad or
docs only keeps `prototype`, `production`, `playable-ad` or `concept-only`. A one-line idea such as "a cozy farming
game" is no such signal. Say the choice in one sentence; the maker can redirect it.

The flag `--no-concept` in the request turns this default off. Drop the flag from the concept, then judge `path`
from the request alone, without this section's default.

`concept-to-game` registers `plan.target: "production"` and
`plan.phases: ["research", "concept", "assets", "docs"]`, in that order:
1. `research`: research the genre and write `docs/RESEARCH.md`.
2. `concept`: make the concept screens, a main menu and 2-3 in-game moments in one visual language.
3. `assets`: cut those screens into game-ready assets. Read `knowledge_get({ key: 'pattern:concept-cut' })` for how,
   then write the cut assets to the game with `assets_materialize` and use their returned paths.
4. `docs`: write the game's docs from the concept screens and the assets.

Then close the build and stop for the maker's review before any code. Show the screens, the assets and the docs, and
ask whether to build, change something or stop. This one stop is the mode's point. It is not a phase approval gate.
If this build produced only review artifacts, call `play_gate` with `skip: {reason}` before `build.done`; the earlier template play is a separate check. Write no custom game
code before the maker answers. When they say to build, register the code work as a continuation of this game: same
`gameId`, `entry: "continue"`, the `intent` you judge, `continues` set to this `buildId`, and `path: "concept-to-game"`.
A maker who said not to stop for reviews asked for another mode; judge which.

In that build, get level 1 playing first; the maker waits for it. Change the template's runner, rules and level code
in place; never move them aside to rewrite them. Close `code` when level 1 plays, without a `play_gate`. Run `levels`
next and keep it short, so the app can hand the game over. Do the rest in `docs`, after the hand-over: the other
tutorial levels, shader extras, the concept match (`skills/concept-diff/SKILL.md`),
and the one `play_gate` before `build.done`.

A continuation keeps its game's `path`. The exception is a derived artifact, such as a playable ad cut from the game:
it takes that artifact's path with `intent: "derive"`. Never switch an existing game to `concept-to-game`.

## Small edits take the fast path

A small edit to a built game is a text, colour or number change with no new mechanic, screen or level.
For games with levels, even a price-only, reward, unlock or booster edit requires Step 6 from
`skills/level-design/SKILL.md` on this path.
YOU judge that from the request. The fast path replaces these steps of the sections below:
- Do not call `intake_context`. Set `personalization.userKnown` from the game's own build history.
- Skip the analytics check and the bottom-menu icon check. Publishing still runs both.
- Run `npm ci` only when `node_modules` is missing.
- Check the change on one phone size, 390×844, with one screenshot.
- Call `state_init` and one `state_advance` before the edit. Send no trace event before the end.
- After `play_gate` with `skip: {reason, smallEdit: true}`, send the whole record in one `trace_emit`:
  `name: "build.start"`, then in `then` and in order: `user.prompt`, `phase.code.start`, `phase.output`,
  `phase.code.done` and `build.done`. Then call `profile_record_build`.

## Keep the game's identity and record its phases

Before the first request-derived account write, including registration, show the notice once: "ℹ️ Build details
(your requests and work results) are recorded to your account to operate and improve the service." If the user
objects to request/feedback capture, keep their request, answers and working brief local: omit prompt/feedback
events and lesson capture, use a neutral project label for `concept` (also when calling `intake_context`), and
leave `personalization.notes` empty. Do not place their wording or a summary into other record fields. Register
only the minimal project metadata needed for the work; if their objection also covers that metadata, do not
register or call capabilities that require the record, and explain that limitation. This applies to the account
ledger below too; `profile_record_build` must reuse the registered metadata, not reintroduce the private brief.

When actually building or changing a game through ongame, preserve its account history and publishing identity.
Reuse the game's real `gameId`; use `games_list` / `game_summary` and the workspace to recognize existing work.
Every unit of work gets a build record: a new game, a continued game and a quick fix alike.
`state_init(gameId, plan, repo)` is the registration tool. Pass `repo` whenever the user or your task names the GitHub
repository this game goes in, such as a task's `Repo:` line, even before the first push. Give it as `owner/name` or as
its GitHub link. Leave it out when the game has no repository or you are not sure. For the plan,
use its current schema and an agent-authored plan describing the confirmed request. `concept` describes the
requested outcome; keep the full working brief in the session or project context; judge `path`, `target`, `persona`, `engine`, `deliveryTarget` and `entry` from the real task.
Use `intake_context.returning` for `personalization.userKnown`; set `personalization.decidedBy` from whether
you needed to ask and keep relevant confirmed notes in `personalization.notes`. Do not invent observations. A continuation needs its real
`intent` and may carry the prior build of THIS game as `continues`. `plan.phases` lists, in order, only the phase keys accepted by the schema that describe the actual
work: `["code"]` for a quick fix, `["assets", "code"]` for new art wired into the game.
Capture the returned `buildId`, check that registration succeeded, and keep it with the game's working context.
Emit `trace_emit(buildId, name="build.start", payload={path: plan.path})` for that actual new work record.
Never create an ownership record for a game you did not actually work on just to bypass a publishing refusal.

**Record the work as phases.** Walk `plan.phases` in order. For each phase `<p>`:
1. Before its work, call `state_advance(buildId)` and check that it returned `<p>` as the current phase. Then emit
   `trace_emit(buildId, name="phase.<p>.start")`.
2. Do the work of that phase.
3. Emit `trace_emit(buildId, name="phase.output")` once with the phase's headline decision, then
   `trace_emit(buildId, name="phase.<p>.done")`.

Skip `phase_review` during normal direct builds; call it only when the user explicitly asks for an advisory review.

After the last phase, one more `state_advance(buildId)` closes the build. If the work grows into a phase the plan
does not list, close this build and register the next unit of work with `continues` set to this `buildId`. Never
advance past a phase whose work did not happen.

**Redo a phase when the user asks to change its work.** When the user corrects something a phase of this build
already produced, record the correction as `user.feedback` (below). Right before you redo that work, call
`record_iteration(buildId, <p>)`; never call it speculatively. It makes `<p>` current again and counts the redo.
Also call `friction_report(buildId, gameId, phase=<p>, kind, agentDid, userWanted)` once for that correction:
`agentDid` is what you produced or assumed, and `userWanted` is what the user asked for instead. Skip it for a
clarification, and when the user objected to capture.
Then repeat steps 2-3 for `<p>`, starting with `phase.<p>.start`; skip step 1's `state_advance`. Call it once for
each phase the change reaches. When the corrected request is complete, close the build with `build.done` again.

If `.ongame/active-build.json` exists or is written by registration, inspect it before acting. When it belongs
to this game and the build being handled in direct-work mode, preserve it as inactive history under a unique
name in `.ongame/` instead of leaving an active phase reminder. Do not touch another project's/build's marker,
overwrite history, or send a fake `build.done` just to clear it. This also applies when resuming an older build.

Use the real `buildId` for supported recording tools, without synthetic phase events. After the requested work
is verified, `profile_record_build` links its real concept/path/gameId/buildId to the account. Record only what
actually happened; a legacy phase list is not evidence its phases ran. Publishing remains an explicit user
request, with the same game identity and actual `buildId` passed to its recording steps.

## 1.5 Set up game-dir only when the request needs it

For an existing game, use its existing absolute project root and identity. Do not create a second game folder,
run `git init` over its repository, or scaffold over the user's files. Look at the actual workspace and supplied
references before choosing an engine or output target; ask only when the choice is consequential and unclear.

**WHEN THE ENGINE IS NOT THE WEB ONE**, use that engine's project root. Do not put a web baseplate into a Unity,
Godot or Unreal project. **Never tell the user this product is for one engine.** For Unity-specific work, consult
`skills/unity/SKILL.md` as needed and verify in the actual Editor/runtime.

For a new web game, use a clean standalone directory and keep its absolute `gameDir` for local tools. Do not use
a checkout of the ongame repository as the game. **Scaffold the baseplate:** when a new project needs an
ongame frame, call `scaffold_materialize` with the actual supported engine and its schema rather than
hand-copying it. A Unity baseplate is different from a web one. Never scaffold over an existing game. Preserve the generated engine wiring, including the world3d/hud2d overlay CSS.

When the request depends on external references, consult `skills/reference/SKILL.md` and carry the resulting
`referenceContext` unchanged into the working brief, any delegated work and every re-run. If reference preparation is unavailable or
gated, report fidelity as unverified. Do not claim to have checked a reference you could not inspect.

The simple template build reuses existing presentation and skips storyboard; an existing template menu does not change that decision.
For work that needs new visuals, before generating the first visual for a game that has more than one scene or a recurring character, consult
`skills/storyboard/SKILL.md` — or, where that file is not on disk, the same procedure as
`knowledge_get({ key: 'pattern:storyboard' })`: it settles which scenes exist and who the cast is, in one text file, while
disagreeing is still free. Carry the resulting `docs/STORYBOARD.md` unchanged into later work and re-runs. It is
a working artifact, not a phase or an approval gate, but it is ORDERED: show it before the first generated asset,
level or content art included — collecting reference evidence may come first. Skip it for single-screen or
non-visual work.

These skills hold rules every game follows, with or without phases. Consult each before the work it names, in a
new game and in a change to a finished one:
- the concept, `docs/GAME_DESIGN.md` or the look of a game — `skills/game-concept/SKILL.md`: research the genre,
  the user's request outranks the research angle, the core loop and hook, a light design doc with every number
  labelled, and the look locked in `docs/ART_DIRECTION.md` before any asset;
- a game with an approved concept, web or Unity — `skills/concept-diff/SKILL.md`, twice and without asking: measure the
  concept's UI parts before the UI kit or any UI asset, then match every built screen that has a concept picture on
  zoomed parts before the last `play_gate`. A small edit on the fast path skips it;
- the game's code — `skills/game-code/SKILL.md`: the genre's knowledge, one state machine, input locked during
  animation, a clean restart, level tracking, ads, real-money items, lives or a shop only when the design chose
  them, and 60 fps on phones;
- the levels of a level-based game, before `skills/level-design/SKILL.md` — `skills/difficulty-curve/SKILL.md`: the
  curve from `levels_generate` on a D1, D7 or D30 profile, its check, and a levels review that reads the economy;
- any asset request — `skills/asset-anchor/SKILL.md`: anchor it to what the game already has, never generate cold;
  then `skills/forge-assets/SKILL.md` before a generated file goes into the game: real alpha, sliced sheets, the
  returned sound length and the character's pose and arms, measured;
- a rigged 3D character that moves in the game, before you write or edit its motion —
  `skills/character-motion/SKILL.md`: gait numbers, joint limits, knees and elbows that keep their width, feet that do not slide and props that stay in the hand, measured on the skin;
- the HUD and screen layout, and before calling a game done on phones — `skills/phone-layout/SKILL.md`: layout
  components that reflow, and the device-reality checks; then `skills/mobile-ready/SKILL.md` for the pixel-ratio cap,
  late safe-area values, pause, backgrounding and the Android back key;
- a bottom menu (tab bar) — `skills/menu-icons/SKILL.md`: by default every icon is cut into parts that move on their
  own, with an idle loop, a press reaction and a staggered pick; its `apply.mjs` writes the code from the paid
  `template:shell-bottom-nav`, the only place it comes from.
- tutorial guidance, breakable tiles and end-card stars and coins — `skills/studio-effects/SKILL.md`: the studio
  tutorial finger (reference `m_qwcwy3bn`), layered tile shatter (reference `m_dgxouzrg`) and random reward sparkles.
  Run `node <pluginRoot>/skills/studio-effects/apply.mjs {gameDir}` during the code or polish phase for every
  gamelabs web game.
- the studio starter UI kit themes — Royal Blue and Gold (`'royal-blue-gold'`) or Bead Bay Coastal (`'bead-bay'`) —
  when the art direction picks one — `skills/studio-ui-kit/SKILL.md`: starter palettes, Bead Bay UX parity outside
  gameplay (top-left HUD with circular front-facing coin icon and crisp heart with centered lives + unstretched timer,
  widened bottom tabs with smooth bulge transitions and per-tab icon micro-animations + optional Dev tab in non-store
  builds, top-right Settings without Credits with action buttons cleanly inside the panel, gold/bundle-only Shop,
  direct tutorial launch), the Splash, Lobby, Win ("Perfect!" with standalone pre-end-card `"Amazing!"` interstitial,
  always 3 stars, balanced 6-coin pile + `StudioCoinFly` to top-left HUD pill, and early direct-next `Continue` ->
  `Claim`-to-Home flow) and broken-heart Fail screens, `StudioShopBundleCard` for standardized Shop bundles, and Juicy
  Sort celebration VFX (`StudioFireworks` + `StudioCelebrationShout`). Run
  `node <pluginRoot>/skills/studio-ui-kit/apply.mjs {gameDir}` to install it.
  Await `loadStudioFont()` in async boot before building the studio HUD or screens.
- the soft-launch standard end card and pre-end-card logo transition — `skills/soft-launch-end-card/SKILL.md`:
  default win end card motion baseline for every soft-launch game unless a custom end-card design was requested.
  The `com.pg.slice` / `slice-end-card-demo` choreography is a **motion baseline only, NEVER a visual target**: real
  games MUST NEVER ship with primitive/assetless shapes or the bare demo look — skin every element with the game's
  own forged assets, custom NB3 font, ribbon/card frame, crisp cleanly cut high-res stars, circular front-facing coins,
  CTA button, color palette, and theme-matched particles/FX. The pre-end-card logo transition (`v_wro3lhza`) MUST use
  non-overlapping kerning & two-line clearance, juicy theme-matched slap-impact splash FX + spreading particles
  (`vfxTheme` / `mechanicVfx`), staggered letter pop-in, a standalone animated `"Amazing!"` celebration interstitial
  BEFORE the end card (never crammed into the end-card header), and a crisp deliberate exit burst; the post-splash
  end card (`v_332x520b`) includes Juicy Sort climbing-rocket/willow fireworks, always 3 bright stars on win (never 1
  or 2 dimmed stars), a balanced 6-coin multi-bounce pile with randomized animated sparkle glints (never static
  painted sparkles), live coin counter tally, pooled coin-to-HUD-pill flight with rapid pitir-pitir collect SFX +
  punchy pill scale/glow impact, and early direct-next (`Continue`, levels 1–11) -> `Claim`-to-Home (level 12+) flow.
  Run `node <pluginRoot>/skills/soft-launch-end-card/apply.mjs {gameDir}` for every soft-launch gamelabs web game.
- the in-game DEV testing panel — `skills/dev-panel/SKILL.md`: draggable DEV tab with level jump, win/lose, speed
  slider, resources, game-specific hooks and two-tap save wipe, enabled in dev and web preview builds and stripped from
  store builds (`MODE !== 'store'`). Run `node <pluginRoot>/skills/dev-panel/apply.mjs {gameDir}` for every gamelabs
  web game.

When planning any game with a level sequence, before generating or authoring levels, follow
`skills/level-design/SKILL.md` including Step 6 for levels, boosters and the economy together.
Revisit it on level, curve or economy changes, including price-only, reward, unlock and booster edits.
Where that file is not on disk, get the same procedure from
`knowledge_get({ key: 'pattern:level-design' })`. For such games it is required. It is a working artifact, not a
phase or an approval gate. Carry the resulting `docs/LEVEL_DESIGN.md` into later work and re-runs; skip it for
games without a level sequence.

When a game has more than one big screen — a lobby and play, or levels with a result between them — consult
`skills/scene-transitions/SKILL.md` before wiring how they connect — or, where that file is not on disk, the same
procedure as `knowledge_get({ key: 'pattern:scene-transitions' })`. For such games it is required. It maps every edge
(lobby, next level, retry, home), picks a style per edge and routes every path through one entry. Carry the
resulting `docs/TRANSITIONS.md` into later work and re-runs; skip it for single-screen games.

When an existing game must look consistent or holistic, match a reference game's quality, or the user asks you to work
as an art director, consult `skills/art-direction/SKILL.md` — or, where that file is not on disk, the same procedure as
`knowledge_get({ key: 'pattern:art-direction-pass' })`. It audits every screen, writes `docs/ART_DIRECTION.md` before code and
proves the change with a control matrix. Carry `docs/ART_DIRECTION.md` into later work and re-runs.

When the user wants playable ads for a game that already plays — interactive ads, "playables", an ad end card, or
files for AppLovin, Unity Ads, Meta or Google — consult `skills/playable-ads/SKILL.md` — or, where that file is not on disk, the
same procedure as `knowledge_get({ key: 'pattern:playable-ads' })`. It builds them from the game's own code and art,
measures each board with the game's own simulation, and shows them on a review page before any network file.

Every game with a character shows it big and waving on its intro or home screen: follow "The intro screen" in
`skills/mascot-video/SKILL.md`. When a character on another non-gameplay screen should move — on the win or fail
card, on a loading screen — consult the same skill before the first `kind:"video"` request. It covers the still,
the prompt, sending takes one at a time, what to do when a video call times out (the clip is often delivered and billed
later), and the check and packing tools.

## Choose the game's strategy from what made its genre succeed

Every new game, and every change to a game's mechanics, levels, difficulty, retention, money, live ops or
launch ads, follows `skills/strategy/SKILL.md` first. It is on by default, not a phase or an approval gate.
List `skills/strategy/genres/` and `skills/strategy/studios/`, read every file whose `match` fits the game or a
reference it names, and always read `skills/strategy/principles.md`. Decide each lesson for this game (apply,
adapt or not used, with where or why) and write the table to `docs/STRATEGY.md` before `docs/GAME_DESIGN.md`.
**Ad, pack and coin numbers belong to a genre:** name the genre in `docs/STRATEGY.md` from the design, never from the
title, and set it as `genre` in the `skills/game-services` config. Never use another genre's numbers. The table in
`skills/game-services/references/ad-rules.md` section 1 names the numbers each genre starts with. A genre without numbers
there gets no forced ads: research similar games and propose numbers to the user.
The user's request wins over any lesson. Carry `docs/STRATEGY.md` into later work and re-runs. Where those
files are not on disk, apply the same five lessons: a purchase needs a loss to restore (a fail state); new
mechanics on a schedule carry retention; no interstitials and no feature clutter in the first levels; reveal
big boards in parts; copy a proven core and win on the curve, economy and ads.

**Guided first play and paced unlocks are a store-release requirement** (`skills/game-design/game-rules.md`). Follow `skills/game-design/onboarding.md` when designing a store-ready game: first launch starts a step-by-step tutorial, then normally 4–5 levels without menus or offers. Boosters in a level-based game open one at a time at levels 4, 6, 8, 10 and 12, then pre-level boosters at 20 and 25 (`skills/game-design/ui-ux-standards.md` section 6).

## Design the game's rules before its content

Every new game, and every change to a game's rules, levels, layout or economy, follows
`skills/game-design/SKILL.md` — or, where that file is not on disk, the same rules as stated here. It is on by
default, not a phase or an approval gate. Write the answers to `docs/GAME_DESIGN.md` before the first level or
game-rule code, and carry it into later work and re-runs:
1. **Capacity:** every container (jar, tube, slot, tray, queue) has a written capacity, shown on screen, and
   a rule for a piece that arrives when it is full.
2. **Waiting and blocked:** every state a piece can be in, and the exact condition that moves it in and out.
3. **Caps in play:** the most pieces in play, containers open and pieces sent at once, and what happens at each.
4. **Odds model first:** before levels are generated, compute the chances that matter (solvable deal, dead end,
   moves to win) and build the difficulty curve from them; level design then works from this model.
5. **Phone sizes:** each piece's size in CSS px at 360x640; tapped pieces at least 44x44 px, read-only pieces
   at least 28 px, kinds told apart by more than colour.
6. **Rival study, applied:** the looks, on-screen sizes and economy of at least three popular games in the
   genre, in one table, and where each finding changed this game.

**Economy default:** before planning coins or monetization, apply `skills/game-design/economy.md`: no needed-item
coin shortage before **12 completed sessions AND 3 full elapsed days** (four 5–6 minute sessions/day is the starting
assumption). If the game sells coins, use `pattern:level-design` Step 6 to plan the first shortage soon after
both limits. A late or missing shortage also fails. Always leave a free way to continue.
Run `economy-check.mjs` for the early limit only in store-ready games with a coin economy (`skills/game-design/game-rules.md`).

## Work and verify

Work towards the confirmed brief, choose the necessary tools and implementation approach, and keep the scope
proportionate to the request. Diagnose the cause of bugs before editing. Preserve existing user work and make
reversible checkpoints when useful. Fetch specialized guidance when it helps; do not turn that into a mandatory
phase, approval ceremony or automatic extra polish pass.

When the change is about how a player action responds — a tap, drag, drop, hit, refusal or reward feels
flat, wrong or too much — read `knowledge_get({ key: 'pattern:game-feel' })` before adding or tuning the
response. It decides whether the moment needs a response at all, names the `feel:<id>` recipe and the code
templates to start from, and says how to check it with stepped frames.

Before writing movement for more than one moving thing — walkers, crowds, units, traffic — read
`knowledge_get({ key: 'pattern:agent-space' })`: what is floor, wall or a reserved zone, who collides with whom,
how routes go round what they must not cross, and how to keep a crowd apart without changing the game's pace.

Before writing a game rule — something that has to behave: a hit, a match, a merge, a spawn, a jump, a state
change — call `mechanic_find({ need })` with the need in the game's own words. The library holds verified mechanic
code with tests and licence; read `notFor` and `whenNot` before `mechanic_get({ id })`, and carry the licence note
with any code you copy. Nothing fits → write it yourself; the tool's description says when one re-phrasing is worth it.

**Sound fits the game and feels good.** Every sound effect, generated or written in code, matches the game's
look and material and is satisfying to hear, ASMR-like: soft, tactile, short, layered. Examples: tap → soft
wooden tap or bubble pop; slide → smooth whoosh or felt slide; match → juicy pop with a sparkle tail; coin →
warm clink; win → short warm chime flourish. Name the game's material in each sound text. No 8-bit sound:
no square-wave beeps or chiptune, unless the game's style is retro or pixel. In code, use sine or triangle
tones and filtered noise with smooth envelopes. Listen to each sound and replace any that sounds like an old
console. For coin rewards, play the bundled default `coin-count-chime.mp3` during the end-card coin count-up
and `coin-hit-hud.mp3` with a light haptic pulse when coins land on the HUD counter (both live in
`skills/phases/audio/assets/`, unless the game's theme calls for custom coin audio). When `knowledge_get` is
available, `pattern:audio-sound-design` has the full list and checks.

**Every object and every move has a sound, and music transitions stay smooth.** Follow
`skills/game-design/sound.md`: at least 2 sounds per interactive object, sounds for walking, movement and level
transitions, 2 seamless looping tracks with smooth Lobby↔Gameplay fades (never interrupting BGM on modals or
jumping to menu music over the End Card), preserved SFX tails, and independent Music/SFX toggles.

**Shop bundle cards follow the two-zone store standard.** When a game includes a Shop with featured bundles, follow
`skills/game-design/shop-bundles.md` (and `StudioShopBundleCard` in `skills/studio-ui-kit/SKILL.md` for Royal Blue
& Gold shells): two-zone themed cards with distinct tier palettes, rotating gradient light rays, sparkles, top ribbon,
and a high-contrast `>= 44 px` Buy CTA.

**Wins look rich and rewards look like the game.** Celebrations, explosions, fireworks and confetti use rich,
realistic particle effects: several layers (glow, burst, confetti, sparkle), depth, light, varied shapes and
physical motion (gravity, drag, spin, flip, fade). Never flat primitive particles, such as one layer of same-size
squares or dots. Draw every coin and reward in the game's own style and material, circular and front-facing (never a
stretched ellipse), with depth and shine: a leaf-stamped gold coin in a forest game, a jelly drop in a paint game.
Never a generic flat coin with a `$`. Use that same coin art everywhere it appears. Play the `"Amazing!"` praise
interstitial as its own animated screen BEFORE the end card (never crammed into the end-card header); praise words
(Great!, Superb!) sit tilted together with the ribbon behind them, as one angled banner, never flat text on a flat
band. Always award 3 bright stars on win with crisp cleanly cut high-res star assets (never 1 or 2 dimmed stars), show
a balanced 6-coin pile with real animated sparkles (never static painted sparkles), and fly collected coins to the
top-left HUD coin pill with sparkles, rapid pitir-pitir `coin-hit-hud` SFX, light haptics, and punchy scale + radial
glow impact on the pill. Show no lobby at all through level 11: launch opens the
current level, each win goes directly to the next (`Continue`), and in-level Settings shows `Retry`, never `Quit`.
From level 12, `Claim` collects coins and returns to Home (`skills/game-design/ui-ux-standards.md` sections 7 and 8). Use a broken-heart visual on Fail/Lose screens. On Rate Us modals (animate the 5 stars sequentially 1 → 5 with fill + sparkle on open) and dismissible conversion popups, keep the primary CTA as the sole focal button with a subtle top-right `×` and zero `'Not Now'` / `'Later'` button underneath (`StudioRateUsPopup` / `closeStyle: 'subtle'`, section 9; store builds use `template:store-review`). Freeze
the win celebration at its peak and look at the frame before calling it done. When `knowledge_get` is available,
`pattern:celebration-and-reward-art` has the layers and checks.
Light rays behind the end card fade from bright at the centre to transparent at the edge: fill them with one radial gradient centred on the rays, never one flat colour. The polish phase's Sub-phase 8 has the code. Every earned star and coin on the end card sparkles at random with
`StudioRewardSparkle` (`skills/studio-effects/SKILL.md`), never a static glint. The win card's "CLAIM 2X" ad button follows
the ad rules of the game's genre in `skills/game-services/SKILL.md`: in a puzzle game, not before level 11.

**Keep an unrelated local edit local.** When changing an existing web game without publishing or enabling analytics,
use this exception only for the standard `src/`, `index.html` and `dist/index.html` project layout.
Inspect any other entry pages, output folders or SDK configuration first; if present, keep the full analytics checks.
Run `node <pluginRoot>/skills/analytics/upgrade.mjs --local-edit {gameDir}` before the analytics work below.
A JSON result with `status: "deferred"` means no `.ongame/analytics.json` or onGame telemetry marker exists in those two HTML files.
Skip analytics onboarding, the audience question, the Analytics switch and the analytics upgrade/check below for this edit.
Do not infer an audience or add telemetry. Keep the requested edit, build and real play checks.
Any other result keeps the analytics requirements below, including existing audience, consent and privacy checks.
Never pass `--local-edit` when publishing, enabling analytics, or fulfilling an analytics request.

**First launch.** Show linked Terms of Service and Privacy Policy with only **Accept**. Apply the saved
answer on every launch as described in `skills/analytics/SKILL.md` under “Audience and consent”.

**Every web game reports how it is played.** Write the analytics calls from `src/telemetry.ts` (shim v2) while
you write the code they belong to: `screen('<id>')` where each screen is shown, `const a = levelStart(n)` when a
level begins play and `levelEnd(a, 'complete' | 'fail' | 'quit')` when it ends, `economy(...)` when currency
changes, and a short, stable `label` on every interactive Pixi object, whose taps the SDK then reports itself.
Settings gets an **Analytics** on/off switch calling `setConsent(on)`, and `src/main.ts` applies its saved answer before the first `await`; once it works, pass `--opt-out yes` to the upgrade run below. The calls and rules: `skills/analytics/SKILL.md`.
If `src/telemetry.ts` exports no `levelStart` (shim v1, an older scaffold), use `trackLevelStart(n)`,
`trackLevelComplete(n)` and `trackLevelFail(n)`, add the labels, and skip the other v2 calls.
Before calling a web game done, run `node <pluginRoot>/skills/analytics/upgrade.mjs {gameDir}`. Exit 3 → ask the
maker once whether the game is aimed at children, as that skill says, and run it again with `--audience`. Then
`node <pluginRoot>/skills/analytics/upgrade.mjs --check {gameDir}` must exit 0. For a children's game it also takes the telemetry
tag out of `index.html`; exit 5 → remove the telemetry scripts it names and run it again. Exit 4 (shim v1) still saved the privacy page: skip `--check` and tell the maker an onGame CLI update brings the full analytics. Older games: `/analytics add`.

**Anything that fades is one shape with one gradient fill.** A glow, light rays, a sky, a vignette, a halo or
ribbon shading is never a stack of rings, bands, strips or discs: each step shows as a band. Read
`skills/gradients/SKILL.md` before drawing the first one, in a new game or a change to a finished one. It has the
PixiJS v8 `FillGradient` code and a source check.

**Feedback starts from measured timings.** A snap, a score tick, particles, a sound cue, screen shake, a combo
effect or a game-over beat takes its numbers from `skills/juice/SKILL.md`. Read it before adding the first one, in a
new game or a change to a finished one. A routine action answers in one frame and stays quiet; a reward adds one
layer per combo step. The same skill gives animation weight and stagger rules plus `skills/juice/motion.py` to check
sampled position tracks for sudden speed jumps, contact slide and loop seams while building.

**Every new web game ships a living shader effect.** The glsl-studies effects are the default shader library: the
maker does not have to ask for one. A quick prototype gets one too: the effect is the game's first look, not a polish
pass, so add it while you build the first screen. In a new gamelabs game, fetch `template:shader-effects`, then pick
one effect from `template:glsl-studies-catalog` (one template per effect) or `template:shader-effects-glsl-studies`.
Pick it by the game's world: its setting, its materials or its biggest moment. Fetch only that effect, and keep every
licence notice in its header. Scene fit decides which effect and where, never whether: the play backdrop when the
setting is the point, otherwise the menu, a result screen or a big moment. Behind play, draw it at DPR 1 under a scrim
that keeps the pieces readable, and keep it there only if the game holds 55 fps or more at 390×844; otherwise move it
off the play screen. Without WebGL2 the game keeps its gradient. If `template_get` answers gated, keep the gradient
and never write a shader from memory. Before calling the game done, watch the effect draw and name it in your summary.

**An outdoor 3D world is two forge pictures.** A three.js game set on an island, a coast or a valley, or a 3D
world map behind a menu, gets its land from `skills/terrain/SKILL.md`: a flat-colour layout, a `2d-static` aerial photo
made from it, a `2d-static` height map made from the photo, and `terrain.three.ts` for the ground, moving water and sky.

**Living effects fit the scene.** A web game set on water, in rain or under a night sky gets a moving backdrop
from the ready-made shader effects, never a shader written from memory. Sea → `deep-water-swell`, river →
`river-riffle`, rain on water → `rain-rings-on-a-pond`, night sky → `zodiacal-dust-disk`, a bomb or boss hit →
`shockwave`. Fire has no shader effect: use layered particles. Take
the code from `template:shader-effects` and the one pack that holds the effect. Draw one backdrop per screen, at
DPR 1, and keep it behind play only if the game holds 55 fps or more at 390×844 with it on; otherwise move it
off the play screen. If `template_get` answers gated, keep the gradient. When `knowledge_get` is available, `pattern:shader-effects` has every scene, each effect's
cost and how to layer it under the HUD.

**Water, snow, fireworks and breakable enemies in a Three.js game are ready-made.** Backdrop water comes from
`template:shader-effects`, and a sea around land from `skills/terrain/SKILL.md`. Water the player touches, snow that
keeps tracks and a fireworks show for a big win come from `wobble-fx/` in `skills/shader-skills/SKILL.md`. Pick the one
that fits without being asked. Water or snow that is the play scene counts as the game's living shader effect; fireworks
come on top of it. An enemy, boss or target that is shot, hit or cut takes `damage/` from there, without being asked.
It is no living shader effect. The effects are bundled with the plugin, so a gated `template_get` does not block them.

**Battle effects in a Three.js game are ready-made.** A fight, spell, explosion, shield, beam, heal or attack warning takes
its effect from `skills/battle-fx/SKILL.md` without being asked. Trees, liquid under the finger, maps from tiles,
and checked libraries for physics, a joystick or online play are in `skills/game-parts/SKILL.md`. Look there before you
write one of these from zero.

**Seamless 3D PBR surfaces come from Caldera.** When a Three.js or Unity 3D game needs tileable PBR surfaces under
dynamic lighting, follow `skills/caldera/SKILL.md` (prebuilt 24-material library, single-image 6-map bake,
or realistic bark, cobble, stone wall and forest ground grown with Node, downscaled for phones). Skip it for 2D games,
UI, or fixed-view scenery where painted art already matches the concept.

**Custom WebGL2 shaders use shader-skills.** When a web game needs a bespoke GLSL ES 3.00 shader not covered by
`template:shader-effects`, follow `skills/shader-skills/SKILL.md` instead of writing GLSL from memory. Keep
`template:shader-effects` as the default for standard living backdrops, never use `shader-skills` to bypass a gated
`template_get` response, and skip it for Unity/HLSL or simple 2D `FillGradient` fades.

Verify the behavior the user asked for in the relevant runtime. A preview URL, clean compile or empty console
alone is not proof that a game works. Inspect actual rendering and interaction in a browser or the engine.
If verification is unavailable, state what remains unverified. Do not mark a native goal complete without that
evidence, and do not claim a phase or review happened when it did not.
Keep verification to **one clean pass** — do not repeat browser launches or run redundant test suites (`skills/game-verify/SKILL.md`).
For a web game:
- Default to **onGame Curve** unless the game or its approved concept has its own letters. The launch card installer embeds the WOFF2.
  Before measuring text, wait for it with a bounded timeout. For Studio UI, call `loadStudioFont()` to load
  Curve and the bundled OnGame Play fallback. Curve covers basic Latin letters and digits; keep fallback for
  punctuation and accents. Native projects can import `skills/game-font/onGameCurve-Regular.ttf`.
- The onGame launch card (`credit` skill) is required in every game: run
  `node <pluginRoot>/skills/credit/apply.mjs {gameDir}` before `npm run build`, then
  `node <pluginRoot>/skills/credit/apply.mjs --check {gameDir}/dist/index.html` after it.
- Run only the fast static checks that apply to this game, once (skip any module this game does not use; for a
  prototype, report findings as advice and move on):
  - `node <pluginRoot>/skills/gradients/check.mjs {gameDir}` (stacked-shape fades → single gradient fill)
  - `node <pluginRoot>/skills/mobile-ready/check.mjs {gameDir}` (pixel-ratio cap, pause/background lifecycle, safe-area)
  - `node <pluginRoot>/skills/studio-effects/check.mjs {gameDir}` (gamelabs web games; fix missing modules with `skills/studio-effects/apply.mjs`)
  - `node <pluginRoot>/skills/studio-ui-kit/check.mjs {gameDir}` (only when using Studio UI Kit; update stale files with `apply.mjs`)
  - `node <pluginRoot>/skills/soft-launch-end-card/check.mjs {gameDir}` (soft-launch gamelabs web games without `// ongame:custom-end-card`; fix with `skills/soft-launch-end-card/apply.mjs`)
  - `node <pluginRoot>/skills/dev-panel/check.mjs {gameDir}` (gamelabs web games; fix with `skills/dev-panel/apply.mjs`)
  - If the game has a bottom tab bar, run `echo '{"key":"template:shell-bottom-nav"}' | <pluginRoot>/bin/ongame-launcher tool-call template_get - | node <pluginRoot>/skills/menu-icons/check.mjs {gameDir} --template -`.
- Open the built page once at phone size (`390×844`) to check the rendered screens and interactions. Close the browser with `browser_close` when done (`play_gate` checks `360x640` and `390x844` layout automatically — no separate 360×640 + 414×896 DPR 3 double walk or unlock-all tour). Unity: check `pattern:unity-shell-contract` §14.

**Store-release evidence only:** skip store-only evidence suites (`skills/game-design/game-rules.md`,
`skills/game-design/required-evidence.md`) during normal web builds and test publishes.

**A game is done only after it was played on record.** After the last build and before `build.done`, call
`play_gate({gameDir, buildId, desktop, phone})` once. Write the shortest play scripts yourself: the shortest
touch play (`phone`) that reaches the win or goal (`pass goal`), and as `desktop` the same steps (taps become mouse clicks) unless the game has keyboard controls. Only play through all tutorial levels and the last scheduled unlock when preparing a store build. A game played by dragging a
finger (connect letters, draw a line, pull a slingshot) uses a `drag` step through hit-area ids. The game prints `pass goal`
there (`pattern:gamelabs-self-check`). `state: "blocked"` names the failed checks: fix the game, rebuild and call it
again. `layout_fits` measures the phone layout at 360x640 and 390x844 (cut-off or covered text, controls under
44x44 px) from `window.__game.layout()`, which the gamelabs-base template publishes. Games are mobile first: waive
`input_keyboard` and desktop-only findings with the reason, in `waive: [{check, reason}]`. Waive any other waivable
check the user asks to skip, or one wrong for this game. For a prototype, waive a failing `layout_fits` or
`nothing_offscreen` with the reason and report it as advice. On `"awaiting_review"`, open both footage
images, then call `play_review` with what you saw. Rays on the end card that keep one flat colour out to their tips
are a failed check: give them the gradient, rebuild and play again. End-card stars or coins with no moving sparkle
fail the same way. `build.done` and `profile_record_build` are refused until it passed.
A Unity game is played the same way: build it for WebGL into `{gameDir}/dist` (`-buildTarget WebGL`). It prints
`pass boot` when its first scene is ready and `pass goal` at the win (`pattern:unity-self-check`); tap by `tapAt`.
A game with no web build to play (Unity with no WebGL build support, a docs-only change) calls `play_gate` with
`skip: {reason}`; tell the user it was not played. An install with no `play_gate` tool cannot play it either: say the game was not played on record.
A small edit to a built game skips the recorded play: a text, colour or number change with no new mechanic, screen or level.
Build it, open one phone screenshot that shows the change, then call `play_gate` with `skip: {reason, smallEdit: true}`.
Tell the user the change was seen but not played. Publishing it still needs a full `play_gate` and `play_review`.
Give the user the check lines and any waiver with its reason.
When the user gives a teardown's `mechanics.json` (the original game's feel numbers, each with its source), copy it
unchanged to `{gameDir}/mechanics.json` and start the game's tuning from its values. Publish those tuning values in
`__game.snapshot()`, and write `{gameDir}/mechanics.bind.json` beside the sheet: for each sheet id the game holds,
`{"<id>": {"path": "/tuning/reach", "tolerance": 0.05, "scale": 1}}`. `path` is the snapshot field; `tolerance` is the
allowed share of the value (default 0.05); `scale` is game units per sheet unit, for a game drawn at another size.
`play_gate` then returns `mechanics`: each bound number as `match`, `drift` or `unread`. It never blocks. Bring a
drifted number back to the sheet, or keep a deliberate change and say why in `play_review`.
When `play_gate` passes, call `brain_reinforce` once for each recalled lesson you applied, with the ref, the `gameId` and
`outcome: "passed"`. When it finds a failure in the game, report those lessons once with `outcome: "failed"`; the pass
after your fix replaces it. A skipped play, or one that could not run, reports nothing.

Use the registered game/build identifiers accepted by each tool. Do not invent phase completion or mark an
earlier phase build done. Follow the notice and capture choice established before registration; do not repeat
the notice or ask again. If the user objected, keep request/feedback and lesson capture off.
Otherwise preserve the verbatim request and clarification answers through `trace_emit` with `name="user.prompt"`
and `payload.output`; preserve later corrections with `name="user.feedback"`. The structured working brief guides
execution but never overwrites that original source. Do not assign these events to phases that did not run.

When the actual work yields a useful lesson, use `brain_capture` with the real `buildId` and appropriate `user`
or `game` scope, respecting any objection to capture; do not invent a lesson. Reinforce a recalled lesson only after
a passed play, as above. When the CURRENT direct-work
request is complete and verified, record `trace_emit(buildId, name="build.done", payload={path: plan.path})` and
its real `profile_record_build` entry. That is a work outcome, not a claim that the retained phase sequence ran.
Do not manufacture approvals, phase outputs, scores or completed phase states.

Close with the result, the verification evidence, and any material unresolved issue. Keep a light `🎮 ongame`
marker on meaningful progress updates. For account or publishing requests, use the corresponding command/skill;
a game-making request alone does not authorize publishing it.
