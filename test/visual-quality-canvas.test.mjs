// Synthetic unit fixtures for canvas sessions, reference locks, the judge command and font names.
// The matching judge below is a STUB, never evidence of real semantic judgment.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync, brotliCompressSync } from 'node:zlib';
import { hash, checkVisualQuality, assertVisualReport, lockVisualReference, commandJudge,
  fontFileNames, classifyCanvasFonts } from '../skills/game-verify/visual-quality.mjs';

const FRAME_A = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPgqDgBAAHUAUm2TrpbAAAAAElFTkSuQmCC';
const FRAME_B = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOQqDgBAAIEAVnEZvM0AAAAAElFTkSuQmCC';
const clone = value => structuredClone(value);
const matchingJudgeStub = async ({questions}) => questions.map(() => 'match');
const failure = (report, text, status = 'fail') => {
  assert.equal(report.status, status, JSON.stringify(report));
  assert.ok(report.failures.some(message => message.includes(text)), JSON.stringify(report));
};

// A different build name gives a different judgment key. A key a commandJudge answered stays a preview in this process.
function canvasFixture(build = 'synthetic canvas build') {
  const buildIdentity = hash(build);
  const region = (id, session, order, area = null) => ({id, adapter:'chromium-canvas/v1', buildIdentity,
    frames:[FRAME_A, FRAME_B], palette:[{rgb:[8,120,200], weight:1}], fonts:[], styles:[], images:[],
    mascot:null, motion:[], area, session, order});
  const observations = [
    region('guided/level-1', 'guided', 0),
    region('guided/hud', 'guided', 1, {x:0, y:0, width:390, height:80}),
    region('home/shop-tab', 'home', 0, {x:0, y:600, width:390, height:120}),
  ];
  const sessions = [
    {id:'guided', script:'guided-v1', regions:['guided/level-1', 'guided/hud'], fonts:['Fredoka Light'], systemFonts:[],
      art:[{path:'assets/board.png', loaded:true}, {path:'fonts/fredoka-latin.woff2', loaded:true}]},
    {id:'home', script:'home-v1', regions:['home/shop-tab'], fonts:['Fredoka Light'], systemFonts:[],
      art:[{path:'assets/shop.png', loaded:true}]},
  ];
  const tolerances = Object.fromEntries(observations.map(o => [o.id, {paletteDistance:8}]));
  const reference = lockVisualReference({observations:clone(observations), sessions:clone(sessions), tolerances});
  return {buildIdentity, reference, observations, sessions, judge:matchingJudgeStub};
}

test('canvas control passes with a judge stub and the receipt binds its sessions', async () => {
  const input = canvasFixture();
  const report = await checkVisualQuality(input);
  assert.equal(report.status, 'pass', JSON.stringify(report));
  assert.equal(report.sessionHash, hash(input.sessions));
  assert.doesNotThrow(() => assertVisualReport(report, input));
  const changed = clone(input.sessions); changed[0].art[0].loaded = false;
  assert.throws(() => assertVisualReport(report, {...input, sessions:changed}), /stale visual report/);
});

test('a canvas reference region needs only a palette tolerance', () => {
  const {reference} = canvasFixture();
  assert.equal(reference.schema, 'visual-reference/v1');
  assert.deepEqual(reference.regions[0].tolerance, {paletteDistance:8});
  assert.equal(reference.sessions.length, 2);
});

for (const [name, mutate, reason] of [
  ['system font in a session', i => i.sessions[0].systemFonts = ['WenQuanYi Zen Hei'], 'guided: canvas text used a system font'],
  ['changed session font set', i => i.sessions[1].fonts = ['Fredoka Light', 'Liberation Serif'], 'home: actual font set mismatch'],
  ['reference art not loaded', i => i.sessions[0].art.splice(0, 1), 'guided: missing or failed art: assets/board.png'],
  ['reference art failed to decode', i => i.sessions[0].art[0].loaded = false, 'guided: missing or failed art: assets/board.png'],
  ['other art failed', i => i.sessions[1].art.push({path:'assets/extra.png', loaded:false}), 'home: missing or failed art: assets/extra.png'],
  ['palette drift', i => i.observations[0].palette[0].rgb = [240, 8, 8], 'guided/level-1: palette distance'],
  ['DOM fonts over the crop changed', i => i.observations[1].fonts = ['Liberation Sans'], 'guided/hud: actual font set mismatch'],
  ['mascot type changed', i => i.observations[0].mascot = '3d-video', 'mascot type mismatch'],
]) test(`canvas check fails: ${name}`, async () => {
  const input = canvasFixture(); mutate(input);
  input.judge = () => { throw new Error('numeric failure must short-circuit judge'); };
  failure(await checkVisualQuality(input), reason);
});

