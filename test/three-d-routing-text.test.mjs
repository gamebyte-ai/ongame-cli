// 3D routing from ongame PR 1505 (merge a6ba88eb, live on production 2026-11-30): forge picks the 3D model by the
// object's `subject` and `look`, given at submit, and runs one named model for `threeDParams.model` /
// `charParams.model`. Makers on this public plugin follow the assets skill, so the fields, the route table and the
// override must be in it exactly as forge ships them. Ongame PR 1537 (merge b4d1415b, forge deploy on production
// 2026-11-30 04:04 UTC) replaced the route table with the final bake-off winners and added 3 models.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const skill = read('skills/phases/assets/SKILL.md');

// ongame a6ba88eb forge/src/contract.ts Subject3DSchema and Look3DSchema (core/src/contracts.ts mirrors them),
// unchanged at b4d1415b.
const SUBJECTS = ['structure', 'prop', 'character', 'creature'];
const LOOKS = ['textured', 'lowpoly'];
// ongame b4d1415b (PR 1537's merge) forge/src/model-routes.json, verbatim: the final bake-off table.
const ROUTES = {
  "3d-static": {
    "structure": {
      "textured": ["speridlabs/idol/max/turbo", "hyper3d/lowpoly/image-to-3d", "fal-ai/trellis-2", "speridlabs/idol/max", "meshy/t2/image-to-3d", "meshy/t2.5/image-to-3d", "hunyuan-3d/v3.6/image-to-3d"],
      "lowpoly": ["hyper3d/lowpoly/image-to-3d", "speridlabs/idol/max", "meshy/t2.5/image-to-3d", "speridlabs/idol/max/turbo", "meshy/t2/image-to-3d", "hunyuan-3d/v3.6/image-to-3d", "fal-ai/trellis-2"]
    },
    "prop": {
      "textured": ["meshy/t2/image-to-3d", "speridlabs/idol/max", "speridlabs/idol/max/turbo", "meshy/t2.5/image-to-3d", "hyper3d/lowpoly/image-to-3d", "fal-ai/trellis-2", "hunyuan-3d/v3.6/image-to-3d"],
      "lowpoly": ["speridlabs/idol/max", "speridlabs/idol/max/turbo", "hyper3d/lowpoly/image-to-3d", "meshy/t2/image-to-3d", "hunyuan-3d/v3.6/image-to-3d", "meshy/t2.5/image-to-3d", "fal-ai/trellis-2"]
    }
  },
  "3d-char": {
    "character": {
      "textured": ["speridlabs/idol/max", "speridlabs/idol/max/turbo", "hyper3d/lowpoly/image-to-3d", "meshy/t2.5/image-to-3d", "meshy/t2/image-to-3d"],
      "lowpoly": ["speridlabs/idol/max", "speridlabs/idol/max/turbo", "hyper3d/lowpoly/image-to-3d", "meshy/t2.5/image-to-3d", "meshy/t2/image-to-3d"]
    }
  }
};

const section3 = skill.slice(skill.indexOf('## 3. REAL generation for each asset'), skill.indexOf('### 3.5 Async 3D'));
const bulletStart = section3.indexOf('- **`subject?` + `look?`**');
const bullet = section3.slice(bulletStart, section3.indexOf('- **`threeDParams?`**'));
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

