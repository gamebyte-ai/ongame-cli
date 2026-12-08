// Runs the real build workflow with stubbed globals and reads the prompts each role receives. A concept-to-game
// or concept-only continuation's code phase on a template Desktop opened must build the game on that template, not
// make a minimal edit to it. Other phases, other paths and later builds keep the smallest-surface rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SRC = readFileSync(new URL('../workflows/build.js', import.meta.url), 'utf8')
  .replace(/^export const meta[\s\S]*?};\s*/m, '');

async function prompts(plan, phases, extra = {}) {
  const captured = [];
  const stub = {
    args: { plan, phases, buildId: 'b_test', gameDir: '/tmp/g', pluginRoot: '/tmp/p', criticRounds: 1, split: 'auto', ...extra },
    agent: async (prompt, opts) => {
      captured.push(prompt);
      if (opts?.schema || String(opts?.label).startsWith('split')) {
        return { tasks: [{ id: 'a', label: 'a', brief: 'a', owns: ['src/a'] }], acceptance: ['x'], evidence: [] };
      }
      if (String(opts?.label).startsWith('critic')) return { pass: true, findings: [], unmeasured: [] };
      return JSON.stringify({ phase: 'x', ok: true, artifacts: [] });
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

test('the template case names a marker so a later build can tell a game built on the template', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'add a shop', continues: 'b_1' };
  for (const p of await codePrompts(plan)) {
    assert.ok(p.includes('writes docs/TEMPLATE.md naming buildId b_test'), 'the build that builds on the template marks it');
    assert.ok(p.includes('When docs/TEMPLATE.md names another build, the game was already built on the template'));
    assert.ok(p.includes('keep the smallest-surface rule'));
  }
});

test('without a buildId the marker alone tells a later build the game was built', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'add a shop' };
  const code = (await prompts(plan, ['code'], { buildId: undefined })).filter((p) => phaseOf(p) === 'code');
  assert.ok(code.length >= 3);
  for (const p of code) {
    assert.ok(p.includes('writes docs/TEMPLATE.md naming the template.'));
    assert.ok(p.includes('When docs/TEMPLATE.md existed before this build'));
    assert.ok(!p.includes('undefined') && !p.includes('naming buildId'));
  }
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
