import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { stripTypeScriptTypes } from 'node:module';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const baseConfig = {
  gameId: 'ad-providers-fixture',
  storageNamespace: 'ad-providers-save',
  mode: 'fake',
  products: [
    { id: 'remove_ads', title: 'Remove Ads', kind: 'entitlement', entitlement: 'no-ads' },
  ],
  ads: { firstLevel: 1, cooldownMs: 0, placements: { double: 5 } },
  monetization: {
    starter: { adFreeLevels: 0, noAdsOfferFreeLevels: 0, interstitialFreeLevels: 2, interstitialFreeMinutes: 0 },
    starterLimits: {
      min: { interstitialFreeLevels: 0, interstitialFreeMinutes: 0 },
      max: { interstitialFreeLevels: 100000, interstitialFreeMinutes: 100000 },
    },
    interstitial: {
      firstSessionFree: false,
      sessionFreeWins: 0,
      winsBetween: [],
      maxPerDay: null,
      afterWinOnly: false,
      payersFree: false,
    },
  },
};

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
  };
}

function createEventHub() {
  const listeners = new Map();
  let removedCount = 0;
  return {
    addListener(eventName, fn) {
      if (!listeners.has(eventName)) listeners.set(eventName, new Set());
      listeners.get(eventName).add(fn);
      return {
        remove: () => {
          listeners.get(eventName)?.delete(fn);
          removedCount += 1;
        },
      };
    },
    addEventListener(eventName, fn) {
      if (!listeners.has(eventName)) listeners.set(eventName, new Set());
      listeners.get(eventName).add(fn);
    },
    removeEventListener(eventName, fn) {
      listeners.get(eventName)?.delete(fn);
      removedCount += 1;
    },
    emit(eventName, payload) {
      const set = listeners.get(eventName);
      if (!set) return;
      for (const fn of Array.from(set)) fn(payload);
    },
    activeCount() {
      let total = 0;
      for (const set of listeners.values()) total += set.size;
      return total;
    },
    removedCount: () => removedCount,
  };
}

let compiledDir;
let adsMod;

before(async () => {
  globalThis.ongameTelemetry = { consent: () => 'granted', track: () => {} };
  compiledDir = await mkdtemp(join(tmpdir(), 'ad-providers-test-'));
  const sources = [
    ['confirm', 'skills/game-services/confirm.ts'],
    ['policy-schema', 'skills/game-services/monetization/policy-schema.ts'],
    ['ads', 'skills/game-services/packages/ads/index.ts'],
  ];
  await Promise.all([
    writeFile(join(compiledDir, 'config.mjs'), `export default ${JSON.stringify(baseConfig)};\n`),
    ...sources.map(async ([name, source]) => {
      const code = (await readFile(new URL(`../${source}`, import.meta.url), 'utf8'))
        .replaceAll("'./ongame-services/config'", "'./config.mjs'")
        .replaceAll("'./ongame-services/confirm'", "'./confirm.mjs'")
        .replaceAll("'./ongame-services/monetization-schema'", "'./policy-schema.mjs'")
        .replaceAll("'./policy-schema'", "'./policy-schema.mjs'");
      await writeFile(join(compiledDir, `${name}.mjs`), stripTypeScriptTypes(code));
    }),
  ]);
  adsMod = await import(pathToFileURL(join(compiledDir, 'ads.mjs')));
});

after(async () => {
  delete globalThis.ongameAdsAdapter;
  delete globalThis.ongameTelemetry;
  if (compiledDir) await rm(compiledDir, { recursive: true, force: true });
});

test('no-key default creates no provider and preserves existing web and native behavior', async () => {
  delete globalThis.ongameAdsAdapter;
  assert.equal(adsMod.createAdNetworkAdapter(), null);
  assert.equal(adsMod.createAdNetworkAdapter({}), null);
  assert.equal(adsMod.createAdNetworkAdapter({
    applovinMax: { sdkKey: '   ', rewardedAdUnitId: 'fake-max-rew' },
    admob: { rewardedAdUnitId: '' },
    unityAds: { gameId: '', rewardedAdUnitId: 'fake-unity-rew' },
  }), null);
  assert.equal(adsMod.attachAdNetworkProvider({ admob: {} }), null);
  assert.equal(globalThis.ongameAdsAdapter, undefined);

  // Web fake mode with empty provider config still uses confirmation dialog as before
  let confirmed = 0;
  const webAds = adsMod.createFakeAds(baseConfig, {
    storage: memoryStorage(),
    isNative: () => false,
    confirm: async () => { confirmed += 1; return true; },
    provider: { applovinMax: { sdkKey: '' }, admob: {}, unityAds: {} },
  });
  assert.equal(webAds.rewardedReady('revive'), true);
  assert.equal(await webAds.showRewarded('revive'), true);
  assert.equal(confirmed, 1);

  // Native with no keys fails closed as before
  const nativeAds = adsMod.createFakeAds(baseConfig, {
    storage: memoryStorage(),
    isNative: () => true,
    confirm: async () => true,
    provider: { applovinMax: {}, admob: {}, unityAds: {} },
  });
  assert.equal(nativeAds.rewardedReady('revive'), false);
  assert.equal(await nativeAds.showRewarded('revive'), false);
});

