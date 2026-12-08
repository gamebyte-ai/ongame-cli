export const meta = {
  name: 'ongame-build',
  description:
    'Adaptive phase pipeline — each phase is decomposed, fanned out to parallel builders, then criticised until it converges',
  phases: [
    { title: 'Split', detail: 'one agent per phase decides the sub-task decomposition and the acceptance bar' },
    { title: 'Build', detail: 'independent sub-tasks run in parallel waves, one owner per surface' },
    { title: 'Critique', detail: 'fresh-eyes critic measures the merged output and reports back to the builders' },
  ],
};

// args = { plan: BuildPlan, phases: PhaseKey[], buildId, gameDir, pluginRoot, completed?, notes?,
//          models?: { <phaseKey|'split'|'critic'>: model }, criticRounds?: number, maxParallel?: number,
//          split?: 'auto'|'off', target?: string, referenceContext?: string }
// R9: Segment logic moved out of build.js (lives in the mcp segments service).
// The orchestrator filters the segment phases and passes the ALREADY-FILTERED phase list.
// build.js does NOT do any segment filtering here — it only iterates over args.phases.
// R10: completed phases (those unchanged on re-iterate) are skipped.
// The Workflow tool may pass `args` as a JSON-string (a documented pitfall) —
// defensive parse: if it's a string, parse it; if it's an object, use it as is.
const a = typeof args === 'string' ? JSON.parse(args) : (args ?? {});
const plan = a.plan;
const phases = a.phases;
// An empty or blank id is no id: every place below tests for its absence the same way.
const buildId = a.buildId == null || String(a.buildId).trim() === '' ? undefined : String(a.buildId); // cloud-side addressing — state_*/trace_emit/brain_* nesting (server-side phase span)
const gameDir = a.gameDir; // local-side addressing — filesystem write / preview / materialize
const pluginRoot = a.pluginRoot; // ${CLAUDE_PLUGIN_ROOT} — for the skill's absolute path
const completed = a.completed ?? [];
// Gate re-run channel: the orchestrator passes the user's corrections verbatim (free text — the agent composed it).
// Absent → today's behavior (first run / no feedback).
const notes = typeof a.notes === 'string' && a.notes.trim() ? a.notes : null;

// reference_context returns the context; the runner only carries it to every role.
if (a.reference !== undefined) {
  throw new Error('build.js: call reference_context and pass its context as referenceContext');
}
if (a.referenceContext !== undefined &&
    (typeof a.referenceContext !== 'string' || a.referenceContext.length > 131072)) {
  throw new Error('build.js: referenceContext must be a string of at most 131072 characters');
}
const referenceContext = a.referenceContext ?? '';

if (!plan || !Array.isArray(phases)) {
  throw new Error('build.js: args.plan + args.phases required (received type: ' + typeof args + ')');
}

// The skill path must be ABSOLUTE — a workflow subagent cannot reliably resolve a relative path.
// If pluginRoot is not provided, fall back to the skill slash-command form (/ongame:phases:<phase>).
const skillRef = (phaseKey) =>
  pluginRoot
    ? `Follow the instructions in the file ${pluginRoot}/skills/phases/${phaseKey}/SKILL.md`
    : `Follow the instructions in the /ongame:phases:${phaseKey} skill`;

// Per-phase model overrides — DECIDED BY THE ORCHESTRATOR at invoke time (agentic principle: build.js is the
// mechanism, never the decision). Optional `a.models = { <phaseKey>: '<model>' }`; a phase absent from the map
// inherits the session model. The orchestrator composes it from phase weight, build mode, and the user's preference.
// Two reserved keys — `split` and `critic` — set the model for the decomposer and the critic roles.
const models = (a.models && typeof a.models === 'object') ? a.models : {};
const modelOpt = (key) => (models[key] ? { model: models[key] } : {});

// How many REPAIR rounds a phase may take: the first build always happens, and this bounds how many times the critic
// may send it back afterwards (default 2 → at most three build passes). The critic is not a rubber stamp and it is
// not an infinite loop either. The critic is not a
// rubber stamp and it is not an infinite loop either: a phase that cannot satisfy its own acceptance bar in a bounded
// number of rounds is a fact the user has to hear, not something to grind on. 0 disables the critic entirely.
const criticRounds = Number.isInteger(a.criticRounds) ? Math.max(0, a.criticRounds) : 2;
// Decomposition is ON by default — that is the whole point of a runner: an agent decides how the phase splits and the
// independent parts run at the same time. `split: 'off'` is the user's escape hatch (their stated preference outranks
// our default), not ours to take unilaterally.
const splitMode = a.split === 'off' ? 'off' : 'auto';
// Concurrency ceiling. The runtime already caps concurrent agents; this exists so a user who wants a narrower fan-out
// (cost, rate limits, a laptop) gets it, and so the orchestrator can pass through whatever the session is set to.
const maxParallel = Number.isInteger(a.maxParallel) && a.maxParallel > 0 ? a.maxParallel : 0;
// What "close enough" means for THIS request, in the user's own terms — a reference screenshot, a video, a GDD, or
// their verbatim ask. The critic measures against this; without it the critic falls back to the plan's own fields,
// which is weaker but never blocks the build.
const target = typeof a.target === 'string' && a.target.trim() ? a.target.trim() : null;

// Skip phases already completed (re-iterate only repeats what changed).
const toRun = phases.filter((p) => !completed.includes(p));
log(`Phases to run: ${toRun.join(' → ') || '(empty — all completed)'}`);

/**
 * Shared context every role (splitter, builder, critic) needs. Kept in one place because three roles reading three
 * slightly different versions of the same facts is exactly how a build ends up with two truths about itself.
 */