test('a region that moved from DOM to canvas fails as an adapter mismatch', async () => {
  const input = canvasFixture();
  const dom = input.reference.regions[0];
  Object.assign(dom, {adapter:'chromium-dom/v1', styles:[{borderRadius:0, borderWidth:0}], tolerance:{paletteDistance:8, borderRadius:0, borderWidth:0}});
  delete dom.area;
  input.judge = () => { throw new Error('numeric failure must short-circuit judge'); };
  failure(await checkVisualQuality(input), 'guided/level-1: adapter mismatch');
});

for (const [name, mutate, reason] of [
  ['navigation script changed', i => i.sessions[0].script = 'guided-v2', 'guided: navigation script mismatch'],
  ['region order changed', i => {
    i.sessions[0].regions.reverse(); i.observations[0].order = 1; i.observations[1].order = 0;
  }, 'guided: region order mismatch'],
  ['area changed', i => i.observations[1].area.y = 4, 'guided/hud: area changed'],
  ['session missing', i => i.sessions.pop(), 'session coverage mismatch'],
  ['no session evidence', i => delete i.sessions, 'session coverage mismatch'],
  ['observation names another place', i => i.observations[2].order = 1, 'home/shop-tab: session order mismatch'],
  ['canvas region without a session', i => { delete i.observations[0].session; delete i.observations[0].order; }, 'canvas region needs its session'],
  ['canvas region with DOM styles', i => i.observations[0].styles = [{borderRadius:0, borderWidth:0}], 'missing font/style measurements'],
  ['canvas region with DOM images', i => i.observations[0].images = [{src:'a.png', loaded:true}], 'missing asset observations'],
  ['malformed area', i => i.observations[1].area = {x:0, y:0, width:0, height:4}, 'invalid area'],
  ['malformed art entry', i => i.sessions[0].art[0].loaded = 'yes', 'invalid session art'],
  ['duplicate art path', i => i.sessions[0].art.push(clone(i.sessions[0].art[0])), 'invalid session art'],
  ['malformed font list', i => i.sessions[0].systemFonts = 'none', 'invalid session fonts'],
  ['region listed in two sessions', i => i.sessions[1].regions.push('guided/level-1'), 'region in two sessions'],
  ['reference session used a system font', i => i.reference.sessions[0].systemFonts = ['Liberation Serif'], 'reference session used a system font'],
]) test(`canvas evidence blocks: ${name}`, async () => {
  const input = canvasFixture(); mutate(input);
  failure(await checkVisualQuality(input), reason, 'unverified');
});

test('a DOM region refuses an area', async () => {
  const input = canvasFixture();
  Object.assign(input.observations[0], {adapter:'chromium-dom/v1', styles:[{borderRadius:0, borderWidth:0}], area:{x:0, y:0, width:4, height:4}});
  failure(await checkVisualQuality(input), 'guided/level-1: invalid area', 'unverified');
});

for (const [name, mutate, reason] of [
  ['duplicate region ids', i => i.observations.push(clone(i.observations[0])), 'duplicate reference regions'],
  ['mixed build identities', i => i.observations[2].buildIdentity = hash('other build'), 'reference mixes build identities'],
  ['a region without a tolerance', i => delete i.tolerances['home/shop-tab'], 'home/shop-tab: missing fixed tolerances'],
  ['a tolerance for an unknown region', i => i.tolerances.popup = {paletteDistance:1}, 'popup: tolerance for an unknown region'],
  ['a region named after an Object.prototype key with no tolerance', i => {
    i.observations[2].id = 'constructor'; i.sessions[1].regions = ['constructor']; delete i.tolerances['home/shop-tab'];
  }, 'constructor: missing fixed tolerances'],
  ['a session with a system font', i => i.sessions[0].systemFonts = ['WenQuanYi Zen Hei'], 'guided: reference session used a system font'],
  ['a session with failed art', i => i.sessions[1].art[0].loaded = false, 'home: reference art failed: assets/shop.png'],
  ['a DOM region without border tolerances', i => {
    Object.assign(i.observations[0], {adapter:'chromium-dom/v1', styles:[{borderRadius:0, borderWidth:0}]}); delete i.observations[0].area;
  }, 'guided/level-1: missing fixed tolerances'],
]) test(`lockVisualReference refuses ${name}`, () => {
  const {observations, sessions} = canvasFixture();
  const input = {observations, sessions, tolerances:Object.fromEntries(observations.map(o => [o.id, {paletteDistance:8}]))};
  assert.doesNotThrow(() => lockVisualReference(clone(input)), 'control locks');
  mutate(input);
  assert.throws(() => lockVisualReference(input), error => error.message.includes(reason));
});

