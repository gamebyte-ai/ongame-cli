#!/usr/bin/env node
/** Install versioned source modules without changing a game's identity or dependencies. */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync, rmdirSync, realpathSync } from 'node:fs';
import { dirname, join, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run as checkAnalytics } from '../analytics/upgrade.mjs';
import { GENRE_RESEARCH, PUZZLE_GENRES, describeResearch } from './monetization/genre-research.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const VERSION = 1;
const MANIFEST = '.ongame/services.json';
const JOURNAL = '.ongame/services.pending.json';
const LOCK = '.ongame/services.lock';
const ENTRIES = { store: 'src/purchases.ts', ads: 'src/ads.ts', analytics: 'src/telemetry.ts', wallet: 'src/wallet.ts', 'remote-config': 'src/remote-config.ts', liveops: 'src/liveops.ts', 'player-profile': 'src/player-profile.ts',
  crashlytics: 'src/crashlytics.ts', attribution: 'src/attribution.ts' };
const SHARED = ['src/ongame-services/config.ts', 'src/ongame-services/confirm.ts', 'src/ongame-services/remote-defaults.ts', 'src/ongame-services/monetization-schema.ts'];
// The game owns the published config file after its first copy, so the manifest never hashes it.
const CONFIG_SEED = 'public/ongame-config.json';
const ALLOWED = new Set([...Object.values(ENTRIES), ...SHARED, MANIFEST, CONFIG_SEED]);
// The genres with a row in GENRE_NUMBERS (monetization/policy-schema.ts). A test keeps the two equal.
export const RESEARCHED_GENRES = [...PUZZLE_GENRES, ...Object.keys(GENRE_RESEARCH).filter(id => GENRE_RESEARCH[id].starts === 'own')];
// A copy of FORCED_AD_NUMBERS in the same file, kept equal by the same test.
export const FORCED_AD_NUMBERS = {
  starter: ['interstitialFreeLevels', 'interstitialFreeMinutes'],
  interstitial: ['sessionFreeWins', 'winsBetween', 'maxPerDay', 'gapMs'],
};
export const sha256 = value => createHash('sha256').update(value).digest('hex');
const read = file => existsSync(file) ? readFileSync(file) : null;
const hash = value => value === null ? null : sha256(value);
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const serialize = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');

