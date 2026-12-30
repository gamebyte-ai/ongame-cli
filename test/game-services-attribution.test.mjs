import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { stripTypeScriptTypes } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { install, run } from '../skills/game-services/install.mjs';
import { renderPrivacy } from '../skills/analytics/upgrade.mjs';

let attrDir;
let attrMod;

before(async () => {
  attrDir = await mkdtemp(join(tmpdir(), 'game-services-attr-'));
  const code = await readFile(
    new URL('../skills/game-services/packages/attribution/index.ts', import.meta.url),
    'utf8',
  );
  await writeFile(join(attrDir, 'attribution.mjs'), stripTypeScriptTypes(code));
  attrMod = await import(pathToFileURL(join(attrDir, 'attribution.mjs')));
});

after(async () => {
  if (attrDir) await rm(attrDir, { recursive: true, force: true });
});

async function withAdsRuntime(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'game-services-attr-ads-'));
  const config = {
    gameId: 'fixture-attr-game',
    storageNamespace: 'fixture-attr-save',
    mode: 'fake',
    products: [
      { id: 'coins_pack', title: 'Coins', kind: 'consumable' },
      { id: 'no_ads', title: 'No Ads', kind: 'entitlement', entitlement: 'no_ads' },
    ],
    ads: { firstLevel: 1, cooldownMs: 0 },
  };
  try {
    await writeFile(join(dir, 'config.mjs'), `export default ${JSON.stringify(config)}`);
    for (const [name, source] of [
      ['confirm', 'skills/game-services/confirm.ts'],
      ['monetization-schema', 'skills/game-services/monetization/policy-schema.ts'],
      ['ads', 'skills/game-services/packages/ads/index.ts'],
    ]) {
      const code = (await readFile(new URL(`../${source}`, import.meta.url), 'utf8'))
        .replaceAll("'./ongame-services/config'", "'./config.mjs'")
        .replaceAll("'./ongame-services/confirm'", "'./confirm.mjs'")
        .replaceAll("'./ongame-services/monetization-schema'", "'./monetization-schema.mjs'");
      await writeFile(join(dir, `${name}.mjs`), stripTypeScriptTypes(code));
    }
    const ads = await import(pathToFileURL(join(dir, 'ads.mjs')));
    await fn({ ads, attribution: attrMod, config });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
  };
}

test('zero-key fallback is a clean no-op and never exposes keys', async () => {
  const client = attrMod.createAttribution({ platform: 'web', consent: 'granted' });
  const status = client.getStatus();
  assert.equal(status.provider, 'noop');
  assert.equal(status.active, false);
  assert.equal(status.initialized, false);
  assert.equal(status.reason, 'no-key');
  assert.equal(status.attribution, null);

  const pRes = await client.trackPurchase({
    transactionId: 'tx_1',
    sku: 'coins_100',
    amount: 1.99,
    currency: 'USD',
    revenueSource: 'real',
  });
  assert.deepEqual(pRes, { forwarded: false, provider: 'noop', reason: 'inactive' });

  const adRes = await client.trackAdRevenue({
    eventId: 'ad_1',
    amount: 0.02,
    currency: 'USD',
    network: 'applovin_max',
    revenueSource: 'real',
  });
  assert.deepEqual(adRes, { forwarded: false, provider: 'noop', reason: 'inactive' });

  assert.equal(await client.getInstallAttribution(), null);
  assert.equal(await client.getAttributionId(), null);
  await client.setConsent(false);
  await client.forgetDevice();
});

test('provider selection picks provider by key and honors explicit provider choice', () => {
  const adjustOnly = attrMod.createAttribution({
    adjust: { appToken: 'placeholder-adjust-token' },
    platform: 'capacitor',
  });
  assert.equal(adjustOnly.provider, 'adjust');

  const afOnly = attrMod.createAttribution({
    appsflyer: { devKey: 'placeholder-af-key' },
    platform: 'capacitor',
  });
  assert.equal(afOnly.provider, 'appsflyer');

  const explicitAf = attrMod.createAttribution({
    provider: 'appsflyer',
    adjust: { appToken: 'placeholder-adjust-token' },
    appsflyer: { devKey: 'placeholder-af-key' },
    platform: 'capacitor',
  });
  assert.equal(explicitAf.provider, 'appsflyer');

  const missingExplicit = attrMod.createAttribution({
    provider: 'adjust',
    appsflyer: { devKey: 'placeholder-af-key' },
    platform: 'capacitor',
  });
  assert.equal(missingExplicit.provider, 'noop');
  assert.equal(missingExplicit.getStatus().reason, 'no-key');
});