const templateCase = (phaseKey) =>
  plan.entry === 'continue' && phaseKey === 'code' && (plan.path === 'concept-to-game' || plan.path === 'concept-only');
// The runner can have the marker written only with both ids; the builders' prompt and the write test the same thing.
const runnerWritesMarker = Boolean(buildId && gameDir);

const phaseContext = (phaseKey) =>
  `Phase: ${phaseKey}. Concept: "${plan.concept}". Path: ${plan.path}. ` +
  // A phase agent that does not know it is working on an EXISTING game behaves like it is starting one: the code
  // phase scaffolds the baseplate over the user's project, other phases author from scratch what is already
  // there. The plan carries the fact; it has to reach the agent that acts on it.
  // One continuation has no code to protect: the first code build of a concept-to-game continuation. That game has
  // research and concept docs and the cut assets only, so the agent must still bootstrap the engine. The runner cannot see gameDir; the agent
  // reads it and decides.
  (plan.entry === 'continue'
    ? `THIS IS A CONTINUATION of a game that ALREADY EXISTS in gameDir (intent: ${plan.intent ?? 'unspecified'}` +
      `${plan.continues ? `, continuing build ${plan.continues}` : ''}). Do NOT scaffold, do NOT recreate what is ` +
      `there, do NOT overwrite the user's files with template versions — READ the existing project first and ` +
      `work WITH its structure and conventions. Change the smallest surface that satisfies the intent; anything ` +
      `you did not need to touch, leave exactly as it is. ` +
      `ONE EXCEPTION: if gameDir has no game code yet (no engine project: no package.json, src/, Assets/ or ` +
      `project.godot), as in a concept-to-game continuation whose first build made only research and concept docs ` +
      `and cut assets, the code phase DOES ` +
      `scaffold the engine first, then builds on the existing docs and assets without overwriting them. ` +
      `In that case only, build from docs/GAME_DESIGN.md when it exists (a maker who saw the docs first, or a docs-only game). ` +
      `Otherwise build from docs/CONCEPT.md, docs/RESEARCH.md and the assets in docs/ASSETS.md: in a ` +
      `concept-to-game continuation the docs phase writes the game docs from the built game after the first ` +
      `level plays. ` +
      // A template Desktop opened is code, but not the maker's game: the first code build of a concept-to-game or
      // concept-only continuation builds the game on it. Only the code phase acts on this, and a marker file lets a
      // later build tell a game built on the template from the template. Other paths keep the smallest-surface rule.
      (templateCase(phaseKey)
        ? `TEMPLATE CASE: if the only game code in gameDir is a template Desktop opened and this game's own code ` +
          `has not been built yet, the code phase does not scaffold and does not make a minimal edit to the ` +
          `template. It builds the game on that template, keeping its source and save identity, from ` +
          `docs/GAME_DESIGN.md when it exists, otherwise from docs/CONCEPT.md and docs/RESEARCH.md. It wires in ` +
          `the cut assets docs/ASSETS.md lists in place of the template's art; with no such list it keeps that art. ` +
          // The marker must name the build that wrote it; without a buildId no build can tell its own from another's.
          // It is written once, after the phase passes, so a split or failed phase never leaves one behind.
          (runnerWritesMarker
            ? `Do not write docs/TEMPLATE.md during this phase: the runner has it written once, after the phase ` +
              `passes. When docs/TEMPLATE.md exists and does not name buildId ${buildId}, the game was already built ` +
              `on the template: keep the smallest-surface rule. `
            : '') +
          // A game built before the marker existed, or by a build with no buildId, has none. Its code still shows it.
          `With no docs/TEMPLATE.md, the game was already built when its code already uses the cut assets ` +
          `docs/ASSETS.md lists or plays this game's concept rather than the template's own game: keep the ` +
          `smallest-surface rule then too. `
        : '')
    : '') +
  `buildId: ${buildId ?? '(orchestrator did not pass it — state ops will be flat)'}. ` +
  `gameDir: ${gameDir ?? '(orchestrator did not pass it — local file/preview tools need it)'}. ` +
  (target ? `WHAT THE USER IS ASKING FOR (the bar this phase is measured against): ${target} ` : '') +
  (notes
    ? `This is a RE-RUN after user feedback (iteration). The user's corrections, verbatim: "${notes}". Existing ` +
      `artifacts for this phase are the REJECTED version — regenerate them honoring the corrections; do not ` +
      `verify-and-skip. `
    : '') +
  referenceContext;

const TOOLING_RULES =
  `Use the ongame MCP tools (find them via ToolSearch by bare name). The split is by role: ` +
  `orchestration/cloud tools (knowledge_get/knowledge_list/mechanic_find/mechanic_get/mechanic_coverage/forge_request/sound_request/` +
  `trace_emit/state_advance/brain_*) key on buildId=${buildId ?? '(absent)'}; ` +
  `BEFORE YOU WRITE A RULE THAT MAKES SOMETHING BEHAVE — a projectile that bounces, damage with ` +
  `invulnerability, a dash, a jump with tolerance, enemies that spawn in waves or chase without ` +
  `piling up, a board move that resolves — call \`mechanic_find\` with the need in the game's own ` +
  `words FIRST. This holds even when the design is already specified and your task is to implement ` +
  `it: the library is verified code with its own tests, licence and stated limits, and "the spec ` +
  `already says what to do" is not a reason to retype it. Read each candidate's \`notFor\`/\`whenNot\` ` +
  `before fetching; a reasoned rejection is a correct outcome and costs one call. An empty result is ` +
  `also an answer — write it yourself and say in one line why nothing fitted. ` +
  `local file/preview tools (assets_materialize/preview_*/telemetry_inject) take gameDir=${gameDir ?? '(absent)'}. ` +
  `IF AN ONGAME TOOL THIS PHASE NEEDS IS ABSENT, ERRORING OR UNREACHABLE, STOP AND SAY SO — do not do that ` +
  `part yourself from general knowledge and do not report it as done. An answer of 'gated' is NOT this ` +
  `case: that is the product working as designed, so continue and use the documented fallback. Everything else ` +
  `means the capability was never in the room, and work that silently substituted for it produces something ` +
  `that looks like an ongame output and is not one — the user then judges the product by it and nobody can ` +
  `explain the result. Report it as blocked, naming the tool and what failed. `;

