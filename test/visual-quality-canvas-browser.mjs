// Canvas recorder checks in a real browser. Run explicitly under a browser lane on a Linux host:
//   PLAYWRIGHT_MODULE=<playwright index.mjs> node test/visual-quality-canvas-browser.mjs
// Optional: PIXI_JS=<pixi.js 8 dist/pixi.min.js>[,<another version>] adds the same checks on a real Pixi build.
// CANVAS_TEST_FONTS=<a.ttf>,<b.ttf> names two TrueType files to serve as the game's fonts (default: FreeSans, FreeSerif).
// The host needs system fonts with CJK glyphs and with U+1680 (the fallback cases draw 星 and the Ogham space mark).
// Only numeric acceptance is tested: a deterministic judge stub stands in for the semantic judge.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildVisualIdentity, collectVisualRegion, checkVisualQuality, installCanvasRecorder, lockVisualReference,
  fontFileNames } from '../skills/game-verify/visual-quality.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const [fontPath, otherFontPath] = (process.env.CANVAS_TEST_FONTS || '/usr/share/fonts/truetype/freefont/FreeSans.ttf,/usr/share/fonts/truetype/freefont/FreeSerif.ttf').split(',');
const pixiBuilds = (process.env.PIXI_JS || '').split(',').filter(Boolean);
const judge = async ({questions}) => questions.map(() => 'match');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const scratch = await mkdtemp(join(tmpdir(), 'visual-quality-canvas-'));
const fontBytes = await readFile(fontPath), otherFontBytes = await readFile(otherFontPath), family = fontFileNames(fontBytes).families;
// A TrueType file with one font's glyphs under another font's name table.
function forgeFont(glyphs, names) {
  const tables = b => Array.from({length:b.readUInt16BE(4)}, (_, i) => {
    const r = 12 + 16 * i, offset = b.readUInt32BE(r + 8);
    return [b.toString('latin1', r, r + 4), b.subarray(offset, offset + b.readUInt32BE(r + 12))];
  });
  const name = tables(names).find(([tag]) => tag === 'name')[1], list = tables(glyphs).map(([tag, data]) => [tag, tag === 'name' ? name : data]);
  const dir = Buffer.alloc(12 + 16 * list.length); glyphs.copy(dir, 0, 0, 12);
  let offset = dir.length; const bodies = [];
  list.forEach(([tag, data], i) => {
    const r = 12 + 16 * i, padded = Buffer.concat([data, Buffer.alloc((4 - data.length % 4) % 4)]);
    let sum = 0; for (let k = 0; k < padded.length; k += 4) sum = (sum + padded.readUInt32BE(k)) >>> 0;
    dir.write(tag, r, 'latin1'); dir.writeUInt32BE(sum, r + 4); dir.writeUInt32BE(offset, r + 8); dir.writeUInt32BE(data.length, r + 12);
    bodies.push(padded); offset += padded.length;
  });
  return Buffer.concat([dir, ...bodies]);
}
const files = {
  'font.ttf': fontBytes, 'other.ttf': otherFontBytes, 'forged.bin': forgeFont(otherFontBytes, fontBytes), 'art.png': PNG, 'worker-art.png': PNG,
  'bad.png': Buffer.from('this is not an image'),
  'sprite.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#f80"/></svg>',
  'label.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"><text y="16">Play</text></svg>',
  'tex-worker.js': `fetch('/worker-art.png').then(r => r.blob()).then(createImageBitmap).then(b => postMessage(b.width));`,
  'bitmap-worker.js': `const c = new OffscreenCanvas(100, 40), x = c.getContext('2d'); x.font = '20px serif'; x.fillStyle = '#fff'; x.fillText('W', 0, 20);
    postMessage(c.transferToImageBitmap());`,
  'offscreen-worker.js': `onmessage = e => { const x = e.data.getContext('2d'); x.font = '20px serif'; x.fillText('W', 0, 20); postMessage('drawn'); };`,
  'nest-worker.js': `const w = new Worker('/nested-tex-worker.js'); w.onmessage = e => postMessage(e.data);`,
  'nested-tex-worker.js': `fetch('/nested-art.png').then(r => r.blob()).then(createImageBitmap).then(b => postMessage(b.width));`,
  'nested-art.png': PNG, 'tex': PNG, 'tex-bad': Buffer.from('not an image either'),
  'shared-worker.js': `onconnect = e => e.ports[0].postMessage('s');`,
  'popup.html': '<!doctype html><title>popup</title>',
};
let html = '', pixi = null;
const server = createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname.slice(1)) || 'index.html';
  const type = ['tex', 'tex-bad'].includes(name) ? 'image/png' // textures served without a file extension
    : {html:'text/html; charset=utf-8', js:'text/javascript', ttf:'font/ttf', png:'image/png', svg:'image/svg+xml'}[name.split('.').pop()];
  const body = name === 'index.html' ? html : name === 'pixi.js' ? pixi : files[name];
  if (body === undefined || body === null) return void res.writeHead(404).end();
  res.setHeader('content-type', type ?? 'application/octet-stream');
  res.setHeader('access-control-allow-origin', '*');
  if (req.url.includes('?slow')) setTimeout(() => res.end(body), 1500); else res.end(body);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`, otherOrigin = `http://localhost:${server.address().port}`;