test('AppsFlyer on web is a clean no-op with no-web-sdk reason', async () => {
  const calls = [];
  const client = attrMod.createAttribution({
    appsflyer: {
      devKey: 'placeholder-af-key',
      sdk: {
        init: () => { calls.push('init'); },
        logEvent: () => { calls.push('logEvent'); },
        logAdRevenue: () => { calls.push('logAdRevenue'); },
      },
    },
    platform: 'web',
    consent: 'granted',
  });

  const status = client.getStatus();
  assert.equal(status.provider, 'appsflyer');
  assert.equal(status.active, false);
  assert.equal(status.reason, 'no-web-sdk');
  assert.equal(JSON.stringify(status).includes('placeholder-af-key'), false);

  const pRes = await client.trackPurchase({
    transactionId: 'tx_web_1',
    sku: 'starter',
    amount: 2.99,
    currency: 'USD',
    revenueSource: 'real',
  });
  assert.deepEqual(pRes, { forwarded: false, provider: 'appsflyer', reason: 'inactive' });

  const adRes = await client.trackAdRevenue({
    eventId: 'ad_web_1',
    amount: 0.015,
    currency: 'USD',
    network: 'admob',
    revenueSource: 'real',
  });
  assert.deepEqual(adRes, { forwarded: false, provider: 'appsflyer', reason: 'inactive' });
  assert.deepEqual(calls, []);
});

test('Adjust web SDK initializes once, forwards real purchases with dedup, no-ops ad revenue, and handles consent', async () => {
  const calls = [];
  const receivedAttribution = [];
  const mockWebSdk = {
    async initSdk(cfg) { calls.push(['initSdk', cfg]); },
    async trackEvent(ev) { calls.push(['trackEvent', ev]); },
    async waitForAttribution() {
      return {
        tracker_token: 'abc123',
        tracker_name: 'CampaignA',
        network: 'Meta Ads',
        campaign: 'Launch_Q4',
        adgroup: 'Group1',
        creative: 'Video1',
      };
    },
    getWebUUID: () => 'web-uuid-42',
    stop: () => { calls.push(['stop']); },
    restart: () => { calls.push(['restart']); },
    gdprForgetMe: () => { calls.push(['gdprForgetMe']); },
  };

  const client = attrMod.createAttribution({
    adjust: {
      appToken: 'placeholder-adjust-token',
      environment: 'sandbox',
      purchaseEventToken: 'placeholder-purchase-token',
      sdk: mockWebSdk,
    },
    platform: 'web',
    consent: 'granted',
    onAttribution: (attr) => receivedAttribution.push(attr),
  });

  // Concurrent calls should only initialize the SDK once.
  const [r1, r2, r3] = await Promise.all([
    client.trackPurchase({
      transactionId: 'tx_100',
      sku: 'gems_500',
      productKind: 'consumable',
      amount: 4.99,
      currency: 'usd',
      revenueSource: 'real',
    }),
    client.trackPurchase({
      transactionId: 'tx_101',
      sku: 'no_ads',
      productKind: 'entitlement',
      amount: 3.99,
      currency: 'EUR',
      revenueSource: 'real',
    }),
    client.trackAdRevenue({
      eventId: 'ad_web_1',
      amount: 0.03,
      currency: 'USD',
      network: 'admob',
      revenueSource: 'real',
    }),
  ]);

  assert.deepEqual(r1, { forwarded: true, provider: 'adjust' });
  assert.deepEqual(r2, { forwarded: true, provider: 'adjust' });
  assert.deepEqual(r3, { forwarded: false, provider: 'adjust', reason: 'ad-revenue-unsupported-on-web' });

  const initCalls = calls.filter(([name]) => name === 'initSdk');
  assert.equal(initCalls.length, 1);
  assert.equal(initCalls[0][1].environment, 'sandbox');

  // Duplicate transactionId is blocked.
  const dup = await client.trackPurchase({
    transactionId: 'tx_100',
    sku: 'gems_500',
    amount: 4.99,
    currency: 'USD',
    revenueSource: 'real',
  });
  assert.deepEqual(dup, { forwarded: false, provider: 'adjust', reason: 'duplicate' });

  // Fake or sandbox test purchases are never forwarded.
  const fakePurchase = await client.trackPurchase({
    transactionId: 'tx_fake',
    sku: 'gems_500',
    amount: 4.99,
    currency: 'USD',
    revenueSource: 'fake',
  });
  assert.deepEqual(fakePurchase, { forwarded: false, provider: 'adjust', reason: 'non-real-revenue' });

  const testPurchase = await client.trackPurchase({
    transactionId: 'tx_sandbox',
    sku: 'gems_500',
    amount: 4.99,
    currency: 'USD',
    revenueSource: 'real',
    test: true,
  });
  assert.deepEqual(testPurchase, { forwarded: false, provider: 'adjust', reason: 'non-real-revenue' });

  const trackCalls = calls.filter(([name]) => name === 'trackEvent');
  assert.equal(trackCalls.length, 2);
  assert.equal(trackCalls[0][1].revenue, 4.99);
  assert.equal(trackCalls[0][1].currency, 'USD');
  assert.equal(trackCalls[0][1].deduplicationId, 'tx_100');

  // Attribution + Web UUID + secret-free status.
  const attr = await client.getInstallAttribution();
  assert.equal(attr?.provider, 'adjust');
  assert.equal(attr?.network, 'Meta Ads');
  assert.equal(attr?.campaign, 'Launch_Q4');
  assert.equal(attr?.isOrganic, false);
  assert.equal(receivedAttribution.length, 1);
  assert.equal(await client.getAttributionId(), 'web-uuid-42');

  const statusJson = JSON.stringify(client.getStatus());
  assert.equal(statusJson.includes('placeholder-adjust-token'), false);
  assert.equal(statusJson.includes('placeholder-purchase-token'), false);

  // Consent deny -> stop, consent grant -> restart, forget -> gdprForgetMe.
  await client.setConsent(false);
  await client.setConsent(true);
  await client.forgetDevice();
  assert.ok(calls.some(([name]) => name === 'stop'));
  assert.ok(calls.some(([name]) => name === 'restart'));
  assert.ok(calls.some(([name]) => name === 'gdprForgetMe'));
});

