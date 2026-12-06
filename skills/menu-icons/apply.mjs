#!/usr/bin/env node
/**
 * Writes the menu-icons motion code into a web game, next to the template's BottomNav:
 * src/shell/partMotion.ts, src/shell/partRoles.ts and src/shell/tabIconMotion.ts. They come only from onGame's paid
 * template:shell-bottom-nav, as template_get answers it; this skill holds no copy of them.
 *
 *   echo '{"key":"template:shell-bottom-nav"}' | <pluginRoot>/bin/ongame-launcher tool-call template_get - \
 *     | node apply.mjs <gameDir> --template -
 *   node apply.mjs <gameDir> --template <file>   # a template_get answer saved as JSON
 *
 * Exit 0 = written or already current. Exit 2 = nothing written; a line `menu-icons: nothing written (<reason>)`
 * names one of REASONS. A gated, empty or unusable answer writes nothing: there is no copy to fall back to.
 *
 * Each file is the text between its block's fence lines (`## src/shell/<file>`, then a ```ts fence). A copy this
 * script wrote starts with MARKER. A second run leaves a current copy alone and replaces an older one. A file of the
 * same name without MARKER is the game's own (a game may have its own partMotion.ts): the run names it and stops
 * before writing any file, so a game never ends up with half of one version.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FILES = Object.freeze(['partMotion.ts', 'partRoles.ts', 'tabIconMotion.ts']);
export const MARKER = '// ongame:menu-icons';
/** Where the copies go, relative to the game folder: beside the template's BottomNav.ts. */
export const SHELL_DIR = join('src', 'shell');
export const TEMPLATE_KEY = 'template:shell-bottom-nav';
/** The key, and the longer file name the server also answers to. */
const KEYS = new Set([TEMPLATE_KEY, 'template:gamelabs-shell-bottom-nav']);
/** Why a run wrote nothing. One word each, so an agent or a test can tell them apart. */
export const REASONS = Object.freeze(['not-a-game', 'no-template', 'bad-template', 'gated', 'rate-limited',
  'unknown-template', 'wrong-template', 'no-blocks', 'game-file']);
/** How to give `script` the answer, for the messages. */
export const fetchHint = (script) => `Pipe template_get's answer in: echo '{"key":"${TEMPLATE_KEY}"}' `
  + `| <pluginRoot>/bin/ongame-launcher tool-call template_get - | node <this skill's dir>/${script} <gameDir> --template -`;

/** `path` relative to `dir`, with `/` on every OS, as the messages and their tests read it. */
export const shown = (dir, path) => relative(dir, path).split(sep).join('/');

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const refuse = (reason, detail) => ({ reason, detail });

/**
 * The three files in a template_get answer (its JSON text): { blocks: Map(file -> Buffer) }, or { reason, detail }
 * when it cannot be used. `text` null or undefined means no answer was given; `script` names the script for its hint.
 */
export function blocksOf(text, script = 'apply.mjs') {
  if (text == null) return refuse('no-template', `no template result. ${fetchHint(script)}`);
  text = text.replace(/^\uFEFF/, ''); // a file saved with a byte-order mark
  if (!text.trim()) return refuse('no-template', 'the template result is empty. Is ongame-cli signed in? (ongame-cli login)');
  let result;
  try { result = JSON.parse(text); } catch { return refuse('bad-template', 'the template result is not JSON'); }
  if (isObject(result) && result.gated === true) {
    if (result.rateLimited === true) return refuse('rate-limited', 'template_get is rate limited just now. Try again later.');
    const why = isObject(result.upgrade) && typeof result.upgrade.message === 'string' ? ` ${result.upgrade.message}` : '';
    return refuse('gated', `${TEMPLATE_KEY} comes with a paid onGame plan, so the menu icons stay still.${why}`);
  }
  if (!isObject(result) || !Object.hasOwn(result, 'template')) return refuse('bad-template', 'not a template_get result');
  const record = result.template;
  if (record === null) return refuse('unknown-template', `the server has no ${TEMPLATE_KEY}`);
  if (!isObject(record) || typeof record.content !== 'string') return refuse('bad-template', 'not a template_get result');
  if (typeof record.key === 'string' && !KEYS.has(record.key)) {
    return refuse('wrong-template', `the result is ${record.key}, not ${TEMPLATE_KEY}`);
  }
  const blocks = new Map(), missing = [], unmarked = [];
  for (const file of FILES) {
    const m = new RegExp(`^## src/shell/${escape(file)}\\n\\n\`\`\`ts\\n([\\s\\S]*?)^\`\`\``, 'm').exec(record.content);
    if (!m) missing.push(`src/shell/${file}`);
    else if (!m[1].startsWith(MARKER)) unmarked.push(`src/shell/${file}`);
    else blocks.set(file, Buffer.from(m[1], 'utf8'));
  }
  if (missing.length) return refuse('no-blocks', `${TEMPLATE_KEY} serves no ${missing.join(', ')} block. The server is older than the moving icons.`);
  if (unmarked.length) return refuse('no-blocks', `the ${unmarked.join(', ')} block does not start with "${MARKER}"`);
  return { blocks };
}