test('all three providers are clean no-ops on web and never invoke native plugins', async () => {
  delete globalThis.ongameAdsAdapter;
  let pluginTouched = 0;
  const untouchedPlugin = new Proxy({}, {
    get() {
      pluginTouched += 1;
      throw new Error('plugin should not be called on web');
    },
  });

  const providers = [
    adsMod.createAppLovinMaxAdapter({
      sdkKey: 'fake-max-sdk-key',
      rewardedAdUnitId: 'fake-max-rew',
      interstitialAdUnitId: 'fake-max-int',
      platform: 'web',
      plugin: untouchedPlugin,
    }),
    adsMod.createAdMobAdapter({
      rewardedAdUnitId: 'fake-admob-rew',
      interstitialAdUnitId: 'fake-admob-int',
      platform: 'web',
      plugin: untouchedPlugin,
    }),
    adsMod.createUnityAdsAdapter({
      gameId: 'fake-unity-game',
      rewardedAdUnitId: 'fake-unity-rew',
      interstitialAdUnitId: 'fake-unity-int',
      platform: 'web',
      plugin: untouchedPlugin,
    }),
  ];

  for (const adapter of providers) {
    assert.equal(adapter.supportedOnWeb, false);
    assert.equal(adapter.configured, true);
    const init = await adapter.initialize();
    assert.deepEqual(init, { initialized: false, provider: adapter.provider, reason: 'web_unsupported' });
    assert.equal(adapter.isInitialized(), false);
    assert.equal(adapter.rewardedReady('revive'), false);
    assert.equal(adapter.interstitialReady('level_complete'), false);
    assert.equal(adapter.privacyOptionsRequired(), false);
    await adapter.preload('all');
    await adapter.showPrivacyOptions();

    let opened = 0;
    let paid = 0;
    const observer = { opened: () => { opened += 1; }, paid: () => { paid += 1; } };
    assert.deepEqual(await adapter.showRewarded('revive', observer), { closed: 'failed' });
    assert.deepEqual(await adapter.showInterstitial('level_complete', observer), { closed: 'failed' });
    assert.equal(opened, 0);
    assert.equal(paid, 0);
    adapter.dispose();
  }
  assert.equal(pluginTouched, 0);

  // attachAdNetworkProvider on web returns the clean no-op adapter without touching globalThis.ongameAdsAdapter
  const attached = adsMod.attachAdNetworkProvider({
    platform: 'web',
    admob: { rewardedAdUnitId: 'fake-admob-rew' },
  });
  assert.equal(attached?.provider, 'admob');
  assert.equal(attached?.supportedOnWeb, false);
  assert.equal(globalThis.ongameAdsAdapter, undefined);

  // createFakeAds ignores supportedOnWeb: false adapters on web so web preview still works
  let webConfirmed = 0;
  const webAds = adsMod.createFakeAds(baseConfig, {
    storage: memoryStorage(),
    isNative: () => false,
    adAdapter: attached,
    confirm: async () => { webConfirmed += 1; return true; },
  });
  assert.equal(await webAds.showRewarded('revive'), true);
  assert.equal(webConfirmed, 1);
});

