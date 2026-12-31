import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, symlinkSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { install, sha256 } from '../skills/game-services/install.mjs';
import { renderPrivacy, run as privacyCheck } from '../skills/analytics/upgrade.mjs';

const config = () => ({ gameId: 'fixture', storageNamespace: 'fixture-save', mode: 'fake', genre: 'puzzle',
  products: [{ id: 'coins', title: 'Coins', kind: 'consumable' }], ads: { firstLevel: 1, cooldownMs: 0 } });
function fixture(run, audience = 'general') {
  const root = mkdtempSync(join(tmpdir(), 'game-services-install-'));
  const put = (path, text) => { mkdirSync(join(root, path, '..'), { recursive: true }); writeFileSync(join(root, path), text); };
  try {
    put('src/main.ts', "import { trackLevelStart } from './telemetry';\ntrackLevelStart(1);\n");
    put('src/telemetry.ts', 'export function trackLevelStart(n: number) {}\n');
    put('.ongame/analytics.json', JSON.stringify({ audience, title: 'Fixture', optOut: false }));
    put('public/privacy.html', renderPrivacy('Fixture', audience, false));
    put('capacitor.config.ts', "export default { appId: 'example.fixture' };\n");
    put('index.html', '<title>Fixture</title>\n<script type="module" src="/src/main.ts"></script>\n' + (audience === 'general'
      ? '<script>window.__ONGAME_TELEMETRY__={"gameId":"fixture","endpoint":"https://example.invalid/ingest","ingestKey":"fixture-only"};</script>\n<script type="module" src="https://example.invalid/sdk.js"></script>' : ''));
    const settings = { ...config(), replace: { 'src/telemetry.ts': sha256(readFileSync(join(root, 'src/telemetry.ts'))) } };
    return run({ root, put, settings });
  } finally { rmSync(root, { recursive: true, force: true }); }
}
const read = (root, path) => readFileSync(join(root, path), 'utf8');

test('one CLI command installs all three, preserves identity, passes privacy and is repeatable', () => fixture(({ root, put, settings }) => {
  const before = ['index.html', 'capacitor.config.ts', '.ongame/analytics.json'].map(p => read(root, p));
  put('config.json', JSON.stringify(settings));
  const call = () => spawnSync(process.execPath, ['skills/game-services/install.mjs', root, join(root, 'config.json'), 'all'], { encoding: 'utf8' });
  const first = call(); assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.deepEqual(JSON.parse(first.stdout).packages, ['ads', 'analytics', 'remote-config', 'store']);
  assert.match(read(root, 'src/ongame-services/remote-defaults.ts'), /"firstLevel": 1/);
  assert.deepEqual(JSON.parse(read(root, 'public/ongame-config.json')), { revision: 'initial' });
  assert.deepEqual(['index.html', 'capacitor.config.ts', '.ongame/analytics.json'].map(p => read(root, p)), before);
  assert.equal(privacyCheck(['--check', root], () => {}), 0);
  const record = JSON.parse(read(root, '.ongame/services.json'));
  assert.match(Buffer.from(record.originals['src/telemetry.ts'], 'base64').toString(), /trackLevelStart/);
  const second = call(); assert.equal(second.status, 0, second.stdout); assert.equal(JSON.parse(second.stdout).changed, false);
  assert.equal(existsSync(join(root, '.ongame/services.pending.json')), false);
  put('public/privacy.html', read(root, 'public/privacy.html').replace('Fixture', 'Changed title'));
  assert.throws(() => install(root, settings), /privacy check failed/);
}));

/** Rewrites one installed file to what an older installer left, and records it as unedited. */
function leaveOld(root, path, pattern) {
  const now = read(root, path);
  const old = now.replace(pattern, '');
  assert.notEqual(old, now);
  writeFileSync(join(root, path), old);
  writeFileSync(join(root, '.ongame/services.json'), read(root, '.ongame/services.json').replace(sha256(now), sha256(old)));
  return old;
}

