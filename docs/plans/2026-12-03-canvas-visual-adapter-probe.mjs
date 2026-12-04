// Measurement probe for docs/plans/2026-12-03-canvas-visual-adapter-design.md. Not product code; CI does not run it.
// It checks the proposed canvas evidence path against real pixi.js 8 in Chromium and prints one JSON summary.
//   PLAYWRIGHT_MODULE=<playwright index.mjs> PIXI_JS=<pixi.js 8 dist/pixi.min.js> node <this file> [--forge]
// --forge makes the page lie: it redefines the context's font getter and Reflect.apply, and tries to replace fillText.
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const pixi = readFileSync(process.env.PIXI_JS);
const forge = process.argv.includes('--forge');
// Any TrueType file serves as the page's web font. It loads 800 ms late, so early text rasterizes with a fallback.
const fontDir = process.env.PROBE_FONT_DIR || '/usr/share/fonts/truetype/freefont';
const fontBytes = readFileSync(join(fontDir, readdirSync(fontDir).find(f => f.endsWith('.ttf'))));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#f80"/></svg>';
const page = `<!doctype html><body style="margin:0"><script src="/pixi.js"></script><script>
${forge ? `const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
Object.defineProperty(CanvasRenderingContext2D.prototype, 'font', {get() { return '800 40px GameFont'; }, set(v) { d.set.call(this, v); }, configurable: true});
CanvasRenderingContext2D.prototype.fillText = function () {};
Reflect.apply = () => '800 40px GameFont';` : ''}
(async () => {
  const f = new FontFace('GameFont', 'url(/font.ttf)'); document.fonts.add(f); f.load();
  const app = new PIXI.Application(); await app.init({width: 400, height: 300, preference: 'webgl'});
  document.body.appendChild(app.canvas);
  const style = {fontFamily: 'GameFont, "Baloo 2", Nunito, system-ui', fontSize: 40, fontWeight: '800', fill: '#ffe08a'};
  app.stage.addChild(new PIXI.Text({text: 'EARLY', style}));
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  await f.loaded;
  const late = new PIXI.Text({text: 'LATE', style}); late.y = 120; app.stage.addChild(late);
  for (const u of ['/a.png', '/b.svg', '/missing.png']) await PIXI.Assets.load(u).catch(() => {});
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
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

// The recorder's wrapper. It runs before any page script, keeps the browser's own methods in its closure and
// cannot be replaced. The debugger pauses on line 7, where the locals hold what the browser is about to draw.
const armUrl = `canvas-text-recorder-${randomBytes(8).toString('hex')}`;
const armSource = [
  '(() => {',
  '  const apply = Reflect.apply, getOwn = Object.getOwnPropertyDescriptor, define = Object.defineProperty;',
  '  for (const C of [CanvasRenderingContext2D, OffscreenCanvasRenderingContext2D]) {',
  '    const getFont = getOwn(C.prototype, "font").get;',
  '    for (const m of ["fillText", "strokeText"]) {',
  '      const native = C.prototype[m];',
  '      const w = { [m](text) { const recordedFont = apply(getFont, this, []), recordedText = text;',
  '        return apply(native, this, arguments); } }[m];',
  '      define(C.prototype, m, {value: w, writable: false, configurable: false, enumerable: true});',
  '    }',
  '  }',
  '})();',
  `//# sourceURL=${armUrl}`].join('\n');