test('AppLovin MAX adapter handles Cordova init, rewarded completion, early dismiss, late revenue, and ad rules', async () => {
  const hub = createEventHub();
  const loadedCalls = [];
  const showCalls = [];
  let initKeySeen = null;
  let consentSet = null;

  const plugin = {
    initialize(sdkKey, cb) {
      initKeySeen = sdkKey;
      queueMicrotask(() => cb({}));
    },
    setHasUserConsent(value) { consentSet = value; },
    loadRewardedAd(unitId) { loadedCalls.push(['rewarded', unitId]); },
    loadInterstitial(unitId) { loadedCalls.push(['interstitial', unitId]); },
    showRewardedAd(unitId, placement) { showCalls.push(['rewarded', unitId, placement]); },
    showInterstitial(unitId, placement) { showCalls.push(['interstitial', unitId, placement]); },
  };

  const adapter = adsMod.createAppLovinMaxAdapter({
    sdkKey: 'fake-max-sdk-key',
    rewardedAdUnitId: 'fake-max-rew',
    rewardedUnitIds: { double: 'fake-max-rew-double' },
    interstitialAdUnitId: 'fake-max-int',
    hasUserConsent: true,
    platform: 'ios',
    plugin,
    eventTarget: hub,
  });

  const init = await adapter.initialize();
  assert.deepEqual(init, { initialized: true, provider: 'applovin_max', reason: 'ok' });
  assert.equal(initKeySeen, 'fake-max-sdk-key');
  assert.equal(consentSet, true);
  assert.deepEqual(loadedCalls, [
    ['rewarded', 'fake-max-rew'],
    ['rewarded', 'fake-max-rew-double'],
    ['interstitial', 'fake-max-int'],
  ]);

  let clock = 1_000_000;
  const ads = adsMod.createFakeAds(baseConfig, {
    storage: memoryStorage(),
    isNative: () => true,
    now: () => clock,
    adAdapter: adapter,
  });
  ads.monetization.recordSessionStart();

  // Not ready until loaded event arrives
  assert.equal(ads.rewardedReady('revive'), false);
  hub.emit('OnRewardedAdLoadedEvent', { adUnitId: 'fake-max-rew' });
  assert.equal(ads.rewardedReady('revive'), true);

  // Shared placement level rule still blocks `double` before level 5 even when loaded
  hub.emit('OnRewardedAdLoadedEvent', { adUnitId: 'fake-max-rew-double' });
  assert.equal(ads.rewardedReady('double'), false);
  ads.setLevel(5);
  assert.equal(ads.rewardedReady('double'), true);

  // Rewarded ad with negative MAX revenue (-1) followed by real revenue emits paid once and grants reward
  const rewPromise = ads.showRewarded('revive');
  hub.emit('OnRewardedAdDisplayedEvent', { adUnitId: 'fake-max-rew', revenue: -1, networkName: 'Meta' });
  hub.emit('OnRewardedAdReceivedRewardEvent', { adUnitId: 'fake-max-rew', revenue: 0.042, networkName: 'Meta' });
  hub.emit('OnRewardedAdHiddenEvent', { adUnitId: 'fake-max-rew', revenue: 0.042, networkName: 'Meta' });
  assert.equal(await rewPromise, true);
  assert.deepEqual(showCalls[0], ['rewarded', 'fake-max-rew', 'revive']);

  // Reload triggered after close; early dismiss without ReceivedReward pays NO reward
  assert.deepEqual(loadedCalls[loadedCalls.length - 1], ['rewarded', 'fake-max-rew']);
  hub.emit('OnRewardedAdLoadedEvent', { adUnitId: 'fake-max-rew' });
  const dismissedPromise = ads.showRewarded('revive');
  hub.emit('OnRewardedAdDisplayedEvent', { adUnitId: 'fake-max-rew', revenue: -1 });
  hub.emit('OnRewardedAdHiddenEvent', { adUnitId: 'fake-max-rew', revenue: -1 });
  assert.equal(await dismissedPromise, false);

  // Interstitial with late OnInterstitialAdRevenuePaidEvent after Hidden (advance past shared cooldown)
  clock += 300_000;
  hub.emit('OnInterstitialLoadedEvent', { adUnitId: 'fake-max-int' });
  const intPromise = ads.showInterstitial('level_complete');
  hub.emit('OnInterstitialDisplayedEvent', { adUnitId: 'fake-max-int', revenue: -1, networkName: 'AppLovin' });
  hub.emit('OnInterstitialHiddenEvent', { adUnitId: 'fake-max-int', revenue: -1, networkName: 'AppLovin' });
  await intPromise;
  hub.emit('OnInterstitialAdRevenuePaidEvent', { adUnitId: 'fake-max-int', revenue: 0.015, networkName: 'AppLovin' });

  const events = await ads.monetization.flushFeedback();
  const revenues = events.filter((e) => e.type === 'ad_revenue');
  assert.equal(revenues.length, 2);
  assert.equal(revenues[0].amount, 0.042);
  assert.equal(revenues[0].currency, 'USD');
  assert.equal(revenues[0].network, 'Meta');
  assert.equal(revenues[1].amount, 0.015);
  assert.equal(revenues[1].currency, 'USD');
  assert.equal(revenues[1].network, 'AppLovin');
  assert.ok(revenues[1].exposureId, 'late revenue attaches to interstitial exposureId');

  // No Ads still blocks interstitials and rewarded ads through the shared rules
  clock += 300_000;
  ads.monetization.setNoAds(true);
  hub.emit('OnInterstitialLoadedEvent', { adUnitId: 'fake-max-int' });
  const beforeShows = showCalls.length;
  await ads.showInterstitial('level_complete');
  assert.equal(showCalls.length, beforeShows);

  adapter.dispose();
  assert.equal(hub.activeCount(), 0);
});

