import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripTypeScriptTypes } from 'node:module';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const defaults = { prices: { hammer: 100 }, unlocks: { shop: 3 }, ads: { firstLevel: 2, cooldownMs: 60000 } };
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const serve = body => async () => ({ ok: true, json: async () => body });
const offline = async () => { throw new TypeError('offline'); };

async function withRemote(run) {
  const dir = await mkdtemp(join(tmpdir(), 'remote-config-test-'));
  try {
    await writeFile(join(dir, 'config.mjs'), `export default ${JSON.stringify({ gameId: 'g', storageNamespace: 's', ads: defaults.ads, remoteConfig: { url: 'ongame-config.json', timeoutMs: 50 } })}`);
    await writeFile(join(dir, 'defaults.mjs'), `export default ${JSON.stringify(defaults)}`);
    const code = (await readFile(new URL('../skills/game-services/packages/remote-config/index.ts', import.meta.url), 'utf8'))
      .replaceAll("'./ongame-services/config'", "'./config.mjs'").replaceAll("'./ongame-services/remote-defaults'", "'./defaults.mjs'");
    await writeFile(join(dir, 'remote.mjs'), stripTypeScriptTypes(code));
    await run(await import(pathToFileURL(join(dir, 'remote.mjs'))), dir);
  } finally { await rm(dir, { recursive: true, force: true }); }
}
const make = (create, storage, fetch, extra = {}) => create(defaults, { key: 'k', url: 'c.json', timeoutMs: 50, storage, fetch, random: () => 0.3, ...extra });

test('offline first start uses typed defaults and records the session', () => withRemote(async ({ createRemoteConfig }) => {
  const seen = [];
  const rc = make(createRemoteConfig, memory(), offline, { track: (n, m) => seen.push([n, m]) });
  assert.deepEqual(await rc.loadConfig(), { revision: 'defaults', cohort: 'base', source: 'defaults' });
  assert.deepEqual(rc.configValues(), defaults);
  assert.deepEqual(seen, [['config_applied', { revision: 'defaults', cohort: 'base', source: 'defaults' }]]);
}));

test('server revision applies with its cohort; offline restart keeps it; invalid revision keeps the last valid one', () => withRemote(async ({ createRemoteConfig }) => {
  const storage = memory();
  const r2 = { revision: 'r2', values: { prices: { hammer: 80 } }, cohorts: [{ id: 'cheap', weight: 50, values: { unlocks: { shop: 2 } } }] };
  const first = make(createRemoteConfig, storage, serve(r2));
  assert.deepEqual(await first.loadConfig(), { revision: 'r2', cohort: 'cheap', source: 'server' });
  assert.equal(first.configValues().prices.hammer, 80);
  assert.equal(first.configValues().unlocks.shop, 2);
  assert.equal(first.configValues().ads.cooldownMs, 60000);

  const restart = make(createRemoteConfig, storage, offline);
  assert.deepEqual(await restart.loadConfig(), { revision: 'r2', cohort: 'cheap', source: 'cache' });
  assert.equal(restart.configValues().prices.hammer, 80);

  for (const bad of [{ revision: 'r3', values: { prices: { hammer: -1 } } }, { revision: 'r3', values: { unknown: 1 } },
    { revision: 'r3', values: { prices: { hammer: '9' } } }, { revision: 'r3', cohorts: [{ id: 'a', weight: 101 }] }, 'not json']) {
    const next = make(createRemoteConfig, storage, serve(bad));
    assert.deepEqual(await next.loadConfig(), { revision: 'r2', cohort: 'cheap', source: 'cache' }, JSON.stringify(bad));
  }
}));

test('a slow server never blocks boot past the timeout and applies next session', () => withRemote(async ({ createRemoteConfig }) => {
  const storage = memory();
  let arrive;
  const slow = () => new Promise(r => { arrive = () => r({ ok: true, json: async () => ({ revision: 'late' }) }); });
  const rc = make(createRemoteConfig, storage, slow);
  assert.equal((await rc.loadConfig()).source, 'defaults');
  arrive(); await new Promise(r => setTimeout(r, 0));
  assert.equal((await make(createRemoteConfig, storage, offline).loadConfig()).revision, 'late');
}));

test('the module export feeds ad spacing to the ads package config', () => withRemote(async ({ loadConfig, configSession }, dir) => {
  const saved = { fetch: globalThis.fetch, localStorage: globalThis.localStorage };
  Object.assign(globalThis, { fetch: serve({ revision: 'ads1', values: { ads: { cooldownMs: 5000 } } }), localStorage: memory() });
  try {
    await loadConfig();
    assert.equal(configSession().revision, 'ads1');
    const { default: config } = await import(pathToFileURL(join(dir, 'config.mjs')));
    assert.deepEqual(config.ads, { firstLevel: 2, cooldownMs: 5000 });
  } finally { Object.assign(globalThis, saved); }
}));

test('remote-config starts and loads config when localStorage throws', async () => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new DOMException("Failed to read the 'localStorage' property from 'Window': Access is denied for this document.", 'SecurityError'); },
  });
  try {
    await withRemote(async ({ createRemoteConfig }) => {
      const payload = { revision: 'r-blocked', values: { prices: { hammer: 70 } }, cohorts: [{ id: 'c1', weight: 50, values: { unlocks: { shop: 1 } } }] };
      const online = make(createRemoteConfig, undefined, serve(payload));
      assert.deepEqual(await online.loadConfig(), { revision: 'r-blocked', cohort: 'c1', source: 'server' });
      assert.equal(online.configValues().prices.hammer, 70);
      assert.equal(online.configValues().unlocks.shop, 1);

      const off = make(createRemoteConfig, undefined, offline);
      assert.deepEqual(await off.loadConfig(), { revision: 'defaults', cohort: 'base', source: 'defaults' });
      assert.deepEqual(off.configValues(), defaults);
    });
  } finally {
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage); else delete globalThis.localStorage;
  }
});

test('Firebase JSON uses the same validation, server fallback and session freeze', () => withRemote(async ({ createRemoteConfig }) => {
  const storage = memory();
  const server = serve({ revision: 'file', values: { prices: { hammer: 4 } } });
  const firebase = {
    fetchAndActivate: async () => false,
    getString: key => key === 'ongame_config' ? JSON.stringify({ revision: 'firebase', values: { prices: { hammer: 7 } } }) : '',
  };
  const rc = make(createRemoteConfig, storage, server, { firebase });
  assert.equal((await rc.loadConfig()).revision, 'firebase');
  assert.equal(rc.configValues().prices.hammer, 7);
  firebase.getString = () => '{"revision":"bad","values":{"prices":{"hammer":-1}}}';
  assert.equal((await make(createRemoteConfig, storage, server, { firebase }).loadConfig()).revision, 'file');
  firebase.fetchAndActivate = offline;
  assert.equal((await make(createRemoteConfig, storage, offline, { firebase }).loadConfig()).source, 'cache');
  assert.equal(rc.configValues().prices.hammer, 7);
}));

test('boot uses the registered Firebase settings and reads the active value only once', () => withRemote(async api => {
  let calls = 0;
  api.setFirebaseRemoteConfig({
    fetchAndActivate: async () => { calls++; return true; },
    getString: () => '{"revision":"active","values":{"unlocks":{"shop":8}}}',
  });
  assert.equal((await api.loadConfig()).revision, 'active');
  await api.loadConfig();
  assert.equal(api.configValues().unlocks.shop, 8);
  assert.equal(calls, 1);
}));
