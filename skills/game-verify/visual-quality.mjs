/** Runtime visual checks. The host owns the reference, browser and judge; never load them from the game.
 *
 * Two Chromium/Playwright adapters measure a rendered build:
 * - chromium-dom/v1 reads DOM styles, images and the platform fonts of DOM text.
 * - chromium-canvas/v1 reads compositor crops of a canvas. Its fonts and art come from the canvas recorder
 *   (installCanvasRecorder), which watches one navigation of one page: a session.
 *
 * Canvas text limit: text drawn as vector paths, or baked into image art, leaves no text record. The font
 * rules cannot see it. Only the semantic judge sees it.
 * A web font counts as shipped only when it loads by URL from a font file in the build. A font made from bytes in
 * script, or loaded from a data:, blob: or other-origin URL, counts as a system font, and so does every font with its
 * family name.
 */
import { createHash, randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { readdir, readFile, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { inflateSync, brotliDecompressSync } from 'node:zlib';

export const hash = value => createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex');
const requireValue = (ok, message) => { if (!ok) throw new Error(message); };
const finite = x => typeof x === 'number' && Number.isFinite(x);
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const list = x => Array.isArray(x) && x.length > 0;
const names = x => Array.isArray(x) && x.every(s => typeof s === 'string' && s.length > 0);
const sameSet = (a, b) => JSON.stringify([...new Set(a)].sort()) === JSON.stringify([...new Set(b)].sort());
const DOM_ADAPTER = 'chromium-dom/v1', CANVAS_ADAPTER = 'chromium-canvas/v1';
function pngFrame(value) {
  try {
    if (typeof value !== 'string' || value.length > 32*1024*1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
    const bytes = Buffer.from(value, 'base64');
    if (bytes.toString('base64') !== value || !bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return false;
    let offset = 8, header, ended = false; const compressed = [];
    while (offset < bytes.length) {
      const length = bytes.readUInt32BE(offset), end = offset+12+length;
      if (end > bytes.length) return false;
      const type = bytes.toString('ascii',offset+4,offset+8), data = bytes.subarray(offset+8,end-4);
      let crc = 0xffffffff;
      for (const byte of bytes.subarray(offset+4,end-4)) {
        crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
      }
      if (((crc ^ 0xffffffff) >>> 0) !== bytes.readUInt32BE(end-4)) return false;
      if (!header && type !== 'IHDR') return false;
      if (type === 'IHDR') { if (header || length !== 13) return false; header = data; }
      if (type === 'IDAT') compressed.push(data);
      offset = end;
      if (type === 'IEND') { if (length || offset !== bytes.length) return false; ended = true; break; }
    }
    if (!ended || !header || !compressed.length) return false;
    const width = header.readUInt32BE(0), height = header.readUInt32BE(4), depth = header[8], color = header[9];
    const channels = {0:1,2:3,4:2,6:4}[color];
    // Chromium crops are noninterlaced truecolor PNGs; indexed/interlaced imports need recapture.
    if (!width || !height || width*height > 16*1024*1024 || !channels || ![8,16].includes(depth) || header[10] || header[11] || header[12]) return false;
    const stride = 1+width*channels*depth/8, expected = stride*height;
    const pixels = inflateSync(Buffer.concat(compressed),{maxOutputLength:expected});
    if (pixels.length !== expected) return false;
    for (let row = 0; row < height; row++) if (pixels[row*stride] > 4) return false;
    return true;
  } catch { return false; }
}

// Native DOM/canvas methods in a world the game cannot patch. The argument is data, never code.
async function isolated(page, fn, argument) {
  const session = await page.context().newCDPSession(page);
  try {
    const {frameTree} = await session.send('Page.getFrameTree');
    const {executionContextId} = await session.send('Page.createIsolatedWorld', {frameId:frameTree.frame.id, worldName:'ongame-visual-collector'});
    const result = await session.send('Runtime.evaluate', {contextId:executionContextId,
      expression:`(${fn.toString()})(${JSON.stringify(argument)})`, returnByValue:true, awaitPromise:true});
    requireValue(!result.exceptionDetails, 'isolated visual measurement failed');
    return result.result.value;
  } finally { await session.detach(); }
}

// Text that draws something: anything but the ASCII whitespace that canvas and CSS turn into plain spaces.
const drawsText = text => /[^\t\n\f\r ]/.test(text);
const overlaps = (quad, clip) => {
  const xs = [quad[0], quad[2], quad[4], quad[6]], ys = [quad[1], quad[3], quad[5], quad[7]];
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  return right > left && bottom > top && right > clip.x && left < clip.x + clip.width && bottom > clip.y && top < clip.y + clip.height;
};

// Platform fonts of the page's own text, read through CDP so page scripts cannot hide it: text nodes in the document
// and in open or closed shadow roots, and CSS generated text. With a clip (viewport CSS pixels), only text laid out over
// the clip counts, when its element is visible and neither it nor an ancestor (across shadow roots) has opacity 0.
// Returns {count, fonts}.
async function pageTextFonts(page, clip) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('DOM.enable'); await session.send('CSS.enable');
    const {root} = await session.send('DOM.getDocument', {depth:-1, pierce:true});
    const carriers = [], parents = new Map(), stack = [{node:root, element:null}];
    while (stack.length) {
      const {node, element} = stack.pop(), owner = node.nodeType === 1 ? node : element;
      if (node.nodeType === 1) parents.set(node.nodeId, element?.nodeId);
      if (node.nodeType === 3 && drawsText(node.nodeValue)) carriers.push({nodeId:node.nodeId, styleId:element?.nodeId});
      for (const pseudo of node.pseudoElements ?? []) {
        parents.set(pseudo.nodeId, node.nodeId);
        carriers.push({nodeId:pseudo.nodeId, styleId:pseudo.nodeId, pseudo:true});
      }
      for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) stack.push({node:child, element:owner});
    }
    const styles = new Map();
    const styleOf = nodeId => {
      if (!styles.has(nodeId)) styles.set(nodeId, session.send('CSS.getComputedStyleForNode', {nodeId})
        .then(({computedStyle}) => Object.fromEntries(computedStyle.filter(p => p.name === 'visibility' || p.name === 'opacity').map(p => [p.name, p.value]))));
      return styles.get(nodeId);
    };
    let count = 0;
    const used = [];
    for (const carrier of carriers) {
      if (clip) {
        const quads = await session.send('DOM.getContentQuads', {nodeId:carrier.nodeId}).then(r => r.quads, () => []);
        if (!quads.some(quad => overlaps(quad, clip)) || carrier.styleId === undefined) continue;
        if ((await styleOf(carrier.styleId)).visibility !== 'visible') continue;
        let shown = true;
        for (let id = carrier.styleId; id !== undefined && shown; id = parents.get(id)) shown = Number((await styleOf(id)).opacity) > 0;
        if (!shown) continue;
      }
      const fonts = (await session.send('CSS.getPlatformFontsForNode', {nodeId:carrier.nodeId})).fonts.filter(f => f.glyphCount > 0);
      if (carrier.pseudo && !fonts.length) continue; // generated content without text
      count++; used.push(...fonts);
    }
    return {count, fonts:[...new Set(used.map(f => f.familyName))].sort()};
  } finally { await session.detach(); }
}

/** Hash every built file, including its relative name. Refuse links and empty builds. */
export async function buildVisualIdentity(directory) {
  const files = [];
  async function walk(dir, prefix = '') {
    for (const name of (await readdir(dir)).sort()) {
      const path = join(dir, name), relative = prefix + name, stat = await lstat(path);
      requireValue(!stat.isSymbolicLink(), `build symlink: ${relative}`);
      if (stat.isDirectory()) await walk(path, relative + '/');
      else { requireValue(stat.isFile(), `unsupported build entry: ${relative}`); files.push([relative, hash(await readFile(path))]); }
    }
  }
  await walk(directory);
  requireValue(files.length, 'empty build');
  return hash(files);
}

// ---- Font files: the family and PostScript names in a font's name table.
const WOFF2_TAGS = ['cmap','head','hhea','hmtx','maxp','name','OS/2','post','cvt ','fpgm','glyf','loca','prep','CFF ','VORG',
  'EBDT','EBLC','gasp','hdmx','kern','LTSH','PCLT','VDMX','vhea','vmtx','BASE','GDEF','GPOS','GSUB','EBSC','JSTF','MATH','CBDT',
  'CBLC','COLR','CPAL','SVG ','sbix','acnt','avar','bdat','bloc','bsln','cvar','fdsc','feat','fmtx','fvar','gvar','hsty','just',
  'lcar','mort','morx','opbd','prop','trak','Zapf','Silf','Glat','Gloc','Feat','Sill'];
// Only family and PostScript records are read, each at most 1 KiB, and at most 4096 per file, so a crafted table
// cannot exhaust memory.
const NAME_IDS = [1, 4, 6, 16, 21], NAME_LENGTH = 1024, NAME_RECORDS = 4096;
function readNameTable(name, out) {
  const count = name.readUInt16BE(2), storage = name.readUInt16BE(4);
  for (let i = 0; i < count; i++) {
    const r = 6 + 12*i, platform = name.readUInt16BE(r), encoding = name.readUInt16BE(r+2), id = name.readUInt16BE(r+6);
    const length = name.readUInt16BE(r+8), start = storage + name.readUInt16BE(r+10);
    if (!NAME_IDS.includes(id) || length > NAME_LENGTH) continue;
    requireValue(++out.records <= NAME_RECORDS, 'too many name records');
    const raw = name.subarray(start, start+length);
    requireValue(raw.length === length, 'truncated name record');
    let text;
    if (platform === 0 || platform === 3) text = Buffer.from(raw.subarray(0, length & ~1)).swap16().toString('utf16le');
    else if (platform === 1 && encoding === 0) text = raw.toString('latin1');
    if (!text) continue;
    if (id === 6) out.postScriptNames.add(text); else out.families.add(text);
  }
}
function sfntNameTable(bytes, at) {
  const count = bytes.readUInt16BE(at+4);
  for (let i = 0; i < count; i++) {
    const r = at + 12 + 16*i;
    if (bytes.toString('latin1', r, r+4) !== 'name') continue;
    const offset = bytes.readUInt32BE(r+8), length = bytes.readUInt32BE(r+12);
    requireValue(offset + length <= bytes.length, 'truncated name table');
    return bytes.subarray(offset, offset+length);
  }
  throw new Error('no name table');
}
function woffNameTable(bytes) {
  for (let i = 0; i < bytes.readUInt16BE(12); i++) {
    const r = 44 + 20*i;
    if (bytes.toString('latin1', r, r+4) !== 'name') continue;
    const offset = bytes.readUInt32BE(r+4), stored = bytes.readUInt32BE(r+8), length = bytes.readUInt32BE(r+12);
    const data = bytes.subarray(offset, offset+stored);
    requireValue(data.length === stored && length <= 16*1024*1024, 'truncated name table');
    const table = stored < length ? inflateSync(data, {maxOutputLength:length}) : data;
    requireValue(table.length === length, 'truncated name table');
    return table;
  }
  throw new Error('no name table');
}
function woff2NameTable(bytes) {
  requireValue(bytes.readUInt32BE(4) !== 0x74746366, 'WOFF2 collections are not read');
  const count = bytes.readUInt16BE(12), compressed = bytes.readUInt32BE(20), tables = [];
  let p = 48;
  const base128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const b = bytes[p++];
      requireValue(b !== undefined && !(i === 0 && b === 0x80), 'bad WOFF2 number');
      value = value*128 + (b & 127);
      if (!(b & 128)) return value;
    }
    throw new Error('bad WOFF2 number');
  };
  for (let i = 0; i < count; i++) {
    const flags = bytes[p++];
    requireValue(flags !== undefined, 'truncated WOFF2 directory');
    let tag = WOFF2_TAGS[flags & 63];
    if ((flags & 63) === 63) { tag = bytes.toString('latin1', p, p+4); p += 4; }
    const length = base128(), version = flags >> 6;
    const transformed = tag === 'glyf' || tag === 'loca' ? version !== 3 : version !== 0;
    tables.push({tag, length:transformed ? base128() : length});
  }
  const stream = bytes.subarray(p, p+compressed), total = tables.reduce((n, t) => n + t.length, 0);
  requireValue(stream.length === compressed && total <= 64*1024*1024, 'truncated WOFF2 data');
  const data = brotliDecompressSync(stream, {maxOutputLength:Math.max(total, 1)});
  let offset = 0;
  for (const t of tables) {
    if (t.tag === 'name') { requireValue(offset + t.length <= data.length, 'truncated name table'); return data.subarray(offset, offset+t.length); }
    offset += t.length;
  }
  throw new Error('no name table');
}