/** One upgrade of a game an older installer left, from one config to the next. A refused upgrade leaves the old file as it was. */
function upgradeOld([path, pattern], before, after) {
  return fixture(({ root, settings }) => {
    install(root, { ...settings, ...before }, ['ads']);
    const old = leaveOld(root, path, pattern);
    try { return install(root, { ...settings, ...after }, ['ads']); }
    catch (error) { assert.equal(read(root, path), old); throw error; }
  });
}

/** The start number that keeps forced ads off. */
const off = { interstitialFreeLevels: 100000 };
/** Forced-ad numbers an owner writes. */
const numbers = { interstitialFreeLevels: 30, interstitialFreeMinutes: 30 };
const interstitial = { sessionFreeWins: 1, winsBetween: [], maxPerDay: 4, gapMs: { min: 60000, base: 90000, max: 120000 } };
/** The number that keeps the No Ads offer hidden. */
const hidden = { noAdsOfferFreeLevels: 100000 };

test('an install names its genre, and a missing number comes with a note', () => fixture(({ root, settings }) => {
  const { genre, ...noGenre } = settings;
  for (const pkg of ['ads', 'store']) assert.throws(() => install(root, noGenre, [pkg]), /set genre in the config/);
  assert.throws(() => install(root, { ...settings, genre: 'My Shooter' }, ['ads']), /genre must be a lowercase name/);
  assert.equal(existsSync(join(root, 'src/ads.ts')), false);
  assert.match(fixture(game => install(game.root, game.settings, ['ads'])).note, /puzzle limits on rewarded ads are off/);
  assert.match(install(root, { ...settings, genre: 'racing' }, ['ads']).note, /racing has no researched .* no forced ads/);
  assert.match(read(root, 'src/ongame-services/config.ts'), /"genre": "racing"/);
}));

test('an upgrade never takes the ads of a game from before genres away unseen', () => fixture(({ root, settings }) => {
  install(root, settings, ['ads']);
  // What an older installer left: a config without a genre.
  const path = 'src/ongame-services/config.ts';
  const old = leaveOld(root, path, '  "genre": "puzzle",\n');
  const shooter = { ...settings, genre: 'shooter' };
  assert.throws(() => install(root, shooter, ['ads']), /already shows ads: to keep them, write its current numbers/);
  assert.equal(read(root, path), old);
  assert.equal(install(root, { ...shooter, monetization: { starter: { ...off, ...hidden } } }, ['ads']).changed, true);
}));

test('an upgrade never hides the No Ads offer of a game from before genres unseen', () => {
  const upgrade = (genre, own) => upgradeOld(['src/ongame-services/config.ts', '  "genre": "puzzle",\n'], {},
    { genre, monetization: { starter: { ...numbers, ...own }, interstitial } });
  // A genre with a row and one without: neither has a level for the offer.
  for (const genre of ['shooter', 'racing']) assert.throws(() => upgrade(genre), /already shows a No Ads offer.*starterLimits\.min\.noAdsOfferFreeLevels to 100000/, genre);
  for (const own of [{ noAdsOfferFreeLevels: 10 }, hidden]) assert.equal(upgrade('shooter', own).changed, true);
});

test('a game that leaves a puzzle kind never changes its ads or its No Ads offer unseen', () => {
  const path = 'src/ongame-services/config.ts';
  for (const before of ['puzzle', 'sort-puzzle']) for (const genre of ['shooter', 'racing']) fixture(({ root, settings }) => {
    const as = (genre, monetization) => install(root, { ...settings, genre, monetization }, ['ads']);
    as(before);
    const old = read(root, path);
    assert.throws(() => as(genre), /already shows ads: to keep them, write its current numbers/);
    assert.throws(() => as(genre, { starter: { ...numbers, ...hidden } }), /already shows ads.*interstitial\.gapMs/);
    assert.throws(() => as(genre, { starter: numbers, interstitial }), /already shows a No Ads offer/);
    assert.equal(read(root, path), old);
    assert.equal(as(genre, { starter: { ...numbers, noAdsOfferFreeLevels: 10 }, interstitial }).changed, true, `${before} to ${genre}`);
  });
});

