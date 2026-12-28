import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripTypeScriptTypes } from 'node:module';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const config = {
  gameId: 'fixture-game', storageNamespace: 'fixture-save', mode: 'fake',
  products: [{ id: 'tokens', title: 'Tokens', kind: 'consumable' },
    { id: 'levels', title: 'Levels', kind: 'entitlement', entitlement: 'extra-levels' }],
  ads: { firstLevel: 2, cooldownMs: 100 },
};

async function withRuntime(run, mode) {
  const dir = await mkdtemp(join(tmpdir(), 'game-services-test-'));
  try {
    await writeFile(join(dir, 'config.mjs'), `export default ${JSON.stringify(config)}`);
    for (const [name, source] of [
      ['confirm', 'skills/game-services/confirm.ts'],
      ['monetization-schema', 'skills/game-services/monetization/policy-schema.ts'],
      ['store', 'skills/game-services/packages/store/index.ts'],
      ['ads', 'skills/game-services/packages/ads/index.ts'],
    ]) {
      const code = (await readFile(new URL(`../${source}`, import.meta.url), 'utf8'))
        .replaceAll("'./ongame-services/config'", "'./config.mjs'")
        .replaceAll("'./ongame-services/confirm'", "'./confirm.mjs'")
        .replaceAll("'./ongame-services/monetization-schema'", "'./monetization-schema.mjs'");
      await writeFile(join(dir, `${name}.mjs`), (mode ? `import.meta.env = { MODE: ${JSON.stringify(mode)} };\n` : '') + stripTypeScriptTypes(code));
    }
    const [store, ads, confirm] = await Promise.all(['store', 'ads', 'confirm'].map(name => import(pathToFileURL(join(dir, `${name}.mjs`)))));
    await run({ ...store, ...ads, ...confirm });
  } finally { await rm(dir, { recursive: true, force: true }); }
}

const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

test('store awaits grant, rejects concurrent taps, isolates identities and restores only instance entitlements', async () => {
  await withRuntime(async ({ createFakePurchases }) => {
    const a = createFakePurchases(config, { confirm: () => true });
    const b = createFakePurchases({ ...config, gameId: 'other-game' }, { confirm: () => true });
    const pending = deferred();
    const entered = deferred();
    let aKey, bKey, calls = 0;
    a.onPurchaseCompleted(() => { calls++; });
    const purchase = a.buy('tokens', async key => { aKey = key; calls++; entered.resolve(); await pending.promise; });
    await entered.promise;
    assert.equal(a.purchasesReady(), false);
    assert.equal(await a.buy('tokens', () => {}), 'unavailable');
    assert.equal(await a.restorePurchases(), false);
    pending.resolve();
    assert.equal(await purchase, 'bought');
    assert.equal(await b.buy('tokens', key => { bKey = key; }), 'bought');
    assert.match(aKey, /^test:fixture-game:fixture-save:/);
    assert.match(bKey, /^test:other-game:fixture-save:/);
    assert.equal(await a.buy('levels'), 'bought');
    assert.equal(a.owns('extra-levels'), true);
    assert.equal(b.owns('extra-levels'), false);
    assert.equal(await a.restorePurchases(), true);
    assert.equal(calls, 1);
    assert.match(a.products()[0].price, /TEST.*no charge/);
  });
});

test('store cancellation, grant failures, missing grants, unknown products and refusal modes', async () => {
  await withRuntime(async ({ createFakePurchases }) => {
    let granted = false;
    const cancelled = createFakePurchases(config, { confirm: () => false });
    assert.equal(await cancelled.buy('tokens', () => { granted = true; }), 'cancelled');
    assert.equal(granted, false);
    const a = createFakePurchases(config, { confirm: () => true });
    assert.equal(await a.buy('tokens'), 'unavailable');
    assert.equal(await a.buy('unknown'), 'unavailable');
    assert.equal(await a.buy('levels', async () => { throw Error('save failed'); }), 'failed');
    assert.equal(a.owns('extra-levels'), false);
    assert.equal(a.purchasesReady(), true);
    assert.equal(await createFakePurchases(config, { confirm: () => { throw Error(); } }).buy('levels'), 'failed');
    for (const service of [createFakePurchases(config, { isNative: () => true }), createFakePurchases({ ...config, mode: 'production' })]) {
      assert.equal(service.purchasesReady(), false);
      assert.deepEqual(service.products(), []);
      assert.equal(await service.buy('levels'), 'unavailable');
    }
  });
});

