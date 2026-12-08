// In concept-to-game the first build runs research, concept and assets; the pick of a look starts the build. A
// continuation runs code, levels and docs, and its first code build has no game code yet. The assets skill must cut
// from the concept screens without wiring code, and a continuation must still scaffold when the game has no code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

const assetsCase = () => {
  const text = read('skills/phases/assets/SKILL.md');
  const i = text.indexOf('## Concept-to-game: you run BEFORE `code` and `docs`');
  const j = text.indexOf('> **GRAYBOX-FIRST — you run AFTER `code`**');
  assert.ok(i > -1 && i < j, 'the concept-to-game case sits before the graybox-first note');
  return { text, block: text.slice(i, j) };
};

test('the assets skill has a concept-to-game case that cuts from the concept screens', () => {
  const { block } = assetsCase();
  assert.ok(block.includes("In `concept-to-game` the first build runs research,\nconcept and assets."));
  assert.ok(block.includes('there is no stop after assets'));
  assert.ok(block.includes('A\ncontinuation then runs code, levels and docs'));
  assert.ok(!/maker's review|before\s+the\s+review/.test(block), 'no review stop after assets');
  assert.ok(block.includes("the path is `concept-to-game`, the build's phases include `concept` AND `gameDir` has no game code\nof its own yet (a template Desktop opened does not count)"));
  assert.ok(block.includes('A template Desktop opened may already be\nin `gameDir`; this case still applies'));
  assert.ok(block.includes('Any other assets run follows the normal\nsteps, §6 wiring included.'));
  assert.ok(block.includes('the docs phase writes it after the first level plays'));
  assert.ok(block.includes("cut the assets from the concept screens recorded in `docs/CONCEPT.md`"));
  assert.ok(block.includes("knowledge_get({ key: 'pattern:concept-cut' })"));
  assert.ok(block.includes('not from `docs/GAME_DESIGN.md` (§1b)'));
});

test('the concept-to-game assets case wires no code and records the cut assets', () => {
  const { block } = assetsCase();
  assert.ok(block.includes('**No code wiring.** Skip §6.'));
  assert.ok(block.includes('Do not create `src/`, `public/assets/` or `src/assets.ts`, and do not scaffold.'));
  assert.ok(block.includes('write `docs/ASSETS.md`'));
  assert.ok(block.includes('skip `npx tsc --noEmit` and `preview_start`'));
});

test('the assets skill no longer says, without exception, that it runs after code', () => {
  const { text } = assetsCase();
  assert.ok(text.includes('> **GRAYBOX-FIRST — you run AFTER `code`** (every mode except `concept-to-game`).'));
  const description = text.split('\n').find((l) => l.startsWith('description:'));
  assert.ok(description.includes('concept-to-game'), 'the description names the exception');
  assert.ok(text.includes('Read `docs/GAME_DESIGN.md` (in `concept-to-game`, the concept screens instead'));
});

test('a continuation with no game code yet is told to scaffold', () => {
  const build = read('workflows/build.js');
  const i = build.indexOf('THIS IS A CONTINUATION');
  const j = build.indexOf('ONE EXCEPTION: if gameDir has no game code yet');
  assert.ok(i > -1 && j > i, 'the exception follows the continuation rule');
  assert.ok(build.slice(j, j + 400).includes('the code phase DOES ` +\n      `scaffold the engine first'));
});

test('the code skill scaffolds a continuation that has no game code yet', () => {
  const code = read('skills/phases/code/SKILL.md');
  const i = code.indexOf('## 2. Scaffold — STEP 0 (first on a NEW build, or a continuation with no game code yet; SKIPPED otherwise)');
  const j = code.indexOf('## 3. Routing');
  assert.ok(i > -1 && j > i);
  const block = code.slice(i, j);
  assert.ok(block.includes('**A continuation with NO game code yet DOES scaffold.**'));
  assert.ok(block.includes("SKIP THIS ENTIRE SECTION when the plan says `entry: 'continue'` and the game already has code"));
  assert.ok(block.includes('wire in the assets listed in `docs/ASSETS.md`'));
  assert.ok(block.includes('build from\n> `docs/GAME_DESIGN.md` when it exists (a maker who asked to see the docs first).'));
  assert.ok(block.includes('Otherwise build from\n> `docs/CONCEPT.md` and `docs/RESEARCH.md`'));
  assert.ok(!block.includes('There is no `docs/GAME_DESIGN.md` yet'), 'a design doc the maker approved is not pushed aside');
  assert.ok(block.includes('When a template Desktop opened is already there, skip this section'));
  assert.ok(block.indexOf('DOES scaffold') < block.indexOf('SKIP THIS ENTIRE SECTION'), 'the exception is read first');
});

test('the continuation prompt describes what the first concept-to-game build left', () => {
  const build = read('workflows/build.js');
  const j = build.indexOf('ONE EXCEPTION: if gameDir has no game code yet');
  const block = build.slice(j, j + 900);
  assert.ok(block.includes('first build made only research and concept docs'));
  assert.ok(block.includes('the docs phase writes the game docs from the built'));
  assert.ok(!block.includes('concept-to-game review'));
});

test('the intake reference describes the new concept-to-game order', () => {
  const intake = read('skills/intake/SKILL.md');
  const line = intake.slice(intake.indexOf('- **concept-to-game**'), intake.indexOf('- **concept-only**'));
  assert.ok(line.includes('let the maker pick a look (the pick starts the build)'));
  assert.ok(line.includes('write the docs after the first level plays'));
  assert.ok(!line.includes("stop for the maker's review"));
});

test('the continuation prompt uses an existing design doc and names the fallback only when it is missing', () => {
  const build = read('workflows/build.js');
  const j = build.indexOf('ONE EXCEPTION: if gameDir has no game code yet');
  const block = build.slice(j, j + 1200);
  assert.ok(block.includes('In that case only, build from docs/GAME_DESIGN.md when it exists'));
  assert.ok(block.includes('Otherwise build from docs/CONCEPT.md, docs/RESEARCH.md'));
  assert.ok(!block.includes('There is no docs/GAME_DESIGN.md yet'), 'no unconditional claim for other paths');
});

test('the code skill picks the scaffold dimension and routing input without a design doc', () => {
  const code = read('skills/phases/code/SKILL.md');
  assert.ok(code.includes('`GAME_DESIGN.md`, or, when it does not exist yet, from `docs/CONCEPT.md`, `docs/RESEARCH.md` and the concept\n  screens.'));
  assert.ok(code.includes('1. Read `GAME_DESIGN.md`. When it does not exist yet (a `concept-to-game` continuation before `docs`), read\n   `docs/CONCEPT.md` and `docs/RESEARCH.md`.'));
});

test('the levels phase reads the mechanic without a design doc in a concept-to-game continuation', () => {
  const levels = read('skills/phases/levels/SKILL.md');
  const step = levels.slice(levels.indexOf('2. **Determine the mechanic:**'), levels.indexOf('3–4.'));
  assert.ok(step.includes('When `GAME_DESIGN.md` does not exist\n   yet (a `concept-to-game` continuation'));
  assert.ok(step.includes('`docs/CONCEPT.md`, `docs/RESEARCH.md` and the built code'));
});

test('the docs phase of a concept-to-game continuation writes both docs from the built game', () => {
  const docs = read('skills/phases/docs/SKILL.md');
  const i = docs.indexOf('**In a `concept-to-game` continuation**');
  assert.ok(i > -1 && i < docs.indexOf('4. **`trace_emit`'));
  const block = docs.slice(i, docs.indexOf('4. **`trace_emit`'));
  assert.ok(block.includes('Write `docs/STRATEGY.md` first'));
  assert.ok(block.includes('`docs/GAME_DESIGN.md`, both from the built game'));
  assert.ok(block.includes('the code wins'));
  assert.ok(block.includes('with no\n   `docs/GAME_DESIGN.md` yet'), 'a reviewed design doc is not rewritten');
  assert.ok(block.includes('When `docs/GAME_DESIGN.md` already exists, update it and `docs/STRATEGY.md` for what changed'));
});

test('the game-design skill and make-game agree on when concept-to-game writes the design doc', () => {
  const skill = read('skills/game-design/SKILL.md');
  const make = read('commands/make-game.md');
  assert.ok(skill.includes('In a `concept-to-game` build, decide the answers before that code, but write the file in the `docs` phase'));
  assert.ok(make.includes('In `concept-to-game`, decide the answers before\nthat code and write the file in the `docs` phase'));
  const code = read('skills/phases/code/SKILL.md');
  const trace = code.slice(code.indexOf('name="phase.output"'), code.indexOf('Deterministic sub-score'));
  assert.ok(!trace.includes('the GAME_DESIGN.md'), 'the trace cites the file routing step 1 read');
});