const SPLIT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['tasks', 'acceptance', 'evidence'],
  properties: {
    tasks: {
      type: 'array',
      minItems: 1,
      maxItems: 8,
      description:
        'The sub-tasks this phase decomposes into. ONE task is a legitimate answer when the work is genuinely ' +
        'indivisible — but a phase that has independent parts must show them here, because only what appears here ' +
        'can run at the same time.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'label', 'brief', 'owns'],
        properties: {
          id: { type: 'string', minLength: 1, description: 'short kebab-case id, unique in this phase' },
          label: { type: 'string', description: 'a few words, for the progress display' },
          brief: {
            type: 'string',
            minLength: 1,
            description:
              'what this builder must produce and the context it needs — written so a fresh agent that can read ' +
              'the repo needs nothing else from you',
          },
          owns: {
            type: 'array',
            items: { type: 'string' },
            description:
              'the files/directories/areas ONLY this task may write. Ownership must be DISJOINT across tasks: two ' +
              'builders writing one surface is the single most expensive failure in this codebase.',
          },
          after: {
            type: 'array',
            items: { type: 'string' },
            description: 'ids that must finish first. Empty/absent = independent, runs in the first wave.',
          },
        },
      },
    },
    acceptance: {
      type: 'array',
      minItems: 1,
      items: { type: 'string' },
      description:
        'The bar for this phase, stated so a critic can CHECK each line against the artifact rather than judge ' +
        'vibes. Derive it from what the user asked for, not from what is easy to produce.',
    },
    evidence: {
      type: 'array',
      minItems: 1,
      items: { type: 'string' },
      description:
        'The concrete checks that would prove each acceptance line — the command to run, the file to read, the ' +
        'screen to capture. Name real commands/tools, not "verify it works".',
    },
    rationale: { type: 'string', description: 'one or two sentences: why this split, or why it stayed one task' },
  },
};

/**
 * What a builder hands back. Whether the phase was BLOCKED is the builder's own answer in `ok`, read as a field —
 * never a word found in its prose. A word pattern over free text called "the blocked tile in the menu now opens" a
 * tooling failure and missed "could not reach ongame" (audit 2026-10-18).
 */
const BUILDER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['phase', 'task', 'ok', 'artifacts'],
  properties: {
    phase: { type: 'string' },
    task: { type: 'string' },
    ok: {
      type: 'boolean',
      description:
        'false ONLY when an ongame tool this part needed was absent, erroring or unreachable, so the part did not run ' +
        'on ongame. A handoff, an ownership stop or a fixed bug is still true.',
    },
    artifacts: { type: 'array', items: { type: 'string' } },
    handoff: { type: 'string', description: 'What another owner must change, if you had to leave it undone.' },
    blocked: {
      type: 'object',
      additionalProperties: false,
      required: ['tool', 'what'],
      description: 'Only with ok:false: the ongame tool that failed.',
      properties: {
        tool: { type: 'string' },
        what: { type: 'string', enum: ['absent', 'error', 'unreachable'] },
      },
    },
  },
};

const CRITIC_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['pass', 'findings', 'verifiedBy'],
  properties: {
    pass: {
      type: 'boolean',
      description:
        'true only if every acceptance line is met AND you personally saw the evidence. A builder report is not ' +
        'evidence. If you could not check something, that is not a pass.',
    },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['problem', 'fix', 'severity'],
        properties: {
          taskId: {
            type: 'string',
            description: 'the sub-task that owns the fix, when it is clearly one of them — otherwise leave it out',
          },
          problem: { type: 'string', description: 'what is wrong, concretely, with the evidence you saw' },
          fix: { type: 'string', description: 'what the builder must do — actionable, not "improve this"' },
          severity: { type: 'string', enum: ['blocker', 'major', 'minor'] },
        },
      },
    },
    verifiedBy: {
      type: 'array',
      minItems: 1,
      items: { type: 'string' },
      description: 'what you actually ran/read/looked at, with the result you saw. Never what you assume happened.',
    },
    unmeasured: {
      type: 'array',
      items: { type: 'string' },
      description:
        'acceptance lines you could NOT check, and why. An unmeasured line is reported as unmeasured — never as ' +
        'passing and never as failing.',
    },
  },
};

/** One task, when the splitter is off or its answer was unusable. Keeps the runner working, never silently. */
const singleTask = (phaseKey) => ({
  id: 'whole-phase',
  label: phaseKey,
  brief: `Run the entire ${phaseKey} phase as its skill defines it.`,
  owns: ['(the whole phase output surface)'],
  after: [],
});

/**
 * Group tasks into dependency waves. Everything with no unmet `after` runs together; the next wave runs after it.
 * A cycle (or an `after` naming something that does not exist) cannot be allowed to hang the phase or to silently
 * drop work: the remainder is emitted as one final wave and the fact is logged, because a run that quietly executed
 * a different order than declared is exactly the failure this shape exists to avoid.
 */