/** Family names (name IDs 1, 4, 16, 21) and PostScript names (ID 6) of a TrueType, OpenType, collection, WOFF or WOFF2 file. */
export function fontFileNames(bytes) {
  const out = {families:new Set(), postScriptNames:new Set(), records:0};
  try {
    const signature = bytes.toString('latin1', 0, 4);
    if (signature === 'wOF2') readNameTable(woff2NameTable(bytes), out);
    else if (signature === 'wOFF') readNameTable(woffNameTable(bytes), out);
    else if (signature === 'ttcf') {
      const fonts = bytes.readUInt32BE(8);
      requireValue(fonts > 0 && fonts <= 256, 'bad collection');
      for (let i = 0; i < fonts; i++) readNameTable(sfntNameTable(bytes, bytes.readUInt32BE(12 + 4*i)), out);
    } else if ([0x00010000, 0x4f54544f, 0x74727565].includes(bytes.readUInt32BE(0))) readNameTable(sfntNameTable(bytes, 0), out);
    else throw new Error('not a font');
    requireValue(out.families.size && out.postScriptNames.size, 'font without names');
  } catch { throw new Error('unreadable font file'); }
  return {families:[...out.families].sort(), postScriptNames:[...out.postScriptNames].sort()};
}

/** Split the fonts that recorded canvas text used into shipped and system fonts.
 * A used font is shipped only when Chromium loaded it as a web font, its family and PostScript name match a
 * build font file that loaded in this session, and no web font from outside the build has its family.
 * A used font without a PostScript name is never shipped: its family name alone does not prove the file.
 * buildFonts: [{path, families, postScriptNames}]. foreignFamilies: families of web fonts from outside the build.
 * unusedFonts lists loaded build font files whose family no canvas or DOM text used.
 */
export function classifyCanvasFonts({records, buildFonts, domFonts, foreignFamilies = []}) {
  const shipped = u => u.custom === true && !foreignFamilies.includes(u.family)
    && typeof u.postScriptName === 'string' && u.postScriptName !== ''
    && buildFonts.some(f => f.families.includes(u.family) && f.postScriptNames.includes(u.postScriptName));
  const fonts = new Set(), systemFonts = new Set();
  for (const record of records) for (const u of record.used) { fonts.add(u.family); if (!shipped(u)) systemFonts.add(u.family); }
  const used = new Set([...fonts, ...domFonts]);
  return {fonts:[...fonts].sort(), systemFonts:[...systemFonts].sort(),
    unusedFonts:buildFonts.filter(f => !f.families.some(family => used.has(family))).map(f => f.path).sort()};
}

// ---- SVG images can draw text outside the 2D context. The browser's own XML parser reads them, so encodings,
// namespace prefixes and character references count as the image loader sees them.
const SVG_TEXT = 'canvas text path not recorded: SVG image with text', SVG_UNREAD = 'canvas text path not recorded: SVG image not read';
const svgType = type => typeof type === 'string' && type.split(';')[0].trim().toLowerCase() === 'image/svg+xml';
async function dataUrl(url) {
  try {
    const response = await fetch(url);
    return {bytes:Buffer.from(await response.arrayBuffer()), type:response.headers.get('content-type') ?? ''};
  } catch { return null; }
}
// Runs in the clean decoder page. Nested images are data: URLs in href attributes; any other data: URL, and any
// backslash (a CSS escape can hide one), in an attribute, a style sheet or a processing instruction is not read.
async function readSvg({b64, type}) {
  const SVG = 'http://www.w3.org/2000/svg', data = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([data], {type}));
  try {
    const doc = await new Promise(resolve => {
      const request = new XMLHttpRequest(); request.open('GET', url); request.responseType = 'document';
      request.onload = () => resolve(request.response); request.onerror = () => resolve(null); request.send();
    });
    if (!doc?.documentElement) {
      const image = new Image(); image.src = url;
      return {read:false, drawn:await image.decode().then(() => true, () => false)};
    }
    const nested = [], hidden = /data:|\\/i;
    let unread = false;
    const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_PROCESSING_INSTRUCTION);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) { unread ||= hidden.test(node.data); continue; }
      for (const attribute of node.attributes) {
        const value = attribute.value.trim();
        if (attribute.localName === 'href' && /^data:/i.test(value)) nested.push(value);
        else unread ||= hidden.test(attribute.value);
      }
      if (node.localName === 'style') unread ||= hidden.test(node.textContent);
    }
    const text = doc.getElementsByTagNameNS(SVG, 'text').length + doc.getElementsByTagNameNS(SVG, 'foreignObject').length > 0;
    return {read:true, text, nested, unread};
  } finally { URL.revokeObjectURL(url); }
}
async function scanSvg(decoder, {bytes, type}, refuse, depth = 0) {
  const result = await decoder.evaluate(readSvg, {b64:bytes.toString('base64'), type});
  if (!result.read) { if (result.drawn) refuse(SVG_UNREAD); return; } // not parsed and not drawn: no text either
  if (result.text) refuse(SVG_TEXT);
  if (result.unread) refuse(SVG_UNREAD);
  for (const url of result.nested) {
    const inner = await dataUrl(url);
    if (inner === null) refuse(SVG_UNREAD);
    else if (svgType(inner.type)) {
      if (depth >= 3) refuse(SVG_UNREAD); else await scanSvg(decoder, inner, refuse, depth+1);
    }
  }
}

