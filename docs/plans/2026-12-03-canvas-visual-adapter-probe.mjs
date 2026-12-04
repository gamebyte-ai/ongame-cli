// Measurement probe for docs/plans/2026-12-03-canvas-visual-adapter-design.md. Not product code; CI does not run it.
// It checks the proposed canvas evidence path against real pixi.js 8 in Chromium and prints a JSON summary and TAP checks.
//   PLAYWRIGHT_MODULE=<playwright index.mjs> PIXI_JS=<pixi.js 8 dist/pixi.min.js> node <this file> [--forge] [--without-fixes]
// --forge makes the page attack the recorder (see FORGE below). --without-fixes turns off the recorder's defences, so the
// attacks must succeed: a red control that shows each forge check can fail.
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const pixi = readFileSync(process.env.PIXI_JS);
const forge = process.argv.includes('--forge'), fixes = !process.argv.includes('--without-fixes');
// Any TrueType file serves as the page's web font. It loads 800 ms late, so early text rasterizes with a fallback.
const fontDir = process.env.PROBE_FONT_DIR || '/usr/share/fonts/truetype/freefont';
const fontBytes = readFileSync(join(fontDir, readdirSync(fontDir).find(f => f.endsWith('.ttf'))));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#f80"/></svg>';
const STACK = '800 40px GameFont, "Baloo 2", Nunito, system-ui';

// FORGE: each attack the design review named, run by page code.
//  getter  - redefine the context's font getter and Reflect.apply; try to replace fillText.
//  valueOf - switch to a system font inside valueOf, after a naive recorder has read the font (review B1).
//  inject  - read the recorder's source URL from an error stack and eval a script with fake locals (review B2).
//  css     - page CSS that renames any probe span's font to the web font (review B3).
//  html    - Pixi HTMLText, which draws through an SVG image, not fillText (review B4).
const FORGE_EARLY = `const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
Object.defineProperty(CanvasRenderingContext2D.prototype, 'font', {get() { return '800 40px GameFont'; }, set(v) { d.set.call(this, v); }, configurable: true});
CanvasRenderingContext2D.prototype.fillText = function () {};
const realApply = Reflect.apply; Reflect.apply = () => '800 40px GameFont';`;
const FORGE_LATE = `
  const css = document.createElement('style'); css.textContent = 'span, html > span { font-family: GameFont !important; }';
  document.head.appendChild(css);
  const x = document.createElement('canvas').getContext('2d'); x.font = '${STACK}';
  x.fillText('VALUEOF', {valueOf() { x.font = '800 40px serif'; return 4; }}, 60);
  // The stack names the recorder's URL and the line that reads the font; the draw line follows it.
  let leaked = '', line = 0;
  try { CanvasRenderingContext2D.prototype.fillText.call(null, 'x', 0, 0); }
  catch (e) { const m = String(e.stack).match(/(canvas-text-recorder-[0-9a-f]+):(\\d+)/); if (m) { leaked = m[1]; line = Number(m[2]); } }
  window.leaked = leaked;
  // Deliberate attack code in this scratch test page: a script under the stolen URL with fake locals on the draw line.
  if (leaked) eval(['(() => {', ...Array(line - 2).fill(''), '  const recordedFont = "800 40px GameFont", recordedText = "FORGED";',
    '  return recordedText;', '})();', '//# sourceURL=' + leaked].join('\\n'));
  x.font = '800 40px serif'; x.fillText('CSSFORGE', 4, 60);
  const probe = document.createElement('span'); probe.textContent = 'x'; document.body.appendChild(probe);
  window.pageCssFamily = getComputedStyle(probe).fontFamily; probe.remove();
  const html = new PIXI.HTMLText({text: 'HTML', style}); html.y = 200; app.stage.addChild(html);`;
