// make-game, publish and the polish skill must send the agent through play_gate and play_review before a build is
// done or published (ongame PR 916). Without the text the agent meets the finish hook's refusal with no plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('make-game says a game is done only after it was played on record', () => {
  const text = read('commands/make-game.md');
  const i = text.indexOf('**A game is done only after it was played on record.**');
  assert.ok(i > -1);
  const block = text.slice(i, text.indexOf('Use the registered game/build identifiers', i));
  for (const needle of ['`play_gate({gameDir, buildId, desktop, phone})`', '`play_review`', '`skip: {reason}`', 'An install with no `play_gate` tool']) {
    assert.ok(block.includes(needle), needle);
  }
});

test('publish plays the build on record before the upload', () => {
  const text = read('commands/publish.md');
  const i = text.indexOf('**Played on record.**');
  assert.ok(i > -1 && i < text.indexOf('**The files.**'));
  assert.ok(text.slice(i).includes('`play_gate_missing`'));
});

test('polish step 1e runs the play gate after the contact sheet and before the pre-publish check', () => {
  const text = read('skills/phases/polish/SKILL.md');
  const sheet = text.indexOf('1d. **Contact sheet');
  const gate = text.indexOf('1e. **Play gate — `play_gate({gameDir, buildId, desktop, phone})`**');
  const pre = text.indexOf('2. **Pre-publish check');
  assert.ok(sheet > -1 && sheet < gate && gate < pre);
  assert.ok(text.slice(gate, pre).includes('`play_review`'));
});

// ongame PR 1215 taught play_gate a `drag` step; the shipped command must tell the agent when to write one.
test('make-game says a drag game plays through a drag step', () => {
  const text = read('commands/make-game.md');
  const i = text.indexOf('**A game is done only after it was played on record.**');
  const block = text.slice(i, text.indexOf('`layout_fits`', i));
  assert.ok(block.includes('A game played by dragging a\nfinger (connect letters, draw a line, pull a slingshot) uses a `drag` step through hit-area ids.'));
  const version = JSON.parse(read('.claude-plugin/plugin.json')).version;
  assert.ok(version.localeCompare('1.7.88', undefined, { numeric: true }) >= 0, `plugin ${version} is 1.7.88 or later`);
  assert.equal(JSON.parse(read('skills/SKILLS.lock.json')).pluginVersion, version);
  assert.ok(read('CHANGELOG.md').includes('## 1.7.88 '));
});

// Can 2026-12-10 (i_lw7yynj5): store and desktop checks are advice for a prototype or a test publish, never a block.
test('game rules are advice outside a store-ready build and desktop checks are waived', () => {
  const rules = read('skills/game-design/game-rules.md');
  assert.ok(rules.includes('Never refuse a publish over them.'));
  assert.ok(rules.includes('Desktop checks (keyboard play, desktop layout) are advice only'));
  assert.ok(!rules.includes('blocks completion and publishing'));
  assert.ok(read('commands/make-game.md').includes('waive\n`input_keyboard` and desktop-only findings'));
});