/** The text `--template` names: a file, or standard input for `-`. Null when it names nothing. */
export function readTemplateArg(arg) {
  if (arg == null) return { text: null };
  try { return { text: readFileSync(arg === '-' ? 0 : arg, 'utf8') }; }
  catch (e) { return { failed: refuse('no-template', `cannot read ${arg === '-' ? 'standard input' : arg}: ${e.code ?? e.message}`) }; }
}

/** What a run would do to each file: 'new', 'current', 'update', or 'foreign' (the game's own file). */
export function plan(gameDir, blocks) {
  return FILES.map((file) => {
    const target = join(gameDir, SHELL_DIR, file);
    const want = blocks.get(file);
    if (!existsSync(target)) return { file, target, state: 'new', want };
    const have = readFileSync(target);
    if (have.equals(want)) return { file, target, state: 'current', want };
    return { file, target, state: have.toString('utf8').startsWith(MARKER) ? 'update' : 'foreign', want };
  });
}

const nothing = (reason, detail) => `menu-icons: nothing written (${reason})${detail ? `: ${detail}` : ''}`;

/** Runs it with what readTemplateArg read: { text } (text null: none given) or { failed }. Returns the exit code,
 * the reason and the lines. */
export function apply(gameDir, template = { text: null }) {
  const dir = resolve(gameDir);
  if (!existsSync(dir) || !statSync(dir).isDirectory() || !existsSync(join(dir, 'src'))) {
    return { code: 2, reason: 'not-a-game', lines: [nothing('not-a-game', `${gameDir} is not a game folder (no src/)`)] };
  }
  const got = template.failed ?? blocksOf(template.text);
  if (!got.blocks) return { code: 2, reason: got.reason, lines: [nothing(got.reason, got.detail)] };
  const steps = plan(dir, got.blocks);
  const foreign = steps.filter((s) => s.state === 'foreign');
  if (foreign.length) {
    return { code: 2, reason: 'game-file', lines: [
      ...foreign.map((s) => `menu-icons: ${shown(dir, s.target)} is the game's own file; not overwritten`),
      nothing('game-file', 'rename the game\'s file, or keep it and use its own player (check.mjs accepts that).'),
    ] };
  }
  mkdirSync(join(dir, SHELL_DIR), { recursive: true });
  const lines = [];
  for (const s of steps) {
    if (s.state !== 'current') writeFileSync(s.target, s.want);
    const what = s.state === 'new' ? 'written' : s.state === 'update' ? 'updated' : 'already current';
    lines.push(`menu-icons: ${shown(dir, s.target)} ${what}`);
  }
  return { code: 0, reason: null, lines };
}

/** `<gameDir> [--template <file|->]`. Returns { dir, template } or { usage: true }. */
export function parseArgs(argv) {
  const out = { dir: null, template: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--template') {
      if (i + 1 >= argv.length) return { usage: true };
      out.template = argv[++i];
    } else if (a.startsWith('--template=')) out.template = a.slice('--template='.length);
    else if (a.startsWith('-')) return { usage: true };
    else if (out.dir === null) out.dir = a;
    else return { usage: true };
  }
  return out.dir === null ? { usage: true } : out;
}

function main(argv) {
  const args = parseArgs(argv);
  if (args.usage) {
    console.error('usage: node apply.mjs <gameDir> --template <file|->   (a template_get answer for template:shell-bottom-nav)');
    return 2;
  }
  const { code, lines } = apply(args.dir, readTemplateArg(args.template));
  for (const l of lines) (code ? console.error : console.log)(l);
  return code;
}

// This block runs only when the file is the command, not when it is imported. Node gives import.meta.url as the real
// path but keeps argv[1] as typed, so compare real paths: through a symlinked folder the two differed and it was skipped.
const realPath = (p) => { try { return realpathSync(p); } catch { return p; } };
if (process.argv[1] && realPath(process.argv[1]) === realPath(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