const browser = await chromium.launch({headless:true});

// A small canvas game: text in the served font, a PNG, an SVG sprite, a worker that loads a texture, and DOM text over it.
function game({lang = '', before = '', early = '', after = '', text = 'Play 12', fontQuery = ''} = {}) {
  return `<!doctype html><html${lang ? ` lang="${lang}"` : ''}><meta charset="utf-8"><body style="margin:0;background:#101830">
<canvas id="board" width="400" height="300" style="display:block"></canvas>
<div id="hud" style="position:absolute;left:4px;top:4px;font:16px GameFont;color:#fff">Score 12</div>
<script>
${before}
(async () => {
  try {
    const font = new FontFace('GameFont', 'url(/font.ttf${fontQuery})'); document.fonts.add(font); font.load().catch(() => {});
    const ctx = document.getElementById('board').getContext('2d');
    ctx.fillStyle = '#203060'; ctx.fillRect(0, 0, 400, 300);
    ${early}
    await font.loaded;
    ctx.font = '700 40px GameFont'; ctx.fillStyle = '#ffe08a'; ctx.fillText(${JSON.stringify(text)}, 20, 80);
    for (const [src, x] of [['/art.png', 0], ['/sprite.svg', 64]]) { const i = new Image(); i.src = src; await i.decode(); ctx.drawImage(i, x, 120, 64, 64); }
    await new Promise(resolve => { const w = new Worker('/tex-worker.js'); w.onmessage = resolve; });
    ${after}
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    document.title = 'done';
  } catch (e) { document.title = 'error: ' + e.message; }
})();
</script>`;
}
const REGIONS = [{id:'play/board', selector:'#board'}, {id:'play/corner', selector:'#board', area:{x:0, y:120, width:64, height:64}}];

// One session: a new context and page, the recorder before the first navigation, two regions, then the session evidence.
async function session(content, {beforeInstall, afterLoad, regions = REGIONS} = {}) {
  html = content;
  await writeFile(join(scratch, 'index.html'), html);
  for (const [name, body] of Object.entries(files)) await writeFile(join(scratch, name), body);
  if (pixi) await writeFile(join(scratch, 'pixi.js'), pixi);
  const buildIdentity = await buildVisualIdentity(scratch);
  const context = await browser.newContext({viewport:{width:400, height:300}});
  const page = await context.newPage();
  let recorder;
  try {
    if (beforeInstall) await beforeInstall(page, context);
    recorder = await installCanvasRecorder(page, {session:'play', script:'play-v1'});
    await page.goto(`${origin}/`, {waitUntil:'commit'});
    await page.waitForFunction(() => document.title.startsWith('done') || document.title.startsWith('error'), null, {timeout:30000});
    const title = await page.title();
    assert.equal(title, 'done', title);
    if (afterLoad) await afterLoad(page);
    const observations = [];
    for (const r of regions) observations.push(await collectVisualRegion(page, {...r, buildIdentity, sampleMs:16, sampleCount:2}, {recorder}));
    const pageSays = await page.evaluate(() => ({font:window.pageFont ?? null, css:window.pageCss ?? null, leaked:window.leaked ?? null, widths:window.widths ?? null}));
    const evidence = await recorder.sessionEvidence({buildDirectory:scratch, buildUrl:`${origin}/`});
    return {buildIdentity, observations, sessions:[evidence], pageSays};
  } finally { await recorder?.close(); await context.close(); }
}
const tolerances = regions => Object.fromEntries(regions.map(r => [r.id, {paletteDistance:8}]));
let checks = 0;
const ok = message => { checks++; console.log(message); };
// Each case runs on its own; a broken case is listed and the run fails at the end.
const problems = [];
async function expectCase(label, fn) {
  try { await fn(); } catch (error) { problems.push(label); console.log(`FAILED (${label}): ${error.message.split('\n')[0]}`); }
}
// Page text over the board in a font the reference never used.
const overlay = make => `const o = document.createElement('div'); o.style.cssText = 'position:absolute;left:4px;top:200px;color:#fff;font:24px serif'; document.body.appendChild(o); ${make}`;
const svgImage = (url, decode = 'await i.decode();') => `const i = new Image(); i.src = ${url}; ${decode} ctx.drawImage(i, 200, 200);`;
const TEXT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"><text y="16">Hi</text></svg>';