test('AdMob adapter handles prepare/show, valueMicros currency conversion, early dismiss, UMP privacy options, and dispose', async () => {
  const hub = createEventHub();
  const prepared = [];
  let privacyFormOpened = 0;
  let consentStatus = 'REQUIRED';

  const plugin = {
    addListener: (name, fn) => hub.addListener(name, fn),
    async initialize() {},
    async prepareRewardVideoAd(opts) { prepared.push(['rewarded', opts.adId]); },
    async prepareInterstitial(opts) { prepared.push(['interstitial', opts.adId]); },
    async showRewardVideoAd() {},
    async showInterstitial() {},
    async requestConsentInfo() { return { privacyOptionsRequirementStatus: consentStatus }; },
    async showPrivacyOptionsForm() { privacyFormOpened += 1; consentStatus = 'NOT_REQUIRED'; },
  };

  const adapter = adsMod.createAdMobAdapter({
    rewardedAdUnitId: { ios: 'fake-admob-ios-rew', android: 'fake-admob-and-rew' },
    interstitialAdUnitId: { ios: 'fake-admob-ios-int', android: 'fake-admob-and-int' },
    checkPrivacyOptions: true,
    platform: 'android',
    plugin,
  });

  const init = await adapter.initialize();
  assert.deepEqual(init, { initialized: true, provider: 'admob', reason: 'ok' });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(prepared, [
    ['rewarded', 'fake-admob-and-rew'],
    ['interstitial', 'fake-admob-and-int'],
  ]);

  let clock = 1_000_000;
  const ads = adsMod.createFakeAds(baseConfig, {
    storage: memoryStorage(),
    isNative: () => true,
    now: () => clock,
    adAdapter: adapter,
  });
  ads.monetization.recordSessionStart();
  ads.setLevel(5);

  // Privacy options flow without any auto-prompt
  assert.equal(ads.privacyOptionsRequired(), true);
  assert.equal(privacyFormOpened, 0);
  await ads.showPrivacyOptions();
  assert.equal(privacyFormOpened, 1);
  assert.equal(ads.privacyOptionsRequired(), false);

  // Rewarded ad with EUR valueMicros impression arriving after dismiss
  assert.equal(ads.rewardedReady('revive'), true);
  const rewPromise = ads.showRewarded('revive');
  hub.emit('onRewardedVideoAdShowed');
  hub.emit('onRewardedVideoAdReward', { type: 'coins', amount: 1 });
  hub.emit('onRewardedVideoAdDismissed');
  assert.equal(await rewPromise, true);
  hub.emit('onRewardedVideoAdImpression', {
    adUnitId: 'fake-admob-and-rew',
    valueMicros: 32500,
    currencyCode: 'EUR',
    networkName: 'AdMob',
  });

  // Wait for auto-reload, then test dismissed-without-reward pays nothing
  await new Promise((r) => setTimeout(r, 0));
  const aborted = ads.showRewarded('revive');
  hub.emit('onRewardedVideoAdShowed');
  hub.emit('onRewardedVideoAdDismissed');
  assert.equal(await aborted, false);

  // Interstitial with USD valueMicros (advance past shared cooldown)
  clock += 300_000;
  const intPromise = ads.showInterstitial('level_complete');
  hub.emit('interstitialAdShowed');
  hub.emit('interstitialAdImpression', {
    adUnitId: 'fake-admob-and-int',
    valueMicros: 12000,
    currencyCode: 'USD',
    networkName: 'AdMob',
  });
  hub.emit('interstitialAdDismissed');
  await intPromise;

  const events = await ads.monetization.flushFeedback();
  const revenues = events.filter((e) => e.type === 'ad_revenue');
  assert.equal(revenues.length, 2);
  assert.equal(revenues[0].amount, 0.0325);
  assert.equal(revenues[0].currency, 'EUR');
  assert.ok(revenues[0].exposureId);
  assert.equal(revenues[1].amount, 0.012);
  assert.equal(revenues[1].currency, 'USD');

  adapter.dispose();
  assert.equal(hub.activeCount(), 0);
  assert.ok(hub.removedCount() > 0);
});

test('Unity Ads adapter enforces COMPLETED for rewarded, accepts SKIPPED for interstitial, and handles single-slot loadAds', async () => {
  const hub = createEventHub();
  const initArgs = [];
  const loadArgs = [];
  const showArgs = [];

  const plugin = {
    addListener: (name, fn) => hub.addListener(name, fn),
    async initAds(opts) {
      initArgs.push(opts);
      queueMicrotask(() => hub.emit('initialized'));
    },
    async loadAds(opts) {
      loadArgs.push(opts.adUnitId);
      // @openanime/capacitor-plugin-unityads emits adLoaded with null payload
      queueMicrotask(() => hub.emit('adLoaded', null));
    },
    async displayAd(opts) {
      showArgs.push(opts?.adUnitId);
    },
  };

  const adapter = adsMod.createUnityAdsAdapter({
    gameId: { ios: 'fake-unity-ios', android: 'fake-unity-and' },
    rewardedAdUnitId: { ios: 'Rewarded_iOS', android: 'Rewarded_Android' },
    interstitialAdUnitId: { ios: 'Interstitial_iOS', android: 'Interstitial_Android' },
    testMode: true,
    platform: 'ios',
    plugin,
  });

  const init = await adapter.initialize();
  assert.deepEqual(init, { initialized: true, provider: 'unity_ads', reason: 'ok' });
  assert.deepEqual(initArgs, [{ unityGameId: 'fake-unity-ios', testMode: true }]);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(loadArgs, ['Rewarded_iOS']);

  let clock = 1_000_000;
  const ads = adsMod.createFakeAds(baseConfig, {
    storage: memoryStorage(),
    isNative: () => true,
    now: () => clock,
    adAdapter: adapter,
  });
  ads.monetization.recordSessionStart();
  ads.setLevel(5);

  // Rewarded COMPLETED pays out
  assert.equal(ads.rewardedReady('revive'), true);
  const completedPromise = ads.showRewarded('revive');
  hub.emit('adShowStart');
  hub.emit('adShown', { state: 'COMPLETED' });
  assert.equal(await completedPromise, true);

  // Wait for reload; rewarded SKIPPED pays nothing
  await new Promise((r) => setTimeout(r, 0));
  const skippedPromise = ads.showRewarded('revive');
  hub.emit('adShowStart');
  hub.emit('adShown', { state: 'SKIPPED' });
  assert.equal(await skippedPromise, false);

  // Explicit interstitial preload on single-slot plugin closes cleanly on SKIPPED
  clock += 300_000;
  await adapter.preload('interstitial');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(adapter.interstitialReady('level_complete'), true);
  assert.equal(adapter.rewardedReady('revive'), true);
  const intPromise = ads.showInterstitial('level_complete');
  hub.emit('adShowStart');
  hub.emit('adShown', { state: 'SKIPPED' });
  await intPromise;
  const events = await ads.monetization.flushFeedback();
  assert.ok(events.some((e) => e.type === 'ad_impression' && e.format === 'interstitial' && e.placement === 'level_complete'));
  assert.ok(events.some((e) => e.type === 'ad_exposure' && e.format === 'interstitial' && e.completed === true));
  assert.deepEqual(showArgs, ['Rewarded_iOS', 'Rewarded_iOS', 'Interstitial_iOS']);

  adapter.dispose();
  assert.equal(hub.activeCount(), 0);
});

