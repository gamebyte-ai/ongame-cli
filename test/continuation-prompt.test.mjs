// Runs the real build workflow with stubbed globals and reads the prompts each role receives. A concept-to-game
// continuation on a template Desktop opened must build the game on that template, not make a minimal edit to it;
// other continuations keep the smallest-surface rule and never get that instruction.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SRC = readFileSync(new URL('../workflows/build.js', import.meta.url), 'utf8')
  .replace(/^export const meta[\s\S]*?};\s*/m, '');

async function prompts(plan, phases) {
  const captured = [];
  const stub = {
    args: { plan, phases, buildId: 'b_test', gameDir: '/tmp/g', pluginRoot: '/tmp/p', criticRounds: 1, split: 'auto' },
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

const TEMPLATE = 'SECOND EXCEPTION: if the only game code in gameDir is a template Desktop opened';

test('a concept-to-game continuation tells every role to build the game on a Desktop template', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'build the game', continues: 'b_c' };
  const all = await prompts(plan, ['code', 'levels', 'docs']);
  assert.ok(all.length >= 3);
  for (const p of all) {
    assert.ok(p.includes(TEMPLATE));
    assert.ok(p.includes('do NOT make a minimal edit to the template'));
    assert.ok(p.includes('wire in the cut assets listed in docs/ASSETS.md'));
    assert.ok(p.includes('build from docs/GAME_DESIGN.md when it exists'));
  }
});

test('other continuations keep the smallest-surface rule without the template instruction', async () => {
  for (const path of ['production', 'prototype']) {
    const all = await prompts({ concept: 'farm', path, entry: 'continue', intent: 'add a shop' }, ['code']);
    for (const p of all) {
      assert.ok(p.includes('Change the smallest surface that satisfies the intent'));
      assert.ok(!p.includes(TEMPLATE), path);
    }
  }
});

test('a new game gets neither continuation instruction', async () => {
  const all = await prompts({ concept: 'farm', path: 'concept-to-game', entry: 'new' }, ['research']);
  for (const p of all) assert.ok(!p.includes('THIS IS A CONTINUATION') && !p.includes(TEMPLATE));
});