function waves(tasks) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const done = new Set();
  const out = [];
  let left = tasks.slice();
  // An `after` naming a task that does not exist cannot block the run, but it must not pass in silence either: the
  // splitter declared an order and we are about to run a different one. Say so once, before anything runs.
  for (const t of tasks) {
    const unknown = (t.after ?? []).filter((dep) => !byId.has(dep));
    if (unknown.length) {
      log(`split: task ${t.id} declares after: ${unknown.join(', ')} — no such task, so it runs unordered`);
    }
  }
  while (left.length) {
    const ready = left.filter((t) =>
      (t.after ?? []).every((dep) => done.has(dep) || !byId.has(dep))
    );
    if (!ready.length) {
      log(`split: dependency cycle or unknown 'after' in ${left.map((t) => t.id).join(', ')} — running them together`);
      out.push(left);
      break;
    }
    out.push(ready);
    for (const t of ready) done.add(t.id);
    left = left.filter((t) => !ready.includes(t));
  }
  return out;
}

/** Respect a user-set concurrency ceiling by cutting a wave into serial chunks. */
function chunk(list) {
  if (!maxParallel || list.length <= maxParallel) return [list];
  const out = [];
  for (let i = 0; i < list.length; i += maxParallel) out.push(list.slice(i, i + maxParallel));
  return out;
}

/**
 * The write-ownership contract handed to every builder.
 *
 * The code phase's SKILL defines ONE `writer.lock` per gameDir to stop a zombie duplicate of the same phase from
 * clobbering a live agent. That guard assumes a single writer per phase, so a deliberate parallel split has to state
 * its own version of it explicitly — otherwise every builder in the wave reads a foreign token and stops, and the
 * phase produces nothing while looking like it merely finished fast.
 *
 * The token is per (build, phase, task) and deliberately NOT per round: repair rounds for the same task are the same
 * owner returning, so putting the round in the token would make every repair builder read its own predecessor's
 * token as a foreign one and stand down — the phase would go quiet on exactly the path the critic loop exists for.
 */
/**
 * One builder's result: `report` is the structured answer (the schema makes the runtime hand back an object), `out`
 * its one-line text for logs and the critic. A string is accepted only as JSON — syntax, not meaning — so a runtime
 * that returns the object serialised still counts; any other text has no report, and `raw` keeps it for the reader.
 */
const builderOut = (task, value, raw) => {
  let report = value;
  if (typeof value === 'string') {
    try {
      report = JSON.parse(value);
    } catch {
      report = null;
    }
  }
  if (!report || typeof report !== 'object' || typeof report.ok !== 'boolean') {
    return { task, report: null, out: value == null ? '' : String(value) };
  }
  const out = JSON.stringify(report) + (raw ? ` (builder wrote: ${String(raw).slice(0, 300)})` : '');
  return { task, report, out };
};

const runTokenFor = (phaseKey, task) => `${buildId ?? 'nobuild'}:${phaseKey}:${task.id}`;

const ownershipRules = (task, tasks, phaseKey) =>
  tasks.length > 1
    ? `WRITE OWNERSHIP — you own ONLY: ${task.owns.join(', ')}. ${tasks.length} builders are working on this phase ` +
      `right now, each on its own surface. Do not write, move, reformat or "tidy" anything outside your surface; if ` +
      `your work needs a change elsewhere, say so in a "handoff" field of your summary instead of making it — and do ` +
      `NOT call that being blocked (see the reporting rule below: "blocked" means an ongame tool was not in the room, ` +
      `nothing else). The other surfaces are: ` +
      `${tasks.filter((t) => t.id !== task.id).map((t) => `${t.id} → ${t.owns.join(', ')}`).join(' | ')}. ` +
      (gameDir
        ? `LOCK (this replaces the single-writer.lock procedure in the SKILL for the duration of this split run, and ` +
          `only for it): your lock file is ${gameDir}/.ongame/writer.${task.id}.lock and your run token is ` +
          `"${runTokenFor(phaseKey, task)}". Write "${runTokenFor(phaseKey, task)} <ISO-time>" there ` +
          `before your first write batch and refresh it as you go. If you find a DIFFERENT run token in YOUR task's ` +
          `lock file with a fresh timestamp, another agent owns your surface — stop writing and report what you ` +
          `completed as a handoff. Do not read or write another task's lock. `
        : '')
    : `WRITE OWNERSHIP — you are the only builder in this phase: follow the SKILL's own writer.lock procedure as ` +
      `written. `;

const checkpointRules = (phaseKey, task, tasks) =>
  gameDir
    ? `CHECKPOINT (rollback safety): once THIS phase's own SKILL verification passes (its tsc --noEmit clean, ` +
      `smoke, or file-write check — whatever this phase defines; do NOT wait on any later user-approval gate), ` +
      `commit the game project. Run git with the working directory SET TO gameDir (Bash cwd, or a single-quoted ` +
      `path) — do NOT string-concat gameDir into a 'cd' — e.g. Bash({command:'git add -A && git commit -m ` +
      `"phase(${phaseKey}): <one-line what you produced>"', cwd:'${gameDir}'}). Fail-soft: if git isn't set up, ` +
      `skip silently; never block on the commit. This is a per-phase rollback point so a later phase or a bad ` +
      `re-iterate can't clobber good earlier work. ` +
      (tasks.length > 1
        ? `You are one of several builders in this phase: commit ONLY the paths you own (git add <your paths>, not ` +
          `-A) so a concurrent builder's half-written file never lands in your checkpoint. A commit that fails ` +
          `because another builder holds the index is not an error — retry once, then move on. `
        : '')
    : '';