test('Adjust Capacitor v5 supports native constructors, purchase + ad revenue forwarding, and exposure dedup', async () => {
  const sent = { configs: [], events: [], adRevenues: [] };
  let attrCb = null;

  class FakeAdjustConfig {
    constructor(token, env) { this.token = token; this.env = env; }
    setAttributionCallback(cb) { attrCb = cb; }
  }
  class FakeAdjustEvent {
    constructor(token) { this.token = token; this.params = {}; }
    setRevenue(amount, currency) { this.amount = amount; this.currency = currency; }
    setDeduplicationId(id) { this.deduplicationId = id; }
    addCallbackParameter(k, v) { this.params[k] = v; }
  }
  class FakeAdjustAdRevenue {
    constructor(source) { this.source = source; }
    setRevenue(amount, currency) { this.amount = amount; this.currency = currency; }
    setAdImpressionsCount(n) { this.count = n; }
    setAdRevenueNetwork(net) { this.network = net; }
    setAdRevenuePlacement(p) { this.placement = p; }
  }

  const nativeSdk = {
    initSdk: (cfg) => { sent.configs.push(cfg); },
    trackEvent: (ev) => { sent.events.push(ev); },
    trackAdRevenue: (ad) => { sent.adRevenues.push(ad); },
    getAdid: (cb) => cb('adjust-adid-99'),
    disable: () => {},
    enable: () => {},
  };

  const client = attrMod.createAttribution({
    adjust: {
      appToken: 'placeholder-native-token',
      environment: 'production',
      purchaseEventToken: 'placeholder-buy-token',
      sdk: nativeSdk,
      constructors: {
        AdjustConfig: FakeAdjustConfig,
        AdjustEvent: FakeAdjustEvent,
        AdjustAdRevenue: FakeAdjustAdRevenue,
      },
    },
    platform: 'capacitor',
    consent: 'granted',
  });

  const results = await client.forwardFeedbackEvents([
    {
      type: 'purchase_event',
      eventId: 'ev_p1',
      transactionId: 'gp_order_1',
      sku: 'starter_pack',
      productKind: 'consumable',
      revenueSource: 'real',
      revenueUsd: 2.99,
      currency: 'USD',
    },
    {
      type: 'ad_revenue',
      eventId: 'ev_ar1',
      exposureId: 'exp_1',
      placement: 'win_double',
      format: 'rewarded',
      amount: 0.042,
      currency: 'EUR',
      revenueUsd: 0,
      network: 'AppLovin MAX',
      revenueSource: 'real',
    },
    // Legacy ad_impression for the SAME exposureId must not double-count.
    {
      type: 'ad_impression',
      eventId: 'ev_ai1',
      exposureId: 'exp_1',
      placement: 'win_double',
      format: 'rewarded',
      revenueAmount: 0.042,
      revenueCurrency: 'EUR',
      revenueUsd: 0,
      network: 'AppLovin MAX',
      revenueSource: 'real',
    },
    // Legacy ad_impression for a different exposureId DOES forward.
    {
      type: 'ad_impression',
      eventId: 'ev_ai2',
      exposureId: 'exp_2',
      placement: 'level_interstitial',
      format: 'interstitial',
      revenueAmount: 0.018,
      revenueCurrency: 'USD',
      revenueUsd: 0.018,
      network: 'AdMob',
      revenueSource: 'real',
    },
    // Unrelated SDK event is ignored.
    { type: 'ad_outcome', eventId: 'ev_ao1' },
  ]);

  assert.deepEqual(
    results.map((r) => [r.forwarded, r.reason ?? null]),
    [
      [true, null],
      [true, null],
      [false, 'duplicate'],
      [true, null],
      [false, 'ignored-event-type'],
    ],
  );

  assert.equal(sent.configs.length, 1);
  assert.equal(sent.configs[0].env, 'production');
  assert.equal(sent.events.length, 1);
  assert.equal(sent.events[0].amount, 2.99);
  assert.equal(sent.events[0].currency, 'USD');
  assert.equal(sent.events[0].deduplicationId, 'gp_order_1');

  assert.equal(sent.adRevenues.length, 2);
  assert.equal(sent.adRevenues[0].source, 'applovin_max_sdk');
  assert.equal(sent.adRevenues[0].amount, 0.042);
  assert.equal(sent.adRevenues[0].currency, 'EUR');
  assert.equal(sent.adRevenues[0].placement, 'win_double');
  assert.equal(sent.adRevenues[1].source, 'admob_sdk');
  assert.equal(sent.adRevenues[1].amount, 0.018);

  attrCb?.({ network: 'TikTok', campaign: 'Summer', trackerToken: 'tk1' });
  assert.equal((await client.getInstallAttribution())?.network, 'TikTok');
  assert.equal(await client.getAttributionId(), 'adjust-adid-99');
});

