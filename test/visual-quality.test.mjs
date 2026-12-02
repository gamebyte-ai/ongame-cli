// Synthetic unit fixtures exercise numeric and report contracts only.
// The matching judge below is a STUB, never evidence of real semantic judgment.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, mkdir, rename, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hash, buildVisualIdentity, checkVisualQuality, assertVisualReport } from '../skills/game-verify/visual-quality.mjs';

// Real 1x1 PNG bytes; all associated region measurements remain synthetic.
const FRAME_A = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPgqDgBAAHUAUm2TrpbAAAAAElFTkSuQmCC';
const FRAME_B = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOQqDgBAAIEAVnEZvM0AAAAAElFTkSuQmCC';
const clone = value => structuredClone(value);
const matchingJudgeStub = async ({questions}) => questions.map(() => 'match');
function fixture() {
  const buildIdentity = hash('synthetic build');
  const region = {id:'level/button', adapter:'chromium-dom/v1', buildIdentity,
    frames:[FRAME_A, FRAME_B], palette:[{rgb:[8,120,200], weight:1}],
    fonts:['Fixture Sans'], styles:[{borderRadius:18, borderWidth:3}],
    images:[{src:'art.png', loaded:true}], mascot:null, motion:[]};
  return {buildIdentity, reference:{schema:'visual-reference/v1', regions:[{
    ...clone(region), tolerance:{paletteDistance:8, borderRadius:1, borderWidth:0}}]},
    observations:[region], judge:matchingJudgeStub};
}
const failure = (report, text, status = 'fail') => {
  assert.equal(report.status, status);
  assert.ok(report.failures.some(message => message.includes(text)), JSON.stringify(report));
};

test('synthetic styled control passes with explicit semantic stub and binds evidence', async () => {
  const input = fixture();
  const report = await checkVisualQuality(input);
  assert.equal(report.status, 'pass');
  assert.deepEqual(report.failures, []);
  assert.equal(report.referenceHash, hash(input.reference));
  assert.equal(report.observationHash, hash(input.observations));
  assert.doesNotThrow(() => assertVisualReport(report, input));
});

for (const [name, mutate, reason] of [
  ['palette drift', r => r.palette[0].rgb = [240,8,8], 'palette distance'],
  ['font substitution', r => r.fonts = ['Fixture Serif'], 'actual font set mismatch'],
  ['missing art', r => r.images = [], 'missing or failed art'],
  ['failed image', r => r.images[0].loaded = false, 'missing or failed art'],
  ['plain rectangle', r => r.styles[0].borderRadius = 0, 'borderRadius treatment mismatch'],
  ['missing border', r => r.styles[0].borderWidth = 0, 'borderWidth treatment mismatch'],
  ['mascot type changed', r => r.mascot = '3d-video', 'mascot type mismatch'],
]) test(`numeric check rejects ${name} without semantic judge`, async () => {
  const input = fixture(); mutate(input.observations[0]);
  input.judge = () => { throw new Error('numeric failure must short-circuit judge'); };
  failure(await checkVisualQuality(input), reason);
});

test('palette coverage rejects a missing reference color and accepts restoration', async () => {
  const input = fixture();
  const palette = [{rgb:[0,0,0], weight:.5}, {rgb:[255,255,255], weight:.5}];
  input.reference.regions[0].palette = clone(palette);
  input.observations[0].palette = clone(palette).reverse();
  assert.equal((await checkVisualQuality(input)).status, 'pass', 'two-color control');
  input.observations[0].palette = [{rgb:[0,0,0], weight:1}];
  failure(await checkVisualQuality(input), 'palette distance');
  input.observations[0].palette = clone(palette);
  assert.equal((await checkVisualQuality(input)).status, 'pass', 'restored palette');
});

test('palette coverage also rejects a new color absent from the reference', async () => {
  const input = fixture();
  input.reference.regions[0].palette = [{rgb:[0,0,0], weight:1}];
  input.observations[0].palette = [{rgb:[0,0,0], weight:.5}, {rgb:[255,255,255], weight:.5}];
  failure(await checkVisualQuality(input), 'palette distance');
});

test('tolerance boundaries are inclusive and font ordering does not matter', async () => {
  const input = fixture();
  input.reference.regions[0].fonts.push('Fixture Emoji');
  input.observations[0].fonts = ['Fixture Emoji', 'Fixture Sans'];
  input.observations[0].palette[0].rgb[0] += 8;
  input.observations[0].styles[0].borderRadius += 1;
  assert.equal((await checkVisualQuality(input)).status, 'pass');
});

