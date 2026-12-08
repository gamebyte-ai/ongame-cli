// A new game starts in concept-to-game: research, concept screens and game-ready assets. The maker's pick of a look
// starts the build, and the continuation writes the docs after the first level plays. Other modes stay reachable,
// and a continuation keeps its game's path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

const section = () => {
  const text = read('commands/make-game.md');
  const i = text.indexOf('## A new game starts with a concept review');
  const j = text.indexOf('## Keep the game\'s identity and record its phases');
  assert.ok(i > -1 && i < j, 'the concept-review section sits before game registration');
  return text.slice(i, j);
};

test('a new game with no clear mode signal uses concept-to-game', () => {
  const block = section();
  assert.ok(block.includes('A new game (`entry: "new"`) uses `path: "concept-to-game"` unless the maker clearly asked for another mode.'));
  assert.ok(block.includes('"a cozy farming\ngame" is no such signal'));
});

test('the --no-concept flag turns the default off and leaves the flag out of the concept', () => {
  const block = section();
  const line = 'The flag `--no-concept` in the request turns this default off. Drop the flag from the concept, then judge `path`\nfrom the request alone, without this section\'s default.';
  assert.ok(block.includes(line));
  assert.ok(block.indexOf('`--no-concept`') < block.indexOf('`concept-to-game` registers'), 'the opt-out comes before the plan it skips');
});

test('concept-to-game registers target production with its phases', () => {
  // The text names the target, so the agent does not judge one for this mode.
  const block = section();
  assert.ok(block.includes('`concept-to-game` registers `plan.target: "production"` and\n`plan.phases: ["research", "concept", "assets"]`'));
});

test('the plugin version and the changelog name the release that adds --no-concept', () => {
  const version = JSON.parse(read('.claude-plugin/plugin.json')).version;
  assert.ok(version.localeCompare('1.7.88', undefined, { numeric: true }) >= 0, `plugin ${version} is 1.7.88 or later`);
  const log = read('CHANGELOG.md');
  const i = log.indexOf('## 1.7.88');
  assert.ok(i > -1, 'CHANGELOG has a 1.7.88 section');
  assert.ok(log.slice(i, log.indexOf('\n## ', i + 1)).includes('`--no-concept`'));
});

test('a clear ask for another mode keeps that mode', () => {
  const block = section();
  for (const mode of ['`prototype`', '`production`', '`playable-ad`', '`concept-only`']) assert.ok(block.includes(mode), mode);
});

test('concept-to-game registers research, concept, assets in order; the pick starts the build', () => {
  const block = section();
  assert.ok(!block.includes('4. `docs`'), 'the first build writes no docs');
  const steps = ['1. `research`', '2. `concept`', '3. `assets`', 'the pick is the go to build', 'After `assets`, close the build without a second stop.'];
  let at = -1;
  for (const s of steps) { const k = block.indexOf(s); assert.ok(k > at, s); at = k; }
  assert.ok(block.includes('Write no game code before the pick.'));
  assert.ok(block.includes('`skip: {reason}`'));
  assert.ok(block.includes('pattern:concept-cut') && block.indexOf("pattern:concept-cut") < block.indexOf('`assets_materialize`'), 'cut the screens before materializing');
});

test('the continuation registers code, levels, docs and writes the docs after the first level plays', () => {
  const block = section();
  assert.ok(block.includes('`path: "concept-to-game"` and `phases: ["code", "levels", "docs"]`'));
  assert.ok(block.includes('Write the docs after the first level plays, from what you built, not from the plan.'));
  assert.ok(block.includes('Leave out `levels` for a game with no level\nsequence'));
  assert.ok(block.includes('The code starts from `docs/RESEARCH.md`, `docs/CONCEPT.md` and the cut assets in `docs/ASSETS.md`.'));
  assert.ok(block.includes('`docs/STRATEGY.md` and `docs/GAME_DESIGN.md` in `docs`, after the first level plays, from what you built.'));
});

test('a maker who asks to see the docs first gets them in the first build', () => {
  const block = section();
  assert.ok(block.includes('A maker who asked to see the docs first\ngets `docs` as the first build\'s last phase and that stop'));
  assert.ok(!block.includes('assets or docs before any code keeps that stop'));
});

test('a template Desktop opened does not change the first build', () => {
  assert.ok(section().includes('That holds when a template Desktop opened is already in the folder.'));
});

test('the strategy and design-doc rules say when concept-to-game writes their files', () => {
  const text = read('commands/make-game.md');
  assert.ok(text.includes('In `concept-to-game` both files are written in the `docs` phase, after the first level plays.'));
  assert.ok(text.includes('In `concept-to-game`, decide the answers before\nthat code and write the file in the `docs` phase:'));
});

test('a continuation keeps its game\'s path', () => {
  const block = section();
  assert.ok(block.includes('`entry: "continue"`') && block.includes('`continues` set to this `buildId`'));
  assert.ok(block.includes('A continuation keeps its game\'s `path`.'));
  assert.ok(block.includes('`intent: "derive"`'), 'a derived playable ad may still change the path');
  assert.ok(block.includes('Never switch an existing game to `concept-to-game`.'));
});

test('the intake reference lists concept-to-game as the fifth mode', () => {
  const text = read('skills/intake/SKILL.md');
  assert.ok(text.includes('## The five output MODES (judge which one)'));
  assert.ok(text.includes('(concept-to-game / concept-only / prototype / production / playable-ad)'));
});

test('the maker plays a chosen template before reviewing the custom look', () => {
  const text = readFileSync(new URL('../commands/make-game.md', import.meta.url), 'utf8');
  assert.ok(text.indexOf('## Play the closest template first') < text.indexOf('## A new game starts with a concept review'));
  for (const required of ['no keyword list decides it', 'template:genre-<id>', 'Do not overwrite', 'never reconstruct withheld template code', 'explicitly different-engine']) assert.ok(text.includes(required), required);
});