// ---- Canvas recorder.
const ART_FILE = /\.(?:png|jpe?g|webp|gif|avif|svg)$/i, FONT_FILE = /\.(?:ttf|otf|woff2?)$/i;
const IMAGE_TYPES = {png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', gif:'image/gif', avif:'image/avif', svg:'image/svg+xml'};
const recorders = new WeakMap(), recordedPages = new WeakSet();

// The wrapper runs before any page script and cannot be replaced. It turns every argument into a plain value
// first (page valueOf code runs here), then reads the font and the language with the browser's own getters, then
// draws with plain values only. No page code runs between the read and the draw. The debugger pauses on the draw line.
// The language is the context's own lang, else the nearest lang attribute of the canvas element, across shadow roots.
// A guess, not measured: on macOS and Windows Chromium may pick fallback fonts by language (on Linux it changed none).
function recorderSource(url) {
  const draw = '        return apply(native, this, args); } }[m];', transfer = '      return apply(nativeTransfer, this, arguments); } }.transferControlToOffscreen;';
  const lines = [
    '(() => {',
    '  const apply = Reflect.apply, getOwn = Object.getOwnPropertyDescriptor, define = Object.defineProperty, S = String, N = Number;',
    '  const closest = Element.prototype.closest, getAttribute = Element.prototype.getAttribute, getRoot = Node.prototype.getRootNode, getHost = getOwn(ShadowRoot.prototype, "host").get;',
    '  const languageOf = canvas => {',
    '    try {',
    '      for (let node = canvas, i = 0; node && i < 64; i++) {',
    '        const found = apply(closest, node, ["[lang]"]);',
    '        if (found) return S(apply(getAttribute, found, ["lang"]));',
    '        try { node = apply(getHost, apply(getRoot, node, []), []); } catch { node = null; }',
    '      }',
    '    } catch {}',
    '    return null;',
    '  };',
    '  for (const C of [globalThis.CanvasRenderingContext2D, globalThis.OffscreenCanvasRenderingContext2D]) {',
    '    if (typeof C !== "function") continue;',
    '    const get = name => getOwn(C.prototype, name)?.get, getFont = get("font"), getStretch = get("fontStretch"), getCaps = get("fontVariantCaps");',
    '    const getLang = get("lang"), getCanvas = get("canvas");',
    '    for (const m of ["fillText", "strokeText"]) {',
    '      const native = C.prototype[m];',
    '      const w = { [m](text, x, y, maxWidth) { if (arguments.length < 3) return apply(native, this, arguments);',
    '        const t = S(text), args = arguments.length > 3 && maxWidth !== undefined ? [t, N(x), N(y), N(maxWidth)] : [t, N(x), N(y)];',
    '        const recordedText = t, recordedFont = apply(getFont, this, []), recordedStretch = getStretch ? apply(getStretch, this, []) : "normal", recordedCaps = getCaps ? apply(getCaps, this, []) : "normal";',
    '        const ownLang = getLang ? S(apply(getLang, this, [])) : "inherit", recordedLang = ownLang !== "inherit" ? ownLang : languageOf(apply(getCanvas, this, []));',
    draw,
    '      define(C.prototype, m, {value: w, writable: false, configurable: false, enumerable: true});',
    '    }',
    '  }',
    '  const H = globalThis.HTMLCanvasElement, nativeTransfer = H?.prototype.transferControlToOffscreen;',
    '  if (typeof nativeTransfer === "function") {',
    '    const t = { transferControlToOffscreen() { const handedToWorker = true;',
    transfer,
    '    define(H.prototype, "transferControlToOffscreen", {value: t, writable: false, configurable: false, enumerable: true});',
    '  }',
    '})();',
    `//# sourceURL=${url}`];
  return {source:lines.join('\n'), drawLine:lines.indexOf(draw), transferLine:lines.indexOf(transfer)};
}

// The probe element. It sits in a closed shadow root whose host resets every property, so page CSS cannot restyle it.
function probeElement({text, font, stretch, caps, lang}) {
  const host = document.createElement('span'), root = host.attachShadow({mode:'closed'});
  const sheet = document.createElement('style');
  sheet.textContent = ':host { all: initial !important; position: fixed !important; left: -10000px !important; top: 0 !important; }';
  const span = document.createElement('span');
  span.style.font = font;
  if (stretch !== 'normal') span.style.fontStretch = stretch;
  if (caps !== 'normal') span.style.fontVariantCaps = caps;
  span.style.whiteSpace = 'pre'; span.textContent = text;
  if (lang !== null) span.setAttribute('lang', lang);
  root.append(sheet, span); document.documentElement.appendChild(host); span.getBoundingClientRect();
  const specified = span.style.fontFamily;
  globalThis.ongameCanvasProbe = {host, ok:Boolean(specified) && getComputedStyle(span).fontFamily === specified};
  return span;
}
function removeProbe() {
  const probe = globalThis.ongameCanvasProbe;
  globalThis.ongameCanvasProbe = null; probe?.host.remove();
  return probe?.ok === true;
}

/** Install the canvas recorder on a new Chromium page, before its first navigation and before any other init script.
 * options: {session, script}. session names this navigation; script names the fixed navigation script the host runs.
 * The recorder names the platform font of every canvas fillText/strokeText at the moment of the draw, notes where
 * each web font came from, watches every file the page and its workers request, and refuses what it cannot cover:
 * late arming, forged recorder scripts, restyled probes, a second document, frames, popups, shared and service
 * workers, a canvas handed to a worker and SVG images with text or that it cannot read.
 * Text a dedicated worker draws reaches the page only as an image, so it falls under the baked-image limit.
 * Each draw pauses the page briefly and adds and removes one probe element; keep frame-timing checks in another session.
 * Returns {page, session, script, sessionEvidence({buildDirectory, buildUrl}), close()}.
 */
export async function installCanvasRecorder(page, {session, script} = {}) {
  requireValue(typeof session === 'string' && session && typeof script === 'string' && script, 'invalid canvas recorder session');
  const context = page.context(), browser = context.browser();
  requireValue(!recordedPages.has(page), 'canvas recorder already installed on this page');
  requireValue(browser && page.url() === 'about:blank' && page.frames().length === 1 && context.pages().length === 1,
    'canvas needs the canvas recorder: install it on a new page, alone in its browser context, before the first navigation');
  recordedPages.add(page);
  const url = `ongame-canvas-recorder-${randomBytes(8).toString('hex')}`, {source, drawLine, transferLine} = recorderSource(url);
  const state = {page, session, script, regions:[], refusals:new Set(), records:[], requests:[], domFonts:new Set(),
    webFonts:[], svgUrls:new Set(), svgBodies:[], pending:new Set(), cleanup:[], stopped:false, closed:false};
  const refuse = reason => state.refusals.add(reason);
  const track = promise => { const p = Promise.resolve(promise).catch(() => {}).finally(() => state.pending.delete(p)); state.pending.add(p); };
  const cdp = await context.newCDPSession(page);
  state.cleanup.push(() => cdp.detach());
  try {
    const browserCdp = await browser.newBrowserCDPSession();
    state.cleanup.push(() => browserCdp.detach());
    const {targetInfo:self} = await cdp.send('Target.getTargetInfo');
    // Every other target in this browser context. Dedicated workers are allowed: their file loads are watched below.
    browserCdp.on('Target.targetCreated', ({targetInfo:t}) => {
      if (t.browserContextId !== self.browserContextId || t.targetId === self.targetId) return;
      if (t.type === 'shared_worker' || t.type === 'service_worker') refuse('canvas evidence does not cover this worker');
      else if (t.type === 'page' || t.type === 'iframe') refuse('canvas evidence does not cover frames');
    });
    await browserCdp.send('Target.setDiscoverTargets', {discover:true});

    // Only the first script of each new document's main world may be the recorder. A session is one navigation: a
    // second main-frame document (reload, navigation, back) would mix two documents' evidence.
    const documents = new Map(), recorderScripts = new Set();
    const {frameTree:{frame:{id:mainFrameId}}} = await cdp.send('Page.getFrameTree');
    let ready = false, world = null, breakpointId = null, transferBreakpointId = null, mainDocuments = 0;
    cdp.on('Runtime.executionContextCreated', ({context:c}) => {
      if (!ready || !c.auxData?.isDefault) return;
      documents.set(c.id, {first:null});
      if (c.auxData.frameId === mainFrameId && ++mainDocuments > 1) refuse('canvas session covers one navigation: the page loaded another document');
    });
    cdp.on('Debugger.scriptParsed', e => {
      const doc = documents.get(e.executionContextId);
      if (!doc) return;
      if (e.url === url && doc.first === null) { doc.first = e.scriptId; recorderScripts.add(e.scriptId); }
      else if (e.url === url) refuse('canvas recorder forged');
      else if (doc.first === null) { doc.first = 'other'; refuse('canvas recorder armed late'); }
    });
    cdp.on('Page.frameNavigated', ({frame}) => { if (!frame.parentId) world = null; });
    const mainWorld = async () => {
      if (world === null) {
        const {frameTree} = await cdp.send('Page.getFrameTree');
        world = (await cdp.send('Page.createIsolatedWorld', {frameId:frameTree.frame.id, worldName:'ongame-canvas-recorder'})).executionContextId;
      }
      return world;
    };
    const probeFonts = async (contextId, draw) => {
      const created = await cdp.send('Runtime.evaluate', {contextId, expression:`(${probeElement})(${JSON.stringify(draw)})`, objectGroup:'ongame-canvas-probe'});
      requireValue(!created.exceptionDetails && created.result.objectId, 'canvas font probe failed');
      try {
        await cdp.send('DOM.getDocument', {depth:0});
        const {nodeId} = await cdp.send('DOM.requestNode', {objectId:created.result.objectId});
        const {fonts} = await cdp.send('CSS.getPlatformFontsForNode', {nodeId});
        return fonts.filter(f => f.glyphCount > 0).map(f => ({family:f.familyName, postScriptName:f.postScriptName ?? '', custom:f.isCustomFont === true}));
      } finally {
        const removed = await cdp.send('Runtime.evaluate', {contextId, expression:`(${removeProbe})()`, returnByValue:true});
        await cdp.send('Runtime.releaseObjectGroup', {objectGroup:'ongame-canvas-probe'}).catch(() => {});
        if (removed.result?.value !== true) refuse('canvas font probe restyled');
      }
    };
    const resolveFonts = async draw => {
      for (let attempt = 0; ; attempt++) {
        try { return await probeFonts(await mainWorld(), draw); }
        catch (error) { world = null; if (attempt) throw error; }
      }
    };
    cdp.on('Debugger.paused', event => track((async () => {
      try {
        const top = event.callFrames[0], hit = event.hitBreakpoints ?? [];
        if (state.stopped || !recorderScripts.has(top?.location.scriptId)) return;
        if (hit.includes(transferBreakpointId)) return void refuse('canvas evidence does not cover this worker: a canvas was handed to a worker');
        if (!hit.includes(breakpointId)) return;
        const local = top.scopeChain.find(s => s.type === 'local');
        const {result} = await cdp.send('Runtime.getProperties', {objectId:local.object.objectId, ownProperties:true});
        const [text, font, stretch, caps, lang] = ['recordedText', 'recordedFont', 'recordedStretch', 'recordedCaps', 'recordedLang'].map(name => result.find(v => v.name === name)?.value);
        if ([text, font, stretch, caps].some(v => v?.type !== 'string') || !(lang?.type === 'string' || lang?.subtype === 'null')) return void refuse('canvas font unresolved');
        if (!drawsText(text.value)) return; // canvas draws ASCII whitespace as plain spaces: no pixels
        const used = await resolveFonts({text:text.value, font:font.value, stretch:stretch.value, caps:caps.value, lang:lang.type === 'string' ? lang.value : null});
        // No font means the probe was not laid out (for example, the page had display: none), not that none drew.
        if (!used.length) return void refuse('canvas font unresolved: the probe text had no font');
        state.records.push({text:text.value, font:font.value, used});
      } catch { if (!state.closed) refuse('canvas font unresolved'); }
      finally { await cdp.send('Debugger.resume').catch(() => {}); }
    })()));

    // Where each web font came from: its URL, or '' when script made it from bytes. Read in sessionEvidence.
    cdp.on('CSS.fontsUpdated', ({font}) => { if (font) state.webFonts.push({src:font.src ?? '', family:font.platformFontFamily ?? ''}); });

    // SVG images of any URL scheme are kept and read for text in sessionEvidence. Page CDP sees data: and blob:
    // images; it misses worker loads, which cannot decode SVG.
    const svgRequests = new Map();
    cdp.on('Network.requestWillBeSent', ({request}) => {
      const head = /^data:([^,]*),/i.exec(request.url);
      if (head && svgType(head[1])) state.svgUrls.add(request.url);
    });
    cdp.on('Network.responseReceived', ({requestId, response}) => {
      if (svgType(response.mimeType) && !/^data:/i.test(response.url)) svgRequests.set(requestId, response.charset ?? '');
    });
    cdp.on('Network.loadingFinished', ({requestId}) => {
      if (!svgRequests.has(requestId)) return;
      const charset = svgRequests.get(requestId); svgRequests.delete(requestId);
      track(cdp.send('Network.getResponseBody', {requestId}).then(({body, base64Encoded}) => {
        state.svgBodies.push(base64Encoded ? {bytes:Buffer.from(body, 'base64'), type:`image/svg+xml${charset ? `;charset=${charset}` : ''}`}
          : {bytes:Buffer.from(body, 'utf8'), type:'image/svg+xml;charset=utf-8'});
      }, () => refuse(SVG_UNREAD)));
    });

    await cdp.send('Runtime.enable'); ready = true;
    for (const domain of ['Debugger', 'Page', 'DOM', 'CSS', 'Network']) await cdp.send(`${domain}.enable`);
    await cdp.send('Network.setCacheDisabled', {cacheDisabled:true});
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {source});
    breakpointId = (await cdp.send('Debugger.setBreakpointByUrl', {url, lineNumber:drawLine})).breakpointId;
    transferBreakpointId = (await cdp.send('Debugger.setBreakpointByUrl', {url, lineNumber:transferLine})).breakpointId;

    // File loads of the page and its workers, from the browser's network layer.
    const entries = new WeakMap();
    const onRequest = request => {
      const entry = {url:request.url(), resourceType:request.resourceType(), contentType:'', done:false, ok:false, redirect:false};
      entries.set(request, entry); state.requests.push(entry);
    };
    const onFinished = request => {
      const entry = entries.get(request);
      if (entry) track(request.response().then(response => {
        entry.redirect = Boolean(request.redirectedTo());
        entry.ok = Boolean(response) && response.status() >= 200 && response.status() < 300;
        entry.contentType = response?.headers()['content-type'] ?? '';
      }).finally(() => { entry.done = true; }));
    };
    const onFailed = request => { const entry = entries.get(request); if (entry) { entry.done = true; entry.ok = false; } };
    const onPage = () => refuse('canvas evidence does not cover frames');
    const onServiceWorker = () => refuse('canvas evidence does not cover this worker');
    const onFrame = () => refuse('canvas evidence does not cover frames');
    const onClose = () => { closeRecorder(state); };
    context.on('request', onRequest); context.on('requestfinished', onFinished); context.on('requestfailed', onFailed);
    context.on('page', onPage); context.on('serviceworker', onServiceWorker); page.on('frameattached', onFrame); page.on('close', onClose);
    state.cleanup.push(() => {
      context.off('request', onRequest); context.off('requestfinished', onFinished); context.off('requestfailed', onFailed);
      context.off('page', onPage); context.off('serviceworker', onServiceWorker); page.off('frameattached', onFrame); page.off('close', onClose);
    });
  } catch (error) { await closeRecorder(state); throw error; }
  const recorder = {page, session, script, sessionEvidence:options => sessionEvidence(state, options), close:() => closeRecorder(state)};
  recorders.set(recorder, state);
  return recorder;
}