test('ads enforce level, concurrency, cooldown and cancellation/failure', async () => {
  await withRuntime(async ({ createFakeAds }) => {
    let time = 0;
    const confirmation = deferred();
    const ads = createFakeAds(config, { confirm: () => confirmation.promise, now: () => time });
    assert.equal(ads.rewardedReady(), false);
    ads.setLevel(2);
    const result = ads.showRewarded('bonus');
    assert.equal(await ads.showRewarded('bonus'), false);
    confirmation.resolve(true);
    assert.equal(await result, true);
    assert.equal(ads.rewardedReady(), false);
    time = 100;
    assert.equal(ads.rewardedReady(), true);
    for (const confirm of [() => false, () => { throw Error(); }]) {
      const a = createFakeAds(config, { confirm });
      a.setLevel(2);
      assert.equal(await a.showRewarded('bonus'), false);
      assert.equal(a.rewardedReady(), true);
    }
    for (const a of [createFakeAds(config, { isNative: () => true }), createFakeAds({ ...config, mode: 'production' })]) {
      a.setLevel(2);
      assert.equal(await a.showRewarded('bonus'), false);
    }
    let shown = 0;
    const noInterstitial = createFakeAds(config, { confirm: () => { shown++; return true; } });
    await noInterstitial.showInterstitial('end');
    assert.equal(shown, 0);
  });
});

test('Cube Land rules: x2 waits for level 11, the saved daily cap starts at level 54 and resets next day', async () => {
  await withRuntime(async ({ createFakeAds }) => {
    let time = 0;
    const saved = new Map();
    const storage = { getItem: k => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)) };
    const cubeLand = { firstLevel: 1, cooldownMs: 0, placements: { double: 11 }, dailyCap: { count: 5, fromLevel: 54 } };
    const open = (gameId = config.gameId) => createFakeAds({ ...config, gameId, ads: cubeLand }, { confirm: () => true, now: () => time, storage });
    const ads = open();
    ads.setLevel(10);
    assert.equal(ads.rewardedReady('life'), true);
    assert.equal(ads.rewardedReady('double'), false);
    ads.setLevel(11);
    assert.equal(ads.rewardedReady('double'), true);
    for (let i = 0; i < 6; i++) assert.equal(await ads.showRewarded('life'), true, 'no cap before level 54');
    time = 86_400_000; // a new UTC day
    ads.setLevel(54);
    for (let i = 0; i < 5; i++) assert.equal(await ads.showRewarded('life'), true);
    assert.equal(await ads.showRewarded('double'), false);
    const reloaded = open();
    reloaded.setLevel(54);
    assert.equal(reloaded.rewardedReady('double'), false, 'a reload keeps the daily count');
    const other = open('other-game');
    other.setLevel(54);
    assert.equal(other.rewardedReady('double'), true, 'another game has its own count');
    time = 2 * 86_400_000;
    assert.equal(ads.rewardedReady('double'), true);
    assert.equal(reloaded.rewardedReady('double'), true);
  });
});

test('default confirmation explicitly labels tests, respects cancel, and platform detection fails closed', async () => {
  await withRuntime(async ({ createFakePurchases, createFakeAds, confirmTest, isNativePlatform }) => {
    const oldConfirm = Object.getOwnPropertyDescriptor(globalThis, 'confirm');
    const oldCapacitor = Object.getOwnPropertyDescriptor(globalThis, 'Capacitor');
    try {
      let message;
      globalThis.confirm = text => { message = text; return false; };
      assert.equal(await createFakePurchases(config).buy('levels'), 'cancelled');
      assert.match(message, /TEST.*no charge/);
      assert.match(message, /Cancel grants nothing/);
      globalThis.confirm = () => true;
      assert.equal(await createFakePurchases(config).buy('levels'), 'bought');
      const ads = createFakeAds(config); ads.setLevel(2);
      assert.equal(await ads.showRewarded('bonus'), true);
      delete globalThis.confirm;
      assert.equal(await confirmTest('test'), false);
      globalThis.Capacitor = { getPlatform: () => 'android' };
      assert.equal(isNativePlatform(), true);
      assert.equal(createFakePurchases(config).purchasesReady(), false);
      globalThis.Capacitor = { getPlatform: () => { throw Error(); } };
      assert.equal(isNativePlatform(), true);
    } finally {
      if (oldConfirm) Object.defineProperty(globalThis, 'confirm', oldConfirm); else delete globalThis.confirm;
      if (oldCapacitor) Object.defineProperty(globalThis, 'Capacitor', oldCapacitor); else delete globalThis.Capacitor;
    }
  });
});

