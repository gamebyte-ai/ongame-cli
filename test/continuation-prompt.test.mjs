// Runs the real build workflow with stubbed globals and reads the prompts each role receives. A concept-to-game
// continuation on a template Desktop opened must build the game on that template, not make a minimal edit to it.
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

const TEMPLATE = 'The same holds when the only game code is a template Desktop opened: do not scaffold, build the game on that template';

test('every role of a concept-to-game continuation is told to build the game on a Desktop template', async () => {
  const plan = { concept: 'farm', path: 'concept-to-game', entry: 'continue', intent: 'build the game', continues: 'b_c' };
  const all = await prompts(plan, ['code', 'levels', 'docs']);
  assert.ok(all.length >= 3);
  for (const p of all) {
    const i = p.indexOf('ONE EXCEPTION: if gameDir has no game code yet');
    const j = p.indexOf(TEMPLATE);
    assert.ok(i > -1 && j > i, 'the template case sits inside the no-code exception');
    assert.ok(p.includes('not a minimal edit to it, and wire in the cut assets listed in docs/ASSETS.md'));
    assert.ok(p.indexOf('build from docs/GAME_DESIGN.md when it exists') > j, 'the docs fallback covers the template case');
  }
});

test('the cut-asset wiring is not a rule for every continuation', async () => {
  const all = await prompts({ concept: 'farm', path: 'production', entry: 'continue', intent: 'add a shop' }, ['code']);
  for (const p of all) {
    assert.ok(p.includes('Change the smallest surface that satisfies the intent'));
    const end = p.indexOf('buildId: b_test');
    assert.ok(!/Wire in the cut assets/.test(p.slice(0, end)), 'no unscoped wiring sentence');
  }
});

test('a new game gets no continuation instruction', async () => {
  const all = await prompts({ concept: 'farm', path: 'concept-to-game', entry: 'new' }, ['research']);
  for (const p of all) assert.ok(!p.includes('THIS IS A CONTINUATION') && !p.includes(TEMPLATE));
});