async function closeRecorder(state) {
  if (state.closed) return;
  state.closed = true; state.stopped = true;
  for (const fn of state.cleanup.reverse()) await Promise.resolve().then(fn).catch(() => {});
}

// A request path inside the build, decoded. null when it cannot name a build file.
function buildPath(relative) {
  try {
    const parts = relative.split('/').map(decodeURIComponent);
    return parts.some(p => !p || p === '.' || p === '..' || /[\\/\0]/.test(p)) ? null : parts.join('/');
  } catch { return null; }
}
async function readBuildFile(directory, path) {
  try {
    let current = directory;
    for (const part of path.split('/')) { current = join(current, part); if ((await lstat(current)).isSymbolicLink()) return null; }
    return (await lstat(current)).isFile() ? await readFile(current) : null;
  } catch { return null; }
}

async function sessionEvidence(state, {buildDirectory, buildUrl} = {}) {
  requireValue(!state.closed, 'canvas recorder already closed');
  let base = null;
  try { base = new URL(buildUrl); } catch {}
  requireValue(typeof buildDirectory === 'string' && buildDirectory && base && /^https?:$/.test(base.protocol),
    'session evidence needs the build directory and the URL it is served at');
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  const refuse = reason => state.refusals.add(reason);
  try {
    for (const family of (await pageTextFonts(state.page, null)).fonts) state.domFonts.add(family);
    if (state.page.frames().length > 1) refuse('canvas evidence does not cover frames');
    state.stopped = true;
    while (state.pending.size) await Promise.all([...state.pending]);
  } finally { await closeRecorder(state); }

  // Art: every image and font file that the page or a worker requested, known by its extension, its request type
  // (image, font) or its response type (image/*, font/*). A build file must load and decode.
  const files = new Map();
  for (const entry of state.requests) {
    let u; try { u = new URL(entry.url); } catch { continue; }
    const mime = entry.contentType.split(';')[0].trim().toLowerCase(), extension = u.pathname.split('.').pop().toLowerCase();
    const font = FONT_FILE.test(u.pathname) || entry.resourceType === 'font' || /^(?:font\/|application\/(?:x-)?font)/.test(mime);
    const image = ART_FILE.test(u.pathname) || entry.resourceType === 'image' || mime.startsWith('image/');
    if (entry.redirect || !/^https?:$/.test(u.protocol) || !(font || image)) continue;
    const inside = u.origin === base.origin && u.pathname.startsWith(base.pathname);
    const file = inside ? buildPath(u.pathname.slice(base.pathname.length)) : null;
    const path = file ?? (inside ? u.pathname : u.href), ok = entry.done && entry.ok;
    if (!inside && ok) continue; // a file from outside the build is not build art
    const before = files.get(path);
    files.set(path, {file, ok:(before?.ok ?? true) && ok, font:Boolean(before?.font) || font,
      type:before?.type || IMAGE_TYPES[extension] || (mime.startsWith('image/') ? mime : '')});
  }
  // Web fonts: one that loaded by URL from a build file is a build font, whatever its file name. Any other source
  // (script bytes, data:, blob:, another origin) makes its family a system font.
  const fontPaths = new Set(), foreignFamilies = new Set();
  for (const {src, family} of state.webFonts) {
    let u = null; try { u = new URL(src); } catch {}
    const file = u && /^https?:$/.test(u.protocol) && u.origin === base.origin && u.pathname.startsWith(base.pathname)
      ? buildPath(u.pathname.slice(base.pathname.length)) : null;
    if (file) { fontPaths.add(file); if (!files.has(file)) files.set(file, {file, ok:true, font:true, type:''}); }
    else if (family) foreignFamilies.add(family);
    else refuse('canvas font unresolved: a web font from outside the build has no family name');
  }
  const art = [], buildFonts = [], svgs = new Map();
  const keepSvg = svg => svgs.set(hash(Buffer.concat([Buffer.from(`${svg.type}\0`), svg.bytes])), svg);
  for (const url of state.svgUrls) {
    const svg = await dataUrl(url);
    if (svg) keepSvg(svg); else refuse(SVG_UNREAD);
  }
  for (const svg of state.svgBodies) keepSvg(svg);
  const decoderContext = await state.page.context().browser().newContext();
  try {
    const decoder = await decoderContext.newPage();
    for (const [path, {file, ok, font: requestedFont, type}] of [...files].sort(([a], [b]) => a < b ? -1 : 1)) {
      const bytes = ok && file ? await readBuildFile(buildDirectory, file) : null;
      const font = requestedFont || fontPaths.has(path);
      const decoded = bytes !== null && await decoder.evaluate(async ({b64, font, type}) => {
        const data = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
        try {
          if (font) { await new FontFace('ongame-decode', data).load(); return true; }
          if (type === 'image/svg+xml') {
            const src = URL.createObjectURL(new Blob([data], {type}));
            try { const image = new Image(); image.src = src; await image.decode(); return true; } finally { URL.revokeObjectURL(src); }
          }
          const bitmap = await createImageBitmap(new Blob([data], {type}));
          const ok = bitmap.width > 0 && bitmap.height > 0; bitmap.close(); return ok;
        } catch { return false; }
      }, {b64:bytes.toString('base64'), font, type});
      if (decoded && !font && svgType(type)) keepSvg({bytes, type:'image/svg+xml'});
      if (decoded && font) {
        try { buildFonts.push({path, ...fontFileNames(bytes)}); }
        catch { refuse(`canvas font unresolved: ${path} is not a readable font file`); }
      }
      art.push({path, loaded:decoded === true});
    }
    for (const svg of svgs.values()) await scanSvg(decoder, svg, refuse);
  } finally { await decoderContext.close(); }
  const {fonts, systemFonts, unusedFonts} = classifyCanvasFonts({records:state.records, buildFonts, domFonts:[...state.domFonts],
    foreignFamilies:[...foreignFamilies]});
  for (const path of unusedFonts) refuse(`canvas text path not recorded: ${path} loaded but no recorded text used it`);
  requireValue(!state.refusals.size, [...state.refusals].join('; '));
  return {id:state.session, script:state.script, regions:[...state.regions], fonts, systemFonts, art};
}