// Judge command fixtures: a Node script stands in for the core judge command.
const node = process.execPath;
const answerScript = mutateAnswer => `let s = ''; process.stdin.on('data', d => s += d).on('end', () => {
  const request = JSON.parse(s); let answer = {schema:'visual-judge-answer/v1', key:request.key, choices:request.questions.map(() => 'match')};
  ${mutateAnswer}
  process.stdout.write(typeof answer === 'string' ? answer : JSON.stringify(answer)); });`;

test('commandJudge answers through the command, and its pass is only a preview', async () => {
  const input = canvasFixture();
  input.judge = commandJudge(node, ['-e', answerScript('')], {timeoutMs:20000});
  const report = await checkVisualQuality(input);
  assert.equal(report.status, 'preview-pass', JSON.stringify(report));
  assert.equal(input.judge.lastError, null);
  assert.throws(() => assertVisualReport(report, input), /visual check did not pass/);
});

test('commandJudge sends the request schema, key and closed choices on stdin', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'judge-request-'));
  try {
    const input = canvasFixture(), saved = join(dir, 'request.json');
    input.judge = commandJudge(node, ['-e', answerScript(`require('fs').writeFileSync(process.argv[1], s);`), saved], {timeoutMs:20000});
    const report = await checkVisualQuality(input);
    const request = JSON.parse(await readFile(saved, 'utf8'));
    assert.equal(request.schema, 'visual-judge-request/v1');
    assert.equal(request.key, report.judgmentKey);
    assert.deepEqual(request.questions.map(q => q.choices), request.questions.map(() => ['match', 'mismatch', 'unclassified']));
  } finally { await rm(dir, {recursive:true, force:true}); }
});

test('commandJudge mismatch answers fail the check', async () => {
  const input = canvasFixture();
  input.judge = commandJudge(node, ['-e', answerScript(`answer.choices[0] = 'mismatch';`)], {timeoutMs:20000});
  failure(await checkVisualQuality(input), 'guided/level-1: semantic mismatch');
});

for (const [name, args, error] of [
  ['a wrong key', ['-e', answerScript(`answer.key = 'f'.repeat(64);`)], 'judge answer has the wrong schema or key'],
  ['a wrong schema', ['-e', answerScript(`answer.schema = 'visual-judge-answer/v0';`)], 'judge answer has the wrong schema or key'],
  ['an open choice', ['-e', answerScript(`answer.choices[0] = 'probably';`)], 'judge answer has malformed choices'],
  ['too few choices', ['-e', answerScript(`answer.choices.pop();`)], 'judge answer has malformed choices'],
  ['malformed output', ['-e', answerScript(`answer = 'not json';`)], 'judge answer is not JSON'],
  ['a non-zero exit', ['-e', answerScript(`process.exitCode = 3;`)], 'judge command exited 3'],
  ['more than 8 MiB of output', ['-e', `process.stdout.write('x'.repeat(9 * 1024 * 1024)); setInterval(() => {}, 1000);`], 'judge answer exceeds 8 MiB'],
]) test(`commandJudge makes every choice unclassified on ${name}`, async () => {
  const input = canvasFixture();
  input.judge = commandJudge(node, args, {timeoutMs:20000});
  const report = await checkVisualQuality(input);
  failure(report, 'semantic unclassified', 'unverified');
  assert.equal(report.failures.length, input.observations.length);
  assert.equal(input.judge.lastError, error);
});

test('commandJudge reports a command that cannot start', async () => {
  const input = canvasFixture();
  input.judge = commandJudge(join(tmpdir(), 'no-such-judge-command'), [], {timeoutMs:20000});
  failure(await checkVisualQuality(input), 'semantic unclassified', 'unverified');
  assert.equal(input.judge.lastError, 'judge command could not start');
});