for (const [name, mutate, reason] of [
  ['missing reference', i => delete i.reference, 'missing style reference'],
  ['empty observations', i => i.observations = [], 'missing observations'],
  ['duplicate references', i => i.reference.regions.push(clone(i.reference.regions[0])), 'duplicate reference regions'],
  ['duplicate observations', i => i.observations.push(clone(i.observations[0])), 'duplicate observed regions'],
  ['missing coverage', i => i.reference.regions.push({...clone(i.reference.regions[0]),id:'popup'}), 'incomplete region coverage'],
  ['wrong region', i => i.observations[0].id = 'wrong', 'missing region'],
  ['invalid build id', i => i.buildIdentity = 'declared-good', 'missing build identity'],
  ['stale observation', i => i.observations[0].buildIdentity = hash('old build'), 'stale build identity'],
  ['empty frames', i => i.observations[0].frames = [], 'invalid region frames'],
  ['malformed frame bytes', i => i.observations[0].frames = ['bm90IGEgcG5n'], 'invalid region frames'],
  ['bad palette', i => i.observations[0].palette[0].rgb[0] = NaN, 'invalid palette'],
  ['bad weights', i => i.observations[0].palette[0].weight = .4, 'invalid palette weights'],
  ['missing font observations', i => delete i.observations[0].fonts, 'missing font/style measurements'],
  ['missing image observations', i => delete i.observations[0].images, 'missing asset observations'],
  ['unsupported adapter', i => i.observations[0].adapter = 'unity/unknown', 'unsupported adapter'],
  ['unknown mascot type', i => i.observations[0].mascot = 'static', 'invalid mascot type'],
  ['missing tolerances', i => delete i.reference.regions[0].tolerance, 'missing fixed tolerances'],
  ['negative tolerance', i => i.reference.regions[0].tolerance.borderRadius = -1, 'missing fixed tolerances'],
]) test(`malformed or incomplete evidence blocks: ${name}`, async () => {
  const input = fixture(); mutate(input);
  failure(await checkVisualQuality(input), reason, 'unverified');
});

test('missing whole input fails closed', async () => {
  failure(await checkVisualQuality(), 'missing build identity', 'unverified');
});

for (const [name, judge, reason, status] of [
  ['missing', undefined, 'semantic judgment unavailable', 'unverified'],
  ['unclassified', async () => ['unclassified'], 'semantic unclassified', 'unverified'],
  ['mismatch', async () => ['mismatch'], 'semantic mismatch', 'fail'],
  ['throws', async () => { throw new Error('judge offline'); }, 'judge offline', 'unverified'],
  ['wrong length', async () => [], 'malformed semantic judgment', 'unverified'],
  ['unknown answer', async () => ['probably'], 'malformed semantic judgment', 'unverified'],
  ['object answer', async () => ({status:'pass'}), 'malformed semantic judgment', 'unverified'],
]) test(`semantic judgment ${name} blocks`, async () => {
  failure(await checkVisualQuality({...fixture(), judge}), reason, status);
});

test('judge throwing null stays unverified instead of rejecting the check', async () => {
  const report = await checkVisualQuality({...fixture(), judge:async () => { throw null; }});
  assert.equal(report.status, 'unverified');
  assert.ok(report.failures.length > 0);
});

test('judge receives one batch, closed choices and content-addressed key', async () => {
  const input = fixture(), calls = [];
  input.reference.regions.push({...clone(input.reference.regions[0]),id:'popup'});
  input.observations.push({...clone(input.observations[0]),id:'popup'});
  input.judge = async request => { calls.push(request); return matchingJudgeStub(request); };
  await checkVisualQuality(input); await checkVisualQuality(input);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].questions.length, 2);
  assert.deepEqual(calls[0].questions[0].choices, ['match','mismatch','unclassified']);
  assert.equal(calls[0].key, calls[1].key);
  input.observations[0].frames[0] = FRAME_B;
  await checkVisualQuality(input);
  assert.notEqual(calls[0].key, calls[2].key);
});

for (const field of ['buildIdentity','reference','observations']) test(`receipt rejects changed ${field}`, async () => {
  const input = fixture(), report = await checkVisualQuality(input);
  if (field === 'buildIdentity') input.buildIdentity = hash('new build');
  if (field === 'reference') input.reference.regions[0].tolerance.paletteDistance++;
  if (field === 'observations') input.observations[0].frames[0] = 'new frame';
  assert.throws(() => assertVisualReport(report, input), /stale visual report/);
});

test('receipt rejects failed, malformed and unverified checks', async () => {
  const input = fixture(), report = await checkVisualQuality(input);
  for (const bad of [null, {}, {...report,status:'fail'}, {...report,status:'unverified'}, {...report,failures:['bad']}]) {
    assert.throws(() => assertVisualReport(bad,input), /visual check did not pass/);
  }
});