const validArea = a => a !== null && typeof a === 'object' && Object.keys(a).length === 4 && ['x','y','width','height'].every(k => finite(a[k]))
  && a.x >= 0 && a.y >= 0 && a.width > 0 && a.height > 0;

/** Chromium/Playwright adapters. No dependency import: the caller supplies its browser page.
 * spec: {id, selector, buildIdentity, sampleMs?, sampleCount?, mascot?: '3d-video'|'2d-rig', area?: {x, y, width, height}}.
 * A region that is or holds a canvas needs {recorder} from installCanvasRecorder. Its frames are compositor crops of
 * the region, or of spec.area inside it (CSS pixels from the region's top left). Visible DOM text over the crop joins
 * its fonts. Canvas text fonts and art belong to the session: see recorder.sessionEvidence().
 * Canvas text limit: text drawn as vector paths or baked into image art leaves no text record; only the judge sees it.
 * Rig metadata needs a trusted engine adapter; both adapters refuse it.
 */
export async function collectVisualRegion(page, spec, {recorder} = {}) {
  requireValue(spec && typeof spec.id === 'string' && spec.id && typeof spec.selector === 'string' && digest(spec.buildIdentity), 'invalid collection spec');
  const count = spec.sampleCount ?? 3, interval = spec.sampleMs ?? 250;
  requireValue(Number.isInteger(count) && count >= 2 && count <= 12 && finite(interval) && interval >= 16 && interval <= 2000, 'invalid sampling window');
  const state = recorder === undefined ? null : recorders.get(recorder);
  requireValue(recorder === undefined || (state && state.page === page && !state.closed), `${spec.id}: the canvas recorder is closed or belongs to another page`);
  const locator = page.locator(spec.selector);
  requireValue(await locator.count() === 1 && await locator.isVisible(), `${spec.id}: expected one visible region`);
  const box = await locator.boundingBox();
  requireValue(box && box.width > 0 && box.height > 0, `${spec.id}: empty region`);
  const measurement = await isolated(page, selector => {
    const root = document.querySelector(selector);
    const nodes = [root, ...root.querySelectorAll('*')];
    if (nodes.some(el => el instanceof HTMLCanvasElement)) return {canvas:true};
    const visible = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility === 'visible' && Number(s.opacity) > 0; };
    const styles = [], images = [];
    for (const el of nodes.filter(visible)) {
      const s = getComputedStyle(el);
      if (!/^\d+(?:\.\d+)?px$/.test(s.borderTopLeftRadius)) throw new Error('unsupported border radius units');
      styles.push({color:s.color, backgroundColor:s.backgroundColor, borderColor:s.borderTopColor,
        borderRadius:parseFloat(s.borderTopLeftRadius), borderWidth:parseFloat(s.borderTopWidth), backgroundImage:s.backgroundImage});
      if (el instanceof HTMLImageElement) images.push({src:el.currentSrc, loaded:el.complete && el.naturalWidth > 0});
    }
    return {styles, images, canvas:false,
      text:nodes.some(el => [...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim()))};
  }, spec.selector);
  let clip = box, area = null;
  if (measurement.canvas) {
    requireValue(state, `${spec.id}: canvas needs the canvas recorder`);
    if (spec.area !== undefined) {
      requireValue(validArea(spec.area), `${spec.id}: invalid area`);
      area = {x:spec.area.x, y:spec.area.y, width:spec.area.width, height:spec.area.height};
      requireValue(area.x + area.width <= box.width + 1e-6 && area.y + area.height <= box.height + 1e-6, `${spec.id}: area must lie inside the region`);
      clip = {x:box.x + area.x, y:box.y + area.y, width:area.width, height:area.height};
    }
  } else requireValue(spec.area === undefined, `${spec.id}: area needs a canvas region`);
  requireValue(spec.mascot !== '2d-rig', `${spec.id}: 2d rig needs engine adapter`);
  if (state) {
    requireValue(!state.refusals.size, [...state.refusals].join('; '));
    requireValue(!state.regions.includes(spec.id), `${spec.id}: region collected twice in one session`);
  }
  let fonts;
  if (measurement.canvas) {
    const overlay = await pageTextFonts(page, clip);
    requireValue(!overlay.count || overlay.fonts.length, `${spec.id}: actual fonts unavailable`);
    fonts = overlay.fonts;
  } else {
    // CSS font-family reports requested fonts; CDP reports the platform fonts actually used.
    const session = await page.context().newCDPSession(page);
    try {
      await session.send('DOM.enable'); await session.send('CSS.enable');
      const {root} = await session.send('DOM.getDocument', {depth:-1});
      const {nodeId} = await session.send('DOM.querySelector', {nodeId:root.nodeId, selector:spec.selector});
      const {nodeIds} = await session.send('DOM.querySelectorAll', {nodeId, selector:'*'});
      const used = [];
      for (const id of [nodeId, ...nodeIds]) {
        const result = await session.send('CSS.getPlatformFontsForNode', {nodeId:id}); used.push(...result.fonts);
      }
      fonts = [...new Set(used.filter(f => f.glyphCount > 0).map(f => f.familyName))].sort();
    } finally { await session.detach(); }
    requireValue(!measurement.text || fonts.length, `${spec.id}: actual fonts unavailable`);
  }
  const frames = [], motion = [];
  for (let i = 0; i < count; i++) {
    if (i) await page.waitForTimeout(interval); // Sampling interval, not a readiness wait.
    frames.push((await page.screenshot({clip, animations:'allow'})).toString('base64'));
    if (spec.mascot === '3d-video') {
      motion.push(await isolated(page, selector => {
        const root = document.querySelector(selector);
        const videos = root instanceof HTMLVideoElement ? [root] : [...root.querySelectorAll('video')];
        if (videos.length !== 1) throw new Error('mascot requires one video');
        const v = videos[0];
        if (v.paused || v.readyState < 2 || !v.videoWidth) throw new Error('mascot video is not decoded and playing');
        const c = document.createElement('canvas'); c.width = 64; c.height = 64;
        const ctx = c.getContext('2d'); ctx.drawImage(v, 0, 0, 64, 64);
        return {time:v.currentTime, pixels:Array.from(ctx.getImageData(0,0,64,64).data)};
      }, spec.selector));
    }
  }
  // Decode the rendered crop in a separate page so the game cannot forge canvas methods.
  const decoder = await page.context().browser().newPage();
  let palette;
  try {
    palette = await decoder.evaluate(async b64 => {
      const image = new Image(); image.src = 'data:image/png;base64,' + b64; await image.decode();
      const c = document.createElement('canvas'); c.width = image.width; c.height = image.height;
      const ctx = c.getContext('2d'); ctx.drawImage(image, 0, 0);
      const data = ctx.getImageData(0,0,c.width,c.height).data, bins = new Map();
      for (let i = 0; i < data.length; i += 4) {
        const rgb = [data[i],data[i+1],data[i+2]].map(n => Math.min(255, Math.floor(n/16)*16+8));
        const key = rgb.join(','); bins.set(key, (bins.get(key) ?? 0)+1);
      }
      return [...bins].map(([key,n]) => ({rgb:key.split(',').map(Number), weight:n/(data.length/4)}));
    }, frames[0]);
  } finally { await decoder.close(); }
  let placed = {};
  if (state) {
    for (const family of fonts) state.domFonts.add(family);
    placed = {session:state.session, order:state.regions.push(spec.id) - 1};
  }
  return measurement.canvas
    ? {id:spec.id, buildIdentity:spec.buildIdentity, adapter:CANVAS_ADAPTER, fonts, palette, styles:[], images:[], frames,
      mascot:spec.mascot ?? null, motion, area, ...placed}
    : {id:spec.id, buildIdentity:spec.buildIdentity, adapter:DOM_ADAPTER, fonts,
      palette, styles:measurement.styles, images:measurement.images, frames,
      mascot:spec.mascot ?? null, motion, ...placed};
}