test('commandJudge timeout kills the whole process tree', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'judge-timeout-'));
  let pids = [];
  try {
    const pidFile = join(dir, 'pids');
    const script = `const {spawn} = require('child_process'); const g = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {stdio:'ignore'});
      require('fs').writeFileSync(process.argv[1], process.pid + ' ' + g.pid); setInterval(() => {}, 1000);`;
    const input = canvasFixture();
    input.judge = commandJudge(node, ['-e', script, pidFile], {timeoutMs:1500});
    failure(await checkVisualQuality(input), 'semantic unclassified', 'unverified');
    assert.equal(input.judge.lastError, 'judge command timed out after 1500 ms');
    pids = (await readFile(pidFile, 'utf8')).split(' ').map(Number);
    for (let i = 0; i < 50 && pids.some(alive); i++) await new Promise(resolve => setTimeout(resolve, 100));
    assert.deepEqual(pids.filter(alive), [], 'the command and its child must not outlive the timeout');
  } finally {
    // A broken kill must fail this test, not hang the run: stop what is left.
    for (const pid of pids.filter(alive)) try { process.kill(pid, 'SIGKILL'); } catch {}
    await rm(dir, {recursive:true, force:true});
  }
});

const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
const waitFor = async (fn, ms) => { for (let t = 0; t < ms && !fn(); t += 100) await new Promise(resolve => setTimeout(resolve, 100)); return fn(); };
const MODULE = new URL('../skills/game-verify/visual-quality.mjs', import.meta.url).href;

test('a helper that keeps the judge output open does not hold the host after a timeout', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'judge-helper-'));
  const pidFile = join(dir, 'helper');
  let host, helper = 0;
  try {
    // The judge starts a helper in its own session that keeps the judge's output open for a minute, then hangs.
    const judgeScript = `const h = require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], {detached: true, stdio: ['ignore', 'inherit', 'ignore']});
      require('fs').writeFileSync(process.argv[1], String(h.pid)); setInterval(() => {}, 1000);`;
    const hostScript = `const [module, script, pidFile] = process.argv.slice(1);
      import(module).then(async ({commandJudge}) => { const judge = commandJudge(process.execPath, ['-e', script, pidFile], {timeoutMs: 1000});
        await judge({key: 'k', questions: [{choices: ['match']}]}); console.log(judge.lastError); });`;
    const started = Date.now();
    host = spawn(node, ['-e', hostScript, MODULE, judgeScript, pidFile], {stdio:['ignore', 'pipe', 'inherit']});
    let out = ''; host.stdout.on('data', d => { out += d; });
    const exited = await Promise.race([new Promise(resolve => host.on('exit', () => resolve(true))), new Promise(resolve => setTimeout(() => resolve(false), 20000))]);
    helper = Number(await readFile(pidFile, 'utf8').catch(() => '0'));
    assert.ok(exited, 'the host must exit while the helper still runs');
    assert.ok(Date.now() - started < 15000, `the host took ${Date.now() - started} ms`);
    assert.equal(out.trim(), 'judge command timed out after 1000 ms');
  } finally {
    if (host && host.exitCode === null) host.kill('SIGKILL');
    if (helper && alive(helper)) process.kill(helper, 'SIGKILL');
    await rm(dir, {recursive:true, force:true});
  }
});

test('commandJudge stops helpers the command left running after its answer', {skip:process.platform === 'win32' && 'Windows has no process groups'}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'judge-leftover-'));
  const pidFile = join(dir, 'helper');
  let helper = 0;
  try {
    const script = answerScript(`const h = require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], {stdio: 'ignore'});
      h.unref(); require('fs').writeFileSync(process.argv[1], String(h.pid));`);
    const input = canvasFixture();
    input.judge = commandJudge(node, ['-e', script, pidFile], {timeoutMs:20000});
    assert.equal((await checkVisualQuality(input)).status, 'preview-pass');
    helper = Number(await readFile(pidFile, 'utf8'));
    assert.equal(await waitFor(() => !alive(helper), 3000), true, 'the helper must not outlive the judge');
  } finally {
    if (helper && alive(helper)) process.kill(helper, 'SIGKILL');
    await rm(dir, {recursive:true, force:true});
  }
});

test('a function that wraps a commandJudge still reaches only preview-pass', async () => {
  const input = canvasFixture(), preview = commandJudge(node, ['-e', answerScript('')], {timeoutMs:20000});
  input.judge = request => preview(request);
  assert.equal((await checkVisualQuality(input)).status, 'preview-pass');
});

