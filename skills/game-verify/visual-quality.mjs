/** Runtime visual checks. The host owns the reference, browser and judge; never load them from the game. */
import { createHash } from 'node:crypto';
import { readdir, readFile, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

export const hash = value => createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex');
const requireValue = (ok, message) => { if (!ok) throw new Error(message); };
const finite = x => typeof x === 'number' && Number.isFinite(x);
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const list = x => Array.isArray(x) && x.length > 0;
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

/** Chromium/Playwright DOM adapter. No dependency import: the caller supplies its browser page.
 * spec: {id, selector, buildIdentity, sampleMs?, sampleCount?, mascot?: '3d-video'|'2d-rig'}.
 * Canvas and rig metadata need a trusted engine adapter; this DOM adapter refuses them.
 */
export async function collectVisualRegion(page, spec) {
  requireValue(spec && typeof spec.id === 'string' && spec.id && typeof spec.selector === 'string' && digest(spec.buildIdentity), 'invalid collection spec');
  const count = spec.sampleCount ?? 3, interval = spec.sampleMs ?? 250;
  requireValue(Number.isInteger(count) && count >= 2 && count <= 12 && finite(interval) && interval >= 16 && interval <= 2000, 'invalid sampling window');
  const locator = page.locator(spec.selector);
  requireValue(await locator.count() === 1 && await locator.isVisible(), `${spec.id}: expected one visible region`);
  const clip = await locator.boundingBox();
  requireValue(clip && clip.width > 0 && clip.height > 0, `${spec.id}: empty region`);
  const measurement = await isolated(page, selector => {
    const root = document.querySelector(selector);
    const nodes = [root, ...root.querySelectorAll('*')];
    const visible = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility === 'visible' && Number(s.opacity) > 0; };
    const styles = [], images = [];
    for (const el of nodes.filter(visible)) {
      const s = getComputedStyle(el);
      if (!/^\d+(?:\.\d+)?px$/.test(s.borderTopLeftRadius)) throw new Error('unsupported border radius units');
      styles.push({color:s.color, backgroundColor:s.backgroundColor, borderColor:s.borderTopColor,
        borderRadius:parseFloat(s.borderTopLeftRadius), borderWidth:parseFloat(s.borderTopWidth), backgroundImage:s.backgroundImage});
      if (el instanceof HTMLImageElement) images.push({src:el.currentSrc, loaded:el.complete && el.naturalWidth > 0});
    }
    return {styles, images, canvas:nodes.some(el => el instanceof HTMLCanvasElement),
      text:nodes.some(el => [...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim()))};
  }, spec.selector);
  requireValue(!measurement.canvas, `${spec.id}: canvas needs engine adapter`);
  requireValue(spec.mascot !== '2d-rig', `${spec.id}: 2d rig needs engine adapter`);
  // CSS font-family reports requested fonts; CDP reports the platform fonts actually used.
  const session = await page.context().newCDPSession(page);
  let fonts;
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
  return {id:spec.id, buildIdentity:spec.buildIdentity, adapter:'chromium-dom/v1', fonts,
    palette, styles:measurement.styles, images:measurement.images, frames,
    mascot:spec.mascot ?? null, motion};
}

function validateRegion(r, reference = false) {
  requireValue(r && typeof r.id === 'string' && r.id && list(r.frames) && r.frames.every(pngFrame), 'invalid region frames');
  requireValue(list(r.palette) && r.palette.every(p => list(p.rgb) && p.rgb.length === 3 && p.rgb.every(n => finite(n) && n >= 0 && n <= 255) && finite(p.weight) && p.weight > 0 && p.weight <= 1), `${r.id}: invalid palette`);
  requireValue(Math.abs(r.palette.reduce((n,p) => n+p.weight,0)-1) < .001, `${r.id}: invalid palette weights`);
  requireValue(Array.isArray(r.fonts) && r.fonts.every(x => typeof x === 'string' && x.length) && list(r.styles) && r.styles.every(s => finite(s.borderRadius) && finite(s.borderWidth)), `${r.id}: missing font/style measurements`);
  requireValue(Array.isArray(r.images) && r.images.every(x => typeof x.src === 'string' && typeof x.loaded === 'boolean'), `${r.id}: missing asset observations`);
  requireValue(r.adapter === 'chromium-dom/v1', `${r.id}: unsupported adapter`);
  requireValue([null,'3d-video','2d-rig'].includes(r.mascot), `${r.id}: invalid mascot type`);
  if (reference) {
    const t = r.tolerance;
    requireValue(t && ['paletteDistance','borderRadius','borderWidth'].every(k => finite(t[k]) && t[k] >= 0), `${r.id}: missing fixed tolerances`);
  }
}