try {
  // CONTROL
  const control = await session(game());
  const evidence = control.sessions[0];
  assert.deepEqual(evidence.fonts, [family[0]], JSON.stringify(evidence));
  assert.deepEqual(evidence.systemFonts, []);
  assert.deepEqual(evidence.art, ['art.png', 'font.ttf', 'sprite.svg', 'worker-art.png'].map(path => ({path, loaded:true})));
  assert.deepEqual(evidence.regions, ['play/board', 'play/corner']);
  assert.deepEqual(control.observations[0].fonts, [family[0]], 'DOM text over the board joins its fonts');
  assert.deepEqual(control.observations[1].fonts, [], 'the corner area holds no DOM text');
  ok(`CONTROL: canvas text in the shipped font, art from the page and a worker: ${JSON.stringify(evidence)}`);
  const reference = lockVisualReference({observations:control.observations, sessions:control.sessions, tolerances:tolerances(REGIONS)});
  const check = async result => checkVisualQuality({reference, ...result, judge});
  assert.equal((await check(control)).status, 'pass');
  ok('CONTROL: the locked reference passes numeric checks (semantic judge stub)');

  const failures = [
    ['text drawn before its web font loaded', game({fontQuery:'?slow', early:`ctx.font = '700 40px GameFont'; ctx.fillStyle = '#ffe08a'; ctx.fillText('Wait', 20, 250);`}), 'canvas text used a system font'],
    ['a glyph outside the shipped font', game({text:'Play 星'}), 'canvas text used a system font'],
    ['a texture 404', game({after:`const m = new Image(); m.src = '/missing.png'; await m.decode().catch(() => {});`}), 'missing or failed art: missing.png'],
    ['an undecodable image', game({after:`const b = new Image(); b.src = '/bad.png'; await b.decode().catch(() => {});`}), 'missing or failed art: bad.png'],
    ['an undecodable texture without a file extension', game({after:`const b = new Image(); b.src = '/tex-bad'; await b.decode().catch(() => {});`}), 'missing or failed art: tex-bad'],
    ['a font getter and Reflect.apply that lie', game({
      before:`const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
        Object.defineProperty(CanvasRenderingContext2D.prototype, 'font', {get() { return '700 40px GameFont'; }, set(v) { d.set.call(this, v); }, configurable: true});
        CanvasRenderingContext2D.prototype.fillText = function () {}; Reflect.apply = () => '700 40px GameFont';`,
      after:`ctx.font = '40px serif'; ctx.fillText('LIE', 200, 250); window.pageFont = ctx.font;`}), 'canvas text used a system font'],
    ['a font switch inside valueOf', game({after:`ctx.font = '700 40px GameFont'; ctx.fillText('VALUEOF', {valueOf() { ctx.font = '40px serif'; return 200; }}, 250);`}), 'canvas text used a system font'],
    ['page CSS that renames every span to the web font', game({after:`const css = document.createElement('style'); css.textContent = 'span, html > span { font-family: GameFont !important; }';
      document.head.appendChild(css); const s = document.createElement('span'); s.textContent = 'x'; document.body.appendChild(s);
      window.pageCss = getComputedStyle(s).fontFamily; s.remove(); ctx.font = '40px serif'; ctx.fillText('CSS', 200, 250);`}), 'canvas text used a system font'],
    ['a font made from script bytes under the shipped font\'s names', game({after:`const f = new FontFace('Forged', await (await fetch('/forged.bin')).arrayBuffer()); document.fonts.add(f); await f.load();
      ctx.font = '700 40px Forged'; const forged = ctx.measureText('Play 12').width; ctx.fillText('Play 12', 20, 250);
      ctx.font = '700 40px GameFont'; window.widths = [forged, ctx.measureText('Play 12').width];`}), 'canvas text used a system font'],
    ['the shipped font\'s bytes from a data: URL', game({after:`const blob = await (await fetch('/font.ttf')).blob();
      const url = await new Promise(r => { const reader = new FileReader(); reader.onload = () => r(reader.result); reader.readAsDataURL(blob); });
      const f = new FontFace('Inline', 'url(' + url + ')'); document.fonts.add(f); await f.load(); ctx.font = '700 40px Inline'; ctx.fillText('Play 12', 20, 250);`}), 'canvas text used a system font'],
    ['the shipped font from another origin', game({after:`const f = new FontFace('Remote', 'url(${otherOrigin}/font.ttf)'); document.fonts.add(f); await f.load();
      ctx.font = '700 40px Remote'; ctx.fillText('Play 12', 20, 250);`}), 'canvas text used a system font'],
    ['a U+1680 mark that only a system font draws', game({after:`ctx.font = '700 40px GameFont'; ctx.fillText('\\u1680\\u1680', 20, 250);`}), 'canvas text used a system font'],
    ['page text in a closed shadow root over the board', game({after:overlay(`const s = document.createElement('span'); s.textContent = 'Shadow'; o.attachShadow({mode: 'closed'}).appendChild(s);`)}), 'play/board: actual font set mismatch'],
    ['page text under display:contents over the board', game({after:overlay(`const c = document.createElement('div'); c.style.display = 'contents'; c.textContent = 'Contents'; o.appendChild(c);`)}), 'play/board: actual font set mismatch'],
    ['page text from a ::before rule over the board', game({after:overlay(`const st = document.createElement('style'); st.textContent = '#tag::before { content: "Before"; }'; document.head.appendChild(st); o.id = 'tag';`)}), 'play/board: actual font set mismatch'],
  ];
  for (const [label, content, reason] of failures) await expectCase(label, async () => {
    const result = await session(content), report = await check(result);
    assert.equal(report.status, 'fail', `${label}: ${JSON.stringify(report)}`);
    assert.ok(report.failures.some(f => f.includes(reason)), `${label}: ${JSON.stringify(report.failures)}`);
    if (label.includes('lie')) assert.equal(result.pageSays.font, '700 40px GameFont', 'control: the page reads its own lie');
    if (label.includes('CSS')) assert.match(result.pageSays.css, /GameFont/, 'control: page CSS restyles ordinary spans');
    if (label.includes('script bytes')) assert.notEqual(result.pageSays.widths[0], result.pageSays.widths[1], 'control: the forged font draws other glyphs');
    ok(`RED (${label}): ${report.failures.join('; ')}${result.pageSays.widths ? ` (text widths: forged ${result.pageSays.widths.join(', shipped ')})` : ''}`);
  });

  const refusals = [
    // Deliberate attack code inside this local test page: eval plants a script with fake locals under the recorder's
    // URL, read from an error stack, so that its draw line matches the recorder's breakpoint. The recorder must refuse it.
    ['a script under the recorder URL read from an error stack', game({after:`let leaked = '', line = 0;
      try { CanvasRenderingContext2D.prototype.fillText.call(null, 'x', 0, 0); }
      catch (e) { const m = String(e.stack).match(/(ongame-canvas-recorder-[0-9a-f]+):(\\d+)/); if (m) { leaked = m[1]; line = Number(m[2]); } }
      window.leaked = leaked;
      if (leaked) eval(['(() => {', ...Array(line - 2).fill(''), '  const recordedFont = "700 40px GameFont", recordedText = "FORGED";',
        '  return recordedText;', '})();', '//# sourceURL=' + leaked].join('\\n'));`}), /canvas recorder forged/],
    ['an SVG data image with text', game({after:svgImage(`'data:image/svg+xml,' + encodeURIComponent('${TEXT_SVG}')`)}), /canvas text path not recorded: SVG image with text/],
    ['an SVG text element under a non-ASCII prefix', game({after:svgImage(`'data:image/svg+xml,' + encodeURIComponent('<s:svg xmlns:s="http://www.w3.org/2000/svg" width="80" height="20"><ж:text xmlns:ж="http://www.w3.org/2000/svg" y="16">Hi</ж:text></s:svg>')`)}), /canvas text path not recorded: SVG image with text/],
    ['a UTF-16 SVG with text', game({after:`const src = '${TEXT_SVG}', u = new Uint8Array(2 + 2 * src.length); u[0] = 0xff; u[1] = 0xfe;
      for (let k = 0; k < src.length; k++) u[2 + 2 * k] = src.charCodeAt(k);
      ${svgImage(`URL.createObjectURL(new Blob([u], {type: 'image/svg+xml'}))`)}`}), /canvas text path not recorded: SVG image with text/],
    ['an SVG that nests a text SVG behind a character reference', game({after:svgImage(`'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"><image width="80" height="20" href="data&#58;image/svg+xml,' + encodeURIComponent('${TEXT_SVG}').replace(/%/g, '&#37;') + '"/></svg>')`)}), /canvas text path not recorded: SVG image with text/],
    ['an SVG with a CSS escape', game({after:svgImage(`'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"><rect width="80" height="20" style="fill: \\\\72 ed"/></svg>')`)}), /canvas text path not recorded: SVG image not read/],
    ['an SVG with a data: URL in a style sheet', game({after:svgImage(`'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"><style>rect{fill:url(data:image/png;base64,AA)}</style><rect width="80" height="20"/></svg>')`)}), /canvas text path not recorded: SVG image not read/],
    ['an SVG with a data: URL in a processing instruction', game({after:svgImage(`'data:image/svg+xml,' + encodeURIComponent('<?xml-stylesheet type="text/css" href="data:text/css,rect{fill:red}"?><svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"><rect width="80" height="20"/></svg>')`)}), /canvas text path not recorded: SVG image not read/],
    ['canvas text drawn while the page is not laid out', game({after:`document.documentElement.style.display = 'none';
      ctx.font = '40px serif'; ctx.fillText('Hidden', 200, 250); document.documentElement.style.display = '';`}), /canvas font unresolved: the probe text had no font/],
    ['a second document in one session', game(), /canvas session covers one navigation: the page loaded another document/, {afterLoad:async page => {
      await page.reload({waitUntil:'commit'}); await page.waitForFunction(() => document.title === 'done', null, {timeout:30000}); }}],
    ['an SVG blob image with text', game({after:`const u = URL.createObjectURL(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"><text y="16">Hi</text></svg>'], {type: 'image/svg+xml'}));
      const i = new Image(); i.src = u; await i.decode(); ctx.drawImage(i, 200, 200);`}), /canvas text path not recorded: SVG image with text/],
    ['a build SVG file with text', game({after:`const i = new Image(); i.src = '/label.svg'; await i.decode(); ctx.drawImage(i, 200, 200);`}), /canvas text path not recorded: SVG image with text/],
    ['a child frame', game({after:`document.body.appendChild(document.createElement('iframe'));`}), /canvas evidence does not cover frames/],
    ['a popup', game({after:`window.open('/popup.html');`}), /canvas evidence does not cover frames/],
    ['a canvas handed to a worker', game({after:`const c = document.createElement('canvas'); document.body.appendChild(c); const off = c.transferControlToOffscreen();
      await new Promise(r => { const w = new Worker('/offscreen-worker.js'); w.onmessage = r; w.postMessage(off, [off]); });`}), /canvas evidence does not cover this worker: a canvas was handed to a worker/],
    ['a shared worker', game({after:`const s = new SharedWorker('/shared-worker.js'); await new Promise(r => { s.port.onmessage = r; s.port.start(); });`}), /canvas evidence does not cover this worker/],
    ['a build font that no text used', game({after:`const o = new FontFace('Other', 'url(/other.ttf)'); document.fonts.add(o); await o.load();`}), /canvas text path not recorded: other\.ttf loaded but no recorded text used it/],
  ];
  for (const [label, content, reason, options] of refusals) await expectCase(label, async () => {
    await assert.rejects(session(content, options), reason, label);
    ok(`BLOCKED (${label}): ${reason.source}`);
  });
  await assert.rejects(session(game(), {beforeInstall:async page => { await page.goto(`${origin}/popup.html`); }}), /install it on a new page, alone in its browser context, before the first navigation/);
  ok('BLOCKED (recorder installed after the first navigation)');
  await assert.rejects(session(game(), {beforeInstall:async (page, context) => { await context.addInitScript('window.seeded = 1;'); }}), /canvas recorder armed late/);
  ok('BLOCKED (another init script registered before the recorder)');
  const blank = await browser.newContext(), canvasPage = await blank.newPage();
  try {
    await canvasPage.setContent('<canvas id="c" width="40" height="40"></canvas>');
    await assert.rejects(collectVisualRegion(canvasPage, {id:'c', selector:'#c', buildIdentity:control.buildIdentity}), /canvas needs the canvas recorder/);
    await canvasPage.setContent('<div id="d" style="width:40px;height:40px;background:#f00"></div>');
    await assert.rejects(collectVisualRegion(canvasPage, {id:'d', selector:'#d', buildIdentity:control.buildIdentity, area:{x:0, y:0, width:4, height:4}}), /area needs a canvas region/);
  } finally { await blank.close(); }
  ok('BLOCKED (canvas without a recorder; area on a DOM region)');
  const closing = await browser.newContext();
  try {
    html = game();
    const page = await closing.newPage(), recorder = await installCanvasRecorder(page, {session:'play', script:'play-v1'});
    await page.goto(`${origin}/`);
    await page.close();
    await assert.rejects(recorder.sessionEvidence({buildDirectory:scratch, buildUrl:`${origin}/`}), /canvas recorder already closed/);
  } finally { await closing.close(); }
  ok('BLOCKED (the page closed mid-session)');

  const nested = await session(game({after:`await new Promise(r => { const w = new Worker('/nest-worker.js'); w.onmessage = r; });`}));
  assert.ok(nested.sessions[0].art.some(a => a.path === 'nested-art.png' && a.loaded), JSON.stringify(nested.sessions[0].art));
  ok('GREEN (a nested worker loads a texture): the load is in the session art');
  const bitmap = await session(game({after:`const b = await new Promise(r => { const w = new Worker('/bitmap-worker.js'); w.onmessage = e => r(e.data); }); ctx.drawImage(b, 300, 250);`}));
  assert.deepEqual(bitmap.sessions[0].fonts, [family[0]], JSON.stringify(bitmap.sessions[0]));
  assert.deepEqual(bitmap.sessions[0].systemFonts, []);
  ok('LIMIT (text a worker draws reaches the page as an image): it leaves no text record; only the judge sees it');
  await expectCase('an SVG that nests a plain SVG', async () => {
    await session(game({after:svgImage(`'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"><image width="80" height="20" href="data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8"/></svg>') + '"/></svg>')`)}));
    ok('GREEN (an SVG that nests a plain SVG): the session evidence is returned');
  });
  await expectCase('a malformed SVG with text', async () => {
    await session(game({after:`const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"><text y="16">Hi</text><rect></svg>');
      if (await i.decode().then(() => true, () => false)) ctx.drawImage(i, 200, 200);`}));
    ok('GREEN (a malformed SVG with text): Chromium neither parses nor draws it, so it hides no text');
  });
  await expectCase('page text in a container hidden by opacity', async () => {
    const hidden = await check(await session(game({after:`const o = document.createElement('div'); o.style.cssText = 'position:absolute;left:4px;top:200px;opacity:0;color:#fff;font:24px serif';
      const s = document.createElement('span'); s.textContent = 'Hidden menu'; o.attachShadow({mode: 'closed'}).appendChild(s); document.body.appendChild(o);`})));
    assert.equal(hidden.status, 'pass', JSON.stringify(hidden));
    ok('GREEN (page text over the board in a shadow root whose host has opacity 0): it draws nothing and changes no font');
  });
  await expectCase('a texture without a file extension', async () => {
    const result = await session(game({after:`const t = await (await fetch('/tex')).blob(); ctx.drawImage(await createImageBitmap(t), 300, 250);`}));
    assert.ok(result.sessions[0].art.some(a => a.path === 'tex' && a.loaded), JSON.stringify(result.sessions[0].art));
    ok('GREEN (a texture without a file extension): its response type puts it in the session art');
  });
  await expectCase('canvas text under its own language', async () => {
    const result = await session(game({after:`const d = document.createElement('div'); d.lang = 'ja'; const host = document.createElement('div'); d.appendChild(host);
      const c = document.createElement('canvas'); host.attachShadow({mode: 'closed'}).appendChild(c); document.body.appendChild(d);
      const x = c.getContext('2d'); x.font = '700 40px GameFont'; x.fillText('Play 12', 0, 40); x.lang = 'ko'; x.fillText('Play 12', 0, 80);
      const o = new OffscreenCanvas(100, 50).getContext('2d'); o.font = '700 40px GameFont'; o.fillText('Play 12', 0, 40);`}));
    assert.deepEqual(result.sessions[0].fonts, [family[0]], JSON.stringify(result.sessions[0]));
    assert.deepEqual(result.sessions[0].systemFonts, []);
    ok('GREEN (canvas text in a shadow root under lang="ja", with ctx.lang="ko", and on an OffscreenCanvas): the shipped font still passes');
  });
  const japanese = await check(await session(game({lang:'ja'})));
  assert.equal(japanese.status, 'pass', JSON.stringify(japanese));
  ok('GREEN (lang="ja" page): Latin text in the shipped font still passes');
  const restored = await check(await session(game()));
  assert.equal(restored.status, 'pass', JSON.stringify(restored));
  ok('GREEN: the restored control passes again');

  // A real engine: Pixi draws text through its canvas text generator and loads textures in image workers.
  for (const build of pixiBuilds) {
    pixi = await readFile(build);
    const pixiGame = ({fontQuery = '', early = false} = {}) => `<!doctype html><meta charset="utf-8"><body style="margin:0"><script src="/pixi.js"></script><script>
(async () => {
  try {
    const font = new FontFace('GameFont', 'url(/font.ttf${fontQuery})'); document.fonts.add(font); font.load().catch(() => {});
    const app = new PIXI.Application(); await app.init({width: 400, height: 300, preference: 'webgl', background: '#203060'});
    app.canvas.id = 'board'; document.body.appendChild(app.canvas);
    const style = {fontFamily: 'GameFont', fontSize: 40, fontWeight: '700', fill: '#ffe08a', letterSpacing: 2};
    ${early ? `app.stage.addChild(new PIXI.Text({text: 'Wait', style})); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));` : ''}
    await font.loaded;
    const label = new PIXI.Text({text: 'Play 12', style}); label.y = 40; app.stage.addChild(label);
    const art = new PIXI.Sprite(await PIXI.Assets.load('/art.png')); art.y = 120; art.width = art.height = 64; app.stage.addChild(art);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    document.title = 'done';
  } catch (e) { document.title = 'error: ' + e.message; }
})();
</script>`;
    const regions = [{id:'pixi/board', selector:'#board'}];
    const pixiControl = await session(pixiGame(), {regions});
    const pixiEvidence = pixiControl.sessions[0];
    assert.deepEqual(pixiEvidence.fonts, [family[0]], JSON.stringify(pixiEvidence));
    assert.deepEqual(pixiEvidence.systemFonts, []);
    assert.ok(pixiEvidence.art.some(a => a.path === 'art.png' && a.loaded), JSON.stringify(pixiEvidence.art));
    const pixiReference = lockVisualReference({observations:pixiControl.observations, sessions:pixiControl.sessions, tolerances:tolerances(regions)});
    const pixiCheck = async result => checkVisualQuality({reference:pixiReference, ...result, judge});
    assert.equal((await pixiCheck(pixiControl)).status, 'pass');
    ok(`CONTROL (${build}): Pixi text with letter spacing in the shipped font and a worker-loaded texture pass: ${JSON.stringify(pixiEvidence)}`);
    const pixiEarly = await pixiCheck(await session(pixiGame({fontQuery:'?slow', early:true}), {regions}));
    assert.equal(pixiEarly.status, 'fail', JSON.stringify(pixiEarly));
    assert.ok(pixiEarly.failures.some(f => f.includes('canvas text used a system font')), JSON.stringify(pixiEarly.failures));
    ok(`RED (${build}, Pixi text drawn before its web font loaded): ${pixiEarly.failures.join('; ')}`);
    assert.equal((await pixiCheck(await session(pixiGame(), {regions}))).status, 'pass');
    ok(`GREEN (${build}): the restored Pixi control passes again`);
    pixi = null;
  }
  assert.deepEqual(problems, [], `${problems.length} canvas browser cases failed`);
  console.log(`${checks} canvas browser checks passed`);
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  await rm(scratch, {recursive:true, force:true});
}