test('the route table gives every chain forge ships, first model first', () => {
  const names = {};
  const pattern = /(Idol Max Turbo|Idol Max|Meshy T2\.5|Meshy T2|Hyper3D Low Poly|Hunyuan 3D 3\.6|Trellis-2) `([^`]+)`/g;
  for (const m of flat(bullet).matchAll(pattern)) names[m[1]] = m[2];
  assert.deepEqual(Object.keys(names).sort(), ['Hunyuan 3D 3.6', 'Hyper3D Low Poly', 'Idol Max', 'Idol Max Turbo', 'Meshy T2', 'Meshy T2.5', 'Trellis-2']);
  const routed = new Set(Object.values(ROUTES).flatMap((s) => Object.values(s).flatMap((l) => Object.values(l).flat())));
  assert.deepEqual(Object.values(names).sort(), [...routed].sort(), 'the ids line names every routed model, no other');
  const rows = bullet.split('\n').filter((l) => l.trim().startsWith('| `3d-'));
  let cells = 0;
  for (const [kind, subjects] of Object.entries(ROUTES)) {
    for (const [subject, looks] of Object.entries(subjects)) {
      const row = rows.find((r) => r.includes(`\`${kind}\` + \`${subject}\``));
      assert.ok(row, `a row for ${kind} + ${subject}`);
      const [, , textured, lowpoly] = row.split('|').map((c) => c.trim());
      for (const [look, text] of [['textured', textured], ['lowpoly', lowpoly]]) {
        const ids = text.split(' → ').map((n) => names[n]);
        assert.deepEqual(ids, looks[look], `${kind} + ${subject} + ${look}`);
        cells += 1;
      }
    }
  }
  assert.equal(cells, 6);
  assert.equal(rows.length, 3, 'one row per kind and subject, no others');
  assert.ok(flat(bullet).includes('a `kind` + `subject` with no row below (`creature` has none), the kind\'s default chain runs'));
});

// ongame b4d1415b: static3d.ts and char.ts `lowPolyBudget` (meshy-t.ts MESHY_T_LOWPOLY_POLYCOUNT 3000 for T2.5 and T2,
// hyper3d.ts HYPER3D_LOWPOLY_FACES 3000, hunyuan.ts HUNYUAN_LOWPOLY_FACES 3000, static3d.ts TRELLIS_LOWPOLY_DECIMATION
// 5000, none for Idol), char.ts orderCharChain (Turbo moves in front of Max where Max stands), and the clips measured on
// the bake-off GLBs (tooling/model-bench/RESULTS.md "Rig and clips"; char.ts and meshy-t.ts comments).
test('the bullet gives the low-poly budgets, the clips per character model and what fast does', () => {
  const b = flat(bullet);
  assert.ok(b.includes('own low-poly budget: 3000 for Meshy T2.5, Meshy T2, Hyper3D Low Poly and Hunyuan 3D 3.6, and 5000 for Trellis-2.'));
  assert.ok(b.includes('An Idol mesh is a fixed 30000 triangles at either look, so a budget under 30000 skips the Idol models.'));
  assert.deepEqual(ROUTES['3d-char'].character.textured.slice(0, 2), ['speridlabs/idol/max', 'speridlabs/idol/max/turbo']);
  assert.deepEqual(ROUTES['3d-char'].character.lowpoly.slice(0, 2), ['speridlabs/idol/max', 'speridlabs/idol/max/turbo']);
  assert.ok(b.includes('Each `character` chain starts with Idol Max and Idol Max Turbo: in the bake-off only their characters came with `idle`, `walk`, `run` and `jump`.'));
  assert.ok(b.includes('Hyper3D Low Poly\'s came with a 52-joint skeleton and no clips.'));
  assert.ok(b.includes('Meshy T2.5\'s and Meshy T2\'s came with 24 joints and one clip that holds a single pose.'));
  assert.ok(b.includes('compare `measurement.animations` with the game\'s clips and rig what is missing (§3.5 step 3).'));
  assert.ok(b.includes('`charParams.speed: "fast"` puts Idol Max Turbo ahead of Idol Max on both `character` rows.'));
  assert.ok(!b.includes('keeps Meshy T2.5 first'), 'no fast claim from the old table');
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
  assert.ok(section3.slice(section3.indexOf('- **`charParams?`**')).includes('`charParams.model` is the model override under `subject` + `look`'));
});