test('the note gives the measured ranges of the genre and names what is not known', () => {
  const note = (genre) => fixture(({ root, settings }) => install(root, { ...settings, genre }, ['ads']).note);
  assert.match(note('sort-puzzle'), /puzzle limits on rewarded ads are off.*usual 6\.5, 20 games.*starts with the puzzle numbers.*suggestion/);
  assert.match(note('tower'), /first forced ad after 12 to 2880 min \(4 games\).* Not known: first forced ad at level,.*ad after a loss/);
  assert.match(note('merge'), /no forced ads.*gap 60 to 120 s/);
});

test('an upgrade never starts forced ads in a game whose genre had no row before', () => fixture(({ root, settings }) => {
  const shooter = { ...settings, genre: 'shooter' };
  install(root, shooter, ['ads']);
  assert.equal(install(root, shooter, ['ads']).changed, false);
  // What an older installer left: a schema without the shooter row.
  const path = 'src/ongame-services/monetization-schema.ts';
  const old = leaveOld(root, path, /^  shooter: .*\n/m);
  // The same genre, and a genre the game changed to.
  for (const genre of ['shooter', 'destruction', 'puzzle']) {
    assert.throws(() => install(root, { ...settings, genre }, ['ads']), /shows no forced ads and its genre has numbers now/, genre);
  }
  assert.equal(read(root, path), old);
  assert.equal(install(root, { ...shooter, monetization: { starter: off } }, ['ads']).changed, true);
  // `platform` is also a field of a type in the schema. Only the genre table counts.
  install(root, { ...settings, genre: 'platform' }, ['ads']);
  assert.throws(() => install(root, shooter, ['ads']), /shows no forced ads and its genre has numbers now/);
}));

test('an upgrade counts forced ads as off only where no upper limit of the game brings them back', () => {
  const below = { starter: { ...off, ...hidden }, starterLimits: { max: { interstitialFreeLevels: 40 } } };
  // What an older installer left: a config without a genre, and a schema without the shooter row.
  for (const [genre, stop, ...old] of [
    ['puzzle', 'already shows ads', 'src/ongame-services/config.ts', '  "genre": "puzzle",\n'],
    ['shooter', 'shows no forced ads', 'src/ongame-services/monetization-schema.ts', /^  shooter: .*\n/m],
  ]) {
    const upgrade = (monetization) => upgradeOld(old, { genre }, { genre: 'shooter', monetization });
    // Outside standard mode a player's factor moves the start inside the game's limits: a limit of 40 starts forced ads at level 41.
    assert.throws(() => upgrade(below), new RegExp(`${stop}.* set starter\\.interstitialFreeLevels and starterLimits\\.max\\.interstitialFreeLevels to 100000`));
    assert.equal(upgrade({ ...below, starterLimits: { max: off } }).changed, true, genre);
    assert.equal(upgrade({ ...below, mode: 'standard' }).changed, true, genre);
  }
});

test('an upgrade never opens the No Ads offer or moves the limits of a game whose puzzle kind had no row before', () => {
  const sort = (monetization) => ({ genre: 'sort-puzzle', monetization });
  const upgrade = (before, after = before) => upgradeOld(['src/ongame-services/monetization-schema.ts', /^  'sort-puzzle': .*\n/m], sort(before), sort(after));
  // Forced ads off: only the offer would change. A policy opens an offer that only the starter number hides.
  assert.throws(() => upgrade({ starter: off }), /shows no No Ads offer.*starter\.noAdsOfferFreeLevels/);
  assert.throws(() => upgrade({ starter: off }, { starter: { ...off, ...hidden } }), /shows no No Ads offer/);
  assert.equal(upgrade({ starter: off }, { starter: { ...off, ...hidden }, starterLimits: { min: hidden } }).changed, true);
  // The owner's own numbers: in adaptive mode the limits would change too.
  assert.throws(() => upgrade({ starter: numbers, interstitial }), /shows no No Ads offer/);
  assert.throws(() => upgrade({ starter: { ...numbers, ...hidden }, interstitial, starterLimits: { min: hidden } }), /same forced-ad start for every player.*starterLimits/);
  assert.equal(upgrade({ starter: { ...numbers, ...hidden }, interstitial, starterLimits: { min: { ...numbers, ...hidden }, max: numbers } }).changed, true);
  assert.equal(upgrade({ mode: 'standard', starter: { ...numbers, ...hidden }, interstitial }).changed, true);
});