for (const [name, wrap] of [
  ['a spread copy', preview => async request => [...await preview(request)]],
  ['a mapped copy', preview => async request => (await preview(request)).map(c => c)],
  ['a JSON round trip', preview => async request => JSON.parse(JSON.stringify(await preview(request)))],
]) test(`a wrapper that returns ${name} of a commandJudge answer still reaches only preview-pass`, async () => {
  const control = canvasFixture(`copy control: ${name}`);
  control.judge = wrap(matchingJudgeStub);
  assert.equal((await checkVisualQuality(control)).status, 'pass', 'control: the same wrapper around a plain judge passes');
  const input = canvasFixture(`copy: ${name}`);
  input.judge = wrap(commandJudge(node, ['-e', answerScript('')], {timeoutMs:20000}));
  assert.equal((await checkVisualQuality(input)).status, 'preview-pass');
});

test('a wrapper that caches a commandJudge answer stays a preview on every later check', async () => {
  const control = canvasFixture('cache control');
  control.judge = matchingJudgeStub;
  assert.equal((await checkVisualQuality(control)).status, 'pass', 'control: a plain judge on another key passes');
  const preview = commandJudge(node, ['-e', answerScript('')], {timeoutMs:20000});
  let cached;
  const caching = async request => [...(cached ??= await preview(request))];
  for (let run = 1; run <= 3; run++) {
    const input = canvasFixture('cache');
    input.judge = caching;
    const report = await checkVisualQuality(input);
    assert.equal(report.status, 'preview-pass', `check ${run}`);
    assert.throws(() => assertVisualReport(report, input), /visual check did not pass/);
  }
  const later = canvasFixture('cache');
  later.judge = matchingJudgeStub;
  const report = await checkVisualQuality(later);
  assert.equal(report.status, 'preview-pass', 'a key a preview answered stays a preview in this process');
  assert.throws(() => assertVisualReport({...report, status:'pass'}, later), /a preview judged this key/,
    'a preview report rewritten to pass is refused');
});

test('a second loaded copy of the checker sees the preview marks of the first', async () => {
  const copy = await import(`../skills/game-verify/visual-quality.mjs?copy=${Date.now()}`);
  assert.notEqual(copy.commandJudge, commandJudge, 'control: this is a separate module instance');
  const control = canvasFixture('module copy control');
  control.judge = matchingJudgeStub;
  assert.equal((await copy.checkVisualQuality(control)).status, 'pass', 'control: the copy passes a plain judge');
  const input = canvasFixture('module copy');
  const preview = commandJudge(node, ['-e', answerScript('')], {timeoutMs:20000});
  input.judge = async request => [...await preview(request)];
  assert.equal((await copy.checkVisualQuality(input)).status, 'preview-pass');
});

test('a registry of another shape under the preview name does not break the checker', async () => {
  const name = Symbol.for('ongame.visual-quality.preview/v1'), saved = globalThis[name];
  globalThis[name] = {keys:[]};
  try {
    const copy = await import(`../skills/game-verify/visual-quality.mjs?foreign=${Date.now()}`);
    const control = canvasFixture('foreign registry control');
    control.judge = matchingJudgeStub;
    const report = await copy.checkVisualQuality(control);
    assert.equal(report.status, 'pass', JSON.stringify(report));
    assert.doesNotThrow(() => copy.assertVisualReport(report, control));
    const input = canvasFixture('foreign registry');
    input.judge = copy.commandJudge(node, ['-e', answerScript('')], {timeoutMs:20000});
    assert.equal((await copy.checkVisualQuality(input)).status, 'preview-pass');
    assert.deepEqual(globalThis[name], {keys:[]}, 'the foreign registry is left alone');
  } finally { globalThis[name] = saved; }
});

test('lockVisualReference reads a tolerance for a __proto__ region only from an own key', () => {
  const {observations, sessions} = canvasFixture('proto region');
  observations[2].id = '__proto__'; sessions[1].regions = ['__proto__'];
  const own = Object.fromEntries(observations.map(o => [o.id, {paletteDistance:8}]));
  assert.ok(Object.hasOwn(own, '__proto__'), 'control: Object.fromEntries makes an own key');
  assert.deepEqual(lockVisualReference({observations:clone(observations), sessions:clone(sessions), tolerances:own}).regions[2].tolerance, {paletteDistance:8});
  const assigned = Object.fromEntries(observations.slice(0, 2).map(o => [o.id, {paletteDistance:8}]));
  assigned['__proto__'] = {paletteDistance:8}; // sets the prototype, not a tolerance
  assert.throws(() => lockVisualReference({observations, sessions, tolerances:assigned}), /__proto__: missing fixed tolerances/);
});