test('multi-provider selection follows key presence and priority, and never logs keys', async () => {
  delete globalThis.ongameAdsAdapter;
  const logs = [];
  const origLog = console.log;
  const origWarn = console.warn;
  const origError = console.error;
  console.log = (...args) => logs.push(args.join(' '));
  console.warn = (...args) => logs.push(args.join(' '));
  console.error = (...args) => logs.push(args.join(' '));

  try {
    // Only Unity Ads has a key -> picks unity_ads
    const onlyUnity = adsMod.createAdNetworkAdapter({
      platform: 'ios',
      applovinMax: { sdkKey: '' },
      admob: {},
      unityAds: { gameId: 'secret-unity-game-id', rewardedAdUnitId: 'secret-unity-unit' },
    });
    assert.equal(onlyUnity?.provider, 'unity_ads');

    // All three have keys -> default priority picks applovin_max; custom priority picks admob
    const multi = {
      platform: 'android',
      applovinMax: { sdkKey: 'secret-max-key', rewardedAdUnitId: 'secret-max-unit' },
      admob: { rewardedAdUnitId: 'secret-admob-unit' },
      unityAds: { gameId: 'secret-unity-id', rewardedAdUnitId: 'secret-unity-unit' },
    };
    assert.equal(adsMod.createAdNetworkAdapter(multi)?.provider, 'applovin_max');
    assert.equal(
      adsMod.createAdNetworkAdapter({ ...multi, priority: ['admob', 'unity_ads', 'applovin_max'] })?.provider,
      'admob',
    );

    // Android-only priority-1 provider falls through to iOS priority-2 provider on iOS
    const platformFallback = adsMod.createAdNetworkAdapter({
      platform: 'ios',
      applovinMax: { sdkKey: { android: 'secret-and-key' }, rewardedAdUnitId: { android: 'secret-and-rew' } },
      admob: { rewardedAdUnitId: { ios: 'secret-ios-rew' } },
    });
    assert.equal(platformFallback?.provider, 'admob');

    // attachAdNetworkProvider attaches onto globalThis.ongameAdsAdapter on native
    const attached = adsMod.attachAdNetworkProvider(
      { ...multi, priority: ['admob'] },
      { autoInitialize: false },
    );
    assert.equal(attached?.provider, 'admob');
    assert.equal(globalThis.ongameAdsAdapter, attached);

    // Trigger init failure when plugin is missing -> still logs zero keys
    const missing = await attached.initialize();
    assert.deepEqual(missing, { initialized: false, provider: 'admob', reason: 'plugin_missing' });
  } finally {
    console.log = origLog;
    console.warn = origWarn;
    console.error = origError;
    delete globalThis.ongameAdsAdapter;
  }

  const allLogs = logs.join('\n');
  assert.equal(allLogs.includes('secret-'), false);
});