test('a game that moves from a measured genre to a puzzle kind keeps its No Ads offer hidden and its limits', () => fixture(({ root, settings }) => {
  const as = (genre, monetization) => install(root, { ...settings, genre, monetization }, ['ads']);
  as('shooter');
  // The shooter row has no level for the offer and no limits per player. The puzzle row has both.
  const offer = { noAdsOfferFreeLevels: 10 };
  const limits = { interstitialFreeLevels: 25, interstitialFreeMinutes: 25 };
  assert.throws(() => as('sort-puzzle'), /shows no No Ads offer/);
  assert.throws(() => as('sort-puzzle', { starter: offer }), /same forced-ad start for every player/);
  assert.equal(as('sort-puzzle', { starter: offer, starterLimits: { min: limits, max: limits } }).changed, true);
  // One puzzle kind to another: both rows have the offer and the limits.
  assert.equal(as('match-puzzle').changed, true);
}));

test('the puzzle rewarded rules reach the game config, and the example config carries no genre numbers', () => fixture(({ root, settings }) => {
  const example = JSON.parse(readFileSync(new URL('../skills/game-services/config.example.json', import.meta.url), 'utf8'));
  assert.deepEqual(example.ads, { firstLevel: 1, cooldownMs: 0 });
  assert.equal(example.monetization.starter, undefined);
  const ads = { ...example.ads, placements: { double: 11 }, dailyCap: { count: 5, fromLevel: 54 } };
  assert.equal(install(root, { ...settings, ads }, ['ads']).note, undefined);
  const emitted = read(root, 'src/ongame-services/config.ts');
  assert.match(emitted, /"double": 11/);
  assert.match(emitted, /"fromLevel": 54/);
}));

test('installing one package and later another preserves the first package', () => fixture(({ root, settings }) => {
  install(root, settings, ['store']);
  assert.equal(existsSync(join(root, 'src/ads.ts')), false);
  const store = read(root, 'src/purchases.ts');
  install(root, settings, ['ads']);
  assert.equal(read(root, 'src/purchases.ts'), store);
  assert.deepEqual(JSON.parse(read(root, '.ongame/services.json')).packages, ['ads', 'store']);
}));