test('commandJudge refuses malformed setup', () => {
  assert.throws(() => commandJudge('', []), /invalid judge command/);
  assert.throws(() => commandJudge(node, 'no'), /invalid judge command/);
  assert.throws(() => commandJudge(node, [], {timeoutMs:0}), /invalid judge timeout/);
});

// Font files: build the smallest sfnt, WOFF, WOFF2 and collection files that hold a name table.
function nameTable(records) {
  const strings = records.map(([platform, , , , text]) => platform === 1 ? Buffer.from(text, 'latin1') : Buffer.from(text, 'utf16le').swap16());
  const head = Buffer.alloc(6 + 12 * records.length);
  head.writeUInt16BE(0, 0); head.writeUInt16BE(records.length, 2); head.writeUInt16BE(head.length, 4);
  let offset = 0;
  records.forEach(([platform, encoding, language, id], i) => {
    const r = 6 + 12 * i;
    head.writeUInt16BE(platform, r); head.writeUInt16BE(encoding, r + 2); head.writeUInt16BE(language, r + 4);
    head.writeUInt16BE(id, r + 6); head.writeUInt16BE(strings[i].length, r + 8); head.writeUInt16BE(offset, r + 10);
    offset += strings[i].length;
  });
  return Buffer.concat([head, ...strings]);
}
const NAME = nameTable([
  [3, 1, 0x409, 1, 'Fixture Light'], [3, 1, 0x409, 4, 'Fixture Light Regular'], [3, 1, 0x409, 6, 'FixtureLight-Regular'],
  [3, 1, 0x409, 16, 'Fixture'], [1, 0, 0, 1, 'Fixture Mac'], [3, 1, 0x409, 2, 'Regular'],
]);
const HEAD = Buffer.alloc(54);
function sfnt(tables, version = 0x00010000) {
  const dir = Buffer.alloc(12 + 16 * tables.length); dir.writeUInt32BE(version, 0); dir.writeUInt16BE(tables.length, 4);
  let offset = dir.length; const bodies = [];
  tables.forEach(([tag, data], i) => {
    const r = 12 + 16 * i; dir.write(tag, r, 'latin1'); dir.writeUInt32BE(offset, r + 8); dir.writeUInt32BE(data.length, r + 12);
    const padded = Buffer.concat([data, Buffer.alloc((4 - data.length % 4) % 4)]); bodies.push(padded); offset += padded.length;
  });
  return Buffer.concat([dir, ...bodies]);
}
function woff(tables) {
  const dir = Buffer.alloc(44 + 20 * tables.length); dir.write('wOFF', 0, 'latin1'); dir.writeUInt32BE(0x00010000, 4); dir.writeUInt16BE(tables.length, 12);
  let offset = dir.length; const bodies = [];
  tables.forEach(([tag, data], i) => {
    const packed = deflateSync(data), stored = packed.length < data.length ? packed : data, r = 44 + 20 * i;
    dir.write(tag, r, 'latin1'); dir.writeUInt32BE(offset, r + 4); dir.writeUInt32BE(stored.length, r + 8); dir.writeUInt32BE(data.length, r + 12);
    const padded = Buffer.concat([stored, Buffer.alloc((4 - stored.length % 4) % 4)]); bodies.push(padded); offset += padded.length;
  });
  dir.writeUInt32BE(offset, 8);
  return Buffer.concat([dir, ...bodies]);
}
const base128 = n => { const out = [n & 127]; while ((n = Math.floor(n / 128))) out.unshift(128 | (n & 127)); return Buffer.from(out); };
// A table given an original length is stored transformed: glyf and loca with version 0, others with version 1.
function woff2(tables, flavor = 0x00010000) {
  const known = {head:1, hmtx:3, name:5, glyf:10, loca:11};
  const entries = tables.map(([tag, data, original]) => {
    const version = original === undefined ? (tag === 'glyf' || tag === 'loca' ? 3 : 0) : (tag === 'glyf' || tag === 'loca' ? 0 : 1);
    const flags = known[tag] === undefined ? Buffer.concat([Buffer.from([63 | version << 6]), Buffer.from(tag, 'latin1')]) : Buffer.from([known[tag] | version << 6]);
    return Buffer.concat([flags, base128(original ?? data.length), ...(original === undefined ? [] : [base128(data.length)])]);
  });
  const stream = brotliCompressSync(Buffer.concat(tables.map(([, data]) => data)));
  const header = Buffer.alloc(48); header.write('wOF2', 0, 'latin1'); header.writeUInt32BE(flavor, 4);
  header.writeUInt16BE(tables.length, 12); header.writeUInt32BE(stream.length, 20);
  const file = Buffer.concat([header, ...entries, stream]); file.writeUInt32BE(file.length, 8);
  return file;
}
const EXPECTED = {families:['Fixture', 'Fixture Light', 'Fixture Light Regular', 'Fixture Mac'], postScriptNames:['FixtureLight-Regular']};

