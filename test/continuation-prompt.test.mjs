// Runs the real build workflow with stubbed globals and reads the prompts each role receives. A concept-to-game
// or concept-only continuation's code phase on a template Desktop opened must build the game on that template, not
// make a minimal edit to it. Other phases, other paths and later builds keep the smallest-surface rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SRC = readFileSync(new URL('../workflows/build.js', import.meta.url), 'utf8')
  .replace(/^export const meta[\s\S]*?};\s*/m, '');

async function prompts(plan, phases, extra = {}, { tasks = 1, pass = true, ok = true, labels = [] } = {}) {
  const captured = [];
  const stub = {
    args: { plan, phases, buildId: 'b_test', gameDir: '/tmp/g', pluginRoot: '/tmp/p', criticRounds: 1, split: 'auto', ...extra },
    agent: async (prompt, opts) => {
      captured.push(prompt);
      labels.push(String(opts?.label));
      if (String(opts?.label).startsWith('critic')) {
        return pass ? { pass: true, findings: [], unmeasured: [] }
          : { pass: false, findings: [{ severity: 'blocker', text: 'no', taskId: 't0' }], unmeasured: [] };
      }
      if (String(opts?.label).startsWith('split')) {
        const list = Array.from({ length: tasks }, (_, i) => ({ id: `t${i}`, label: 't', brief: 't', owns: [`src/t${i}`] }));
        return { tasks: list, acceptance: ['x'], evidence: [] };
      }
      return JSON.stringify({ phase: 'x', ok, artifacts: [] });
    },
    parallel: async (fns) => Promise.all(fns.map((f) => f())),
    phase: () => {}, log: () => {},
  };
  await new Function(...Object.keys(stub), `return (async () => { ${SRC} })();`)(...Object.values(stub));
  return captured;
}

const TEMPLATE = 'TEMPLATE CASE: if the only game code in gameDir is a template Desktop opened';

const phaseOf = (p) => p.match(/Phase: (\w+)\./)?.[1];
const codePrompts = async (plan) => (await prompts(plan, ['code'])).filter((p) => phaseOf(p) === 'code');

test('every role of the code phase of a concept-to-game continuation gets the template case', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'build the game', continues: 'b_c' };
  const all = await prompts(plan, ['code', 'levels', 'docs']);
  const code = all.filter((p) => phaseOf(p) === 'code');
  assert.ok(code.length >= 3, 'splitter, builder and critic of the code phase');
  for (const p of code) {
    const scaffold = p.indexOf('ONE EXCEPTION: if gameDir has no game code yet');
    const fallback = p.indexOf('In that case only, build from docs/GAME_DESIGN.md when it exists');
    const template = p.indexOf(TEMPLATE);
    assert.ok(scaffold > -1 && fallback > scaffold && template > fallback, 'the doc fallback stays with the scaffold case');
    assert.ok(p.includes('the code phase does not scaffold and does not make a minimal edit to the template'));
    assert.ok(p.includes('the cut assets docs/ASSETS.md lists in place of the template\'s art; with no such list it keeps that art'));
  }
  // Case 2: the levels and docs phases run after the code was built on the template; they must not take that branch.
  const later = all.filter((p) => phaseOf(p) !== 'code');
  assert.ok(later.length >= 2);
  for (const p of later) assert.ok(!p.includes(TEMPLATE), phaseOf(p));
});

const MARKER = 'docs/TEMPLATE.md naming buildId';
const NO_MARKER = 'With no docs/TEMPLATE.md, the game was already built when its code already uses the cut assets';

test('the template case names a marker so a later build can tell a game built on the template', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'add a shop', continues: 'b_1' };
  for (const p of await codePrompts(plan)) {
    // Case 4: a marker naming no build, or another build, does not name this one, so it reads as built.
    assert.ok(p.includes('When docs/TEMPLATE.md exists and does not name buildId b_test, the game was already built on the template'));
    assert.ok(p.includes('keep the smallest-surface rule'));
  }
});

test('the marker is written once, after the code phase passes, never by a builder', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'build the game', continues: 'b_c' };
  const labels = [];
  const all = await prompts(plan, ['code', 'levels'], {}, { tasks: 3, labels });
  assert.equal(labels.filter((l) => l.startsWith('marker')).length, 1, labels.join(','));
  const at = labels.indexOf('marker:code');
  assert.ok(at > labels.indexOf('critic:code'), 'after the critic passed');
  assert.ok(all[at].includes(`write ${MARKER} b_test`));
  const builders = all.filter((p) => p.startsWith('Run YOUR PART of the ongame code phase'));
  assert.equal(builders.length, 3);
  for (const p of builders) {
    assert.ok(!p.includes(`write ${MARKER}`) && !p.includes(`writes ${MARKER}`));
    assert.ok(p.includes('Do not write docs/TEMPLATE.md during this phase'));
  }
});

test('a code phase the critic never passes writes no marker', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'build the game' };
  const labels = [];
  await prompts(plan, ['code'], {}, { tasks: 2, pass: false, labels });
  assert.ok(labels.filter((l) => l.startsWith('critic')).length === 2, labels.join(','));
  assert.ok(!labels.some((l) => l.startsWith('marker')), labels.join(','));
});