test('AppsFlyer Capacitor v7 registers listener before start, forwards purchases and ad revenue, and handles consent', async () => {
  const order = [];
  const loggedEvents = [];
  const loggedAdRev = [];
  const consentCalls = [];
  let conversionListener = null;

  const afSdk = {
    registerConversionListener: (listener) => {
      order.push('registerConversionListener');
      conversionListener = listener;
    },
    init: (opts) => {
      order.push('init');
      assert.equal(opts.appId, '123456789');
    },
    start: () => { order.push('start'); },
    stop: (opts) => { order.push(['stop', opts.shouldStop]); },
    setConsentData: (data) => { consentCalls.push(data); },
    logEvent: (payload) => { loggedEvents.push(payload); },
    logAdRevenue: (payload) => { loggedAdRev.push(payload); },
    getAppsFlyerUID: async () => ({ uid: 'af-uid-777' }),
  };

  const client = attrMod.createAttribution({
    appsflyer: {
      devKey: 'placeholder-af-dev-key',
      appId: '123456789',
      sdk: afSdk,
    },
    platform: 'capacitor',
    consent: 'unknown',
  });

  // Before consent, SDK must not initialize; events wait in memory.
  const pendingRes = await client.trackPurchase({
    transactionId: 'ios_tx_1',
    sku: 'bundle_vip',
    productKind: 'consumable',
    amount: 9.99,
    currency: 'USD',
    revenueSource: 'real',
  });
  assert.deepEqual(pendingRes, { forwarded: false, provider: 'appsflyer', reason: 'consent-pending' });
  assert.equal(order.length, 0);

  // Granting consent initializes AppsFlyer in the documented order and flushes the queued purchase.
  await client.setConsent(true);
  assert.deepEqual(order.slice(0, 3), ['registerConversionListener', 'init', 'start']);
  assert.equal(loggedEvents.length, 1);
  assert.equal(loggedEvents[0].eventName, 'af_purchase');
  assert.equal(loggedEvents[0].eventValues.af_revenue, 9.99);
  assert.equal(loggedEvents[0].eventValues.af_currency, 'USD');
  assert.equal(loggedEvents[0].eventValues.af_content_id, 'bundle_vip');
  assert.equal(loggedEvents[0].eventValues.af_order_id, 'ios_tx_1');

  // Ad revenue forwards with AppsFlyer MediationNetwork mapping.
  const adRes = await client.trackAdRevenue({
    eventId: 'af_ad_1',
    amount: 0.025,
    currency: 'GBP',
    network: 'Unity Ads',
    mediation: 'unity',
    placement: 'revive',
    format: 'rewarded',
    revenueSource: 'real',
  });
  assert.deepEqual(adRes, { forwarded: true, provider: 'appsflyer' });
  assert.equal(loggedAdRev.length, 1);
  assert.deepEqual(loggedAdRev[0], {
    monetizationNetwork: 'Unity Ads',
    mediationNetwork: 'unity',
    currencyIso4217Code: 'GBP',
    revenue: 0.025,
    additionalParameters: {
      af_adrev_placement_id: 'revive',
      af_adrev_ad_type: 'rewarded',
    },
  });

  conversionListener?.onConversionDataSuccess?.({
    af_status: 'Non-organic',
    media_source: 'googleadwords_int',
    campaign: 'Install_US',
    af_adset: 'AdSet_1',
    af_ad: 'Creative_A',
  });
  const attr = await client.getInstallAttribution();
  assert.deepEqual(attr, {
    provider: 'appsflyer',
    network: 'googleadwords_int',
    campaign: 'Install_US',
    adgroup: 'AdSet_1',
    creative: 'Creative_A',
    isOrganic: false,
  });
  assert.equal(await client.getAttributionId(), 'af-uid-777');

  // Denying consent updates GDPR consent data and stops SDK.
  await client.setConsent(false);
  assert.equal(consentCalls.at(-1).hasConsentForDataUsage, false);
  assert.deepEqual(order.at(-1), ['stop', true]);

  const statusJson = JSON.stringify(client.getStatus());
  assert.equal(statusJson.includes('placeholder-af-dev-key'), false);
});