function validateRegion(r, reference = false) {
  requireValue(r && typeof r.id === 'string' && r.id && list(r.frames) && r.frames.every(pngFrame), 'invalid region frames');
  requireValue(list(r.palette) && r.palette.every(p => list(p.rgb) && p.rgb.length === 3 && p.rgb.every(n => finite(n) && n >= 0 && n <= 255) && finite(p.weight) && p.weight > 0 && p.weight <= 1), `${r.id}: invalid palette`);
  requireValue(Math.abs(r.palette.reduce((n,p) => n+p.weight,0)-1) < .001, `${r.id}: invalid palette weights`);
  requireValue([DOM_ADAPTER, CANVAS_ADAPTER].includes(r.adapter), `${r.id}: unsupported adapter`);
  const canvas = r.adapter === CANVAS_ADAPTER;
  requireValue(names(r.fonts) && Array.isArray(r.styles) && (canvas ? r.styles.length === 0 : list(r.styles) && r.styles.every(s => finite(s.borderRadius) && finite(s.borderWidth))), `${r.id}: missing font/style measurements`);
  requireValue(Array.isArray(r.images) && r.images.every(x => typeof x.src === 'string' && typeof x.loaded === 'boolean') && !(canvas && r.images.length), `${r.id}: missing asset observations`);
  requireValue([null,'3d-video','2d-rig'].includes(r.mascot), `${r.id}: invalid mascot type`);
  requireValue(canvas ? r.area === null || validArea(r.area) : r.area === undefined, `${r.id}: invalid area`);
  const placed = r.session !== undefined || r.order !== undefined;
  requireValue(!placed || (typeof r.session === 'string' && r.session && Number.isInteger(r.order) && r.order >= 0), `${r.id}: invalid session reference`);
  requireValue(!canvas || placed, `${r.id}: canvas region needs its session`);
  if (reference) {
    const t = r.tolerance;
    requireValue(t && (canvas ? ['paletteDistance'] : ['paletteDistance','borderRadius','borderWidth']).every(k => finite(t[k]) && t[k] >= 0), `${r.id}: missing fixed tolerances`);
  }
}

function validateSessions(sessions) {
  requireValue(sessions === undefined || Array.isArray(sessions), 'invalid session evidence');
  for (const s of sessions ?? []) {
    requireValue(s && typeof s.id === 'string' && s.id && typeof s.script === 'string' && s.script && list(s.regions) && names(s.regions) && new Set(s.regions).size === s.regions.length, 'invalid session evidence');
    requireValue(names(s.fonts) && names(s.systemFonts), `${s.id}: invalid session fonts`);
    requireValue(Array.isArray(s.art) && s.art.every(a => a && typeof a.path === 'string' && a.path && typeof a.loaded === 'boolean') && new Set(s.art.map(a => a.path)).size === s.art.length, `${s.id}: invalid session art`);
  }
  requireValue(new Set((sessions ?? []).map(s => s.id)).size === (sessions ?? []).length, 'duplicate sessions');
  return sessions ?? [];
}