test('without a critic the marker is written only when every builder reported ok', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'build the game' };
  const blocked = [];
  await prompts(plan, ['code'], { criticRounds: 0 }, { tasks: 2, ok: false, labels: blocked });
  assert.ok(!blocked.some((l) => l.startsWith('marker')), blocked.join(','));
  const built = [];
  await prompts(plan, ['code'], { criticRounds: 0 }, { tasks: 2, labels: built });
  assert.equal(built.filter((l) => l.startsWith('marker')).length, 1, built.join(','));
});

test('with no gameDir builders are not promised a marker the runner cannot write', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'build the game' };
  const labels = [];
  const code = (await prompts(plan, ['code'], { gameDir: undefined }, { labels })).filter((p) => phaseOf(p) === 'code');
  for (const p of code) assert.ok(!p.includes('Do not write docs/TEMPLATE.md') && p.includes(NO_MARKER));
  assert.ok(!labels.some((l) => l.startsWith('marker')));
});

test('a numeric buildId is still a buildId', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'build the game' };
  const labels = [];
  const all = await prompts(plan, ['code'], { buildId: 12345 }, { labels });
  for (const p of all.filter((x) => phaseOf(x) === 'code')) assert.ok(p.includes('buildId: 12345.'));
  assert.ok(labels.includes('marker:code'));
});

test('other paths and phases never get the marker agent', async () => {
  const labels = [];
  await prompts({ concept: 'farm', path: 'production', entry: 'continue', intent: 'add a shop' }, ['code'], {}, { labels });
  await prompts({ concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'x' }, ['levels', 'docs'], {}, { labels });
  assert.ok(!labels.some((l) => l.startsWith('marker')), labels.join(','));
});

test('without a buildId no marker rule is given, so no build mistakes its own marker for another\'s', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'add a shop' };
  // Cases 1, 3 and 7: no id, an empty id, a blank id, and a re-run with the maker's corrections.
  for (const extra of [{ buildId: undefined }, { buildId: '' }, { buildId: '  ' }, { buildId: '', notes: 'bigger' }]) {
    const labels = [];
    const all = await prompts(plan, ['code'], extra, { tasks: 2, labels });
    const code = all.filter((p) => phaseOf(p) === 'code');
    assert.ok(code.length >= 4);
    for (const p of code) {
      assert.ok(p.includes(TEMPLATE) && !p.includes('does not name buildId') && !p.includes(MARKER));
      assert.ok(p.includes('buildId: (orchestrator did not pass it'), 'the buildId line agrees with the marker rule');
    }
    assert.ok(code.some((p) => p.includes('key on buildId=(absent)')));
    assert.ok(code.some((p) => p.includes('"nobuild:code:t0"')));
    assert.ok(!labels.some((l) => l.startsWith('marker')));
  }
});

test('a template game with no marker is still read as built from its own code', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'add a shop', continues: 'b_1' };
  // Cases 2 and 5: a game built before the marker existed, or by a build with no buildId.
  for (const extra of [{}, { buildId: undefined }]) {
    const code = (await prompts(plan, ['code'], extra)).filter((p) => phaseOf(p) === 'code');
    for (const p of code) assert.ok(p.includes(NO_MARKER) && p.includes('keep the smallest-surface rule then too'));
  }
  const concept = (await prompts({ ...plan, path: 'concept-only' }, ['code'])).filter((p) => phaseOf(p) === 'code');
  for (const p of concept) assert.ok(p.includes(NO_MARKER));
});

test('a first concept-to-game build registered as a continuation gets no template case', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'build the game' };
  const all = await prompts(plan, ['research', 'concept', 'assets']);
  assert.ok(all.length >= 9);
  for (const p of all) assert.ok(!p.includes(TEMPLATE), phaseOf(p));
});

test('a concept-only game continued to code on a template gets the template case', async () => {
  const plan = { concept: 'farm', path: 'concept-only', entry: 'continue', intent: 'build the game' };
  const code = await codePrompts(plan);
  assert.ok(code.length >= 3);
  for (const p of code) assert.ok(p.includes(TEMPLATE));
});

test('other continuations keep the smallest-surface rule without the template case', async () => {
  for (const path of ['production', 'prototype']) {
    const all = await prompts({ concept: 'farm', path, entry: 'continue', intent: 'add a shop' }, ['code', 'docs']);
    for (const p of all) {
      assert.ok(p.includes('Change the smallest surface that satisfies the intent'));
      assert.ok(!p.includes(TEMPLATE), path);
      assert.ok(!/wires? in the cut assets/i.test(p), path);
    }
  }
});

test('a new game gets no continuation instruction', async () => {
  const all = await prompts({ concept: 'farm', path: 'concept-to-game', entry: 'new' }, ['research']);
  for (const p of all) assert.ok(!p.includes('THIS IS A CONTINUATION') && !p.includes(TEMPLATE));
});