// ongame a6ba88eb: idol.ts buildIdolArgs (PBR on unless speed 'fast'; refuses a budget under 30000, shouldTexture
// false and poseMode), meshy-t.ts buildMeshyTCharArgs (PBR off, enable_rigging always true), tripo.ts and meshy.ts
// (PBR off, a static mesh). ongame b4d1415b: hyper3d.ts buildHyper3dCharArgs (rigging always true, PBR material only
// for `pbr`, refuses poseMode and a face count over HYPER3D_MAX_FACES 10000); meshy-t.ts gives Meshy T2 the T2.5
// body. After the Idol models the character route holds Hyper3D Low Poly, Meshy T2.5 and Meshy T2, all of which rig,
// so these settings never reach a static-mesh model on it.
test('the charParams bullet gives each model its PBR default and rig, not one blanket rule', () => {
  const cp = flat(section3.slice(section3.indexOf('- **`charParams?`**')));
  assert.ok(!cp.includes('PBR is on by default'), 'no blanket PBR-on claim');
  assert.ok(cp.includes('On Idol Max and Idol Max Turbo PBR is on, and `pbr: false` turns it off.'));
  assert.ok(cp.includes('On Meshy T2.5, Meshy T2, Hyper3D Low Poly, Tripo and Meshy PBR is off, and `pbr: true` turns it on.'));
  assert.ok(cp.includes('On the Idol models, `speed: "fast"` trades colour quality and PBR'));
  assert.ok(!cp.includes('goes to a model that delivers a STATIC mesh'), 'no blanket static-mesh claim');
  assert.ok(cp.includes('`shouldTexture: false` or a `poseMode` skips the Idol models.'));
  assert.equal(ROUTES['3d-char'].character.textured[2], 'hyper3d/lowpoly/image-to-3d', 'Hyper3D Low Poly follows the Idol models');
  assert.equal(ROUTES['3d-char'].character.lowpoly[2], 'hyper3d/lowpoly/image-to-3d', 'Hyper3D Low Poly follows the Idol models');
  assert.ok(cp.includes('On the `character` route the job then goes to Hyper3D Low Poly, or to Meshy T2.5 for a `poseMode` or a `targetPolycount` over 10000 (Hyper3D Low Poly refuses both). Both still ask for a skeleton.'));
  assert.ok(cp.includes('On the default chain it goes to Tripo or Meshy, which deliver a STATIC mesh.'));
  assert.ok(cp.includes('decide on `forge_rig` (§3.5 step 3) from the delivered `measurement.animations` and `warnings`, not from these settings.'));
});

test('the async submit passes subject and look', () => {
  const s35 = skill.slice(skill.indexOf('### 3.5 Async 3D'), skill.indexOf('2. **Poll:**'));
  assert.ok(s35.includes("`forge_generate_async({ kind: '3d-static'|'3d-char', prompt, subject, look, gameId: <slug>, ... })`"));
  assert.ok(s35.includes('Pass `subject` and `look` HERE (§3): the model is chosen at submit.'));
});

test('the plugin version, lock and changelog name the release and the core it needs', () => {
  const version = JSON.parse(read('.claude-plugin/plugin.json')).version;
  assert.ok(version.localeCompare('1.7.112', undefined, { numeric: true }) >= 0, `plugin ${version} is 1.7.112 or later`);
  assert.equal(JSON.parse(read('skills/SKILLS.lock.json')).pluginVersion, version);
  const changelog = read('CHANGELOG.md');
  const i = changelog.indexOf('## 1.7.112 ');
  assert.ok(i > -1, 'the changelog has an entry for 1.7.112');
  const end = changelog.indexOf('\n## ', i + 1);
  const entry = changelog.slice(i, end === -1 ? undefined : end);
  assert.ok(entry.includes('- Needs ongame core with `subject`, `look`, `threeDParams.model` and `charParams.model` on'));
  assert.ok(entry.includes('Production core has it since 2026-11-30.'));
});

test('the changelog names the release with the final table and the core it needs', () => {
  const version = JSON.parse(read('.claude-plugin/plugin.json')).version;
  assert.ok(version.localeCompare('1.7.113', undefined, { numeric: true }) >= 0, `plugin ${version} is 1.7.113 or later`);
  const changelog = read('CHANGELOG.md');
  const i = changelog.indexOf('## 1.7.113 ');
  assert.ok(i > -1, 'the changelog has an entry for 1.7.113');
  const end = changelog.indexOf('\n## ', i + 1);
  const entry = flat(changelog.slice(i, end === -1 ? undefined : end));
  assert.ok(entry.includes('- Needs ongame core with the final 3D route table and the Hunyuan 3D 3.6, Hyper3D Low Poly and Meshy T2 models (ongame PR 1537).'));
  assert.ok(entry.includes('Production core has it since 2026-11-30.'));
});