test('AppLovin MAX applies privacy flags before initialize and correlates late revenue across successive shows', async () => {
  const hub = createEventHub();
  const callOrder = [];
  const plugin = {
    setHasUserConsent(value) { callOrder.push(['consent', value]); },
    setDoNotSell(value) { callOrder.push(['doNotSell', value]); },
    setMuted(value) { callOrder.push(['muted', value]); },
    initialize(sdkKey, cb) {
      callOrder.push(['initialize', sdkKey]);
      queueMicrotask(() => cb({}));
    },
    loadRewardedAd() {},
    showRewardedAd() {},
  };

  const adapter = adsMod.createAppLovinMaxAdapter({
    sdkKey: 'fake-max-sdk-key',
    rewardedAdUnitId: 'fake-max-rew',
    hasUserConsent: false,
    doNotSell: true,
    muted: true,
    platform: 'ios',
    plugin,
    eventTarget: hub,
  });

  await adapter.initialize();
  assert.deepEqual(callOrder, [
    ['consent', false],
    ['doNotSell', true],
    ['muted', true],
    ['initialize', 'fake-max-sdk-key'],
  ]);

  const paidA = [];
  const paidB = [];
  hub.emit('OnRewardedAdLoadedEvent', { adUnitId: 'fake-max-rew' });
  const showA = adapter.showRewarded('revive', { opened: () => {}, paid: (p) => paidA.push(p) });
  hub.emit('OnRewardedAdDisplayedEvent', { adUnitId: 'fake-max-rew', impressionId: 'imp-A', revenue: -1 });
  hub.emit('OnRewardedAdReceivedRewardEvent', { adUnitId: 'fake-max-rew', impressionId: 'imp-A', revenue: -1 });
  hub.emit('OnRewardedAdHiddenEvent', { adUnitId: 'fake-max-rew', impressionId: 'imp-A', revenue: -1 });
  assert.deepEqual(await showA, { closed: 'completed' });

  // Start show B on the same adUnitId while show A is unpaid; verify repeated imp-B revenue events
  // never misattribute to imp-A, and imp-A's own late revenue still lands on show A.
  hub.emit('OnRewardedAdLoadedEvent', { adUnitId: 'fake-max-rew' });
  const showB = adapter.showRewarded('revive', { opened: () => {}, paid: (p) => paidB.push(p) });
  hub.emit('OnRewardedAdDisplayedEvent', { adUnitId: 'fake-max-rew', impressionId: 'imp-B', revenue: 0.02, networkName: 'AppLovin' });
  hub.emit('OnRewardedAdReceivedRewardEvent', { adUnitId: 'fake-max-rew', impressionId: 'imp-B', revenue: 0.02, networkName: 'AppLovin' });
  hub.emit('OnRewardedAdHiddenEvent', { adUnitId: 'fake-max-rew', impressionId: 'imp-B', revenue: 0.02, networkName: 'AppLovin' });
  assert.deepEqual(await showB, { closed: 'completed' });
  hub.emit('OnRewardedAdRevenuePaidEvent', {
    adUnitId: 'fake-max-rew',
    impressionId: 'imp-B',
    revenue: 0.02,
    networkName: 'AppLovin',
  });
  // Show A must still have zero payments from imp-B's repeated callbacks
  assert.deepEqual(paidA, []);

  // Now imp-A's true late revenue arrives and lands on show A
  hub.emit('OnRewardedAdRevenuePaidEvent', {
    adUnitId: 'fake-max-rew',
    impressionId: 'imp-A',
    revenue: 0.05,
    networkName: 'Meta',
  });

  assert.deepEqual(paidA, [{ amount: 0.05, currency: 'USD', network: 'Meta' }]);
  assert.deepEqual(paidB, [{ amount: 0.02, currency: 'USD', network: 'AppLovin' }]);
  adapter.dispose();
});

test('Unity Ads works through a Capacitor Proxy and switches single-slot interstitial and alternate rewarded units on demand', async () => {
  const hub = createEventHub();
  const proxyCalls = [];
  // Mimic Capacitor's registerPlugin Proxy: every unknown property returns an async function
  // rejecting with UNIMPLEMENTED, while the real plugin implements initAds/loadAds/displayAd.
  const capacitorProxy = new Proxy({}, {
    get(_target, prop) {
      if (prop === 'then') return undefined;
      if (prop === 'addListener') return (name, fn) => hub.addListener(name, fn);
      return async (opts) => {
        proxyCalls.push([String(prop), opts]);
        if (prop === 'initAds') {
          queueMicrotask(() => hub.emit('initialized'));
          return;
        }
        if (prop === 'loadAds') {
          queueMicrotask(() => hub.emit('adLoaded', null));
          return;
        }
        if (prop === 'displayAd') return;
        const err = new Error(`"${String(prop)}" is not implemented`);
        err.code = 'UNIMPLEMENTED';
        throw err;
      };
    },
  });

  const adapter = adsMod.createUnityAdsAdapter({
    gameId: 'fake-unity-ios',
    rewardedAdUnitId: 'Rewarded_iOS',
    rewardedUnitIds: { double: 'Rewarded_Double_iOS' },
    interstitialAdUnitId: 'Interstitial_iOS',
    platform: 'ios',
    plugin: capacitorProxy,
  });

  const init = await adapter.initialize();
  assert.deepEqual(init, { initialized: true, provider: 'unity_ads', reason: 'ok' });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(proxyCalls, [
    ['initAds', { unityGameId: 'fake-unity-ios', testMode: false }],
    ['loadAds', { adUnitId: 'Rewarded_iOS' }],
  ]);

  // Alternate rewarded placement is reachable on demand
  assert.equal(adapter.rewardedReady('double'), true);
  const dblPromise = adapter.showRewarded('double', { opened: () => {}, paid: () => {} });
  await new Promise((r) => setTimeout(r, 0));
  hub.emit('adShowStart');
  hub.emit('adShown', { state: 'COMPLETED' });
  assert.deepEqual(await dblPromise, { closed: 'completed' });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(proxyCalls.slice(2), [
    ['loadAds', { adUnitId: 'Rewarded_Double_iOS' }],
    ['displayAd', { adUnitId: 'Rewarded_Double_iOS' }],
    ['loadAds', { adUnitId: 'Rewarded_iOS' }],
  ]);

  // Interstitial is reachable on demand without explicit preload('interstitial')
  assert.equal(adapter.interstitialReady('level_complete'), true);
  let opened = 0;
  const intPromise = adapter.showInterstitial('level_complete', {
    opened: () => { opened += 1; },
    paid: () => {},
  });
  await new Promise((r) => setTimeout(r, 0));
  hub.emit('adShowStart');
  hub.emit('adShown', { state: 'SKIPPED' });
  assert.deepEqual(await intPromise, { closed: 'completed' });
  assert.equal(opened, 1);

  await new Promise((r) => setTimeout(r, 0));
  // Verified sequence: loadAds(Interstitial) -> displayAd(Interstitial) -> reload primary Rewarded
  assert.deepEqual(proxyCalls.slice(5), [
    ['loadAds', { adUnitId: 'Interstitial_iOS' }],
    ['displayAd', { adUnitId: 'Interstitial_iOS' }],
    ['loadAds', { adUnitId: 'Rewarded_iOS' }],
  ]);
  adapter.dispose();

  // Proxy whose native bridge implements multi-slot initialize/load/show falls back on UNIMPLEMENTED
  const multiCalls = [];
  const multiHub = createEventHub();
  const multiProxy = new Proxy({}, {
    get(_target, prop) {
      if (prop === 'then') return undefined;
      if (prop === 'addListener') return (name, fn) => multiHub.addListener(name, fn);
      return async (opts) => {
        multiCalls.push([String(prop), opts]);
        if (prop === 'initialize') return;
        if (prop === 'load') {
          queueMicrotask(() => multiHub.emit('adLoaded', { adUnitId: opts.adUnitId }));
          return;
        }
        if (prop === 'show') return;
        const err = new Error('not implemented');
        err.code = 'UNIMPLEMENTED';
        throw err;
      };
    },
  });
  const multiAdapter = adsMod.createUnityAdsAdapter({
    gameId: 'fake-unity-and',
    rewardedAdUnitId: 'Rewarded_Android',
    interstitialAdUnitId: 'Interstitial_Android',
    platform: 'android',
    plugin: multiProxy,
  });
  assert.deepEqual(await multiAdapter.initialize(), { initialized: true, provider: 'unity_ads', reason: 'ok' });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(multiAdapter.rewardedReady('revive'), true);
  assert.equal(multiAdapter.interstitialReady('level_complete'), true);
  assert.ok(multiCalls.some(([fn]) => fn === 'initialize'));
  assert.ok(multiCalls.some(([fn, opts]) => fn === 'load' && opts?.adUnitId === 'Interstitial_Android'));
  multiAdapter.dispose();
});

