// A game locks one picture for each recurring character and location, and every later asset names the picture it
// was drawn from. The storyboard makes the candidates; the asset-anchor skill reads the table where the pick lands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
// Skill text wraps at about 120 columns, so the skill checks read it as one line.
const flat = (rel) => read(rel).replace(/\s+/g, ' ');
const RELEASE = '1.7.116';
const TABLE = 'the "Locked references" table in `docs/ART_DIRECTION.md`';

const lockSection = () => {
  const text = flat('skills/storyboard/SKILL.md');
  const i = text.indexOf('## Lock one reference for each recurring character and location');
  assert.ok(i > -1, 'the storyboard skill has a lock section');
  return text.slice(i);
};

test('the storyboard makes 2-3 candidates per recurring character and location in one forge_batch', () => {
  const block = lockSection();
  assert.ok(block.includes('For each recurring character and each location'), 'one set of candidates per subject');
  assert.ok(block.includes('make 2-3 candidates'));
  assert.ok(block.includes('in ONE `forge_batch`'), 'all candidates in one batch, so they share one style');
  assert.ok(block.includes('`editOf` set to the concept picture'), 'candidates are anchored on the concept picture');
  assert.ok(block.includes('Set `gameId` on every spec'), 'the library list finds the candidates by game');
});

test('the storyboard records the pick and the rejected ids in the Locked references table', () => {
  const block = lockSection();
  assert.ok(block.includes('Pick one candidate per subject'));
  assert.ok(block.includes(`Record the pick and the rejected ids in ${TABLE}`));
  assert.ok(block.includes('`a_<hex>` library id'), 'the record keeps the id that outlives the session');
});

test('asset-anchor takes its anchor source from the Locked references table and its 5 columns', () => {
  const text = flat('skills/asset-anchor/SKILL.md');
  const i = text.indexOf('3. **The "Locked references" table in `docs/ART_DIRECTION.md`**');
  const j = text.indexOf('4. **Anything the user supplied**');
  assert.ok(i > -1 && i < j, 'source 3 is the table, before the user-supplied source');
  const source = text.slice(i, j);
  assert.ok(source.includes('Columns: subject, library id (`a_<hex>`), file, why chosen, rejected ids.'));
  assert.ok(source.includes('the locked palette and atmosphere numbers (concept step 3b)'), 'the palette stays a source');
});

test('every forge request names its anchor id, and a subject with no row gets candidates and a row first', () => {
  const text = flat('skills/asset-anchor/SKILL.md');
  assert.ok(text.includes('Apart from that first asset, every `forge_request` and every `forge_batch` spec names its anchor id in `editOf`.'));
  assert.ok(text.includes('A recurring character or location with no row gets its candidates and its row first'));
  assert.ok(text.includes('`skills/storyboard/SKILL.md`'), 'the missing row is made by the storyboard step');
});

test('the plugin version and the changelog name the release that adds the locked references', () => {
  const version = JSON.parse(read('.claude-plugin/plugin.json')).version;
  assert.ok(version.localeCompare(RELEASE, undefined, { numeric: true }) >= 0, `plugin ${version} is ${RELEASE} or later`);
  const log = read('CHANGELOG.md');
  const i = log.indexOf(`## ${RELEASE}`);
  assert.ok(i > -1, `CHANGELOG has a ${RELEASE} section`);
  const entry = log.slice(i, log.indexOf('\n## ', i + 1));
  assert.ok(entry.includes('Locked references') && entry.includes('`test/locked-references-text.test.mjs`'));
});