for (const [name, bytes] of [
  ['TrueType', sfnt([['head', HEAD], ['name', NAME]])],
  ['OpenType CFF', sfnt([['name', NAME]], 0x4f54544f)],
  ['WOFF', woff([['head', HEAD], ['name', NAME]])],
  ['WOFF2 with a known and an arbitrary tag', woff2([['head', HEAD], ['zzzz', Buffer.from('pad!')], ['name', NAME]])],
  ['WOFF2 with transformed glyf, loca and hmtx tables', woff2([['glyf', Buffer.alloc(12, 7), 40], ['loca', Buffer.alloc(0), 20], ['hmtx', Buffer.alloc(6, 1), 16], ['name', NAME]])],
]) test(`fontFileNames reads family and PostScript names from ${name}`, () => {
  assert.deepEqual(fontFileNames(bytes), EXPECTED);
});

test('fontFileNames reads every font of a collection', () => {
  const one = sfnt([['name', NAME]]), other = sfnt([['name', nameTable([[3, 1, 0x409, 1, 'Second'], [3, 1, 0x409, 6, 'Second-Bold']])]]);
  const head = Buffer.alloc(20); head.write('ttcf', 0, 'latin1'); head.writeUInt32BE(0x00010000, 4); head.writeUInt32BE(2, 8);
  const shift = (font, by) => { const copy = Buffer.from(font), n = copy.readUInt16BE(4);
    for (let i = 0; i < n; i++) copy.writeUInt32BE(copy.readUInt32BE(12 + 16 * i + 8) + by, 12 + 16 * i + 8); return copy; };
  head.writeUInt32BE(20, 12); head.writeUInt32BE(20 + one.length, 16);
  const ttc = Buffer.concat([head, shift(one, 20), shift(other, 20 + one.length)]);
  assert.deepEqual(fontFileNames(ttc), {families:[...EXPECTED.families, 'Second'].sort(), postScriptNames:['FixtureLight-Regular', 'Second-Bold']});
});

for (const [name, bytes] of [
  ['garbage', Buffer.from('not a font at all')],
  ['a font without a name table', sfnt([['head', HEAD]])],
  ['a truncated table directory', sfnt([['name', NAME]]).subarray(0, 20)],
  ['a WOFF2 collection', woff2([['name', NAME]], 0x74746366)],
  ['a WOFF2 with a broken stream', Buffer.concat([woff2([['name', NAME]]).subarray(0, 60), Buffer.alloc(8)])],
]) test(`fontFileNames refuses ${name}`, () => {
  assert.throws(() => fontFileNames(bytes), /unreadable font file/);
});

test('fontFileNames refuses a name table built to exhaust memory', async () => {
  // 65,535 records of 64 KiB that overlap the record list, so each one is a different string: about 4 GB if all were read.
  const count = 65535, length = 65534, table = Buffer.alloc(6 + 12 * count);
  table.writeUInt16BE(count, 2); table.writeUInt16BE(0, 4);
  for (let i = 0; i < count; i++) {
    const r = 6 + 12 * i;
    table.writeUInt16BE(3, r); table.writeUInt16BE(1, r + 2); table.writeUInt16BE(0x409, r + 4);
    table.writeUInt16BE(i % 2 ? 1 : 6, r + 6); table.writeUInt16BE(length, r + 8); table.writeUInt16BE(i, r + 10);
  }
  const dir = await mkdtemp(join(tmpdir(), 'font-names-'));
  try {
    const file = join(dir, 'bomb.ttf');
    await writeFile(file, sfnt([['head', HEAD], ['name', table]]));
    // A separate process with a small heap: without a limit the read ends in an out-of-memory crash, not an error.
    const script = `import(process.argv[1]).then(({fontFileNames}) => { try { fontFileNames(require('fs').readFileSync(process.argv[2])); console.log('read'); } catch (e) { console.log(e.message); } });`;
    const child = spawn(node, ['--max-old-space-size=128', '-e', script, MODULE, file], {stdio:['ignore', 'pipe', 'pipe']});
    let out = ''; child.stdout.on('data', d => { out += d; }); child.stderr.resume();
    const code = await new Promise(resolve => child.on('exit', resolve));
    assert.equal(code, 0, `the read crashed: ${out}`);
    assert.equal(out.trim(), 'unreadable font file');
  } finally { await rm(dir, {recursive:true, force:true}); }
});

