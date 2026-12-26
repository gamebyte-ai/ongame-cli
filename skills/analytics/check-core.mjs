#!/usr/bin/env node
/**
 * Does this game send onGame's core data? Reads the source only: it proves that the calls are written, not that they fire.
 *
 *   node check-core.mjs <gameDir> [--no-ads] [--no-iap] [--no-currency] [--no-tutorial] [--no-levels]
 *
 * A flag says that the game has no such thing. Web (src/) and Unity (Assets/) projects. Prints one line per item.
 * Exit 0: every item is there. 1: something is missing. 2: not a game folder.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--'));
const flags = new Set(args.filter((a) => a.startsWith('--')));
const known = ['--no-ads', '--no-iap', '--no-currency', '--no-tutorial', '--no-levels'];
const has = (rel) => fs.existsSync(path.join(dir, rel));
const text = (rel) => (has(rel) ? fs.readFileSync(path.join(dir, rel), 'utf8') : '');
if (!dir || [...flags].some((f) => !known.includes(f)) || (!has('src') && !has('Assets'))) {
  console.log(`usage: check-core.mjs <gameDir> [${known.join('] [')}]  (a folder with src/ or Assets/)`);
  process.exit(2);
}
const unity = has('Packages/manifest.json');

const SKIP = new Set(['node_modules', 'dist', 'Library', 'Tests', 'Editor', 'stubs']);
const HELPERS = new Set(['telemetry.ts', 'game-data.ts']); // they define the calls, so a match there proves nothing
function sources(at, out = []) {
  for (const e of fs.readdirSync(at, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP.has(e.name)) sources(path.join(at, e.name), out); }
    else if (unity ? e.name.endsWith('.cs') : /\.(ts|tsx|js|mjs)$/.test(e.name) && !HELPERS.has(e.name)) out.push(path.join(at, e.name));
  }
  return out;
}
const code = sources(path.join(dir, unity ? 'Assets' : 'src'))
  .map((f) => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|[^:'"`])\/\/.*$/gm, '$1')).join('\n');

// The game must import the shim (or the Unity package) for a call of that name to be ours.
const wired = unity ? /\bOngameTelemetry\b/.test(code) : /from\s+['"][^'"]*\/telemetry(\.[jt]s)?['"]/.test(code);
const money = unity ? wired : /from\s+['"][^'"]*\/game-data(\.[jt]s)?['"]/.test(code);
const call = (name, rest = '') => new RegExp(String.raw`(?<!function\s)\b${unity ? String.raw`OngameTelemetry\s*\.\s*` : ''}${name}\(${rest}`);
const end = (r) => (unity ? call('LevelEnd', String.raw`[^;]*?LevelResult\.${r[0].toUpperCase()}${r.slice(1)}`) : call('levelEnd', String.raw`[^;]*?['"]${r}['"]`));
const track = (name) => call('Track', String.raw`\s*"${name}"`);

const items = [
  ['screens', wired, [call(unity ? 'Screen' : 'screen')]],
  ['level start', wired, [call(unity ? 'LevelStart' : 'levelStart')], '--no-levels'],
  ['level won', wired, [end('complete')], '--no-levels'],
  ['level lost', wired, [end('fail')], '--no-levels'],
  ['level left', wired, [end('quit')], '--no-levels'],
  ['coins', wired || money, unity ? [call('Economy')] : [call('moved'), call('economy')], '--no-currency'],
  ['tutorial', wired, [call(unity ? 'Tutorial' : 'tutorial')], '--no-tutorial'],
  ['ad result', money, unity ? [track('ad_break')] : [call('adResult')], '--no-ads'],
  ['ad income', true, unity ? [track('ad_impression')] : [...(money ? [call('adRevenue')] : []), /\.flushFeedback\(/], '--no-ads'],
  ['sales', money, unity ? [call('Revenue')] : [call('sale')], '--no-iap'],
  ['campaign', money, [call(unity ? 'Attribution' : 'campaign')]],
];

let missing = 0;
const line = (ok, name, why = '') => { if (ok === false) missing++; console.log(`${ok === null ? '-  ' : ok ? 'ok ' : 'NO '} ${name}${why ? `: ${why}` : ''}`); };

if (unity) {
  line(text('Packages/manifest.json').includes('com.ongame.telemetry'), 'onGame package', 'com.ongame.telemetry in Packages/manifest.json');
  const cfg = text('Assets/Resources/OngameTelemetry/config.json');
  line(!!cfg && !/"privacyMode"\s*:\s*"anonymous"/.test(cfg), 'day 1 and day 7', cfg ? 'the config must keep an install id (not anonymous)' : 'no OngameTelemetry/config.json');
} else {
  const vite = ['vite.config.ts', 'vite.config.js', 'vite.config.mjs'].map(text).join('\n');
  line(text('index.html').includes('__ONGAME_TELEMETRY__'), 'onGame SDK', 'the settings block in index.html');
  line(!/ongame-telemetry[^\n]*-->[^\n]*\/[a-z]*\s*,\s*['"]{2}/.test(vite), 'onGame SDK in the store app', 'the build must not remove the block');
  line(!/privacyMode['"]?\s*:\s*['"]anonymous/.test(vite + text('index.html')), 'day 1 and day 7', 'the build must keep an install id (not anonymous)');
}
for (const [name, ours, patterns, flag] of items) {
  if (flag && flags.has(flag)) line(null, name, 'the game has none');
  else line(ours && patterns.some((p) => p.test(code)), name);
}
console.log(missing ? `${missing} missing` : 'core data: complete');
process.exit(missing ? 1 : 0);