function videoFixture() {
  const input = fixture();
  input.reference.regions[0].mascot = input.observations[0].mascot = '3d-video';
  input.observations[0].motion = [0,1].map(time => ({time,pixels:Array(64*64*4).fill(24)}));
  return input;
}
test('static video fails even when surrounding rendered frames and video time change', async () => {
  failure(await checkVisualQuality(videoFixture()), 'static mascot');
});
test('changing decoded video passes numeric checks with semantic STUB only', async () => {
  const input = videoFixture(); input.observations[0].motion[1].pixels[0]++;
  assert.equal((await checkVisualQuality(input)).status, 'pass');
});
test('changed decoded pixels with frozen video time fail', async () => {
  const input = videoFixture(); input.observations[0].motion[1].pixels[0]++;
  input.observations[0].motion[1].time = 0;
  failure(await checkVisualQuality(input), 'static mascot');
});
test('missing or malformed video decoding blocks', async () => {
  for (const motion of [[],[{time:0,pixels:[]}],[{time:0,pixels:Array(64*64*4).fill(256)}]]) {
    const input = videoFixture(); input.observations[0].motion = motion;
    failure(await checkVisualQuality(input), 'missing decoded video evidence', 'unverified');
  }
});
test('2D mascot needs supported rig evidence, never a style tag alone', async () => {
  const input = fixture();
  input.reference.regions[0].mascot = input.observations[0].mascot = '2d-rig';
  failure(await checkVisualQuality(input), 'rig provenance needs engine adapter', 'unverified');
});

test('build identity binds file bytes and paths, traverses folders and refuses empty builds', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'visual-build-'));
  try {
    await assert.rejects(buildVisualIdentity(dir), /empty build/);
    await mkdir(join(dir,'assets'));
    await writeFile(join(dir,'index.html'),'control');
    await writeFile(join(dir,'assets','art.png'),'art');
    const control = await buildVisualIdentity(dir);
    assert.equal(await buildVisualIdentity(dir),control);
    await writeFile(join(dir,'assets','art.png'),'changed');
    assert.notEqual(await buildVisualIdentity(dir),control);
    await writeFile(join(dir,'assets','art.png'),'art');
    assert.equal(await buildVisualIdentity(dir),control);
    await rename(join(dir,'assets','art.png'),join(dir,'assets','other.png'));
    assert.notEqual(await buildVisualIdentity(dir),control);
  } finally { await rm(dir,{recursive:true,force:true}); }
});

test('build identity refuses symlinks', {skip:process.platform === 'win32' && 'symlink permission is host-dependent on Windows'}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'visual-build-link-'));
  try {
    await writeFile(join(dir,'index.html'),'control');
    await symlink('index.html',join(dir,'linked.html'));
    await assert.rejects(buildVisualIdentity(dir), /build symlink/);
  } finally { await rm(dir,{recursive:true,force:true}); }
});

test('PNG-shaped bytes without actual chunks and corrupt compressed frames block', async () => {
  const forged = Buffer.alloc(45);
  Buffer.from([137,80,78,71,13,10,26,10]).copy(forged);
  forged.write('IHDR',12); forged.writeUInt32BE(1,16); forged.writeUInt32BE(1,20); forged.write('IEND',37);
  for (const bytes of [forged, Buffer.from(FRAME_A, 'base64')]) {
    if (bytes.length !== 45) bytes[bytes.length-20] ^= 0xff;
    const input = fixture(); input.observations[0].frames = [bytes.toString('base64')];
    const report = await checkVisualQuality(input);
    assert.equal(report.status,'unverified'); assert.ok(report.failures.some(f => f.includes('invalid region frames')));
  }
});

test('null input returns an unverified report', async () => {
  assert.equal((await checkVisualQuality(null)).status, 'unverified');
});

for (const [name, mutate, reason] of [
  ['malformed observation', i => i.observations[0].frames = [], /invalid region frames/],
  ['malformed reference', i => delete i.reference.regions[0].tolerance, /missing fixed tolerances/],
  ['failed numeric comparison', i => i.observations[0].styles[0].borderRadius = 0, /borderRadius treatment mismatch/],
  ['stale observation identity', i => i.observations[0].buildIdentity = hash('old build'), /stale build identity/],
]) test(`receipt rechecks hash-consistent ${name}`, async () => {
  const input = fixture(), report = await checkVisualQuality(input);
  mutate(input);
  report.referenceHash = hash(input.reference);
  report.observationHash = hash(input.observations);
  assert.throws(() => assertVisualReport(report, input), reason);
});

for (const key of [undefined, hash('wrong judgment')]) test(`receipt rejects ${key ? 'wrong' : 'missing'} judgment key`, async () => {
  const input = fixture(), report = await checkVisualQuality(input);
  report.judgmentKey = key;
  assert.throws(() => assertVisualReport(report, input), /judgment key/);
});

test('receipt rechecks numeric failures even with the correct judgment key', async () => {
  const input = fixture();
  input.observations[0].styles[0].borderRadius = 0;
  const report = await checkVisualQuality(input);
  assert.equal(report.status, 'fail');
  assert.match(report.judgmentKey, /^[a-f0-9]{64}$/);
  report.status = 'pass'; report.failures = [];
  assert.throws(() => assertVisualReport(report, input), /borderRadius treatment mismatch/);
});
