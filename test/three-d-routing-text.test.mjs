// 3D routing from ongame PR 1505 (merge a6ba88eb, live on production 2026-11-30): forge picks the 3D model by the
// object's `subject` and `look`, given at submit, and runs one named model for `threeDParams.model` /
// `charParams.model`. Makers on this public plugin follow the assets skill, so the fields and the override must be in
// it exactly as forge ships them. Which model forge tries, and in what order, stays in onGame: this repo is public,
// so neither the skill nor this test holds the route table or a model id.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const skill = read('skills/phases/assets/SKILL.md');

// ongame a6ba88eb forge/src/contract.ts Subject3DSchema and Look3DSchema (core/src/contracts.ts mirrors them),
// unchanged at b4d1415b.
const SUBJECTS = ['structure', 'prop', 'character', 'creature'];
const LOOKS = ['textured', 'lowpoly'];

const section3 = skill.slice(skill.indexOf('## 3. REAL generation for each asset'), skill.indexOf('### 3.5 Async 3D'));
const bulletStart = section3.indexOf('- **`subject?` + `look?`**');
const bullet = section3.slice(bulletStart, section3.indexOf('- **`threeDParams?`**'));
const charParams = section3.slice(section3.indexOf('- **`charParams?`**'));
// The bullet's prose wraps at any word, so its phrases are checked with each run of white space as one space.
const flat = (text) => text.replace(/\s+/g, ' ');

test('section 3 lists subject and look as spec fields and gives them their own bullet', () => {
  assert.ok(section3.includes('`spec` fields (plugin AssetSpec): `{ kind, prompt, subject?, look?, batch?,'));
  assert.ok(bulletStart > -1, 'the subject + look bullet is in section 3');
  assert.ok(bulletStart < section3.indexOf('- **`threeDParams?`**'), 'it sits before threeDParams');
  assert.ok(bullet.includes(`\`subject: ${SUBJECTS.map((s) => `'${s}'`).join(' | ')}\``));
  assert.ok(bullet.includes(`\`look: ${LOOKS.map((l) => `'${l}'`).join(' | ')}\``));
  assert.ok(bullet.includes('**pass both, at submit**'));
  assert.ok(flat(bullet).includes('on `forge_request` and on the `forge_generate_async` submit, not on the poll'));
});

test('the 3D kinds point at subject and look', () => {
  const stat = section3.slice(section3.indexOf('  - **`3d-static`**'), section3.indexOf('  - **`3d-char`**'));
  assert.ok(stat.includes('`subject` + `look`'));
  const char = section3.slice(section3.indexOf('  - **`3d-char`**'), section3.indexOf('- **`prompt`**'));
  assert.ok(char.includes('`subject: \'character\'` + `look`'));
});

// A model id is a slash path in backticks (`owner/model/...`); a route is a run of names joined by arrows.
test('section 3 gives no route table, chain or model id', () => {
  for (const [name, text] of [['subject + look bullet', bullet], ['charParams bullet', charParams]]) {
    assert.ok(!/^\s*\|/m.test(text), `no table in the ${name}`);
    assert.ok(!text.includes('→'), `no chain in the ${name}`);
    assert.deepEqual(text.match(/`[a-z0-9-]+\/[a-z0-9./-]+`/g), null, `no model id in the ${name}`);
  }
  const b = flat(bullet);
  assert.ok(b.includes('With both, forge makes the object with the model that draws that kind and look best, and moves to the next model if that one fails.'));
  assert.ok(b.includes('With a word missing, or for a `creature`, the kind\'s default model runs.'));
});

test('the bullet gives the low-poly budget and what a character can arrive with', () => {
  const b = flat(bullet);
  assert.ok(b.includes('`lowpoly` with no `decimationTarget` or `targetPolycount` gives a low triangle budget where the model takes one.'));
  assert.ok(b.includes('A character can come with all the clips the game needs, with a skeleton and no clips, or with one clip that holds a single pose.'));
  assert.ok(b.includes('compare `measurement.animations` with the game\'s clips and rig what is missing (§3.5 step 3).'));
});

test('the bullet names the model override, when to use it and the refusal', () => {
  const at = bullet.indexOf('**Model override**');
  assert.ok(at > -1);
  const o = flat(bullet.slice(at));
  assert.ok(o.includes('`threeDParams.model` (3d-static) or `charParams.model` (3d-char) runs that one model alone'));
  assert.ok(o.includes('(a) the maker asks for a model by name'));
  assert.ok(o.includes('(b) a routed result fails its look check in §7'));
  assert.ok(o.includes('refused with a 400 that lists the ids it takes'));
  assert.ok(section3.slice(section3.indexOf('- **`threeDParams?`**')).includes('`threeDParams.model` is the model override above.'));
  assert.ok(charParams.includes('`charParams.model` is the model override under `subject` + `look`'));
});

// ongame a6ba88eb and b4d1415b: the PBR default differs per character model, the first character models refuse a
// budget under 30000, shouldTexture false and poseMode, the later models on the character route all rig, and only
// the default chain falls to a static mesh.
test('the charParams bullet gives no blanket PBR or static-mesh rule', () => {
  const cp = flat(charParams);
  assert.ok(!cp.includes('PBR is on by default'), 'no blanket PBR-on claim');
  assert.ok(cp.includes('The PBR default depends on the model that runs, so set `pbr` whenever the look needs it on or off.'));
  assert.ok(!cp.includes('goes to a model that delivers a STATIC mesh, which then needs'), 'no blanket static-mesh claim');
  assert.ok(cp.includes('`shouldTexture: false` or a `poseMode` skips the first character models.'));
  assert.ok(cp.includes('On the `character` route the job then goes to a model that still asks for a skeleton. On the default chain it goes to a model that delivers a STATIC mesh.'));
  assert.ok(cp.includes('decide on `forge_rig` (§3.5 step 3) from the delivered `measurement.animations` and `warnings`, not from these settings.'));
});

test('the async submit passes subject and look', () => {
  const s35 = skill.slice(skill.indexOf('### 3.5 Async 3D'), skill.indexOf('2. **Poll:**'));
  assert.ok(s35.includes("`forge_generate_async({ kind: '3d-static'|'3d-char', prompt, subject, look, gameId: <slug>, ... })`"));
  assert.ok(s35.includes('Pass `subject` and `look` HERE (§3): the model is chosen at submit.'));
});

const entry = (version) => {
  const changelog = read('CHANGELOG.md');
  const i = changelog.indexOf(`## ${version} `);
  assert.ok(i > -1, `the changelog has an entry for ${version}`);
  const end = changelog.indexOf('\n## ', i + 1);
  return flat(changelog.slice(i, end === -1 ? undefined : end));
};

test('the plugin version, lock and changelog name the releases and the core they need', () => {
  const version = JSON.parse(read('.claude-plugin/plugin.json')).version;
  assert.ok(version.localeCompare('1.7.114', undefined, { numeric: true }) >= 0, `plugin ${version} is 1.7.114 or later`);
  assert.equal(JSON.parse(read('skills/SKILLS.lock.json')).pluginVersion, version);
  assert.ok(entry('1.7.112').includes('- Needs ongame core with `subject`, `look`, `threeDParams.model` and `charParams.model` on'));
  assert.ok(entry('1.7.112').includes('Production core has it since 2026-11-30.'));
  assert.ok(entry('1.7.113').includes('- Needs ongame core with the final 3D route table (ongame PR 1537). Production core has it since 2026-11-30.'));
  assert.ok(entry('1.7.114').includes('The assets phase no longer names onGame\'s 3D models or the order it tries them in.'));
});