const results = [];

for (const phaseKey of toRun) {
  // ── 1. SPLIT — an AGENT decides the decomposition and the bar. Not a table in this file: what "independent" means
  //    depends on the concept, the mode, and what is already on disk, and a decision like that belongs to an agent.
  phase('Split');
  let split = null;
  if (splitMode === 'auto') {
    split = await agent(
      `You are planning ONE phase of a game build. You do not implement anything — you decide how the work splits, ` +
        `and what "done" means for it.\n\n${phaseContext(phaseKey)}\n${skillRef(phaseKey)} — READ IT FIRST: the ` +
        `skill defines what this phase produces, and your split has to be a split OF THAT, not of your own idea of ` +
        `the phase. Then LOOK at what already exists in gameDir before deciding (a continuation splits along what is ` +
        `there; a new build splits along what has to be created).\n\n` +
        `Decide three things:\n` +
        `1. The sub-tasks. Find the parts that genuinely do not need each other's output, because those run at the ` +
        `same time — that is the point of this step. Give each one a DISJOINT ownership surface; overlapping ` +
        `surfaces are the most expensive mistake available here, so if two parts must write the same file, they are ` +
        `ONE task, or one comes 'after' the other. Do not manufacture parallelism: an indivisible phase returns one ` +
        `task and says why. Do not split so finely that each builder needs the others' context to make sense.\n` +
        `2. The acceptance bar — what the user actually asked for, in checkable lines.\n` +
        `3. The evidence — the real command/tool/capture that proves each line. A critic will be held to these, so ` +
        `name things that exist.\n\n${TOOLING_RULES}Return only the structured result.`,
      { label: `split:${phaseKey}`, phase: 'Split', schema: SPLIT_SCHEMA, ...modelOpt('split') }
    );
  }

  // The split is an agent's answer, so it is READ defensively: the runtime keys a lock file on each task id, and two
  // tasks sharing one id would share one lock and stand each other down. Duplicates are made unique rather than
  // dropped — dropping loses work the splitter asked for, silently.
  const seenIds = new Set();
  const cleaned = (split && Array.isArray(split.tasks) ? split.tasks : [])
    .filter((t) => t && typeof t.id === 'string' && t.id.trim() && typeof t.brief === 'string' && t.brief.trim())
    .map((t) => {
      let id = t.id.trim();
      if (seenIds.has(id)) {
        let n = 2;
        while (seenIds.has(`${id}-${n}`)) n += 1;
        log(`split: duplicate task id "${id}" — running the second one as "${id}-${n}"`);
        id = `${id}-${n}`;
      }
      seenIds.add(id);
      return { ...t, id, owns: t.owns ?? [], after: t.after ?? [] };
    });
  // A split that came back unusable is not a phase with no work in it. Falling through to one task runs the phase;
  // running nothing would look identical to a phase that finished instantly.
  if (split && !cleaned.length) log(`split: no usable task came back for ${phaseKey} — running the phase whole`);
  const tasks = cleaned.length ? cleaned : [singleTask(phaseKey)];
  // Two builders writing one surface is the failure the ownership split exists to prevent, so an overlap is named
  // here rather than discovered as a clobbered file. It is the splitter's call to fix, not the runner's to override.
  if (tasks.length > 1) {
    const owner = new Map();
    for (const t of tasks) {
      for (const o of t.owns) {
        if (owner.has(o) && owner.get(o) !== t.id) {
          log(`split: WARNING — "${o}" is claimed by both ${owner.get(o)} and ${t.id}; they can clobber each other`);
        } else {
          owner.set(o, t.id);
        }
      }
    }
  }
  const acceptance = split?.acceptance?.length ? split.acceptance : [`The ${phaseKey} phase produced what its skill defines.`];
  const evidenceHints = split?.evidence?.length ? split.evidence : [];
  log(
    `${phaseKey}: ${tasks.length} task(s) — ${tasks.map((t) => t.id).join(', ')}` +
      (split?.rationale ? ` — ${split.rationale}` : '')
  );

  // ── 2/3. BUILD → CRITIQUE → BUILD … until the critic passes or the rounds run out.
  const rounds = [];
  let pending = tasks;
  let verdict = null;
  let round = 0;
  // The RESOLVED verdict, not the critic's own tick: a pass with open findings or unverified lines is not a pass,
  // and the gate below has to read the same rule the loop applied.
  let passed = false;

  while (true) {
    const priorFindings = round > 0 && verdict ? verdict.findings ?? [] : [];
    const priorUnmeasured = round > 0 && verdict ? verdict.unmeasured ?? [] : [];

    phase('Build');
    const outs = [];
    for (const wave of waves(pending)) {
      for (const group of chunk(wave)) {
        const done = await parallel(
          group.map((task) => () =>
            agent(
              `Run YOUR PART of the ongame ${phaseKey} phase.\n\n${phaseContext(phaseKey)}\n` +
                `${skillRef(phaseKey)}. Write the output files under gameDir.\n\n` +
                `YOUR TASK (${task.id} — ${task.label}): ${task.brief}\n\n` +
                // A repair round re-runs a builder that already reached the end of the skill once. On a single-task
                // phase that end includes the phase's own closure, so a second pass advances the state machine a
                // second time — the same corruption the multi-builder case is warned about, arriving by a different
                // door: the phase after this one gets marked done without ever running.
                (tasks.length === 1 && round > 0
                  ? `DO NOT CLOSE THE PHASE AGAIN. You already ran this phase's closure on the previous attempt — the ` +
                    `phase start/done emits, the headline \`phase.output\`, the phase review and \`state_advance\`. ` +
                    `They close the phase once, and it is already closed. Repair what the critic named, verify your ` +
                    `own work as the skill asks, and stop before the closure.\n`
                  : '') +
                (tasks.length > 1
                  ? `This phase was split across ${tasks.length} builders. Follow the skill for HOW to do your part, ` +
                    `but produce only your part — the phase's other parts have their own owners and doing their work ` +
                    `for them creates two versions of it.\n` +
                    // The skills are written for ONE agent per phase, so their last steps CLOSE the phase. Run by N
                    // builders those steps stop being closure and become corruption: state_advance is not idempotent
                    // (each call marks the phase done and walks the plan forward one slot), so three builders can
                    // mark two later phases completed that never ran, and the headline phase.output stops being the
                    // one-per-phase record it is defined as. The work is split; the closure is not.
                    `DO NOT CLOSE THE PHASE. The skill's once-per-phase steps — the phase start/done emits, the ` +
                    `single headline \`phase.output\`, the phase review, the phase-level score, and \`state_advance\` ` +
                    `— are NOT yours. They close the whole phase, not your part, and they are performed once, by the ` +
                    `caller, after every builder and the critic have finished. Running them from here would mark the ` +
                    `phase (and the phases after it) finished while other builders are still writing. Do everything ` +
                    `else the skill asks of your part — including its own verification of what you wrote — and stop ` +
                    `at the closure.\n`
                  : '') +
                `The phase is accepted only if all of this holds:\n${acceptance.map((l) => `- ${l}`).join('\n')}\n` +
                (evidenceHints.length
                  ? `A critic will check it by: ${evidenceHints.join('; ')}. Run what applies to your part yourself ` +
                    `before you report — being told by the critic what a command you could have run says is a wasted ` +
                    `round.\n`
                  : '') +
                (priorFindings.length
                  ? `\nTHIS IS A REPAIR ROUND. A critic measured the previous attempt and it did not pass. Its ` +
                    `findings for you — fix these, do not re-litigate them:\n` +
                    priorFindings
                      .filter((f) => !f.taskId || f.taskId === task.id)
                      .map((f) => `- [${f.severity}] ${f.problem}\n  → ${f.fix}`)
                      .join('\n') +
                    `\nChange the smallest surface that resolves them; do not rebuild what already passed.\n`
                  : '') +
                // An acceptance line the critic could not check is not a pass and not a failure — it is missing
                // evidence, and the only agent that can produce it is the one that did the work. Without this the
                // 'unmeasured' list is a note nobody acts on, and the phase converges on what happened to be
                // checkable rather than on what was asked for.
                (priorUnmeasured.length
                  ? `\nThe critic could NOT verify these lines, and an unverified line does not count as done:\n` +
                    priorUnmeasured.map((u) => `- ${u}`).join('\n') +
                    `\nIf any of them cover your part, produce the missing evidence this round — run the check, write ` +
                    `the artifact where the critic can see it, capture the screen — or say plainly why it cannot be ` +
                    `produced here and what would produce it.\n`
                  : '') +
                `\n${ownershipRules(task, tasks, phaseKey)}\n${checkpointRules(phaseKey, task, tasks)}\n` +
                `${TOOLING_RULES}\n` +
                `When done, return the structured result: phase "${phaseKey}", task "${task.id}", ok true and the ` +
                `artifacts you wrote — add "handoff" if you had to leave something outside your surface undone. Set ` +
                `ok false, with "blocked" naming the tool and whether it was absent, error or unreachable, ONLY for the ` +
                `tooling case above. ok false is reserved — it tells the user the build did not run on ongame, so ` +
                `spending it on a handoff or an ownership stop raises a false alarm about the product.`,
              {
                label: `${phaseKey}/${task.id}${round ? `#r${round}` : ''}`,
                phase: 'Build',
                schema: BUILDER_SCHEMA,
                ...modelOpt(phaseKey),
              }
            ).then((report) => builderOut(task.id, report))
          )
        );
        // A builder that died, or was skipped, comes back as null (or with no output). That is not a quiet zero —
        // it is a piece of the phase nobody built, and dropping it here would leave the phase looking complete
        // because the tasks that DID run all reported success.
        for (let i = 0; i < group.length; i++) {
          const r = done[i];
          if (r && r.report) {
            outs.push(r);
            continue;
          }
          const id = group[i].id;
          if (r && r.out) {
            // Text with no report in it: the builder never answered the one question that matters here. That is
            // surfaced like a builder that died, not guessed from the words it did write.
            log(`${phaseKey}: builder ${id} returned no structured report — its part of the phase is unconfirmed`);
            outs.push(builderOut(id, { phase: phaseKey, task: id, ok: false, artifacts: [], blocked: { tool: 'builder', what: 'no report' } }, r.out));
            continue;
          }
          log(`${phaseKey}: builder ${id} returned nothing — its part of the phase did not get built`);
          outs.push(builderOut(id, { phase: phaseKey, task: id, ok: false, artifacts: [], blocked: { tool: 'builder', what: 'no result' } }));
        }
      }
    }

    rounds.push({ round, tasks: pending.map((t) => t.id), outs });

    if (criticRounds === 0) break;

    // ── The critic. Fresh eyes, and deliberately NOT the builder: an agent grading its own output grades its
    //    intentions. It reports back to the builders, which is the only reason a finding is worth writing down.
    phase('Critique');
    verdict = await agent(
      `You are the critic for ONE phase of a game build. You did not build any of it. Your job is to measure what ` +
        `is actually there against what the user asked for, and to tell the builders precisely what to change.\n\n` +
        `${phaseContext(phaseKey)}\n${skillRef(phaseKey)} — read it so you know what this phase owes.\n\n` +
        `THE BAR:\n${acceptance.map((l) => `- ${l}`).join('\n')}\n` +
        (evidenceHints.length ? `\nHOW TO CHECK IT: ${evidenceHints.join('; ')}\n` : '') +
        `\nWhat the builders say they did (${outs.length} builder(s), round ${round}) — treat this as a CLAIM, ` +
        `never as evidence:\n${outs.map((o) => `- ${o.task}: ${String(o.out).slice(0, 600)}`).join('\n')}\n\n` +
        `Rules you are held to:\n` +
        `- GO AND LOOK. Read the files that were written. Run the real check (a build/typecheck, the smoke script, ` +
        `the test suite). If the artifact is something a person SEES, look at it: start the preview and capture the ` +
        `screen, open the image, read the document end to end. A phase that "compiles" is not a phase that produced ` +
        `what was asked for.\n` +
        `- Measure against the USER'S target, not against how hard the work looked. If a reference (a screenshot, a ` +
        `video, a design doc, their own words) is in the context above, the comparison is against THAT.\n` +
        `- Findings are addressed TO a builder: name the surface, the problem, and the fix. "Polish this" is not a ` +
        `finding. Attach a taskId when the fix clearly belongs to one part.\n` +
        `- Do not invent work the user did not ask for. Scope creep dressed as criticism costs a whole round.\n` +
        `- If you could not check a line, say so in 'unmeasured'. An unchecked line is never a pass.\n` +
        `- Severity is honest: 'blocker' is "the phase did not deliver", not "I would have done it differently".\n\n` +
        `${TOOLING_RULES}Return only the structured result.`,
      { label: `critic:${phaseKey}${round ? `#r${round}` : ''}`, phase: 'Critique', schema: CRITIC_SCHEMA, ...modelOpt('critic') }
    );

    // A verdict that is not an affirmative pass is not a pass — including the shapes that carry no finding at all:
    // "I could not verify any of it" (everything in `unmeasured`), only cosmetic findings, or a critic that died.
    // Keying the exit and the honesty gate on the findings list instead of on `pass` is how a phase nobody could
    // measure ends up presented as finished.
    const blockers = (verdict?.findings ?? []).filter((f) => f.severity !== 'minor');
    const unmeasured = verdict?.unmeasured ?? [];
    // `pass` is the critic's claim; the findings are its evidence. When they disagree, the evidence wins — a verdict
    // that ticks pass while listing a blocker, or while admitting it could not check something, is not a pass. The
    // critic is already told "an unchecked line is never a pass"; this is the same rule where it cannot be skipped.
    const satisfied = !!verdict && verdict.pass === true && blockers.length === 0 && unmeasured.length === 0;
    passed = satisfied;
    if (verdict?.pass === true && !satisfied) {
      log(`${phaseKey}: the critic marked this passed while leaving ${blockers.length} finding(s) and ` +
          `${unmeasured.length} unverified line(s) — treating it as NOT passed`);
    }
    const retryable = blockers.length > 0 || unmeasured.length > 0;

    if (satisfied || !verdict || !retryable || round >= criticRounds) {
      if (!verdict) {
        log(`${phaseKey}: the critic produced no verdict — this phase is NOT verified. Reported, not assumed.`);
      } else if (!satisfied) {
        log(
          `${phaseKey}: the critic did not pass this phase after ${round + 1} round(s) — ` +
            `${blockers.length} open finding(s), ${unmeasured.length} unverified line(s). ` +
            `Not retrying further; this is reported, not hidden.`
        );
      }
      break;
    }

    // Re-dispatch the owners of the open findings. Two ways a finding reaches everyone: it names no owner, or it
    // names one that does not exist (a paraphrased label, a stale id from an earlier split). The second used to
    // produce an EMPTY round — the critic asked for a fix, nobody was dispatched, and the rounds burned down in
    // silence while the artifact never changed.
    const ids = new Set(tasks.map((t) => t.id));
    const named = new Set(blockers.map((f) => f.taskId).filter((id) => id && ids.has(id)));
    const orphans = blockers.map((f) => f.taskId).filter((id) => id && !ids.has(id));
    if (orphans.length) {
      log(`${phaseKey}: critic attributed finding(s) to unknown task(s) ${[...new Set(orphans)].join(', ')} — sending them to every builder`);
    }
    // Unmeasured lines have no owner by nature: nobody claimed them, so nobody can be sent to fix them alone.
    // Anything built ON TOP of a repaired task comes with it: `after` exists precisely because those tasks read the
    // earlier one's output, so leaving them alone would keep them built against the version the critic rejected —
    // and the next critique is the last one, with no round left to notice.
    if (named.size && !orphans.length && !unmeasured.length) {
      const carry = new Set(named);
      let grew = true;
      while (grew) {
        grew = false;
        for (const t of tasks) {
          if (carry.has(t.id)) continue;
          if ((t.after ?? []).some((dep) => carry.has(dep))) {
            carry.add(t.id);
            grew = true;
          }
        }
      }
      const added = [...carry].filter((id) => !named.has(id));
      if (added.length) log(`${phaseKey}: also rebuilding ${added.join(', ')} — built on top of what changed`);
      pending = tasks.filter((t) => carry.has(t.id));
    } else {
      pending = tasks;
    }
    round += 1;
    log(`${phaseKey}: critic round ${round} — reworking ${pending.map((t) => t.id).join(', ')}`);
  }

  // The blocked check below reads `reports` only: each task's structured report from the latest round that task ran
  // in, and its `ok` field. `out` and `final` are display text: for a reader, and `final` for the blocked notice's
  // detail. The blocked decision never reads them, so a builder or critic that writes the word "blocked" cannot mark
  // the phase blocked. The critique travels in its own field for the same reason.
  //
  // Latest per task, not the last round: a repair round re-runs only the tasks the critic named and the tasks built
  // on top of them. Reading only that round would hide a task that failed early and was never re-dispatched, because
  // a DIFFERENT task succeeded afterwards. A task that failed in round 0 and succeeded in round 1 is read from round 1,
  // so a repaired tool does not leave the phase marked "did not run on ongame".
  const latest = new Map();
  for (const r of rounds) for (const o of r.outs) latest.set(o.task, o);
  const finalOuts = [...latest.values()];

  // The template marker, written once by one agent after the code phase passed. Builders do not write it: a split
  // phase would write it several times, and a phase that never passes would leave it behind for the next build.
  // Every builder must have reported ok: with no critic, that is the only sign the phase was built.
  if (templateCase(phaseKey) && runnerWritesMarker && (passed || criticRounds === 0) &&
      finalOuts.every((o) => o.report?.ok === true)) {
    await agent(
      `The code phase of build ${buildId} has passed in gameDir ${gameDir}. If this build built the game on a ` +
        `template Desktop opened, and docs/TEMPLATE.md does not exist yet, write docs/TEMPLATE.md naming buildId ` +
        `${buildId} and the template. Otherwise write nothing. Change no other file.`,
      { label: `marker:${phaseKey}`, phase: 'Build', ...modelOpt('critic') }
    );
  }

  results.push({
    phase: phaseKey,
    out: rounds.flatMap((r) => r.outs.map((o) => `[${o.task}] ${o.out}`)).join('\n'),
    final: finalOuts.map((o) => `[${o.task}] ${o.out}`).join('\n'),
    // The builders' own answer, per task, from the latest round each ran in. The blocked check reads only this.
    reports: finalOuts.map((o) => ({ ...o.report, task: o.task })), // the runner's task id, whatever the builder wrote
    tasks: tasks.map((t) => ({ id: t.id, label: t.label, owns: t.owns })),
    rounds: rounds.length,
    critique: verdict
      ? {
          pass: passed,
          claimed: !!verdict.pass, // what the critic ticked, kept when it disagrees with the rule above
          verifiedBy: verdict.verifiedBy ?? [],
          open: (verdict.findings ?? []).filter((f) => f.severity !== 'minor'),
          minor: (verdict.findings ?? []).filter((f) => f.severity === 'minor'),
          unmeasured: verdict.unmeasured ?? [],
        }
      : null,
    acceptance,
  });
}

/**
 * A phase that reported itself BLOCKED must not be able to disappear into a wall of successful-looking output.
 * The phase prompt promises the orchestrator surfaces it, so the orchestrator has to actually do that rather than
 * leave it as a string somewhere in `results` for a reader to notice. Blocked is the builder's own `ok: false` —
 * a field it set, never a word in what it wrote — and a builder that gave no report at all counts too, because the
 * cost of missing this is the exact failure it exists to prevent: a build that quietly was not an ongame build.
 */
const blocked = results
  .map((r) => ({ r, culprits: (r.reports ?? []).filter((rep) => rep.ok === false) }))
  .filter(({ culprits }) => culprits.length)
  .map(({ r, culprits }) => {
    // Show the builder that actually reported it, not the first one that happened to finish.
    const tasks = new Set(culprits.map((c) => c.task));
    const detail = (r.final ?? '')
      .split('\n')
      .filter((line) => [...tasks].some((t) => line.startsWith(`[${t}] `)))
      .join('\n');
    return { phase: r.phase, detail: (detail || String(r.final)).slice(0, 600), tools: culprits.map((c) => c.blocked ?? { tool: 'unnamed', what: 'unnamed' }) };
  });

if (blocked.length) {
  log(`BLOCKED — ongame tooling did not work in ${blocked.length} phase(s): ${blocked.map((b) => b.phase).join(', ')}.`);
  log('These phases did NOT run on ongame. Do not present this as a completed ongame build; tell the user which parts are missing and let them decide.');
}

/**
 * The same honesty rule, one level up: a phase whose critic never passed is NOT a finished phase. The orchestrator
 * gates on this before it shows the user an approval artifact — otherwise the critic loop is decoration.
 *
 * The test is the ABSENCE OF A PASS, not the presence of a complaint. Three shapes carry no open finding and are
 * still not a finished phase: a critic that could verify nothing (everything in `unmeasured`), one that passed
 * nothing but only filed cosmetic notes, and one that died without a verdict. Gating on findings would let all three
 * through as done — which is the failure this channel exists to prevent.
 */
const unconverged = results
  .filter((r) => criticRounds > 0 && !(r.critique && r.critique.pass))
  .map((r) => ({
    phase: r.phase,
    rounds: r.rounds,
    open: r.critique?.open ?? [],
    unmeasured: r.critique?.unmeasured ?? [],
    ...(r.critique ? {} : { reason: 'the critic returned no verdict — this phase is unverified' }),
  }));

if (unconverged.length) {
  log(
    `NOT VERIFIED — the critic did not pass ${unconverged.length} phase(s): ` +
      `${unconverged
        .map((u) => `${u.phase} (${u.open.length} open, ${u.unmeasured.length} unverified)`)
        .join(', ')}. Present the findings and the unverified lines to the user; do not call these phases done.`
  );
}

return {
  ran: toRun,
  results,
  ...(blocked.length ? { blocked } : {}),
  ...(unconverged.length ? { unconverged } : {}),
};