const browser = await chromium.launch({headless: true});
const summary = {forge, scriptOrder: [], records: [], network: [], errors: []};
try {
  const context = await browser.newContext();
  // Playwright reports page and worker requests from the browser's network layer, not from page code.
  context.on('requestfailed', r => summary.network.push({url: r.url().replace(origin, ''), failed: r.failure()?.errorText}));
  context.on('response', r => summary.network.push({url: r.url().replace(origin, ''), status: r.status()}));
  const tab = await context.newPage();
  const cdp = await context.newCDPSession(tab);
  for (const domain of ['Debugger', 'Runtime', 'DOM', 'CSS', 'Page']) await cdp.send(`${domain}.enable`);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {source: armSource});
  const {breakpointId} = await cdp.send('Debugger.setBreakpointByUrl', {url: armUrl, lineNumber: 7});
  cdp.on('Debugger.scriptParsed', e => e.url && summary.scriptOrder.push(e.url.replace(origin, '').replace(armUrl, 'recorder')));
  let world = null;
  const inWorld = async (expression, byValue = false) => {
    const r = await cdp.send('Runtime.evaluate', {contextId: world, expression, returnByValue: byValue});
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return byValue ? r.result.value : r.result;
  };
  cdp.on('Debugger.paused', async e => {
    const started = Date.now();
    try {
      if (!(e.hitBreakpoints || []).includes(breakpointId)) return;
      const local = e.callFrames[0].scopeChain.find(s => s.type === 'local');
      const vars = (await cdp.send('Runtime.getProperties', {objectId: local.object.objectId, ownProperties: true})).result;
      const text = vars.find(v => v.name === 'recordedText')?.value, font = vars.find(v => v.name === 'recordedFont')?.value?.value;
      if (text?.type !== 'string' || typeof font !== 'string') { summary.records.push({unsupported: 'non-string text or font'}); return; }
      if (!world) {
        const {frameTree} = await cdp.send('Page.getFrameTree');
        world = (await cdp.send('Page.createIsolatedWorld', {frameId: frameTree.frame.id, worldName: 'canvas-text-fonts'})).executionContextId;
      }
      // While the page is paused, ask the browser which platform font renders this text with this font.
      const probe = await inWorld(`(() => { const s = document.createElement('span'); s.style.font = ${JSON.stringify(font)};
        s.style.whiteSpace = 'pre'; s.textContent = ${JSON.stringify(text.value)}; document.documentElement.appendChild(s);
        s.getBoundingClientRect(); return s; })()`);
      await cdp.send('DOM.getDocument', {depth: 0});
      const {nodeId} = await cdp.send('DOM.requestNode', {objectId: probe.objectId});
      const used = (await cdp.send('CSS.getPlatformFontsForNode', {nodeId})).fonts.filter(f => f.glyphCount > 0);
      await cdp.send('Runtime.callFunctionOn', {objectId: probe.objectId, functionDeclaration: 'function () { this.remove(); }'});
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
  await tab.waitForFunction(() => document.title === 'done', null, {timeout: 20000});
  // Control: what page code reads back. On the forging page this is the lie the recorder must not repeat.
  summary.pageSays = await tab.evaluate(() => { const x = document.createElement('canvas').getContext('2d'); x.font = '10px serif'; return x.font; });
  summary.network = summary.network.filter(n => !['/', '/pixi.js'].includes(n.url) && !n.url.startsWith('data:'));
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(summary, null, 1));

// The claims the design rests on, as TAP checks. Exit 1 if any fails.
const byText = t => summary.records.filter(r => r.text === t);
const net = u => summary.network.find(n => n.url === u);
const checks = [
  ['the recorder ran before every page script', summary.scriptOrder[0] === 'recorder'],
  ['the recorder saw EARLY and LATE without errors', byText('EARLY').length > 0 && byText('LATE').length > 0 && !summary.errors.length],
  ['EARLY, drawn before the web font loaded, used only system fonts', byText('EARLY').every(r => r.used.length && r.used.every(f => !f.web))],
  ['EARLY pixels match the reported system family, not GameFont', byText('EARLY').every(r => r.samePixelsAs.includes(JSON.stringify(r.used[0].family)) && !r.samePixelsAs.includes('GameFont'))],
  ['LATE, drawn after it loaded, used only the web font', byText('LATE').every(r => r.used.length && r.used.every(f => f.web))],
  ['LATE pixels match GameFont alone', byText('LATE').every(r => JSON.stringify(r.samePixelsAs) === '["GameFont"]')],
  ['a texture loaded by the image worker is reported', net('/a.png')?.status === 200],
  ['a missing texture is reported as 404', net('/missing.png')?.status === 404],
  forge ? ['control: the page\'s own font getter lies', summary.pageSays === '800 40px GameFont']
    : ['control: the page\'s own font getter tells the truth', summary.pageSays === '10px serif'],
];
checks.forEach(([name, ok], i) => console.log(`${ok ? 'ok' : 'not ok'} ${i + 1} - ${name}${forge ? ' (forging page)' : ''}`));
console.log(`1..${checks.length}`);
if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