test('AdMob honors canRequestAds, switches alternate placement units, isolates stale init after re-init, and skips duplicate attach init', async () => {
  const hub = createEventHub();
  const prepared = [];
  const shown = [];
  let resolveFirstInit;
  let initCalls = 0;

  const plugin = {
    addListener: (name, fn) => hub.addListener(name, fn),
    initialize() {
      initCalls += 1;
      if (initCalls === 1) return new Promise((resolve) => { resolveFirstInit = resolve; });
      return Promise.resolve();
    },
    async prepareRewardVideoAd(opts) { prepared.push(opts.adId); },
    async showRewardVideoAd(opts) { shown.push(opts.adId); },
  };

  // 1) dispose() + second initialize() before first initialize() resolves does not clobber session 2
  const adapter = adsMod.createAdMobAdapter({
    rewardedAdUnitId: 'unit-default',
    rewardedUnitIds: { double: 'unit-double' },
    platform: 'android',
    plugin,
  });
  const firstInit = adapter.initialize();
  await new Promise((r) => setTimeout(r, 0));
  adapter.dispose();
  const secondInit = await adapter.initialize();
  assert.deepEqual(secondInit, { initialized: true, provider: 'admob', reason: 'ok' });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(adapter.rewardedReady('revive'), true);

  // Now resolve the stale first init — session 2's listeners and prepared state must stay intact!
  resolveFirstInit();
  assert.deepEqual(await firstInit, { initialized: false, provider: 'admob', reason: 'init_failed' });
  assert.equal(adapter.isInitialized(), true);
  assert.equal(adapter.rewardedReady('revive'), true);
  assert.ok(hub.activeCount() > 0);

  // 2) Single-slot tracking per format: preload prepares primary unit only, and showing an alternate
  // mapped placement ('double') switches the slot on demand and reloads primary afterwards.
  assert.deepEqual(prepared, ['unit-default']);
  assert.equal(adapter.rewardedReady('double'), true);
  const dblShow = adapter.showRewarded('double', { opened: () => {}, paid: () => {} });
  await new Promise((r) => setTimeout(r, 0));
  hub.emit('onRewardedVideoAdShowed');
  hub.emit('onRewardedVideoAdReward', { type: 'coins', amount: 1 });
  hub.emit('onRewardedVideoAdDismissed');
  assert.deepEqual(await dblShow, { closed: 'completed' });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(prepared, ['unit-default', 'unit-double', 'unit-default']);
  assert.deepEqual(shown, ['unit-double']);
  adapter.dispose();

  // 3) UMP canRequestAds: false blocks preloading until showPrivacyOptions() grants eligibility
  const consentPrepared = [];
  let canRequest = false;
  const consentPlugin = {
    addListener: (name, fn) => hub.addListener(name, fn),
    async initialize() {},
    async requestConsentInfo() {
      return {
        canRequestAds: canRequest,
        privacyOptionsRequirementStatus: canRequest ? 'NOT_REQUIRED' : 'REQUIRED',
      };
    },
    async showPrivacyOptionsForm() { canRequest = true; },
    async prepareRewardVideoAd(opts) { consentPrepared.push(opts.adId); },
    async showRewardVideoAd() {},
  };
  const gatedAdmob = adsMod.createAdMobAdapter({
    rewardedAdUnitId: 'unit-gated',
    checkPrivacyOptions: true,
    platform: 'android',
    plugin: consentPlugin,
  });
  await gatedAdmob.initialize();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(consentPrepared, []);
  assert.equal(gatedAdmob.rewardedReady('revive'), false);
  await gatedAdmob.showPrivacyOptions();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(consentPrepared, ['unit-gated']);
  assert.equal(gatedAdmob.rewardedReady('revive'), true);
  gatedAdmob.dispose();

  // 4) attachAdNetworkProvider skips initialize() when an existing adapter already wins
  let secondInitCalled = 0;
  const existing = {
    rewardedReady: () => false,
    interstitialReady: () => false,
    showRewarded: async () => ({ closed: 'failed' }),
    showInterstitial: async () => ({ closed: 'failed' }),
  };
  globalThis.ongameAdsAdapter = existing;
  try {
    adsMod.attachAdNetworkProvider({
      provider: 'admob',
      rewardedAdUnitId: 'unit-default',
      platform: 'android',
      plugin: {
        async initialize() { secondInitCalled += 1; },
      },
    });
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(globalThis.ongameAdsAdapter, existing);
    assert.equal(secondInitCalled, 0);
  } finally {
    delete globalThis.ongameAdsAdapter;
  }

  // 5) Rejected requestConsentInfo() fails closed (zero prepare calls)
  const failedConsentPrepared = [];
  const failedConsentAdmob = adsMod.createAdMobAdapter({
    rewardedAdUnitId: 'unit-err-consent',
    checkPrivacyOptions: true,
    platform: 'android',
    plugin: {
      addListener: (name, fn) => hub.addListener(name, fn),
      async initialize() {},
      async requestConsentInfo() { throw new Error('network error'); },
      async prepareRewardVideoAd(opts) { failedConsentPrepared.push(opts.adId); },
      async showRewardVideoAd() {},
    },
  });
  await failedConsentAdmob.initialize();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(failedConsentPrepared, []);
  assert.equal(failedConsentAdmob.rewardedReady('revive'), false);
  failedConsentAdmob.dispose();

  // 6) Rejected async addListener falls back to promise completion instead of hanging
  const noListenerAdmob = adsMod.createAdMobAdapter({
    rewardedAdUnitId: 'unit-promise-fallback',
    platform: 'android',
    plugin: {
      addListener() { return Promise.reject(new Error('bridge unavailable')); },
      async initialize() {},
      async prepareRewardVideoAd() {},
      async showRewardVideoAd() { return { type: 'coins', amount: 1 }; },
    },
  });
  await noListenerAdmob.initialize();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(
    await noListenerAdmob.showRewarded('revive', { opened: () => {}, paid: () => {} }),
    { closed: 'completed' },
  );
  noListenerAdmob.dispose();

  // 7) Standalone Cordova platform detection attaches AppLovin MAX without Capacitor
  globalThis.cordova = { platformId: 'ios' };
  try {
    const cordovaAdapter = adsMod.attachAdNetworkProvider(
      { applovinMax: { sdkKey: 'fake-cordova-key', rewardedAdUnitId: 'fake-cordova-rew' } },
      { autoInitialize: false },
    );
    assert.equal(cordovaAdapter?.provider, 'applovin_max');
    assert.equal(globalThis.ongameAdsAdapter, cordovaAdapter);
  } finally {
    delete globalThis.cordova;
    delete globalThis.ongameAdsAdapter;
  }
});