// Each region with a session must sit at the place its session lists, and each listed region must exist.
function bindSessions(regions, sessions) {
  const place = new Map();
  for (const s of sessions) s.regions.forEach((id, order) => {
    requireValue(!place.has(id), `${id}: region in two sessions`); place.set(id, {session:s.id, order});
  });
  for (const r of regions) {
    const p = place.get(r.id); place.delete(r.id);
    requireValue(r.session === undefined ? !p : p && p.session === r.session && p.order === r.order, `${r.id}: session order mismatch`);
  }
  requireValue(!place.size, `${[...place.keys()][0]}: session lists a region without an observation`);
}

function prepareVisualQuality({reference, observations, sessions, buildIdentity}, report) {
  const failures = report.failures, questions = [];
  requireValue(digest(buildIdentity), 'missing build identity');
  requireValue(reference?.schema === 'visual-reference/v1' && list(reference.regions), 'missing style reference');
  requireValue(list(observations), 'missing observations');
  requireValue(new Set(reference.regions.map(r => r.id)).size === reference.regions.length, 'duplicate reference regions');
  requireValue(new Set(observations.map(r => r.id)).size === observations.length, 'duplicate observed regions');
  requireValue(observations.length === reference.regions.length, 'incomplete region coverage');
  report.referenceHash = hash(reference); report.observationHash = hash(observations);
  if (sessions !== undefined) report.sessionHash = hash(sessions);
  for (const expected of reference.regions) {
    validateRegion(expected, true);
    const actual = observations.find(r => r.id === expected.id);
    requireValue(actual, `${expected.id}: missing region`); validateRegion(actual);
    requireValue(actual.buildIdentity === buildIdentity, `${actual.id}: stale build identity`);
  }
  // Sessions: the fixed navigation script and region order must match the reference, or nothing compares.
  const expectedSessions = validateSessions(reference.sessions), actualSessions = validateSessions(sessions);
  for (const s of expectedSessions) requireValue(!s.systemFonts.length, `${s.id}: reference session used a system font`);
  requireValue(sameSet(expectedSessions.map(s => s.id), actualSessions.map(s => s.id)) && expectedSessions.length === actualSessions.length, 'session coverage mismatch');
  bindSessions(reference.regions, expectedSessions); bindSessions(observations, actualSessions);
  for (const expected of expectedSessions) {
    const actual = actualSessions.find(s => s.id === expected.id);
    requireValue(actual.script === expected.script, `${expected.id}: navigation script mismatch`);
    requireValue(JSON.stringify(actual.regions) === JSON.stringify(expected.regions), `${expected.id}: region order mismatch`);
  }
  for (const expected of expectedSessions) {
    const actual = actualSessions.find(s => s.id === expected.id), fail = reason => failures.push(`${actual.id}: ${reason}`);
    if (actual.systemFonts.length) fail(`canvas text used a system font: ${[...new Set(actual.systemFonts)].sort().join(', ')}`);
    if (!sameSet(actual.fonts, expected.fonts)) fail('actual font set mismatch');
    const missing = new Set(expected.art.filter(a => !actual.art.some(b => b.path === a.path && b.loaded)).map(a => a.path));
    for (const a of actual.art) if (!a.loaded) missing.add(a.path);
    for (const path of [...missing].sort()) fail(`missing or failed art: ${path}`);
  }
  for (const expected of reference.regions) {
    const actual = observations.find(r => r.id === expected.id);
    const fail = reason => failures.push(`${actual.id}: ${reason}`);
    if (actual.adapter !== expected.adapter) { fail('adapter mismatch'); continue; }
    requireValue(JSON.stringify(actual.area ?? null) === JSON.stringify(expected.area ?? null), `${actual.id}: area changed`);
    const directedDistance = (from, to) => from.reduce((total,p) => total + p.weight * Math.min(...to.map(q => Math.hypot(...p.rgb.map((v,i) => v-q.rgb[i])))), 0);
    const distance = Math.max(directedDistance(actual.palette, expected.palette), directedDistance(expected.palette, actual.palette));
    if (distance > expected.tolerance.paletteDistance) fail(`palette distance ${distance.toFixed(2)} exceeds ${expected.tolerance.paletteDistance}`);
    if (!sameSet(actual.fonts, expected.fonts)) fail('actual font set mismatch');
    if (actual.images.some(i => !i.loaded) || actual.images.length < expected.images.length) fail('missing or failed art');
    // Root treatment is numeric, not a guess about whether the component is a button.
    if (actual.adapter === DOM_ADAPTER) for (const field of ['borderRadius','borderWidth']) if (Math.abs(actual.styles[0][field]-expected.styles[0][field]) > expected.tolerance[field]) fail(`${field} treatment mismatch`);
    if (actual.mascot !== expected.mascot) fail('mascot type mismatch');
    if (expected.mascot === '2d-rig') throw new Error(`${actual.id}: rig provenance needs engine adapter`);
    if (expected.mascot === '3d-video') {
      requireValue(list(actual.motion) && actual.motion.length >= 2 && actual.motion.every(m => finite(m.time) && Array.isArray(m.pixels) && m.pixels.length === 64*64*4 && m.pixels.every(n => Number.isInteger(n) && n >= 0 && n <= 255)), `${actual.id}: missing decoded video evidence`);
      if (new Set(actual.motion.map(m => hash(m.pixels))).size < 2 || new Set(actual.motion.map(m => m.time)).size < 2) fail('static mascot');
    }
    questions.push({id:actual.id, choices:['match','mismatch','unclassified'], referenceFrames:expected.frames, frames:actual.frames,
      question:'Does the current region meet the locked reference quality and style (palette, fonts, art, button treatment), without placeholders or primitive stand-ins? If a mascot is present, is its own natural animation appropriate to its scene and state? If an effect is present, does its complete motion and peak frame meet the layered celebration bar? Unclear or incomplete evidence is unclassified.'});
  }
  report.judgmentKey = hash(sessions === undefined
    ? {referenceHash:report.referenceHash, observationHash:report.observationHash, questions}
    : {referenceHash:report.referenceHash, observationHash:report.observationHash, sessionHash:report.sessionHash, questions});
  return questions;
}

// A commandJudge is a preview, and so is every answer array it returned. Every judgment key it answered also stays a
// preview for the life of this process: the key is a string, so the mark survives a wrapper that copies or caches the
// answer ([...answer], .map, JSON). A key changes with the reference, observations and sessions, so a new build gets a
// new key. A trusted judge for a key a preview already answered in this process also reports preview-pass, never pass.
// A wrapper that changes the key, or replays an answer for another key, thread or process, is not caught: any
// judge function can return any choices. This mark catches mistakes; only core play_gate's own judge is trusted.
// The marks live in one registry per JavaScript thread, so two loaded copies of this module share them. A registry of
// another shape under the same name is left alone; this copy then keeps its own marks.
const PREVIEW_REGISTRY = Symbol.for('ongame.visual-quality.preview/v1');
const isPreviewMarks = m => m?.judges instanceof WeakSet && m.answers instanceof WeakSet && m.keys instanceof Set;
globalThis[PREVIEW_REGISTRY] ??= {judges:new WeakSet(), answers:new WeakSet(), keys:new Set()};
const previewMarks = isPreviewMarks(globalThis[PREVIEW_REGISTRY]) ? globalThis[PREVIEW_REGISTRY]
  : {judges:new WeakSet(), answers:new WeakSet(), keys:new Set()};
const {judges:previewJudges, answers:previewAnswers, keys:previewKeys} = previewMarks;

/** judge({key, questions:[{id, choices, referenceFrames, frames, question}]}) -> ['match'|'mismatch'|'unclassified', ...]
 * The trusted host batches/caches through Jev ask_choices, keyed by key. No judge => unverified.
 * sessions: the recorder's sessionEvidence() for each canvas session, required when the reference has sessions.
 * A judge made by commandJudge is a preview: its best status is 'preview-pass', never 'pass'.
 * This function is not a signed receipt. Core must collect itself and bind/revalidate identities.
 */