test('forwards real purchases and ad revenue end-to-end from existing ads monetization SDK events', async () => {
  await withAdsRuntime(async ({ ads, attribution, config }) => {
    const loggedEvents = [];
    const loggedAdRev = [];
    const downstreamBatches = [];

    const attrClient = attribution.createAttribution({
      appsflyer: {
        devKey: 'placeholder-af-e2e-key',
        sdk: {
          init: () => {},
          start: () => {},
          logEvent: (p) => loggedEvents.push(p),
          logAdRevenue: (p) => loggedAdRev.push(p),
        },
      },
      platform: 'capacitor',
      consent: 'granted',
    });

    const mon = ads.createAdaptiveMonetization(config, {
      storage: makeMemoryStorage(),
      consent: () => 'granted',
      feedbackSink: attribution.createAttributionFeedbackSink(attrClient, (batch) => {
        downstreamBatches.push(batch);
      }),
    });

    // Real purchase -> forwarded; sandbox test purchase -> NOT forwarded; fake purchase -> NOT forwarded.
    mon.recordPurchase({
      transactionId: 'real_tx_1',
      sku: 'coins_pack',
      productKind: 'consumable',
      revenueUsd: 1.99,
      currency: 'USD',
      revenueSource: 'real',
    });
    mon.recordPurchase({
      transactionId: 'test_tx_2',
      sku: 'coins_pack',
      productKind: 'consumable',
      revenueUsd: 1.99,
      currency: 'USD',
      revenueSource: 'real',
      test: true,
    });
    mon.recordPurchase({
      transactionId: 'fake_tx_3',
      sku: 'coins_pack',
      productKind: 'consumable',
      revenueUsd: 1.99,
      currency: 'USD',
      revenueSource: 'fake',
    });

    // Real ad revenue -> forwarded; fake ad revenue -> NOT forwarded.
    mon.recordAdRevenue({
      placement: 'win_double',
      format: 'rewarded',
      amount: 0.031,
      currency: 'USD',
      network: 'AppLovin MAX',
      revenueSource: 'real',
      exposureId: 'exp_e2e_1',
    });
    mon.recordAdRevenue({
      placement: 'win_double',
      format: 'rewarded',
      amount: 0.031,
      currency: 'USD',
      network: 'FakeNet',
      revenueSource: 'fake',
      exposureId: 'exp_e2e_2',
    });

    const flushed = await mon.flushFeedback();
    assert.ok(flushed.length >= 4);
    assert.equal(downstreamBatches.length, 1);

    assert.equal(loggedEvents.length, 1);
    assert.equal(loggedEvents[0].eventName, 'af_purchase');
    assert.equal(loggedEvents[0].eventValues.af_order_id, 'real_tx_1');
    assert.equal(loggedEvents[0].eventValues.af_revenue, 1.99);

    assert.equal(loggedAdRev.length, 1);
    assert.equal(loggedAdRev[0].revenue, 0.031);
    assert.equal(loggedAdRev[0].mediationNetwork, 'applovin_max');
    assert.equal(loggedAdRev[0].currencyIso4217Code, 'USD');
  });
});