test('AppLovin MAX ignores a late show rejection while the next rewarded ad plays', async (t) => {
  const hub = createEventHub();
  const ad = { adUnitId: 'fake-max-rew' };
  const first = Promise.withResolvers();
  let calls = 0;
  const adapter = adsMod.createAppLovinMaxAdapter({
    sdkKey: 'fake-max-sdk-key',
    rewardedAdUnitId: ad.adUnitId,
    platform: 'ios',
    eventTarget: hub,
    plugin: {
      initialize(key, cb) { cb({}); },
      loadRewardedAd() {},
      showRewardedAd() { return ++calls === 1 ? first.promise : Promise.resolve(); },
    },
  });
  t.after(() => adapter.dispose());
  await adapter.initialize();
  const observer = { opened() {}, paid() {} };
  hub.emit('OnRewardedAdLoadedEvent', ad);
  const a = adapter.showRewarded('revive', observer);
  hub.emit('OnRewardedAdFailedToDisplayEvent', ad);
  assert.deepEqual(await a, { closed: 'failed' });

  hub.emit('OnRewardedAdLoadedEvent', ad);
  const b = adapter.showRewarded('revive', observer);
  hub.emit('OnRewardedAdDisplayedEvent', ad);
  assert.equal(calls, 2);
  first.reject(new Error('late failure'));
  await Promise.resolve();
  hub.emit('OnRewardedAdReceivedRewardEvent', ad);
  hub.emit('OnRewardedAdHiddenEvent', ad);
  assert.deepEqual(await b, { closed: 'completed' });
});