export async function checkVisualQuality(input = {}) {
  const {reference, observations, sessions, buildIdentity, judge} = input ?? {};
  const failures = [];
  const report = {schema:'visual-quality/v1', status:'unverified', buildIdentity, failures};
  try {
    const questions = prepareVisualQuality({reference, observations, sessions, buildIdentity}, report);
    if (failures.length) { report.status = 'fail'; return report; }
    requireValue(typeof judge === 'function', 'semantic judgment unavailable');
    const choices = await judge({key:report.judgmentKey, questions});
    requireValue(Array.isArray(choices) && choices.length === questions.length && choices.every(c => ['match','mismatch','unclassified'].includes(c)), 'malformed semantic judgment');
    choices.forEach((c,i) => { if (c !== 'match') failures.push(`${questions[i].id}: semantic ${c}`); });
    const preview = previewJudges.has(judge) || previewAnswers.has(choices) || previewKeys.has(report.judgmentKey);
    report.status = choices.includes('unclassified') ? 'unverified' : failures.length ? 'fail' : preview ? 'preview-pass' : 'pass';
  } catch (error) { failures.push(error instanceof Error ? error.message : 'visual check failed with an unknown error'); }
  return report;
}

export function assertVisualReport(report, {buildIdentity, reference, observations, sessions}) {
  requireValue(report?.schema === 'visual-quality/v1' && report.status === 'pass' && Array.isArray(report.failures) && report.failures.length === 0, 'visual check did not pass');
  requireValue(!previewKeys.has(report.judgmentKey), 'visual check did not pass: a preview judged this key');
  requireValue(digest(buildIdentity) && report.buildIdentity === buildIdentity && report.referenceHash === hash(reference) && report.observationHash === hash(observations)
    && report.sessionHash === (sessions === undefined ? undefined : hash(sessions)), 'stale visual report');
  const prepared = {failures:[]};
  prepareVisualQuality({reference, observations, sessions, buildIdentity}, prepared);
  requireValue(prepared.failures.length === 0, prepared.failures.join('; '));
  requireValue(report.judgmentKey === prepared.judgmentKey, 'stale visual judgment key');
}

/** Lock observations and session evidence of one build into visual-reference/v1.
 * tolerances: {[regionId]: {paletteDistance, borderRadius?, borderWidth?}}; canvas regions need only paletteDistance.
 * It cannot know whether the build was approved: an approver who did not write the change compares the captures
 * with the concept art, and core freezes the approved file.
 */
export function lockVisualReference({observations, sessions, tolerances} = {}) {
  requireValue(list(observations), 'missing observations');
  observations = structuredClone(observations); sessions = sessions === undefined ? undefined : structuredClone(sessions);
  requireValue(new Set(observations.map(o => o?.id)).size === observations.length, 'duplicate reference regions');
  const builds = new Set(observations.map(o => o.buildIdentity));
  requireValue(builds.size === 1, 'reference mixes build identities');
  requireValue(tolerances && typeof tolerances === 'object', 'missing fixed tolerances');
  for (const id of Object.keys(tolerances)) requireValue(observations.some(o => o.id === id), `${id}: tolerance for an unknown region`);
  for (const s of validateSessions(sessions)) {
    requireValue(!s.systemFonts.length, `${s.id}: reference session used a system font`);
    for (const a of s.art) requireValue(a.loaded, `${s.id}: reference art failed: ${a.path}`);
  }
  const reference = {schema:'visual-reference/v1', regions:observations.map(o => ({...o,
    tolerance:Object.hasOwn(tolerances, o.id) ? structuredClone(tolerances[o.id]) : undefined})),
    ...(sessions === undefined ? {} : {sessions})};
  const prepared = {failures:[]};
  prepareVisualQuality({reference, observations, sessions, buildIdentity:[...builds][0]}, prepared);
  requireValue(prepared.failures.length === 0, prepared.failures.join('; '));
  return reference;
}

const JUDGE_OUTPUT_LIMIT = 8*1024*1024;
// Judge commands still running. If the host exits first, they are stopped with it.
const runningJudges = new Set();
let hostExitHook = false;
function runJudgeCommand(command, args, timeoutMs, input) {
  return new Promise((resolve, reject) => {
    const windows = process.platform === 'win32';
    let child, settled = false, size = 0, timer;
    const chunks = [];
    // POSIX: the command leads its own process group, so the group signal also stops helpers it started (measured
    // on Linux only). Windows: taskkill stops the process tree (not run here), and only while the command runs,
    // because a finished command's id can be reused.
    const killTree = sync => {
      try {
        if (!windows) process.kill(-child.pid, 'SIGKILL');
        else if (child.exitCode === null && child.signalCode === null) {
          const taskkill = ['taskkill', ['/pid', String(child.pid), '/T', '/F'], {stdio:'ignore', windowsHide:true}];
          if (sync) spawnSync(...taskkill); else spawn(...taskkill).on('error', () => {});
        }
      } catch {}
    };
    const stopOnHostExit = () => killTree(true);
    const finish = (error, value) => {
      if (settled) return;
      settled = true; clearTimeout(timer); runningJudges.delete(stopOnHostExit);
      // A helper outside the group may still hold the output open; it must not hold the host open too.
      child?.stdout?.destroy(); child?.stdin?.destroy();
      error ? reject(error) : resolve(value);
    };
    try { child = spawn(command, args, {stdio:['pipe', 'pipe', 'ignore'], shell:false, detached:!windows, windowsHide:true}); }
    catch { return finish(new Error('judge command could not start')); }
    if (!hostExitHook) { hostExitHook = true; process.on('exit', () => { for (const stop of runningJudges) stop(); }); }
    runningJudges.add(stopOnHostExit);
    timer = setTimeout(() => { killTree(); finish(new Error(`judge command timed out after ${timeoutMs} ms`)); }, timeoutMs);
    child.on('error', () => finish(new Error('judge command could not start')));
    child.stdout.on('data', chunk => {
      size += chunk.length;
      if (size > JUDGE_OUTPUT_LIMIT) { killTree(); finish(new Error('judge answer exceeds 8 MiB')); } else chunks.push(chunk);
    });
    // When the command exits, stop the helpers left in its group so their copies of its output close too.
    child.on('exit', () => { if (!windows) killTree(); });
    child.on('close', code => {
      if (code !== 0) finish(new Error(`judge command exited ${code}`));
      else finish(null, Buffer.concat(chunks).toString('utf8'));
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

/** A judge that runs a host-named command without a shell: visual-judge-request/v1 on stdin, visual-judge-answer/v1
 * ({schema, key, choices}) on stdout. Only an answer with the same key and one of each question's closed choices
 * counts. A start failure, non-zero exit, timeout, malformed answer or more than 8 MiB of output makes every choice
 * 'unclassified'; judge.lastError says why. Name an executable, such as node and a script: without a shell, a
 * Windows .cmd or .bat file cannot start.
 * A timeout kills the command's whole process tree. On POSIX, helpers left in its process group are stopped when it
 * exits, and running commands are stopped when the host process exits normally. A helper that starts its own session
 * escapes both; its open output never holds the host.
 * Its verdicts are previews: checkVisualQuality reports 'preview-pass' at best, also through a function that wraps
 * it and returns its answer, or a copy or cache of it for the same key in this process, and assertVisualReport
 * refuses it. A wrapper that changes the key or replays an answer elsewhere is not caught.
 */
export function commandJudge(command, args = [], {timeoutMs = 120000} = {}) {
  requireValue(typeof command === 'string' && command && Array.isArray(args) && args.every(a => typeof a === 'string'), 'invalid judge command');
  requireValue(Number.isInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 3600000, 'invalid judge timeout');
  const judge = async ({key, questions}) => {
    const unclassified = error => { judge.lastError = error; return questions.map(() => 'unclassified'); };
    let output;
    try { output = await runJudgeCommand(command, args, timeoutMs, JSON.stringify({schema:'visual-judge-request/v1', key, questions})); }
    catch (error) { return unclassified(error.message); }
    let answer;
    try { answer = JSON.parse(output); } catch { return unclassified('judge answer is not JSON'); }
    if (answer?.schema !== 'visual-judge-answer/v1' || answer.key !== key) return unclassified('judge answer has the wrong schema or key');
    if (!Array.isArray(answer.choices) || answer.choices.length !== questions.length || !answer.choices.every((c, i) => questions[i].choices.includes(c))) return unclassified('judge answer has malformed choices');
    judge.lastError = null;
    previewAnswers.add(answer.choices); previewKeys.add(key);
    return answer.choices;
  };
  judge.lastError = null;
  previewJudges.add(judge);
  return judge;
}