function prepareVisualQuality({reference, observations, buildIdentity}, report) {
  const failures = report.failures, questions = [];
  requireValue(digest(buildIdentity), 'missing build identity');
  requireValue(reference?.schema === 'visual-reference/v1' && list(reference.regions), 'missing style reference');
  requireValue(list(observations), 'missing observations');
  requireValue(new Set(reference.regions.map(r => r.id)).size === reference.regions.length, 'duplicate reference regions');
  requireValue(new Set(observations.map(r => r.id)).size === observations.length, 'duplicate observed regions');
  requireValue(observations.length === reference.regions.length, 'incomplete region coverage');
  report.referenceHash = hash(reference); report.observationHash = hash(observations);
  for (const expected of reference.regions) {
    validateRegion(expected, true);
    const actual = observations.find(r => r.id === expected.id);
    requireValue(actual, `${expected.id}: missing region`); validateRegion(actual);
    requireValue(actual.buildIdentity === buildIdentity, `${actual.id}: stale build identity`);
    const fail = reason => failures.push(`${actual.id}: ${reason}`);
    const directedDistance = (from, to) => from.reduce((total,p) => total + p.weight * Math.min(...to.map(q => Math.hypot(...p.rgb.map((v,i) => v-q.rgb[i])))), 0);
    const distance = Math.max(directedDistance(actual.palette, expected.palette), directedDistance(expected.palette, actual.palette));
    if (distance > expected.tolerance.paletteDistance) fail(`palette distance ${distance.toFixed(2)} exceeds ${expected.tolerance.paletteDistance}`);
    if (JSON.stringify([...new Set(actual.fonts)].sort()) !== JSON.stringify([...new Set(expected.fonts)].sort())) fail('actual font set mismatch');
    if (actual.images.some(i => !i.loaded) || actual.images.length < expected.images.length) fail('missing or failed art');
    // Root treatment is numeric, not a guess about whether the component is a button.
    for (const field of ['borderRadius','borderWidth']) if (Math.abs(actual.styles[0][field]-expected.styles[0][field]) > expected.tolerance[field]) fail(`${field} treatment mismatch`);
    if (actual.mascot !== expected.mascot) fail('mascot type mismatch');
    if (expected.mascot === '2d-rig') throw new Error(`${actual.id}: rig provenance needs engine adapter`);
    if (expected.mascot === '3d-video') {
      requireValue(list(actual.motion) && actual.motion.length >= 2 && actual.motion.every(m => finite(m.time) && Array.isArray(m.pixels) && m.pixels.length === 64*64*4 && m.pixels.every(n => Number.isInteger(n) && n >= 0 && n <= 255)), `${actual.id}: missing decoded video evidence`);
      if (new Set(actual.motion.map(m => hash(m.pixels))).size < 2 || new Set(actual.motion.map(m => m.time)).size < 2) fail('static mascot');
    }
    questions.push({id:actual.id, choices:['match','mismatch','unclassified'], referenceFrames:expected.frames, frames:actual.frames,
      question:'Does the current region meet the locked reference quality and style (palette, fonts, art, button treatment), without placeholders or primitive stand-ins? If a mascot is present, is its own natural animation appropriate to its scene and state? If an effect is present, does its complete motion and peak frame meet the layered celebration bar? Unclear or incomplete evidence is unclassified.'});
  }
  report.judgmentKey = hash({referenceHash:report.referenceHash, observationHash:report.observationHash, questions});
  return questions;
}

/** judge({key, questions:[{id, choices, referenceFrames, frames, question}]}) -> ['match'|'mismatch'|'unclassified', ...]
 * The trusted host batches/caches through Jev ask_choices, keyed by key. No judge => unverified.
 * This function is not a signed receipt. Core must collect itself and bind/revalidate identities.
 */
export async function checkVisualQuality(input = {}) {
  const {reference, observations, buildIdentity, judge} = input ?? {};
  const failures = [];
  const report = {schema:'visual-quality/v1', status:'unverified', buildIdentity, failures};
  try {
    const questions = prepareVisualQuality({reference, observations, buildIdentity}, report);
    if (failures.length) { report.status = 'fail'; return report; }
    requireValue(typeof judge === 'function', 'semantic judgment unavailable');
    const choices = await judge({key:report.judgmentKey, questions});
    requireValue(Array.isArray(choices) && choices.length === questions.length && choices.every(c => ['match','mismatch','unclassified'].includes(c)), 'malformed semantic judgment');
    choices.forEach((c,i) => { if (c !== 'match') failures.push(`${questions[i].id}: semantic ${c}`); });
    report.status = choices.includes('unclassified') ? 'unverified' : failures.length ? 'fail' : 'pass';
  } catch (error) { failures.push(error instanceof Error ? error.message : 'visual check failed with an unknown error'); }
  return report;
}

export function assertVisualReport(report, {buildIdentity, reference, observations}) {
  requireValue(report?.schema === 'visual-quality/v1' && report.status === 'pass' && Array.isArray(report.failures) && report.failures.length === 0, 'visual check did not pass');
  requireValue(digest(buildIdentity) && report.buildIdentity === buildIdentity && report.referenceHash === hash(reference) && report.observationHash === hash(observations), 'stale visual report');
  const prepared = {failures:[]};
  prepareVisualQuality({reference, observations, buildIdentity}, prepared);
  requireValue(prepared.failures.length === 0, prepared.failures.join('; '));
  requireValue(report.judgmentKey === prepared.judgmentKey, 'stale visual judgment key');
}