test('the wallet package installs with its config section and is refused without it', () => fixture(({ root, settings }) => {
  assert.throws(() => install(root, settings, ['wallet']), /needs a wallet section/);
  const wallet = { currencies: [{ id: 'coins', start: 5 }], items: [], lives: { max: 5, refillMs: 60000 } };
  install(root, { ...settings, wallet }, ['wallet']);
  assert.match(read(root, 'src/wallet.ts'), /export const \{ grant, spend/);
  assert.match(read(root, 'src/ongame-services/config.ts'), /"refillMs": 60000/);
  assert.throws(() => install(root, { ...settings, wallet: { ...wallet, items: [{ id: 'coins', start: 1 }] } }, ['wallet']), /duplicate wallet entry/);
}));

test('liveops installs with the wallet; a reward naming an unknown wallet id is refused', () => fixture(({ root, settings }) => {
  const wallet = { currencies: [{ id: 'coins', start: 5 }], items: [] };
  const liveops = { daily: { start: '2026-12-10T00:00:00Z', rewards: [{ coins: 10 }] }, offers: [],
    events: [{ id: 'race', start: '2026-12-11T00:00:00Z', hours: 72, everyDays: 7, tiers: [{ points: 5, reward: { coins: 30 } }] }] };
  assert.throws(() => install(root, { ...settings, wallet, liveops }, ['liveops']), /needs a liveops section and the wallet package/);
  assert.throws(() => install(root, { ...settings, wallet, liveops: { ...liveops, daily: { ...liveops.daily, rewards: [{ gems: 1 }] } } }, ['wallet', 'liveops']), /must use wallet ids/);
  install(root, { ...settings, wallet, liveops }, ['wallet', 'liveops']);
  assert.match(read(root, 'src/liveops.ts'), /export const \{ daily, claimDaily/);
  assert.match(read(root, 'src/ongame-services/config.ts'), /"everyDays": 7/);
}));

test('player-profile installs standalone with defaults, via all with config, and refuses invalid settings', () => fixture(({ root, put, settings }) => {
  install(root, settings, ['player-profile']);
  assert.match(read(root, 'src/player-profile.ts'), /getPlayerProfile/);
  assert.match(read(root, 'src/player-profile.ts'), /getDifficultyAdjustment/);
  assert.throws(() => install(root, { ...settings, playerProfile: { maxDelta: 2 } }, ['player-profile']), /maxDelta/);
  assert.throws(() => install(root, { ...settings, playerProfile: { windowSize: 1 } }, ['player-profile']), /windowSize/);
  put('config-with-profile.json', JSON.stringify({ ...settings, playerProfile: { tutorialLevels: 4, maxDelta: 0.25 } }));
  const res = spawnSync(process.execPath, ['skills/game-services/install.mjs', root, join(root, 'config-with-profile.json'), 'all'], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.ok(JSON.parse(res.stdout).packages.includes('player-profile'));
  assert.match(read(root, 'src/ongame-services/config.ts'), /"tutorialLevels": 4/);
}));

test('unknown modes, changed identity, bad catalog and stale replacement hashes write no modules', () => fixture(({ root, settings }) => {
  for (const bad of [{ ...settings, mode: 'live' }, { ...settings, gameId: 'other' },
    { ...settings, products: [...settings.products, ...settings.products] }, { ...settings, replace: {} },
    { ...settings, replace: { 'src/telemetry.ts': '0'.repeat(64) } },
    { ...settings, ads: { ...settings.ads, placements: { double: 0 } } },
    { ...settings, ads: { ...settings.ads, dailyCap: { count: 5 } } }]) {
    assert.throws(() => install(root, bad));
    assert.equal(existsSync(join(root, 'src/purchases.ts')), false);
    assert.equal(existsSync(join(root, '.ongame/services.json')), false);
  }
  assert.throws(() => install(root, settings, ['__proto__']), /select store/);
}));

test('managed edits and identity changes are refused without overwriting the game', () => fixture(({ root, put, settings }) => {
  install(root, settings);
  assert.throws(() => install(root, { ...settings, storageNamespace: 'other' }), /identity/);
  const custom = read(root, 'src/ads.ts') + '\n// game customization\n';
  put('src/ads.ts', custom);
  assert.throws(() => install(root, settings), /managed file was edited/);
  assert.equal(read(root, 'src/ads.ts'), custom);
}));

test('symlinked destinations are refused before any module is written', { skip: process.platform === 'win32' }, () => fixture(({ root, settings }) => {
  symlinkSync(join(root, 'capacitor.config.ts'), join(root, 'src/purchases.ts'));
  assert.throws(() => install(root, settings), /symlink refused/);
  assert.equal(existsSync(join(root, 'src/ads.ts')), false);
  assert.match(read(root, 'capacitor.config.ts'), /example.fixture/);
}));

test('a mid-write failure restores old source and removes new files; retry succeeds', () => fixture(({ root, settings }) => {
  const before = read(root, 'src/telemetry.ts');
  assert.throws(() => install(root, settings, ['store', 'ads', 'analytics', 'remote-config'], { failAfterWrite(n) { if (n === 3) throw Error('injected disk failure'); } }), /injected disk failure/);
  assert.equal(read(root, 'src/telemetry.ts'), before);
  assert.equal(existsSync(join(root, 'src/ads.ts')), false);
  assert.equal(existsSync(join(root, 'public/ongame-config.json')), false);
  assert.equal(existsSync(join(root, '.ongame/services.pending.json')), false);
  assert.equal(existsSync(join(root, '.ongame/services.lock')), false);
  assert.equal(install(root, settings).changed, true);
}));

test('privacy failure restores files, including missing saved-consent boot hook', () => fixture(({ root, put, settings }) => {
  put('.ongame/analytics.json', JSON.stringify({ audience: 'general', title: 'Fixture', optOut: true }));
  put('public/privacy.html', renderPrivacy('Fixture', 'general', true));
  assert.throws(() => install(root, settings), /privacy check failed/);
  assert.equal(existsSync(join(root, 'src/ads.ts')), false);
  put('src/main.ts', "import { setConsent } from './telemetry';\nif (localStorage.getItem('fixture-settings') === 'off') setConsent(false);\n");
  assert.equal(install(root, settings).changed, true);
}));

test('children install has no SDK; live monetization snippets are refused', () => {
  fixture(({ root, settings }) => { install(root, settings); assert.equal(read(root, 'index.html').includes('sdk.js'), false); }, 'children');
  fixture(({ root, put, settings }) => {
    put('index.html', read(root, 'index.html').replace('"gameId":"fixture"', '"gameId":"fixture","ads":{"adClient":"test"}'));
    assert.throws(() => install(root, settings), /enables monetization/);
  });
});

test('interrupted writes require explicit rollback and never overwrite a later edit', () => fixture(({ root, put, settings }) => {
  const before = read(root, 'src/telemetry.ts');
  const after = 'partial replacement';
  const journal = { version: 1, changes: [{ path: 'src/telemetry.ts', before: Buffer.from(before).toString('base64'), after: Buffer.from(after).toString('base64') }] };
  put('.ongame/services.pending.json', JSON.stringify(journal)); put('src/telemetry.ts', after);
  assert.throws(() => install(root, settings), /interrupted installation/);
  put('src/telemetry.ts', 'later user edit');
  assert.throws(() => install(root, null, [], { recover: true }), /later edit/);
  assert.equal(read(root, 'src/telemetry.ts'), 'later user edit');
  put('src/telemetry.ts', after);
  assert.equal(install(root, null, [], { recover: true }).recovered, true);
  assert.equal(read(root, 'src/telemetry.ts'), before);
  assert.equal(readdirSync(join(root, '.ongame')).some(x => x.endsWith('.tmp') || x.endsWith('.lock')), false);
}));

test('a held installer lock refuses a second writer without changing its journal', () => fixture(({ root, settings }) => {
  let checked = false;
  install(root, settings, undefined, { failAfterWrite(n) {
    if (n !== 1) return;
    const journal = read(root, '.ongame/services.pending.json');
    assert.throws(() => install(root, settings), /locked/);
    assert.equal(read(root, '.ongame/services.pending.json'), journal);
    assert.equal(existsSync(join(root, '.ongame/services.lock')), true);
    checked = true;
  } });
  assert.equal(checked, true);
  assert.equal(install(root, settings).changed, false);
}));

test('no installed source calls a common method newer than ES2020, so a game built on that library still compiles', () => {
  const dir = new URL('../skills/game-services/', import.meta.url);
  const sources = readdirSync(dir, { recursive: true }).filter(path => path.endsWith('.ts'));
  assert.ok(sources.includes(join('packages', 'ads', 'index.ts')), sources.join(' '));
  // The common ES2021 to ES2023 names, not every one: this repository has no compiler to ask.
  const newer = /\.(?:at|findLast|findLastIndex|replaceAll|toSorted|toReversed|toSpliced)\(|Object\.hasOwn\(|Promise\.any\(/g;
  assert.deepEqual(sources.flatMap(path => [...readFileSync(new URL(path, dir), 'utf8').matchAll(newer)].map(match => `${path}: ${match[0]}`)), []);
});

test('Crashlytics installs only on request and restores files after interruption', () => fixture(({ root, settings }) => {
  const add = options => install(root, settings, ['crashlytics'], options);
  assert.throws(() => add({ failAfterWrite() { throw Error('disk full'); } }), /disk full/);
  assert.equal(existsSync(join(root, 'src/crashlytics.ts')), false);
  assert.deepEqual(add().packages, ['crashlytics']);
  assert.equal(add().changed, false);
  assert.equal(read(root, 'src/crashlytics.ts'), readFileSync('skills/game-services/packages/crashlytics/index.ts', 'utf8'));
}));