function safePath(root, path) {
  if (!ALLOWED.has(path) && ![JOURNAL, LOCK, 'index.html', '.ongame/analytics.json'].includes(path)) throw Error(`unsupported managed path: ${path}`);
  const file = join(root, path);
  let current = root;
  if (lstatSync(current).isSymbolicLink()) throw Error('game directory must not be a symlink');
  for (const part of relative(root, file).split(sep)) {
    current = join(current, part);
    try { if (lstatSync(current).isSymbolicLink()) throw Error(`symlink refused: ${path}`); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return file;
}

const ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
function validateWallet(wallet) {
  if (!wallet || !Array.isArray(wallet.currencies) || !Array.isArray(wallet.items)) throw Error('wallet needs currencies and items arrays');
  const ids = new Set(['lives', 'unlimitedLivesMs']);
  const entry = e => {
    if (!e || !ID.test(e.id) || ids.has(e.id) || !Number.isSafeInteger(e.start) || e.start < 0) throw Error('invalid or duplicate wallet entry');
    ids.add(e.id);
    return { id: e.id, start: e.start };
  };
  const lives = wallet.lives;
  if (lives !== undefined && (!lives || !Number.isInteger(lives.max) || lives.max < 1 || !Number.isInteger(lives.refillMs) || lives.refillMs < 1000)) throw Error('wallet lives needs max >= 1 and refillMs >= 1000');
  return { currencies: wallet.currencies.map(entry), items: wallet.items.map(entry), ...(lives ? { lives: { max: lives.max, refillMs: lives.refillMs } } : {}) };
}

// One calendar shape for daily rewards, offers and events: a start time, a length, an optional repeat.
function validateSchedule(s, what) {
  if (!s || typeof s.start !== 'string' || Number.isNaN(Date.parse(s.start)) || !/(Z|[+-]\d\d:\d\d)$/.test(s.start)) throw Error(`${what} needs a start time with a time zone, such as 2026-12-10T00:00:00Z`);
  if (!(s.hours > 0) || (s.everyDays !== undefined && !(Number.isInteger(s.everyDays) && s.everyDays > 0 && s.hours <= s.everyDays * 24))) throw Error(`${what} needs hours > 0 that fit inside everyDays`);
  return { start: s.start, hours: s.hours, ...(s.everyDays ? { everyDays: s.everyDays } : {}) };
}
function validateLiveops(liveops) {
  const { daily, offers = [], events = [] } = liveops ?? {};
  const ids = new Set();
  const named = (entry, what) => {
    if (!ID.test(entry?.id) || ids.has(entry.id)) throw Error(`invalid or duplicate ${what} id`);
    ids.add(entry.id);
    return { id: entry.id, ...validateSchedule(entry, `${what} ${entry.id}`) };
  };
  if (!liveops || !Array.isArray(offers) || !Array.isArray(events)) throw Error('liveops offers and events must be arrays');
  if (daily !== undefined && (!Array.isArray(daily?.rewards) || !daily.rewards.length)) throw Error('liveops daily needs a rewards list, one bundle per streak day');
  return {
    ...(daily ? { daily: { ...validateSchedule({ start: daily.start, hours: 24, everyDays: 1 }, 'daily'), rewards: daily.rewards } } : {}),
    offers: offers.map(o => {
      if (!o?.reward || !o.cost === !o.sku) throw Error(`offer ${o?.id} needs a reward and either a cost or a sku`);
      return { ...named(o, 'offer'), reward: o.reward, ...(o.cost ? { cost: o.cost } : { sku: o.sku }) };
    }),
    events: events.map(e => {
      if (!Array.isArray(e?.tiers) || e.tiers.some(t => !(t?.points > 0) || !t.reward)) throw Error(`event ${e?.id} needs tiers with points > 0 and a reward`);
      return { ...named(e, 'event'), tiers: e.tiers.map(({ points, reward }) => ({ points, reward })) };
    }),
  };
}

const isPlainObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
// Read the way fetch reads it, so "//host", " http://host" and "/\host" count as the address they lead to.
const URL_BASE = 'https://game.invalid';
const isRelativeOrHttpsUrl = v => {
  if (typeof v !== 'string') return false;
  let url;
  try { url = new URL(v, URL_BASE); } catch { return false; }
  return url.protocol === 'https:' && (url.origin === URL_BASE || /^https:\/\//i.test(v));
};

function validatePlayerProfile(profile) {
  if (!isPlainObject(profile)) throw Error('playerProfile must be an object');
  const out = {};
  for (const [name, min, max] of [['windowSize', 5, 100], ['moveWindowSize', 10, 200], ['minSamples', 1, 20], ['tutorialLevels', 0, 20]]) {
    const value = profile[name];
    if (value !== undefined) {
      if (!Number.isInteger(value) || value < min || value > max) throw Error(`playerProfile.${name} must be an integer from ${min} to ${max}`);
      out[name] = value;
    }
  }
  if (profile.emitEvents !== undefined) {
    if (typeof profile.emitEvents !== 'boolean') throw Error('playerProfile.emitEvents must be a boolean');
    out.emitEvents = profile.emitEvents;
  }
  if (profile.maxDelta !== undefined) {
    if (!Number.isFinite(profile.maxDelta) || profile.maxDelta < 0.05 || profile.maxDelta > 0.5) {
      throw Error('playerProfile.maxDelta must be a number from 0.05 to 0.5');
    }
    out.maxDelta = profile.maxDelta;
  }
  return out;
}

const STARTER_RULES = ['adFreeLevels', 'noAdsOfferFreeLevels', 'interstitialFreeLevels', 'interstitialFreeMinutes'];

function validateStarter(rules, name) {
  if (!isPlainObject(rules) || Object.entries(rules).some(([rule, n]) => !STARTER_RULES.includes(rule)
    || typeof n !== 'number' || !(n >= 0 && n <= 100000) || (rule !== 'interstitialFreeMinutes' && !Number.isInteger(n)))) {
    throw Error(`${name} takes ${STARTER_RULES.join(', ')}: whole levels and minutes, each from 0 to 100000`);
  }
  return { ...rules };
}

const INTERSTITIAL_FLAGS = ['firstSessionFree', 'afterWinOnly', 'payersFree'];

const whole = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

/** The game's own interstitial rules. A key left out comes from the game's genre (monetization/policy-schema.ts). */
function validateInterstitial(rules) {
  const ok = {
    ...Object.fromEntries(INTERSTITIAL_FLAGS.map(flag => [flag, v => typeof v === 'boolean'])),
    sessionFreeWins: v => whole(v, 0, 1000),
    maxPerDay: v => v === null || whole(v, 1, 500),
    winsBetween: v => Array.isArray(v) && v.length <= 20 && v.every((step, i) => isPlainObject(step)
      && Object.keys(step).sort().join() === 'fromLevel,wins' && whole(step.fromLevel, 1, 100000) && whole(step.wins, 1, 1000)
      && (i === 0 || step.fromLevel > v[i - 1].fromLevel)),
    gapMs: v => isPlainObject(v) && Object.keys(v).sort().join() === 'base,max,min' && whole(v.min, 5000, 3600000)
      && whole(v.base, v.min, 3600000) && whole(v.max, v.base, 3600000),
  };
  if (!isPlainObject(rules)) throw Error('monetization.interstitial must be an object');
  for (const [key, value] of Object.entries(rules)) {
    if (!Object.hasOwn(ok, key)) throw Error(`unsupported monetization.interstitial field: ${key}`);
    if (!ok[key](value)) throw Error(`monetization.interstitial.${key} is not valid`);
  }
  return structuredClone(rules);
}

function validateMonetization(mon) {
  if (!isPlainObject(mon)) throw Error('monetization must be an object');
  const allowed = new Set(['mode', 'starter', 'starterLimits', 'interstitial', 'platform', 'policyEndpoint', 'appVersion', 'noAdsEntitlements', 'noAdsRewarded', 'noAdsFreeDailyLimit']);
  for (const key of Object.keys(mon)) {
    if (!allowed.has(key)) throw Error(`unsupported monetization field: ${key}`);
  }
  const out = {};
  if (mon.mode !== undefined) {
    if (!['standard', 'adaptive'].includes(mon.mode)) throw Error('monetization.mode must be standard or adaptive');
    out.mode = mon.mode;
  }
  if (mon.starter !== undefined) out.starter = validateStarter(mon.starter, 'monetization.starter');
  if (mon.starterLimits !== undefined) {
    const { min = {}, max = {}, ...rest } = isPlainObject(mon.starterLimits) ? mon.starterLimits : { invalid: true };
    if (Object.keys(rest).length) throw Error('monetization.starterLimits takes min and max');
    out.starterLimits = { min: validateStarter(min, 'monetization.starterLimits.min'), max: validateStarter(max, 'monetization.starterLimits.max') };
    if (STARTER_RULES.some(rule => out.starterLimits.min[rule] > out.starterLimits.max[rule])) throw Error('monetization.starterLimits: each min must not exceed its max');
  }
  if (mon.interstitial !== undefined) out.interstitial = validateInterstitial(mon.interstitial);
  if (mon.platform !== undefined) {
    if (!['web', 'ios', 'android', 'unity'].includes(mon.platform)) throw Error('monetization.platform must be web, ios, android or unity');
    out.platform = mon.platform;
  }
  if (mon.policyEndpoint !== undefined) {
    if (!isRelativeOrHttpsUrl(mon.policyEndpoint) || !mon.policyEndpoint || mon.policyEndpoint.length > 256) {
      throw Error('monetization.policyEndpoint must be a relative or https url');
    }
    out.policyEndpoint = mon.policyEndpoint;
  }
  if (mon.appVersion !== undefined) {
    if (typeof mon.appVersion !== 'string' || !ID.test(mon.appVersion) || mon.appVersion.length > 32) {
      throw Error('monetization.appVersion must be 1..32 safe characters');
    }
    out.appVersion = mon.appVersion;
  }
  if (mon.noAdsEntitlements !== undefined) {
    if (!Array.isArray(mon.noAdsEntitlements) || !mon.noAdsEntitlements.every((id) => typeof id === 'string' && ID.test(id))) {
      throw Error('monetization.noAdsEntitlements must be a list of entitlement ids');
    }
    out.noAdsEntitlements = mon.noAdsEntitlements;
  }
  if (mon.noAdsRewarded !== undefined) {
    if (!['none', 'free', 'watch'].includes(mon.noAdsRewarded)) {
      throw Error('monetization.noAdsRewarded must be none, free or watch');
    }
    out.noAdsRewarded = mon.noAdsRewarded;
  }
  if (mon.noAdsFreeDailyLimit !== undefined) {
    if (!whole(mon.noAdsFreeDailyLimit, 0, 100)) {
      throw Error('monetization.noAdsFreeDailyLimit must be a whole number from 0 to 100');
    }
    out.noAdsFreeDailyLimit = mon.noAdsFreeDailyLimit;
  }
  return out;
}

/** What a genre without researched numbers still needs from its owner before it shows forced ads. */
const missingForcedAdNumbers = (monetization = {}) => Object.entries(FORCED_AD_NUMBERS)
  .flatMap(([block, keys]) => keys.filter(key => monetization[block]?.[key] === undefined).map(key => `${block}.${key}`));

function validateConfig(config) {
  if (!config || config.mode !== 'fake') throw Error('mode must be fake; this installer cannot enable real ads or purchases');
  for (const key of ['gameId', 'storageNamespace']) {
    if (typeof config[key] !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(config[key])) throw Error(`${key} must be a non-empty game-specific identifier`);
  }
  if (!Array.isArray(config.products) || config.products.length > 100) throw Error('products must be an array of at most 100 catalog entries');
  const ids = new Set();
  for (const p of config.products) {
    if (!p || typeof p.id !== 'string' || !p.id || p.id.length > 128 || ids.has(p.id) ||
        typeof p.title !== 'string' || !p.title || p.title.length > 128 ||
        !['consumable', 'entitlement'].includes(p.kind) ||
        (p.entitlement !== undefined && (typeof p.entitlement !== 'string' || !p.entitlement))) throw Error('invalid or duplicate catalog entry');
    ids.add(p.id);
  }
  if (!config.ads || !Number.isInteger(config.ads.firstLevel) || config.ads.firstLevel < 1 ||
      !Number.isFinite(config.ads.cooldownMs) || config.ads.cooldownMs < 0) throw Error('ads needs firstLevel >= 1 and cooldownMs >= 0');
  const level = v => Number.isInteger(v) && v >= 1;
  const { placements, dailyCap } = config.ads;
  if (placements !== undefined && (!placements || typeof placements !== 'object' || Array.isArray(placements) ||
      !Object.entries(placements).every(([k, v]) => /^[a-zA-Z0-9_-]{1,64}$/.test(k) && level(v)))) throw Error('ads.placements must map placement names to first levels >= 1');
  if (dailyCap !== undefined && !(dailyCap && level(dailyCap.count) && level(dailyCap.fromLevel))) throw Error('ads.dailyCap needs count >= 1 and fromLevel >= 1');
  const replacements = config.replace ?? {};
  if (!replacements || typeof replacements !== 'object' || Array.isArray(replacements)) throw Error('replace must map existing module paths to their SHA-256');
  for (const [path, value] of Object.entries(replacements)) {
    if (!Object.values(ENTRIES).includes(path) || !/^[a-f0-9]{64}$/.test(value)) throw Error(`invalid replacement acknowledgement: ${path}`);
  }
  const remote = config.remoteConfig ?? {};
  const defaults = { ...remote.defaults, ads: remote.defaults?.ads ?? config.ads };
  const leaves = (v, depth = 0) => depth < 4 && v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0 &&
    Object.values(v).every(x => (typeof x === 'number' && Number.isFinite(x) && x >= 0) || ['string', 'boolean'].includes(typeof x) || leaves(x, depth + 1));
  if (!leaves(defaults) || !Number.isInteger(defaults.ads.firstLevel) || !Number.isFinite(defaults.ads.cooldownMs)) throw Error('remoteConfig.defaults must be nested objects of numbers >= 0, strings and booleans, with ads.firstLevel and ads.cooldownMs');
  const url = remote.url ?? 'ongame-config.json';
  const timeoutMs = remote.timeoutMs ?? 1500;
  if (!isRelativeOrHttpsUrl(url) || !Number.isInteger(timeoutMs) || timeoutMs < 0 || timeoutMs > 10000) throw Error('remoteConfig needs a relative or https url and timeoutMs from 0 to 10000');
  if (config.genre !== undefined && !(typeof config.genre === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(config.genre))) throw Error('genre must be a lowercase name, such as puzzle or shooter');
  // Keep the emitted configuration small and explicit; unknown fields never enter game code.
  const settings = {
    gameId: config.gameId, storageNamespace: config.storageNamespace, mode: 'fake', ...(config.genre ? { genre: config.genre } : {}),
    products: config.products.map(({ id, title, kind, entitlement }) => ({ id, title, kind, ...(entitlement ? { entitlement } : {}) })),
    ads: {
      firstLevel: config.ads.firstLevel, cooldownMs: config.ads.cooldownMs,
      ...(placements ? { placements: { ...placements } } : {}),
      ...(dailyCap ? { dailyCap: { count: dailyCap.count, fromLevel: dailyCap.fromLevel } } : {}),
    },
    ...(config.wallet !== undefined ? { wallet: validateWallet(config.wallet) } : {}),
    ...(config.playerProfile !== undefined ? { playerProfile: validatePlayerProfile(config.playerProfile) } : {}),
    ...(config.monetization !== undefined ? { monetization: validateMonetization(config.monetization) } : {}),
    remoteConfig: { url, timeoutMs }, defaults,
  };
  if (config.liveops === undefined) return settings;
  settings.liveops = validateLiveops(config.liveops);
  // Every reward and price must name a wallet entry, so a claim cannot fail in the player's hands.
  const known = new Set([...(settings.wallet?.currencies ?? []), ...(settings.wallet?.items ?? [])].map(e => e.id).concat(settings.wallet?.lives ? ['lives', 'unlimitedLivesMs'] : []));
  const { daily, offers, events } = settings.liveops;
  for (const bundle of [...(daily?.rewards ?? []), ...offers.flatMap(o => [o.reward, o.cost ?? {}]), ...events.flatMap(e => e.tiers.map(t => t.reward))]) {
    if (!bundle || typeof bundle !== 'object' || Object.entries(bundle).some(([id, n]) => !known.has(id) || !Number.isSafeInteger(n) || n < 0)) throw Error(`liveops bundle ${JSON.stringify(bundle)} must use wallet ids with whole amounts`);
  }
  return settings;
}

function checkIdentity(root, config, analytics) {
  const html = read(safePath(root, 'index.html'))?.toString() ?? '';
  if (!analytics) return;
  const settings = json(safePath(root, '.ongame/analytics.json'));
  if (!['general', 'children'].includes(settings.audience)) throw Error('record the analytics audience before installing');
  const match = html.match(/(?:window|globalThis)\.__ONGAME_TELEMETRY__\s*=\s*(\{[^;]*\})\s*;/);
  if (settings.audience === 'children') {
    if (match || html.includes('sdk.js')) throw Error('children audience must have no telemetry script; run the analytics upgrade');
  } else {
    if (!match) throw Error('general audience needs its existing telemetry configuration; provision it for this game first');
    let telemetry;
    try { telemetry = JSON.parse(match[1]); } catch { throw Error('telemetry configuration must be JSON; identity could not be verified'); }
    if (telemetry.gameId !== config.gameId) throw Error('telemetry gameId differs from service gameId; never borrow another game identity');
    if (telemetry.ads || telemetry.purchases) throw Error('telemetry script enables monetization; remove that provider wiring in the game before fake service installation');
  }
}

function writeAtomic(root, path, value) {
  const file = safePath(root, path);
  mkdirSync(dirname(file), { recursive: true });
  if (value === null) { if (existsSync(file)) unlinkSync(file); return; }
  const temp = file + `.services-${process.pid}.tmp`;
  try {
    writeFileSync(temp, value, { flag: 'wx' });
    renameSync(temp, file);
  } finally { if (existsSync(temp)) unlinkSync(temp); }
}

function validateJournal(root, journal) {
  if (journal.version !== VERSION || !Array.isArray(journal.changes) || journal.changes.length > ALLOWED.size) throw Error('invalid services recovery journal');
  const seen = new Set();
  for (const change of journal.changes) {
    if (!ALLOWED.has(change.path) || seen.has(change.path) || typeof change.after !== 'string' ||
        (change.before !== null && typeof change.before !== 'string')) throw Error('invalid services recovery entry');
    seen.add(change.path);
    const current = hash(read(safePath(root, change.path)));
    const before = change.before === null ? null : hash(Buffer.from(change.before, 'base64'));
    const after = hash(Buffer.from(change.after, 'base64'));
    if (current !== before && current !== after) throw Error(`recovery refuses a later edit: ${change.path}`);
  }
}

function rollback(root, journal) {
  validateJournal(root, journal);
  for (const change of [...journal.changes].reverse()) writeAtomic(root, change.path, change.before === null ? null : Buffer.from(change.before, 'base64'));
  unlinkSync(safePath(root, JOURNAL));
}

function verifyPrivacy(root) {
  const messages = [];
  if (checkAnalytics(['--check', root], message => messages.push(message)) !== 0) throw Error(`analytics privacy check failed:\n${messages.join('\n')}`);
}

/** failAfterWrite is an injected synchronous I/O failure for the transaction test, never a CLI option. */
export function install(gameDir, config, packages = ['store', 'ads', 'analytics'], { failAfterWrite, recover = false } = {}) {
  const root = resolve(gameDir);
  if (!existsSync(join(root, 'src')) || existsSync(join(root, 'ProjectSettings'))) throw Error('expected a web TypeScript game root with src/; native-only projects need their engine adapter');
  const lock = safePath(root, LOCK);
  mkdirSync(dirname(lock), { recursive: true });
  try { mkdirSync(lock); } catch { throw Error('services installer is locked; check the other installer before removing .ongame/services.lock'); }
  try {
    if (recover) {
      if (!existsSync(safePath(root, JOURNAL))) throw Error('no interrupted installation to roll back');
      rollback(root, json(safePath(root, JOURNAL)));
      return { changed: true, recovered: true };
    }
    if (existsSync(safePath(root, JOURNAL))) throw Error('interrupted installation: inspect it and run install.mjs --rollback <gameDir>');
    const settings = validateConfig(config);
    if (!packages.length || new Set(packages).size !== packages.length || packages.some(p => !Object.hasOwn(ENTRIES, p))) throw Error(`select ${Object.keys(ENTRIES).join(', ')}, or all`);
    const previous = read(safePath(root, MANIFEST));
    const manifest = previous ? JSON.parse(previous) : null;
    if (manifest && (manifest.version !== VERSION || manifest.gameId !== settings.gameId || manifest.storageNamespace !== settings.storageNamespace)) throw Error('existing service identity or version differs; explicit migration required');
    if (manifest && (!Array.isArray(manifest.packages) || manifest.packages.some(p => !Object.hasOwn(ENTRIES, p)) || !manifest.files)) throw Error('invalid services manifest');
    for (const [path, expected] of Object.entries(manifest?.files ?? {})) {
      if (!ALLOWED.has(path) || path === MANIFEST || hash(read(safePath(root, path))) !== expected) throw Error(`managed file was edited: ${path}; keep the edit and reconcile it before upgrading`);
    }
    const selected = [...new Set([...(manifest?.packages ?? []), ...packages])].sort();
    if (selected.includes('wallet') && !settings.wallet) throw Error('the wallet package needs a wallet section in the config');
    if (selected.includes('liveops') && (!settings.liveops || !selected.includes('wallet'))) throw Error('the liveops package needs a liveops section and the wallet package');
    const usesConfig = selected.some(p => p !== 'analytics' && p !== 'crashlytics' && p !== 'attribution');
    if (usesConfig && !settings.genre) throw Error("set genre in the config from the game's design, such as puzzle or shooter: ad, pack and coin numbers belong to a genre");
    const hasRow = RESEARCHED_GENRES.includes(settings.genre);
    const isPuzzle = PUZZLE_GENRES.includes(settings.genre);
    const missing = selected.includes('ads') ? missingForcedAdNumbers(settings.monetization) : [];
    // An upgrade never changes the ads or the No Ads offer of an installed game without the owner's word.
    if (selected.includes('ads') && manifest?.packages.includes('ads')) {
      const before = /^  "genre": "([^"]+)"/m.exec(read(safePath(root, SHARED[0]))?.toString() ?? '')?.[1];
      const { mode, starter = {}, starterLimits } = settings.monetization ?? {};
      // Outside standard mode a player's factor moves a start number inside the game's limits (scaleStarter), so an upper limit of its own below 100000 brings forced ads back.
      const lowerMax = mode !== 'standard' && starterLimits?.max?.interstitialFreeLevels < 100000;
      const adsOff = starter.interstitialFreeLevels === 100000 && !lowerMax;
      const off = `set starter.interstitialFreeLevels${lowerMax ? ' and starterLimits.max.interstitialFreeLevels' : ''} to 100000`;
      const how = `(${missing.join(', ')}; references/ad-rules.md section 1)`;
      const oldRows = read(safePath(root, SHARED[3]))?.toString().split('export const GENRE_NUMBERS:')[1]?.split('\n};')[0] ?? '';
      const hadRow = before && new RegExp(`^  '?${before}'?: `, 'm').test(oldRows);
      // A game from before genres runs on the puzzle numbers, like a puzzle kind that had its row.
      const ranOnPuzzle = !before || (hadRow && PUZZLE_GENRES.includes(before));
      if (ranOnPuzzle && !isPuzzle && missing.length && !adsOff) throw Error(`this game already shows ads: to keep them, write its current numbers in monetization ${how}, or ${off} for no forced ads`);
      // Only a puzzle row has a level for the No Ads offer.
      if (ranOnPuzzle && !isPuzzle && starter.noAdsOfferFreeLevels === undefined) {
        throw Error('this game already shows a No Ads offer and its genre has no level for it: to keep it, set starter.noAdsOfferFreeLevels to its current level in monetization (10 if the config never set one), or to hide it, set starter.noAdsOfferFreeLevels and starterLimits.min.noAdsOfferFreeLevels to 100000');
      }
      // Its genre had no row when it was installed: what its config left out was off. Its genre may have changed since.
      if (before && hasRow && !hadRow && missing.length && !adsOff) throw Error(`this game shows no forced ads and its genre has numbers now: to keep it so, ${off}, or write the numbers you want in monetization ${how}`);
      // Only a puzzle row has a level for the No Ads offer and limits per player: under any other genre both were off.
      if (!ranOnPuzzle && isPuzzle) {
        // A policy brings the offer forward as far as the lower limit (withEarlierNoAdsOffer), so an offer kept hidden needs both numbers.
        const policyOpensIt = starter.noAdsOfferFreeLevels === 100000 && mode !== 'standard' && starterLimits?.min?.noAdsOfferFreeLevels !== 100000;
        if (starter.noAdsOfferFreeLevels === undefined || policyOpensIt) {
          throw Error('this game shows no No Ads offer and its genre has a level for it now: to keep it hidden, set starter.noAdsOfferFreeLevels and starterLimits.min.noAdsOfferFreeLevels to 100000 in monetization, or set starter.noAdsOfferFreeLevels to the level you want');
        }
        if (!adsOff && mode !== 'standard' && ['min', 'max'].some(side => FORCED_AD_NUMBERS.starter.some(key => starterLimits?.[side]?.[key] === undefined))) {
          throw Error(`this game has the same forced-ad start for every player and its genre has limits per player now: to keep it so, copy ${FORCED_AD_NUMBERS.starter.join(' and ')} from starter to starterLimits.min and starterLimits.max in monetization, or write the limits you want there`);
        }
      }
    }
    const notes = [];
    if (usesConfig && isPuzzle && selected.includes('ads') && !(settings.ads.placements && settings.ads.dailyCap)) {
      notes.push('ads.placements or ads.dailyCap is not set, so the puzzle limits on rewarded ads are off. Copy them from references/ad-rules.md section 1.');
    }
    if (usesConfig && !hasRow) {
      notes.push(`${settings.genre} has no researched numbers to start with${missing.length ? ', so this game shows no forced ads' : ''}. Research the genre and propose numbers to the owner (references/ad-rules.md section 1).`);
    }
    if (usesConfig && Object.hasOwn(GENRE_RESEARCH, settings.genre)) {
      notes.push(describeResearch(settings.genre), isPuzzle
        ? 'This game starts with the puzzle numbers. The measured ones are a suggestion for a new game: propose them to the owner.'
        : 'Propose a number to the owner for each unknown field. Never take it from another genre.');
    }
    const text = notes.join(' ');
    const note = text ? { note: text } : {};
    checkIdentity(root, settings, selected.includes('analytics'));
    const files = new Map();
    for (const p of selected) files.set(ENTRIES[p], readFileSync(join(ROOT, 'packages', p, 'index.ts')));
    const generated = '// Generated by game-services. Edit the installer config, then run it again.\n';
    const { defaults, ...shared } = settings;
    if (usesConfig) {
      files.set(SHARED[0], Buffer.from(generated + 'const config: { gameId: string; storageNamespace: string; mode: string; genre?: string; products: { id: string; title: string; kind: \'consumable\' | \'entitlement\'; entitlement?: string }[]; ads: { firstLevel: number; cooldownMs: number; placements?: Record<string, number>; dailyCap?: { count: number; fromLevel: number } }; wallet?: { currencies: { id: string; start: number }[]; items: { id: string; start: number }[]; lives?: { max: number; refillMs: number } }; playerProfile?: unknown; monetization?: { mode?: \'standard\' | \'adaptive\'; starter?: { adFreeLevels?: number; noAdsOfferFreeLevels?: number; interstitialFreeLevels?: number; interstitialFreeMinutes?: number }; starterLimits?: { min?: { adFreeLevels?: number; noAdsOfferFreeLevels?: number; interstitialFreeLevels?: number; interstitialFreeMinutes?: number }; max?: { adFreeLevels?: number; noAdsOfferFreeLevels?: number; interstitialFreeLevels?: number; interstitialFreeMinutes?: number } }; interstitial?: { firstSessionFree?: boolean; sessionFreeWins?: number; winsBetween?: { fromLevel: number; wins: number }[]; maxPerDay?: number | null; afterWinOnly?: boolean; payersFree?: boolean; gapMs?: { min: number; base: number; max: number } }; platform?: \'web\' | \'ios\' | \'android\' | \'unity\'; policyEndpoint?: string; appVersion?: string; noAdsEntitlements?: string[]; noAdsRewarded?: \'none\' | \'free\' | \'watch\'; noAdsFreeDailyLimit?: number }; remoteConfig: { url: string; timeoutMs: number }; liveops?: unknown } = ' + JSON.stringify(shared, null, 2) + ';\nexport default config;\n'));
    }
    if (selected.some(p => p === 'store' || p === 'ads')) files.set(SHARED[1], readFileSync(join(ROOT, 'confirm.ts')));
    if (selected.includes('remote-config')) files.set(SHARED[2], Buffer.from(generated + 'const defaults = ' + JSON.stringify(defaults, null, 2) + ';\nexport default defaults;\n'));
    if (selected.includes('ads')) files.set(SHARED[3], readFileSync(join(ROOT, 'monetization', 'policy-schema.ts')));
    const hashes = {};
    const originals = { ...manifest?.originals };
    for (const [path, content] of files) {
      const current = read(safePath(root, path));
      if (current && !manifest?.files?.[path] && hash(current) !== config.replace?.[path]) throw Error(`existing file needs explicit replace hash: ${path} ${hash(current)}`);
      if (!Object.hasOwn(originals, path)) originals[path] = current?.toString('base64') ?? null;
      hashes[path] = hash(content);
    }
    // Without a published file the browser logs a 404 error at every boot.
    if (selected.includes('remote-config') && settings.remoteConfig.url === 'ongame-config.json' && !existsSync(safePath(root, CONFIG_SEED))) {
      files.set(CONFIG_SEED, serialize({ revision: 'initial' }));
    }
    files.set(MANIFEST, serialize({ version: VERSION, gameId: settings.gameId, storageNamespace: settings.storageNamespace,
      packages: selected, modes: { ...(selected.includes('crashlytics') ? { crashlytics: 'existing-sdk' } : {}), ...(selected.includes('attribution') ? { attribution: 'existing-sdk' } : {}), store: 'test', ads: 'test', analytics: 'existing-sdk', wallet: 'local-save', 'remote-config': 'game-folder', liveops: 'local-save', 'player-profile': 'local-save' }, files: hashes, originals }));
    const changes = [...files].flatMap(([path, content]) => {
      const before = read(safePath(root, path));
      return hash(before) === hash(content) ? [] : [{ path, before: before?.toString('base64') ?? null, after: content.toString('base64') }];
    });
    if (!changes.length) {
      if (selected.includes('analytics')) verifyPrivacy(root);
      return { changed: false, packages: selected, ...note };
    }
    writeFileSync(safePath(root, JOURNAL), serialize({ version: VERSION, changes }), { flag: 'wx' });
    try {
      for (const [i, change] of changes.entries()) {
        writeAtomic(root, change.path, Buffer.from(change.after, 'base64'));
        failAfterWrite?.(i + 1);
      }
      if (selected.includes('analytics')) verifyPrivacy(root);
      unlinkSync(safePath(root, JOURNAL));
    } catch (error) {
      try { rollback(root, { version: VERSION, changes }); }
      catch (recovery) { throw Error(`${error.message}; rollback incomplete: ${recovery.message}; journal retained for --rollback`); }
      throw error;
    }
    return { changed: true, packages: selected, files: changes.map(c => c.path), ...note };
  } finally { rmdirSync(lock); }
}

export function run(argv, log = console.log) {
  try {
    if (argv[0] === '--rollback' && argv.length === 2) { log(JSON.stringify(install(argv[1], null, [], { recover: true }))); return 0; }
    if (argv.length < 2 || argv.length > 3) throw Error(`usage: install.mjs <gameDir> <config.json> [all|${Object.keys(ENTRIES).join(',')}] | --rollback <gameDir>`);
    const config = json(argv[1]);
    // 'all' adds wallet, liveops and player-profile only when the config has their section, so older configs keep working.
    const configKey = { wallet: 'wallet', liveops: 'liveops', 'player-profile': 'playerProfile' };
    const packages = !argv[2] || argv[2] === 'all' ? Object.keys(ENTRIES).filter(p => p !== 'crashlytics' && p !== 'attribution' && (!(p in configKey) || config[configKey[p]] !== undefined)) : argv[2].split(',');
    log(JSON.stringify(install(argv[0], config, packages)));
    return 0;
  } catch (error) { log(`refused: ${error.message}`); return 1; }
}
// This block runs only when the file is the command, not when it is imported. Node gives import.meta.url as the real
// path but keeps argv[1] as typed, so compare real paths: through a symlinked folder the two differed and it was skipped.
const realPath = (p) => { try { return realpathSync(p); } catch { return p; } };
if (process.argv[1] && realPath(process.argv[1]) === realPath(fileURLToPath(import.meta.url))) process.exitCode = run(process.argv.slice(2));