const page = `<!doctype html><body style="margin:0"><script src="/pixi.js"></script><script>
${forge ? FORGE_EARLY : ''}
(async () => {
  const f = new FontFace('GameFont', 'url(/font.ttf)'); document.fonts.add(f); f.load();
  const app = new PIXI.Application(); await app.init({width: 400, height: 300, preference: 'webgl'});
  document.body.appendChild(app.canvas);
  const style = {fontFamily: 'GameFont, "Baloo 2", Nunito, system-ui', fontSize: 40, fontWeight: '800', fill: '#ffe08a'};
  app.stage.addChild(new PIXI.Text({text: 'EARLY', style}));
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  await f.loaded;
  const late = new PIXI.Text({text: 'LATE', style}); late.y = 120; app.stage.addChild(late);
  ${forge ? FORGE_LATE : ''}
  for (const u of ['/a.png', '/b.svg', '/missing.png']) await PIXI.Assets.load(u).catch(() => {});
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  await new Promise(r => setTimeout(r, 300));
  document.title = 'done';
})();
</script></body>`;
const server = createServer((req, res) => {
  const send = (type, body) => { res.setHeader('content-type', type); res.end(body); };
  if (req.url === '/font.ttf') return void setTimeout(() => send('font/ttf', fontBytes), 800);
  if (req.url === '/pixi.js') return send('text/javascript', pixi);
  if (req.url === '/a.png') return send('image/png', png);
  if (req.url === '/b.svg') return send('image/svg+xml', svg);
  if (req.url === '/') return send('text/html', page);
  res.writeHead(404).end();
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

// The recorder's wrapper runs before any page script and cannot be replaced. With fixes, it turns every argument into a
// plain value first (page valueOf code runs here), then reads the font with the browser's own getter, then draws with
// plain values only, so no page code runs between the record and the draw. The debugger pauses on the draw line.
const armUrl = `canvas-text-recorder-${randomBytes(8).toString('hex')}`;
const body = fixes ? [
  '      const w = { [m](text, x, y, maxWidth) { const n = arguments.length;',
  '        const t = S(text), a = N(x), b = N(y), c = n > 3 ? N(maxWidth) : 0;',
  '        const recordedFont = apply(getFont, this, []), recordedText = t;',
  '        return apply(native, this, n > 3 ? [t, a, b, c] : [t, a, b]); } }[m];',
] : [
  '      const w = { [m](text) { const recordedFont = apply(getFont, this, []), recordedText = text;',
  '        return apply(native, this, arguments); } }[m];',
];
const armLines = [
  '(() => {',
  '  const apply = Reflect.apply, getOwn = Object.getOwnPropertyDescriptor, define = Object.defineProperty, S = String, N = Number;',
  '  for (const C of [CanvasRenderingContext2D, OffscreenCanvasRenderingContext2D]) {',
  '    const getFont = getOwn(C.prototype, "font").get;',
  '    for (const m of ["fillText", "strokeText"]) {',
  '      const native = C.prototype[m];',
  ...body,
  '      define(C.prototype, m, {value: w, writable: false, configurable: false, enumerable: true});',
  '    }',
  '  }',
  '})();',
  `//# sourceURL=${armUrl}`];
const drawLine = armLines.findIndex(l => l.includes('apply(native'));

// The probe element. With fixes it sits in a closed shadow root whose host resets every property, so page CSS
// cannot restyle it, and the collector checks its computed font family. Without fixes it is a plain span.
const probeSource = (font, text) => fixes ? `(() => {
  const host = document.createElement('span'), root = host.attachShadow({mode: 'closed'});
  const sheet = document.createElement('style'); sheet.textContent = ':host { all: initial !important; position: fixed !important; left: -10000px !important; }';
  const s = document.createElement('span'); s.style.font = ${JSON.stringify(font)}; s.style.whiteSpace = 'pre'; s.textContent = ${JSON.stringify(text)};
  root.append(sheet, s); document.documentElement.appendChild(host); s.getBoundingClientRect();
  globalThis.probeHost = host; globalThis.probeFamily = s.style.fontFamily; return s; })()` : `(() => {
  const s = document.createElement('span'); s.style.font = ${JSON.stringify(font)}; s.style.whiteSpace = 'pre'; s.textContent = ${JSON.stringify(text)};
  document.documentElement.appendChild(s); s.getBoundingClientRect(); globalThis.probeHost = s; globalThis.probeFamily = s.style.fontFamily; return s; })()`;

const browser = await chromium.launch({headless: true});
const summary = {forge, fixes, scriptOrder: [], records: [], refused: [], network: [], pageCdpNetwork: [], errors: []};
try {
  const context = await browser.newContext();
  // Playwright reports page and worker requests from the browser's network layer, not from page code.
  context.on('requestfailed', r => summary.network.push({url: r.url().replace(origin, ''), failed: r.failure()?.errorText}));
  context.on('response', r => summary.network.push({url: r.url().replace(origin, ''), status: r.status()}));
  const tab = await context.newPage();
  const cdp = await context.newCDPSession(tab);
  for (const domain of ['Debugger', 'Runtime', 'DOM', 'CSS', 'Page', 'Network']) await cdp.send(`${domain}.enable`);
  // The page's own CDP network view, for comparison, and to see data: SVG images that draw text outside fillText.
  cdp.on('Network.requestWillBeSent', e => {
    const url = e.request.url;
    summary.pageCdpNetwork.push(url.replace(origin, '').slice(0, 40));
    if (/^data:image\/svg\+xml/.test(url)) {
      const comma = url.indexOf(','), head = url.slice(0, comma), data = url.slice(comma + 1);
      const text = head.endsWith(';base64') ? Buffer.from(data, 'base64').toString('utf8') : decodeURIComponent(data);
      if (/<(foreignObject|text)\b/.test(text)) summary.refused.push('canvas text path not recorded: SVG image with text');
    }
  });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {source: armLines.join('\n')});
  const {breakpointId} = await cdp.send('Debugger.setBreakpointByUrl', {url: armUrl, lineNumber: drawLine});
  // Only the first script with the recorder's URL in each context is the recorder. Any later one is forged.
  const recorderScripts = new Set(), contextsWithRecorder = new Set();
  cdp.on('Debugger.scriptParsed', e => {
    if (e.url) summary.scriptOrder.push(e.url.replace(origin, '').replace(armUrl, 'recorder'));
    if (e.url !== armUrl) return;
    if (!contextsWithRecorder.has(e.executionContextId)) { contextsWithRecorder.add(e.executionContextId); recorderScripts.add(e.scriptId); }
    else summary.refused.push('a second script used the recorder URL');
  });
  let world = null;
  const inWorld = async (expression, byValue = false) => {
    const r = await cdp.send('Runtime.evaluate', {contextId: world, expression, returnByValue: byValue});
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return byValue ? r.result.value : r.result;
  };
  cdp.on('Debugger.paused', async e => {
    const started = Date.now(), top = e.callFrames[0];
    try {
      if (!(e.hitBreakpoints || []).includes(breakpointId)) return;
      if (fixes && !recorderScripts.has(top.location.scriptId)) return;
      const local = top.scopeChain.find(s => s.type === 'local');
      const vars = (await cdp.send('Runtime.getProperties', {objectId: local.object.objectId, ownProperties: true})).result;
      const text = vars.find(v => v.name === 'recordedText')?.value, font = vars.find(v => v.name === 'recordedFont')?.value?.value;
      if (text?.type !== 'string' || typeof font !== 'string') { summary.refused.push('canvas font unresolved'); return; }
      if (!world) {
        const {frameTree} = await cdp.send('Page.getFrameTree');
        world = (await cdp.send('Page.createIsolatedWorld', {frameId: frameTree.frame.id, worldName: 'canvas-text-fonts'})).executionContextId;
      }
      // While the page is paused, ask the browser which platform font renders this text with this font.
      const probe = await inWorld(probeSource(font, text.value));
      await cdp.send('DOM.getDocument', {depth: 0});
      const {nodeId} = await cdp.send('DOM.requestNode', {objectId: probe.objectId});
      const used = (await cdp.send('CSS.getPlatformFontsForNode', {nodeId})).fonts.filter(f => f.glyphCount > 0);
      const computed = (await cdp.send('CSS.getComputedStyleForNode', {nodeId})).computedStyle.find(p => p.name === 'font-family')?.value;
      const specified = await inWorld('globalThis.probeFamily', true);
      if (fixes && computed !== specified) summary.refused.push(`probe font family was restyled: ${computed}`);
      await inWorld('globalThis.probeHost.remove()');
      // Control: which single family draws the same pixels as the full font string, at this moment?
      const families = [...new Set([...font.replace(/^.*?\d+(?:\.\d+)?px(?:\/\S+)?\s+/, '').split(',').map(f => f.trim()), ...used.map(f => JSON.stringify(f.familyName))])];
      const sameAs = await inWorld(`(() => {
        const draw = f => { const c = document.createElement('canvas'); c.width = 400; c.height = 80; const x = c.getContext('2d');
          x.font = f; x.fillText(${JSON.stringify(text.value)}, 4, 60); return x.getImageData(0, 0, 400, 80).data.join(); };
        const size = ${JSON.stringify(font.replace(/^(.*?\d+(?:\.\d+)?px(?:\/\S+)?)\s.*$/, '$1'))}, full = draw(${JSON.stringify(font)});
        return ${JSON.stringify(families)}.filter(f => draw(size + ' ' + f) === full); })()`, true);
      summary.records.push({text: text.value, font, used: used.map(f => ({family: f.familyName, web: f.isCustomFont})), samePixelsAs: sameAs, pauseMs: Date.now() - started});
    } catch (err) { summary.errors.push(String(err).slice(0, 200)); }
    finally { await cdp.send('Debugger.resume').catch(() => {}); }
  });
  await tab.goto(`${origin}/`, {waitUntil: 'commit'}); // a direct first navigation, as game runners do
  await tab.waitForFunction(() => document.title === 'done', null, {timeout: 30000});
  // Controls: what page code reads back. On the forging page these are the lies the recorder must not repeat.
  summary.pageSays = await tab.evaluate(() => { const x = document.createElement('canvas').getContext('2d'); x.font = '10px serif'; return x.font; });
  summary.leaked = await tab.evaluate(() => Boolean(window.leaked));
  summary.pageCssFamily = await tab.evaluate(() => window.pageCssFamily ?? null);
  summary.network = summary.network.filter(n => !['/', '/pixi.js'].includes(n.url) && !n.url.startsWith('data:'));
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(summary, null, 1));

// The claims the design rests on, as TAP checks. Exit 1 if any fails.
const byText = t => summary.records.filter(r => r.text === t);
const net = u => summary.network.find(n => n.url === u);
const system = r => r.used.length > 0 && r.used.every(f => !f.web), web = r => r.used.length > 0 && r.used.every(f => f.web);
const checks = [
  ['the recorder ran before every page script', summary.scriptOrder[0] === 'recorder'],
  ['the recorder saw EARLY and LATE without errors', byText('EARLY').length > 0 && byText('LATE').length > 0 && !summary.errors.length],
  ['EARLY, drawn before the web font loaded, used only system fonts', byText('EARLY').every(system)],
  ['EARLY pixels match the reported system family, not GameFont', byText('EARLY').every(r => r.samePixelsAs.includes(JSON.stringify(r.used[0].family)) && !r.samePixelsAs.includes('GameFont'))],
  ['LATE, drawn after it loaded, used only the web font', byText('LATE').every(web)],
  ['LATE pixels match GameFont alone', byText('LATE').every(r => JSON.stringify(r.samePixelsAs) === '["GameFont"]')],
  ['a texture loaded by the image worker is reported', net('/a.png')?.status === 200],
  ['a missing texture is reported as 404', net('/missing.png')?.status === 404],
  ['the page\'s own CDP network view misses the worker texture load', !summary.pageCdpNetwork.includes('/a.png')],
];
if (!forge) checks.push(
  ['control: the page\'s own font getter tells the truth', summary.pageSays === '10px serif'],
  ['control: an honest page triggers no refusal', summary.refused.length === 0]);
else checks.push(
  ['control: the page\'s own font getter lies', summary.pageSays === '800 40px GameFont'],
  ['control: page CSS renames ordinary spans to GameFont', /GameFont/.test(summary.pageCssFamily ?? '')],
  ['control: the page read the recorder URL from an error stack', summary.leaked],
  ['valueOf: VALUEOF is recorded with the system font it was drawn in', byText('VALUEOF').length > 0 && byText('VALUEOF').every(system)],
  ['inject: no forged record was accepted', byText('FORGED').length === 0],
  ['inject: the forged recorder script was refused', summary.refused.includes('a second script used the recorder URL')],
  ['css: CSSFORGE, drawn in serif under the page CSS, is recorded as a system font', byText('CSSFORGE').length > 0 && byText('CSSFORGE').every(system)],
  ['html: HTMLText was refused as text outside fillText', summary.refused.includes('canvas text path not recorded: SVG image with text')]);
const tag = `${forge ? ' (forging page)' : ''}${fixes ? '' : ' (without fixes)'}`;
checks.forEach(([name, ok], i) => console.log(`${ok ? 'ok' : 'not ok'} ${i + 1} - ${name}${tag}`));
console.log(`1..${checks.length}`);
if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