test('store build refuses fake checkout and rewards even in a web preview', async () => {
  await withRuntime(async ({ purchasesReady, buy, rewardedReady, showRewarded }) => {
    assert.equal(purchasesReady(), false);
    assert.equal(await buy('levels'), 'unavailable');
    assert.equal(rewardedReady(), false);
    assert.equal(await showRewarded('bonus'), false);
  }, 'store');
});

test('analytics keeps early consent, forwards legacy/v2 calls and isolates emitter failures', async () => {
  const code = stripTypeScriptTypes(await readFile(new URL('../skills/game-services/packages/analytics/index.ts', import.meta.url), 'utf8'));
  const telemetry = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  const saved = ['ongameTelemetry', '__ongameConsent'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  try {
    delete globalThis.ongameTelemetry;
    delete globalThis.__ongameConsent;
    assert.equal(telemetry.levelStart(1), '');
    telemetry.setConsent(false);
    assert.equal(telemetry.consent(), 'denied');
    assert.equal(globalThis.__ongameConsent, false);
    telemetry.setConsent(true);
    assert.equal(telemetry.consent(), 'unknown');
    const calls = [];
    globalThis.ongameTelemetry = {
      track: (...args) => calls.push(args),
      levelStart: (...args) => { calls.push(['start', ...args]); return 'attempt'; },
      levelEnd: (...args) => calls.push(['end', ...args]),
      setConsent: value => calls.push(['consent', value]),
    };
    telemetry.trackLevelStart(2, { mode: 'test' });
    telemetry.trackLevelComplete(2);
    telemetry.trackLevelFail(3);
    telemetry.track('fixture', { count: 1 });
    assert.equal(telemetry.levelStart(4), 'attempt');
    telemetry.levelEnd('attempt', 'quit');
    telemetry.setConsent(false);
    assert.deepEqual(calls, [
      ['level_start', { mode: 'test', level: 2 }], ['level_complete', { level: 2 }],
      ['level_fail', { level: 3 }], ['design:fixture', { count: 1 }],
      ['start', 4, undefined], ['end', 'attempt', 'quit', undefined], ['consent', false],
    ]);
    telemetry.trackLevelStart('4');
    assert.equal(telemetry.levelStart(NaN), '');
    assert.equal(calls.length, 7);
    globalThis.ongameTelemetry = new Proxy({}, { get() { throw Error('SDK unavailable'); } });
    assert.doesNotThrow(() => { telemetry.track('fixture'); telemetry.setConsent(false); telemetry.levelEnd('attempt', 'fail'); });
    assert.equal(telemetry.levelStart(1), '');
  } finally {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    }
  }
});

test('reward readiness subscription emits transitions and disposes its interval', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  try {
    await withRuntime(async ({ createFakeAds }) => {
      const ads = createFakeAds(config);
      const seen = [];
      const stop = ads.watchRewardedReady(value => seen.push(value));
      assert.deepEqual(seen, [false]);
      ads.setLevel(2);
      t.mock.timers.tick(250);
      assert.deepEqual(seen, [false, true]);
      t.mock.timers.tick(250);
      assert.deepEqual(seen, [false, true]);
      stop(); ads.setLevel(1);
      t.mock.timers.tick(250);
      assert.deepEqual(seen, [false, true]);
    });
  } finally { t.mock.timers.reset(); }
});