test('install.mjs installs attribution standalone without creating config.ts and is idempotent', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'game-services-attr-install-'));
  try {
    mkdirSync(join(dir, 'src'), { recursive: true });
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Test</title>');
    const cfg = {
      gameId: 'attr-install-test',
      storageNamespace: 'attr-install-ns',
      mode: 'fake',
      products: [{ id: 'pack', title: 'Pack', kind: 'consumable' }],
      ads: { firstLevel: 1, cooldownMs: 0 },
    };

    const first = install(dir, cfg, ['attribution']);
    assert.equal(first.changed, true);
    assert.deepEqual(first.packages, ['attribution']);
    assert.equal(existsSync(join(dir, 'src/attribution.ts')), true);
    assert.equal(existsSync(join(dir, 'src/ongame-services/config.ts')), false);

    const manifest = JSON.parse(readFileSync(join(dir, '.ongame/services.json'), 'utf8'));
    assert.equal(manifest.modes.attribution, 'existing-sdk');

    const second = install(dir, cfg, ['attribution']);
    assert.equal(second.changed, false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('install.mjs CLI all does not auto-install attribution on an unrelated game', async () => {
  const dirAll = await mkdtemp(join(tmpdir(), 'game-services-attr-all-'));
  try {
    mkdirSync(join(dirAll, 'src'), { recursive: true });
    mkdirSync(join(dirAll, '.ongame'), { recursive: true });
    mkdirSync(join(dirAll, 'public'), { recursive: true });
    writeFileSync(join(dirAll, '.ongame/analytics.json'), JSON.stringify({ audience: 'children', title: 'Test', optOut: false }));
    writeFileSync(join(dirAll, 'public/privacy.html'), renderPrivacy('Test', 'children', false));
    writeFileSync(join(dirAll, 'index.html'), '<!doctype html><title>Test</title>');
    const cfgPath = join(dirAll, 'cfg.json');
    writeFileSync(cfgPath, JSON.stringify({
      gameId: 'attr-install-test',
      storageNamespace: 'attr-install-ns',
      mode: 'fake',
      genre: 'puzzle',
      products: [{ id: 'pack', title: 'Pack', kind: 'consumable' }],
      ads: { firstLevel: 1, cooldownMs: 0 },
    }));
    const logs = [];
    const code = run([dirAll, cfgPath, 'all'], (m) => logs.push(m));
    assert.equal(code, 0, logs.join('\n'));
    assert.equal(existsSync(join(dirAll, 'src/attribution.ts')), false);
  } finally {
    await rm(dirAll, { recursive: true, force: true });
  }
});