test('classifyCanvasFonts counts a family that also loaded from outside the build as not shipped', () => {
  const buildFonts = [{path:'font.ttf', families:['FreeSans'], postScriptNames:['FreeSans']}];
  const records = [{text:'Play', font:'40px GameFont', used:[{family:'FreeSans', postScriptName:'FreeSans', custom:true}]}];
  assert.deepEqual(classifyCanvasFonts({records, buildFonts, domFonts:[]}).systemFonts, [], 'control: the build file alone ships it');
  assert.deepEqual(classifyCanvasFonts({records, buildFonts, domFonts:[], foreignFamilies:['FreeSans']}),
    {fonts:['FreeSans'], systemFonts:['FreeSans'], unusedFonts:[]});
});

test('classifyCanvasFonts counts only loaded build fonts as shipped', () => {
  const buildFonts = [{path:'fonts/a.woff2', families:['Fredoka Light', 'Fredoka Light Regular'], postScriptNames:['FredokaLight-Regular']}];
  const used = (family, postScriptName, custom) => ({text:'Play', font:'600 40px Fredoka', used:[{family, postScriptName, custom}]});
  const result = classifyCanvasFonts({records:[
    used('Fredoka Light', 'FredokaLight-Regular', true),
    used('WenQuanYi Zen Hei', 'WenQuanYiZenHei', false),
    used('Fredoka Light', 'FredokaLight-Regular', false),
    used('Fredoka Light', 'FredokaLight-Bold', true),
  ], buildFonts, domFonts:[]});
  assert.deepEqual(result, {fonts:['Fredoka Light', 'WenQuanYi Zen Hei'], systemFonts:['Fredoka Light', 'WenQuanYi Zen Hei'], unusedFonts:[]});
  const shippedOnly = classifyCanvasFonts({records:[used('Fredoka Light', 'FredokaLight-Regular', true)], buildFonts, domFonts:[]});
  assert.deepEqual(shippedOnly, {fonts:['Fredoka Light'], systemFonts:[], unusedFonts:[]});
});

test('classifyCanvasFonts does not ship a used font whose PostScript name is empty', () => {
  const buildFonts = [{path:'fonts/a.woff2', families:['Fredoka Light'], postScriptNames:['FredokaLight-Regular']}];
  const used = postScriptName => ({text:'Play', font:'40px Fredoka', used:[{family:'Fredoka Light', postScriptName, custom:true}]});
  assert.deepEqual(classifyCanvasFonts({records:[used('FredokaLight-Regular')], buildFonts, domFonts:[]}).systemFonts, [],
    'control: the matching PostScript name ships');
  for (const name of ['', undefined]) assert.deepEqual(classifyCanvasFonts({records:[used(name)], buildFonts, domFonts:[]}).systemFonts,
    ['Fredoka Light'], `PostScript name ${JSON.stringify(name)}`);
});

test('classifyCanvasFonts names a loaded build font that no text used', () => {
  const buildFonts = [{path:'fonts/a.woff2', families:['Fredoka Light'], postScriptNames:['FredokaLight-Regular']},
    {path:'fonts/sdf.ttf', families:['Signed Distance'], postScriptNames:['SignedDistance']}];
  const records = [{text:'Play', font:'40px Fredoka', used:[{family:'Fredoka Light', postScriptName:'FredokaLight-Regular', custom:true}]}];
  assert.deepEqual(classifyCanvasFonts({records, buildFonts, domFonts:[]}).unusedFonts, ['fonts/sdf.ttf']);
  assert.deepEqual(classifyCanvasFonts({records, buildFonts, domFonts:['Signed Distance']}).unusedFonts, []);
});