test('importing ads when localStorage throws still starts and pays a watched rewarded ad', async () => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldConfirm = Object.getOwnPropertyDescriptor(globalThis, 'confirm');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new DOMException("Failed to read the 'localStorage' property from 'Window': Access is denied for this document.", 'SecurityError'); },
  });
  globalThis.confirm = () => true;
  try {
    await withRuntime(async ({ setLevel, rewardedReady, showRewarded, createFakeAds }) => {
      setLevel(2);
      assert.equal(rewardedReady('bonus'), true);
      assert.equal(await showRewarded('bonus'), true);

      const capped = createFakeAds(
        { ...config, ads: { firstLevel: 1, cooldownMs: 0, dailyCap: { count: 2, fromLevel: 1 } }, monetization: { mode: 'adaptive' } },
        { confirm: () => true, now: () => 0 },
      );
      capped.setLevel(1);
      assert.equal(await capped.showRewarded('bonus'), true);
      assert.equal(await capped.showRewarded('bonus'), true);
      assert.equal(capped.rewardedReady('bonus'), false);
    });
  } finally {
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage); else delete globalThis.localStorage;
    if (oldConfirm) Object.defineProperty(globalThis, 'confirm', oldConfirm); else delete globalThis.confirm;
  }
});

test('Firebase mirrors events unless consent is denied and cannot break onGame calls', async t => {
  const code = stripTypeScriptTypes(await readFile(new URL('../skills/game-services/packages/analytics/index.ts', import.meta.url), 'utf8'));
  const api = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}#firebase`);
  const primary = [], events = [];
  let answer = 'unknown';
  t.after(() => {
    api.setFirebaseAnalytics();
    delete globalThis.ongameTelemetry;
    delete globalThis.__ongameConsent;
  });
  globalThis.ongameTelemetry = {
    consent: () => answer, track: name => primary.push(name), levelStart: () => 'attempt',
    setConsent: on => { answer = on ? 'granted' : 'denied'; },
  };
  api.setFirebaseAnalytics((name, params) => events.push([name, params]));
  api.track('early');
  api.setConsent(true);
  api.track('bonus', { won: true });
  assert.equal(api.levelStart(2), 'attempt');
  api.setFirebaseAnalytics(() => { throw Error('offline'); });
  api.track('offline');
  api.setFirebaseAnalytics(name => events.push(name));
  api.setConsent(false);
  api.track('late');
  api.setConsent(true);
  api.track('resumed');
  answer = 'denied';
  api.track('sdk_denied');
  delete globalThis.ongameTelemetry;
  api.track('sdk_denied_lost');
  globalThis.ongameTelemetry = { consent: () => 'unknown', track: () => {} };
  api.track('sdk_reset');
  delete globalThis.ongameTelemetry;
  api.track('sdk_reset_lost');
  api.setConsent(false);
  api.track('boot_denied');
  api.setConsent(true);
  api.track('boot_open');
  globalThis.ongameTelemetry = { track: () => {} };
  api.setConsent(false);
  api.track('partial_denied');
  api.setConsent(true);
  api.track('partial_resumed');
  globalThis.ongameTelemetry = {
    track: () => {},
    setConsent: () => { throw Error('broken'); },
    consent: () => { throw Error('broken'); },
  };
  api.setConsent(false);
  api.track('throwing_denied');
  api.setConsent(true);
  api.track('throwing_resumed');
  Object.defineProperty(globalThis, '__ongameConsent', {
    configurable: true,
    get() { throw Error('blocked'); },
  });
  assert.doesNotThrow(() => api.track('getter_safe'));
  delete globalThis.__ongameConsent;
  assert.deepEqual(primary, ['design:early', 'design:bonus', 'design:offline', 'design:late', 'design:resumed', 'design:sdk_denied']);
  assert.deepEqual(events, [
    ['design_early', {}],
    ['design_bonus', { won: 1 }],
    ['level_start', { level: 2 }],
    'design_resumed',
    'design_sdk_reset',
    'design_sdk_reset_lost',
    'design_boot_open',
    'design_partial_resumed',
    'design_throwing_resumed',
    'design_getter_safe',
  ]);
});
