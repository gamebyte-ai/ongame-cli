/**
 * Install attribution seam with 2 providers: Adjust and AppsFlyer.
 *
 * A game picks one provider by supplying its key at runtime (never in config files,
 * code, logs, or comments). Without a key, every call is a clean no-op and the game
 * behaves as before.
 *
 * Platform support:
 * - Adjust: web (`@adjustcom/adjust-web-sdk`, purchases + attribution; no web ad-revenue API)
 *   and Capacitor (`com.adjust.sdk` v5, purchases + ad revenue + attribution).
 * - AppsFlyer: Capacitor (`appsflyer-capacitor-plugin` v7, purchases + ad revenue + attribution).
 *   AppsFlyer has no browser-game web attribution SDK, so web runs are a clean no-op.
 *
 * Revenue forwarding consumes the existing SDK feedback events (`purchase_event`,
 * `ad_revenue`, and legacy `ad_impression` with real revenue) with deduplication,
 * real-only filtering, and analytics consent gating.
 */

export type AttributionProvider = 'adjust' | 'appsflyer' | 'noop';
export type AttributionPlatform = 'web' | 'capacitor';
export type AttributionEnvironment = 'sandbox' | 'production';
export type AttributionConsent = 'granted' | 'denied' | 'unknown';

export type AttributionInactiveReason =
  | 'no-key'
  | 'no-web-sdk'
  | 'sdk-not-loaded'
  | 'consent-pending'
  | 'consent-denied'
  | 'init-failed';

export interface InstallAttribution {
  provider: Exclude<AttributionProvider, 'noop'>;
  network?: string;
  campaign?: string;
  adgroup?: string;
  creative?: string;
  trackerToken?: string;
  trackerName?: string;
  isOrganic?: boolean;
}

export interface AttributionStatus {
  provider: AttributionProvider;
  active: boolean;
  initialized: boolean;
  platform: AttributionPlatform;
  consent: AttributionConsent;
  reason?: AttributionInactiveReason;
  attribution: InstallAttribution | null;
}

export type AttributionRejectReason =
  | 'inactive'
  | 'consent-pending'
  | 'consent-denied'
  | 'non-real-revenue'
  | 'invalid-revenue'
  | 'duplicate'
  | 'missing-purchase-token'
  | 'ad-revenue-unsupported-on-web'
  | 'ignored-event-type'
  | 'provider-error';

export interface AttributionForwardResult {
  forwarded: boolean;
  provider: AttributionProvider;
  reason?: AttributionRejectReason;
}

export interface PurchaseAttributionInput {
  transactionId: string;
  sku: string;
  amount: number;
  currency: string;
  productKind?: 'consumable' | 'entitlement';
  /** Optional Adjust event token override for this purchase. */
  eventToken?: string;
  revenueSource?: 'real' | 'fake';
  test?: boolean;
}

export interface AdRevenueAttributionInput {
  eventId?: string;
  exposureId?: string;
  amount: number;
  currency: string;
  network?: string;
  mediation?: string;
  placement?: string;
  format?: 'interstitial' | 'rewarded' | string;
  adUnit?: string;
  revenueSource?: 'real' | 'fake';
}

/** Subset of existing SDK `MonetizationFeedbackEvent` shapes consumed by attribution. */
export interface SdkFeedbackEventLike {
  type: string;
  eventId?: string;
  exposureId?: string;
  transactionId?: string;
  sku?: string;
  productKind?: 'consumable' | 'entitlement';
  placement?: string;
  format?: string;
  amount?: number;
  revenueAmount?: number;
  revenueUsd?: number;
  currency?: string;
  revenueCurrency?: string;
  network?: string;
  mediation?: string;
  revenueSource?: 'real' | 'fake';
  test?: boolean;
}

/** Structural contract for `@adjustcom/adjust-web-sdk` and Capacitor/Cordova `com.adjust.sdk` v5. */
export interface AdjustSdkLike {
  initSdk?: (config: unknown) => unknown;
  trackEvent?: (event: unknown) => unknown;
  trackAdRevenue?: (adRevenue: unknown) => unknown;
  getAttribution?: (cb?: (attr: Record<string, unknown>) => void) => unknown;
  waitForAttribution?: () => Promise<Record<string, unknown> | null | undefined>;
  getAdid?: (cb?: (adid: string) => void) => unknown;
  getWebUUID?: () => string | null | undefined;
  enable?: () => unknown;
  disable?: () => unknown;
  stop?: () => unknown;
  restart?: () => unknown;
  gdprForgetMe?: () => unknown;
}

export interface AdjustNativeConfigLike {
  setAttributionCallback?: (cb: (attr: Record<string, unknown>) => void) => void;
}

export interface AdjustNativeEventLike {
  setRevenue?: (revenue: number, currency: string) => void;
  setDeduplicationId?: (id: string) => void;
  addCallbackParameter?: (key: string, value: string) => void;
}

export interface AdjustNativeAdRevenueLike {
  setRevenue?: (revenue: number, currency: string) => void;
  setAdImpressionsCount?: (count: number) => void;
  setAdRevenueNetwork?: (network: string) => void;
  setAdRevenuePlacement?: (placement: string) => void;
  setAdRevenueUnit?: (unit: string) => void;
}

export interface AdjustNativeConstructors {
  AdjustConfig?: new (appToken: string, environment: string) => AdjustNativeConfigLike;
  AdjustEvent?: new (eventToken: string) => AdjustNativeEventLike;
  AdjustAdRevenue?: new (source: string) => AdjustNativeAdRevenueLike;
}

export interface AdjustProviderConfig {
  appToken?: string | null;
  environment?: AttributionEnvironment;
  /** Adjust event token used when forwarding purchases via `trackEvent`. */
  purchaseEventToken?: string | null;
  sdk?: AdjustSdkLike | null;
  constructors?: AdjustNativeConstructors | null;
}

/** Structural contract for `appsflyer-capacitor-plugin` v7 (and v6 `initSDK` compatibility). */
export interface AppsFlyerSdkLike {
  init?: (options: {
    devKey: string;
    appId?: string;
    isDebug?: boolean;
    manualStart?: boolean;
  }) => unknown;
  initSDK?: (options: {
    devKey: string;
    appID?: string;
    isDebug?: boolean;
  }) => unknown;
  start?: () => unknown;
  stop?: (options: { shouldStop: boolean }) => unknown;
  logEvent?: (options: {
    eventName: string;
    eventValues?: Record<string, unknown>;
  }) => unknown;
  logAdRevenue?: (options: {
    monetizationNetwork: string;
    mediationNetwork: string;
    currencyIso4217Code: string;
    revenue: number;
    additionalParameters?: Record<string, unknown>;
  }) => unknown;
  registerConversionListener?: (listener: {
    onConversionDataSuccess?: (data: Record<string, unknown>) => void;
    onConversionDataFail?: (error: unknown) => void;
  }) => unknown;
  setConsentData?: (consent: {
    isUserSubjectToGDPR: boolean;
    hasConsentForDataUsage: boolean;
    hasConsentForAdsPersonalization: boolean;
    hasConsentForAdStorage?: boolean;
  }) => unknown;
  getAppsFlyerUID?: () => Promise<{ uid?: string } | string | null | undefined> | string | null | undefined;
}

export interface AppsFlyerProviderConfig {
  devKey?: string | null;
  /** Numeric iOS App Store ID (required by AppsFlyer on iOS). */
  appId?: string | null;
  isDebug?: boolean;
  sdk?: AppsFlyerSdkLike | null;
}

export interface AttributionConfig {
  /** Optional explicit provider choice when both keys are present. */
  provider?: 'adjust' | 'appsflyer';
  adjust?: AdjustProviderConfig | null;
  appsflyer?: AppsFlyerProviderConfig | null;
  /** Optional runtime platform override; auto-detected from Capacitor when omitted. */
  platform?: AttributionPlatform;
  /** Optional consent resolver; defaults to `globalThis.ongameTelemetry?.consent?.()`. */
  getConsent?: () => AttributionConsent;
  /** Fallback consent state when no telemetry consent hook is present. Default `'unknown'`. */
  consent?: AttributionConsent;
  /** Optional callback fired when install attribution data arrives. */
  onAttribution?: (data: InstallAttribution) => void;
}

export interface AttributionClient {
  readonly provider: AttributionProvider;
  readonly platform: AttributionPlatform;
  getStatus(): AttributionStatus;
  getInstallAttribution(): Promise<InstallAttribution | null>;
  getAttributionId(): Promise<string | null>;
  setConsent(granted: boolean): Promise<void>;
  syncConsent(): Promise<void>;
  forgetDevice(): Promise<void>;
  trackPurchase(input: PurchaseAttributionInput): Promise<AttributionForwardResult>;
  trackAdRevenue(input: AdRevenueAttributionInput): Promise<AttributionForwardResult>;
  forwardFeedbackEvent(event: SdkFeedbackEventLike): Promise<AttributionForwardResult>;
  forwardFeedbackEvents(events: readonly SdkFeedbackEventLike[]): Promise<AttributionForwardResult[]>;
}

const MAX_PENDING_EVENTS = 100;
const MAX_SEEN_IDS = 1000;

const ADJUST_AD_REVENUE_SOURCES: Record<string, string> = {
  applovin: 'applovin_max_sdk',
  applovin_max: 'applovin_max_sdk',
  applovin_max_sdk: 'applovin_max_sdk',
  max: 'applovin_max_sdk',
  admob: 'admob_sdk',
  admob_sdk: 'admob_sdk',
  google_admob: 'admob_sdk',
  google_mobile_ads: 'admob_sdk',
  unity: 'unity_sdk',
  unity_ads: 'unity_sdk',
  unity_sdk: 'unity_sdk',
  unity_levelplay: 'ironsource_sdk',
  levelplay: 'ironsource_sdk',
  ironsource: 'ironsource_sdk',
  ironsource_sdk: 'ironsource_sdk',
  topon: 'topon_sdk',
  topon_sdk: 'topon_sdk',
  tradplus: 'tradplus_sdk',
  tradplus_sdk: 'tradplus_sdk',
  publisher: 'publisher_sdk',
  publisher_sdk: 'publisher_sdk',
};

const APPSFLYER_MEDIATION_NETWORKS: Record<string, string> = {
  applovin: 'applovin_max',
  applovin_max: 'applovin_max',
  applovin_max_sdk: 'applovin_max',
  max: 'applovin_max',
  admob: 'google_admob',
  admob_sdk: 'google_admob',
  google_admob: 'google_admob',
  google_mobile_ads: 'google_admob',
  unity: 'unity',
  unity_ads: 'unity',
  unity_sdk: 'unity',
  unity_levelplay: 'ironsource',
  levelplay: 'ironsource',
  ironsource: 'ironsource',
  ironsource_sdk: 'ironsource',
  direct: 'direct_monetization',
  direct_monetization: 'direct_monetization',
  custom: 'custom_mediation',
  custom_mediation: 'custom_mediation',
};

interface NormalizedPurchase {
  txId?: string;
  sku?: string;
  productKind?: 'consumable' | 'entitlement';
  amount: number;
  currency: string;
  eventToken?: string;
}

interface NormalizedAdRevenue {
  eventId?: string;
  exposureId?: string;
  amount: number;
  currency: string;
  network?: string;
  mediation?: string;
  placement?: string;
  format?: string;
  adUnit?: string;
}

type QueuedWork =
  | { kind: 'purchase'; data: NormalizedPurchase }
  | { kind: 'ad_revenue'; data: NormalizedAdRevenue };

interface ProviderAdapter {
  readonly name: AttributionProvider;
  readonly unavailableReason?: 'no-key' | 'no-web-sdk';
  readonly adRevenueRejectReason?: AttributionRejectReason;
  hasSdk(): boolean;
  init(onAttribution: (attr: InstallAttribution | null) => void): Promise<boolean>;
  sendPurchase(data: NormalizedPurchase): Promise<AttributionRejectReason | null>;
  sendAdRevenue(data: NormalizedAdRevenue): Promise<AttributionRejectReason | null>;
  readAttribution(): Promise<InstallAttribution | null>;
  readAttributionId(): Promise<string | null>;
  applyConsent(granted: boolean, wasInitialized: boolean): Promise<void>;
  forgetDevice(): Promise<void>;
}

interface GlobalRuntimeLike {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      Adjust?: AdjustSdkLike;
      AppsFlyer?: AppsFlyerSdkLike;
    };
  };
  Adjust?: AdjustSdkLike;
  AdjustWebSdk?: AdjustSdkLike;
  AdjustConfig?: AdjustNativeConstructors['AdjustConfig'];
  AdjustEvent?: AdjustNativeConstructors['AdjustEvent'];
  AdjustAdRevenue?: AdjustNativeConstructors['AdjustAdRevenue'];
  AppsFlyer?: AppsFlyerSdkLike;
  ongameTelemetry?: {
    consent?: () => AttributionConsent;
  };
  __ongameConsent?: false;
}

function getGlobals(): GlobalRuntimeLike {
  return globalThis as unknown as GlobalRuntimeLike;
}

function cleanString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeCurrency(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : null;
}

function lookupSource(table: Record<string, string>, fallback: string, mediation?: string, network?: string): string {
  for (const raw of [mediation, network]) {
    if (typeof raw !== 'string') continue;
    const hit = table[raw.trim().toLowerCase().replace(/[\s-]+/g, '_')];
    if (hit) return hit;
  }
  return fallback;
}

function detectPlatform(explicit?: AttributionPlatform): AttributionPlatform {
  if (explicit === 'web' || explicit === 'capacitor') return explicit;
  try {
    const cap = getGlobals().Capacitor;
    if (cap?.isNativePlatform?.() === true) return 'capacitor';
    const name = cap?.getPlatform?.();
    if (name === 'ios' || name === 'android') return 'capacitor';
  } catch {
    /* ignore broken platform probes */
  }
  return 'web';
}

function normalizeAdjustAttribution(raw: Record<string, unknown> | null | undefined): InstallAttribution | null {
  if (!raw || typeof raw !== 'object') return null;
  const network = cleanString(raw.network);
  const campaign = cleanString(raw.campaign);
  const adgroup = cleanString(raw.adgroup);
  const creative = cleanString(raw.creative);
  const trackerToken = cleanString(raw.trackerToken ?? raw.tracker_token);
  const trackerName = cleanString(raw.trackerName ?? raw.tracker_name);
  if (!network && !campaign && !adgroup && !creative && !trackerToken && !trackerName) return null;
  const isOrganic = network ? network.toLowerCase() === 'organic' : undefined;
  return {
    provider: 'adjust',
    ...(network ? { network } : {}),
    ...(campaign ? { campaign } : {}),
    ...(adgroup ? { adgroup } : {}),
    ...(creative ? { creative } : {}),
    ...(trackerToken ? { trackerToken } : {}),
    ...(trackerName ? { trackerName } : {}),
    ...(isOrganic !== undefined ? { isOrganic } : {}),
  };
}

function normalizeAppsFlyerAttribution(raw: Record<string, unknown> | null | undefined): InstallAttribution | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = (raw.data && typeof raw.data === 'object' ? raw.data : raw) as Record<string, unknown>;
  const status = cleanString(data.af_status);
  const network = cleanString(data.media_source) ?? (status?.toLowerCase() === 'organic' ? 'Organic' : undefined);
  const campaign = cleanString(data.campaign);
  const adgroup = cleanString(data.af_adset ?? data.adset);
  const creative = cleanString(data.af_ad ?? data.ad);
  if (!status && !network && !campaign && !adgroup && !creative) return null;
  const isOrganic = status ? status.toLowerCase() === 'organic' : undefined;
  return {
    provider: 'appsflyer',
    ...(network ? { network } : {}),
    ...(campaign ? { campaign } : {}),
    ...(adgroup ? { adgroup } : {}),
    ...(creative ? { creative } : {}),
    ...(isOrganic !== undefined ? { isOrganic } : {}),
  };
}

function boundedSetAdd(set: Set<string>, id: string): void {
  if (set.has(id)) return;
  if (set.size >= MAX_SEEN_IDS) {
    const oldest = set.values().next().value;
    if (oldest !== undefined) set.delete(oldest);
  }
  set.add(id);
}

function readSdkResult<T>(fn: ((cb: (value: T) => void) => unknown) | undefined): Promise<T | null> {
  if (!fn) return Promise.resolve(null);
  return new Promise<T | null>((resolve) => {
    let settled = false;
    const finish = (value: T | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    try {
      const result = fn((value) => finish(value ?? null));
      if (result && typeof (result as PromiseLike<T>).then === 'function') {
        (result as PromiseLike<T>).then(
          (value) => finish(value ?? null),
          () => finish(null),
        );
      } else if (result !== undefined) {
        finish(result as T);
      } else if (fn.length === 0) {
        finish(null);
      }
    } catch {
      finish(null);
    }
  });
}

function appsFlyerConsentPayload(granted: boolean) {
  return {
    isUserSubjectToGDPR: true,
    hasConsentForDataUsage: granted,
    hasConsentForAdsPersonalization: granted,
    hasConsentForAdStorage: granted,
  };
}

function createNoopAdapter(name: AttributionProvider, unavailableReason: 'no-key' | 'no-web-sdk'): ProviderAdapter {
  return {
    name,
    unavailableReason,
    adRevenueRejectReason: 'inactive',
    hasSdk: () => false,
    init: async () => false,
    sendPurchase: async () => 'inactive',
    sendAdRevenue: async () => 'inactive',
    readAttribution: async () => null,
    readAttributionId: async () => null,
    applyConsent: async () => {},
    forgetDevice: async () => {},
  };
}

function createAdjustAdapter(
  appToken: string,
  purchaseEventToken: string | undefined,
  environment: AttributionEnvironment,
  platform: AttributionPlatform,
  explicitSdk: AdjustSdkLike | null,
  explicitConstructors: AdjustNativeConstructors | null,
): ProviderAdapter {
  const getSdk = (): AdjustSdkLike | null => {
    if (explicitSdk) return explicitSdk;
    const g = getGlobals();
    return platform === 'capacitor'
      ? (g.Adjust ?? g.Capacitor?.Plugins?.Adjust ?? null)
      : (g.AdjustWebSdk ?? g.Adjust ?? null);
  };

  const getCtor = <K extends keyof AdjustNativeConstructors>(key: K): AdjustNativeConstructors[K] =>
    platform === 'capacitor' ? (explicitConstructors?.[key] ?? getGlobals()[key]) : undefined;

  return {
    name: 'adjust',
    adRevenueRejectReason: platform === 'web' ? 'ad-revenue-unsupported-on-web' : undefined,
    hasSdk: () => getSdk() !== null,

    async init(onAttribution) {
      const sdk = getSdk();
      if (!sdk?.initSdk) return false;
      const AdjustConfig = getCtor('AdjustConfig');
      if (AdjustConfig) {
        const nativeConfig = new AdjustConfig(appToken, environment);
        nativeConfig.setAttributionCallback?.((raw) => onAttribution(normalizeAdjustAttribution(raw)));
        await sdk.initSdk(nativeConfig);
      } else {
        await sdk.initSdk({ appToken, environment });
        if (platform === 'web' && sdk.waitForAttribution) {
          Promise.resolve(sdk.waitForAttribution())
            .then((raw) => onAttribution(normalizeAdjustAttribution(raw)))
            .catch(() => {});
        }
      }
      return true;
    },

    async sendPurchase(data) {
      const sdk = getSdk();
      const eventToken = data.eventToken ?? purchaseEventToken;
      if (!eventToken) return 'missing-purchase-token';
      if (!sdk?.trackEvent) return 'inactive';

      const AdjustEvent = getCtor('AdjustEvent');
      if (AdjustEvent) {
        const event = new AdjustEvent(eventToken);
        event.setRevenue?.(data.amount, data.currency);
        if (data.txId) event.setDeduplicationId?.(data.txId);
        if (data.sku) event.addCallbackParameter?.('sku', data.sku);
        if (data.productKind) event.addCallbackParameter?.('product_kind', data.productKind);
        await sdk.trackEvent(event);
      } else {
        await sdk.trackEvent({
          eventToken,
          revenue: data.amount,
          currency: data.currency,
          ...(data.txId ? { deduplicationId: data.txId } : {}),
          callbackParams: [
            ...(data.sku ? [{ key: 'sku', value: data.sku }] : []),
            ...(data.productKind ? [{ key: 'product_kind', value: data.productKind }] : []),
          ],
        });
      }
      return null;
    },

    async sendAdRevenue(data) {
      if (platform === 'web') return 'ad-revenue-unsupported-on-web';
      const sdk = getSdk();
      if (!sdk?.trackAdRevenue) return 'inactive';
      const source = lookupSource(ADJUST_AD_REVENUE_SOURCES, 'publisher_sdk', data.mediation, data.network);
      const AdjustAdRevenue = getCtor('AdjustAdRevenue');
      if (AdjustAdRevenue) {
        const adRev = new AdjustAdRevenue(source);
        adRev.setRevenue?.(data.amount, data.currency);
        adRev.setAdImpressionsCount?.(1);
        if (data.network) adRev.setAdRevenueNetwork?.(data.network);
        if (data.placement) adRev.setAdRevenuePlacement?.(data.placement);
        if (data.adUnit) adRev.setAdRevenueUnit?.(data.adUnit);
        await sdk.trackAdRevenue(adRev);
      } else {
        await sdk.trackAdRevenue({
          source,
          revenue: data.amount,
          currency: data.currency,
          adImpressionsCount: 1,
          ...(data.network ? { adRevenueNetwork: data.network } : {}),
          ...(data.placement ? { adRevenuePlacement: data.placement } : {}),
          ...(data.adUnit ? { adRevenueUnit: data.adUnit } : {}),
        });
      }
      return null;
    },

    async readAttribution() {
      const sdk = getSdk();
      if (!sdk?.getAttribution) return null;
      const raw = await readSdkResult<Record<string, unknown>>((cb) => sdk.getAttribution?.(cb));
      return normalizeAdjustAttribution(raw);
    },

    async readAttributionId() {
      const sdk = getSdk();
      if (!sdk) return null;
      if (platform === 'capacitor' && sdk.getAdid) {
        const adid = await readSdkResult<string>((cb) => sdk.getAdid?.(cb));
        return cleanString(adid) ?? null;
      }
      return cleanString(sdk.getWebUUID?.()) ?? null;
    },

    async applyConsent(granted, wasInitialized) {
      const sdk = getSdk();
      if (!sdk) return;
      if (!granted) {
        await (platform === 'capacitor' ? sdk.disable?.() : sdk.stop?.());
      } else if (wasInitialized) {
        await (platform === 'capacitor' ? sdk.enable?.() : sdk.restart?.());
      }
    },

    async forgetDevice() {
      await getSdk()?.gdprForgetMe?.();
    },
  };
}

function createAppsFlyerAdapter(
  devKey: string,
  appId: string | undefined,
  isDebug: boolean,
  explicitSdk: AppsFlyerSdkLike | null,
): ProviderAdapter {
  const getSdk = (): AppsFlyerSdkLike | null => {
    if (explicitSdk) return explicitSdk;
    const g = getGlobals();
    return g.Capacitor?.Plugins?.AppsFlyer ?? g.AppsFlyer ?? null;
  };

  return {
    name: 'appsflyer',
    hasSdk: () => getSdk() !== null,

    async init(onAttribution) {
      const sdk = getSdk();
      if (!sdk) return false;
      sdk.registerConversionListener?.({
        onConversionDataSuccess: (raw) => onAttribution(normalizeAppsFlyerAttribution(raw)),
        onConversionDataFail: () => {
          /* ignore conversion fetch errors */
        },
      });
      if (sdk.init) {
        await sdk.init({
          devKey,
          ...(appId ? { appId } : {}),
          ...(isDebug ? { isDebug: true } : {}),
        });
        await sdk.start?.();
        return true;
      }
      if (sdk.initSDK) {
        await sdk.initSDK({
          devKey,
          ...(appId ? { appID: appId } : {}),
          ...(isDebug ? { isDebug: true } : {}),
        });
        return true;
      }
      return false;
    },

    async sendPurchase(data) {
      const sdk = getSdk();
      if (!sdk?.logEvent) return 'inactive';
      await sdk.logEvent({
        eventName: 'af_purchase',
        eventValues: {
          af_revenue: data.amount,
          af_currency: data.currency,
          af_quantity: 1,
          ...(data.sku ? { af_content_id: data.sku } : {}),
          ...(data.productKind ? { af_content_type: data.productKind } : {}),
          ...(data.txId ? { af_order_id: data.txId } : {}),
        },
      });
      return null;
    },

    async sendAdRevenue(data) {
      const sdk = getSdk();
      if (!sdk?.logAdRevenue) return 'inactive';
      const mediationNetwork = lookupSource(APPSFLYER_MEDIATION_NETWORKS, 'custom_mediation', data.mediation, data.network);
      const additionalParameters: Record<string, unknown> = {};
      if (data.placement) additionalParameters.af_adrev_placement_id = data.placement;
      if (data.format) additionalParameters.af_adrev_ad_type = data.format;
      if (data.adUnit) additionalParameters.af_adrev_ad_unit = data.adUnit;

      await sdk.logAdRevenue({
        monetizationNetwork: data.network ?? 'unknown',
        mediationNetwork,
        currencyIso4217Code: data.currency,
        revenue: data.amount,
        ...(Object.keys(additionalParameters).length > 0 ? { additionalParameters } : {}),
      });
      return null;
    },

    readAttribution: async () => null,

    async readAttributionId() {
      const raw = await getSdk()?.getAppsFlyerUID?.();
      if (typeof raw === 'string') return cleanString(raw) ?? null;
      if (raw && typeof raw === 'object') return cleanString(raw.uid) ?? null;
      return null;
    },

    async applyConsent(granted, wasInitialized) {
      const sdk = getSdk();
      if (!sdk) return;
      await sdk.setConsentData?.(appsFlyerConsentPayload(granted));
      await sdk.stop?.({ shouldStop: !granted });
      if (granted && wasInitialized) await sdk.start?.();
    },

    async forgetDevice() {
      await getSdk()?.stop?.({ shouldStop: true });
    },
  };
}

function selectAdapter(config: AttributionConfig, platform: AttributionPlatform): ProviderAdapter {
  const adjustToken = cleanString(config.adjust?.appToken);
  const appsFlyerKey = cleanString(config.appsflyer?.devKey);

  let chosen: AttributionProvider = 'noop';
  if (config.provider === 'adjust') chosen = adjustToken ? 'adjust' : 'noop';
  else if (config.provider === 'appsflyer') chosen = appsFlyerKey ? 'appsflyer' : 'noop';
  else if (adjustToken) chosen = 'adjust';
  else if (appsFlyerKey) chosen = 'appsflyer';

  if (chosen === 'adjust' && adjustToken) {
    return createAdjustAdapter(
      adjustToken,
      cleanString(config.adjust?.purchaseEventToken),
      config.adjust?.environment === 'sandbox' ? 'sandbox' : 'production',
      platform,
      config.adjust?.sdk ?? null,
      config.adjust?.constructors ?? null,
    );
  }
  if (chosen === 'appsflyer' && appsFlyerKey) {
    if (platform === 'web') return createNoopAdapter('appsflyer', 'no-web-sdk');
    return createAppsFlyerAdapter(
      appsFlyerKey,
      cleanString(config.appsflyer?.appId),
      config.appsflyer?.isDebug === true,
      config.appsflyer?.sdk ?? null,
    );
  }
  return createNoopAdapter('noop', 'no-key');
}

/**
 * Create an install attribution client.
 *
 * Keys stay private inside the selected provider adapter and are never exposed on the
 * returned client, status object, events, logs, or errors.
 */
export function createAttribution(config: AttributionConfig = {}): AttributionClient {
  const platform = detectPlatform(config.platform);
  const adapter = selectAdapter(config, platform);
  const provider = adapter.name;
  const customGetConsent = config.getConsent;
  const fallbackConsent: AttributionConsent = config.consent ?? 'unknown';
  const onAttribution = config.onAttribution;

  let consentOverride: AttributionConsent | null = null;
  let initialized = false;
  let initFailed = false;
  let initPromise: Promise<boolean> | null = null;
  let cachedAttribution: InstallAttribution | null = null;

  const pendingQueue: QueuedWork[] = [];
  const seenPurchaseIds = new Set<string>();
  const seenAdRevenueIds = new Set<string>();
  const seenExposureIds = new Set<string>();

  const reject = (reason: AttributionRejectReason): AttributionForwardResult => ({
    forwarded: false,
    provider,
    reason,
  });

  function resolveConsent(): AttributionConsent {
    if (consentOverride !== null) return consentOverride;
    try {
      if (customGetConsent) return customGetConsent();
      const g = getGlobals();
      if (g.ongameTelemetry && typeof g.ongameTelemetry.consent === 'function') {
        return g.ongameTelemetry.consent();
      }
      if (g.__ongameConsent === false) return 'denied';
    } catch {
      return 'unknown';
    }
    return fallbackConsent;
  }

  function recordAttribution(next: InstallAttribution | null): void {
    if (!next) return;
    cachedAttribution = next;
    try {
      onAttribution?.(next);
    } catch {
      /* attribution callbacks must never break the game */
    }
  }

  function getInactiveReason(consent: AttributionConsent): AttributionInactiveReason | undefined {
    if (adapter.unavailableReason) return adapter.unavailableReason;
    if (!adapter.hasSdk()) return 'sdk-not-loaded';
    if (consent === 'denied') return 'consent-denied';
    if (consent === 'unknown') return 'consent-pending';
    if (initFailed) return 'init-failed';
    return undefined;
  }

  function mapInactiveToReject(reason: AttributionInactiveReason | undefined): AttributionRejectReason {
    if (reason === 'consent-denied') return 'consent-denied';
    if (reason === 'consent-pending') return 'consent-pending';
    return 'inactive';
  }

  async function ensureInitialized(consent: AttributionConsent): Promise<AttributionRejectReason | null> {
    const reason = getInactiveReason(consent);
    if (reason) return mapInactiveToReject(reason);
    if (initialized) return null;

    if (!initPromise) {
      initPromise = (async (): Promise<boolean> => {
        try {
          const ok = await adapter.init(recordAttribution);
          if (ok) initialized = true;
          return ok;
        } catch {
          initFailed = true;
          return false;
        } finally {
          initPromise = null;
        }
      })();
    }

    return (await initPromise) ? null : mapInactiveToReject(getInactiveReason(consent));
  }

  function enqueuePending(item: QueuedWork): void {
    if (pendingQueue.length >= MAX_PENDING_EVENTS) pendingQueue.shift();
    pendingQueue.push(item);
  }

  async function sendPurchaseNow(data: NormalizedPurchase, consent: AttributionConsent): Promise<AttributionForwardResult> {
    if (data.txId && seenPurchaseIds.has(data.txId)) return reject('duplicate');
    const blocked = await ensureInitialized(consent);
    if (blocked) return reject(blocked);
    try {
      const err = await adapter.sendPurchase(data);
      if (err) return reject(err);
      if (data.txId) boundedSetAdd(seenPurchaseIds, data.txId);
      return { forwarded: true, provider };
    } catch {
      return reject('provider-error');
    }
  }

  async function sendAdRevenueNow(data: NormalizedAdRevenue, consent: AttributionConsent): Promise<AttributionForwardResult> {
    if ((data.eventId && seenAdRevenueIds.has(data.eventId)) || (data.exposureId && seenExposureIds.has(data.exposureId))) {
      return reject('duplicate');
    }
    if (adapter.adRevenueRejectReason) return reject(adapter.adRevenueRejectReason);
    const blocked = await ensureInitialized(consent);
    if (blocked) return reject(blocked);
    try {
      const err = await adapter.sendAdRevenue(data);
      if (err) return reject(err);
      if (data.eventId) boundedSetAdd(seenAdRevenueIds, data.eventId);
      if (data.exposureId) boundedSetAdd(seenExposureIds, data.exposureId);
      return { forwarded: true, provider };
    } catch {
      return reject('provider-error');
    }
  }

  async function flushPending(consent: AttributionConsent): Promise<void> {
    if (!pendingQueue.length || consent !== 'granted') return;
    const queued = pendingQueue.splice(0, pendingQueue.length);
    for (const item of queued) {
      if (item.kind === 'purchase') await sendPurchaseNow(item.data, consent);
      else await sendAdRevenueNow(item.data, consent);
    }
  }

  async function applyConsentState(): Promise<void> {
    if (adapter.unavailableReason) return;
    const consent = resolveConsent();
    if (consent === 'denied') {
      pendingQueue.length = 0;
      try {
        await adapter.applyConsent(false, initialized);
      } catch {
        /* consent propagation must never break the game */
      }
      return;
    }
    if (consent === 'granted') {
      const wasInitialized = initialized;
      if ((await ensureInitialized(consent)) !== null) return;
      try {
        await adapter.applyConsent(true, wasInitialized);
      } catch {
        /* consent propagation must never break the game */
      }
      await flushPending(consent);
    }
  }

  // Initialize immediately only when an active provider already has granted consent.
  if (!adapter.unavailableReason && resolveConsent() === 'granted') {
    void ensureInitialized('granted');
  }

  async function trackPurchase(input: PurchaseAttributionInput): Promise<AttributionForwardResult> {
    if (adapter.unavailableReason) return reject('inactive');
    if (input.test === true || (input.revenueSource !== undefined && input.revenueSource !== 'real')) {
      return reject('non-real-revenue');
    }
    const currency = normalizeCurrency(input.currency);
    if (!Number.isFinite(input.amount) || input.amount <= 0 || !currency) {
      return reject('invalid-revenue');
    }
    const data: NormalizedPurchase = {
      txId: cleanString(input.transactionId),
      sku: cleanString(input.sku),
      productKind: input.productKind,
      amount: input.amount,
      currency,
      eventToken: cleanString(input.eventToken),
    };
    const consent = resolveConsent();
    if (consent === 'denied') return reject('consent-denied');
    if (consent === 'unknown') {
      enqueuePending({ kind: 'purchase', data });
      return reject('consent-pending');
    }
    return sendPurchaseNow(data, consent);
  }

  async function trackAdRevenue(input: AdRevenueAttributionInput): Promise<AttributionForwardResult> {
    if (adapter.unavailableReason) return reject('inactive');
    if (input.revenueSource !== undefined && input.revenueSource !== 'real') {
      return reject('non-real-revenue');
    }
    const currency = normalizeCurrency(input.currency);
    if (!Number.isFinite(input.amount) || input.amount <= 0 || !currency) {
      return reject('invalid-revenue');
    }
    if (adapter.adRevenueRejectReason) return reject(adapter.adRevenueRejectReason);
    const data: NormalizedAdRevenue = {
      eventId: cleanString(input.eventId),
      exposureId: cleanString(input.exposureId),
      amount: input.amount,
      currency,
      network: cleanString(input.network),
      mediation: cleanString(input.mediation),
      placement: cleanString(input.placement),
      format: cleanString(input.format),
      adUnit: cleanString(input.adUnit),
    };
    const consent = resolveConsent();
    if (consent === 'denied') return reject('consent-denied');
    if (consent === 'unknown') {
      enqueuePending({ kind: 'ad_revenue', data });
      return reject('consent-pending');
    }
    return sendAdRevenueNow(data, consent);
  }

  async function forwardFeedbackEvent(event: SdkFeedbackEventLike): Promise<AttributionForwardResult> {
    if (!event || typeof event !== 'object') return reject('ignored-event-type');

    if (event.type === 'purchase_event') {
      if (event.revenueSource !== 'real' || event.test === true) return reject('non-real-revenue');
      const amount = typeof event.amount === 'number' && Number.isFinite(event.amount)
        ? event.amount
        : (typeof event.revenueUsd === 'number' ? event.revenueUsd : 0);
      return trackPurchase({
        transactionId: cleanString(event.transactionId) ?? cleanString(event.eventId) ?? '',
        sku: cleanString(event.sku) ?? '',
        amount,
        currency: cleanString(event.currency) ?? 'USD',
        productKind: event.productKind,
        revenueSource: event.revenueSource,
        test: event.test,
      });
    }

    if (event.type === 'ad_revenue') {
      if (event.revenueSource !== 'real') return reject('non-real-revenue');
      return trackAdRevenue({
        eventId: event.eventId,
        exposureId: event.exposureId,
        amount: typeof event.amount === 'number' ? event.amount : 0,
        currency: cleanString(event.currency) ?? 'USD',
        network: event.network,
        mediation: event.mediation,
        placement: event.placement,
        format: event.format,
        revenueSource: event.revenueSource,
      });
    }

    if (event.type === 'ad_impression') {
      if (event.revenueSource !== 'real') return reject('non-real-revenue');
      const hasNativeAmount = typeof event.revenueAmount === 'number' && Number.isFinite(event.revenueAmount) && event.revenueAmount > 0;
      const amount = hasNativeAmount ? (event.revenueAmount as number) : (typeof event.revenueUsd === 'number' ? event.revenueUsd : 0);
      const currency = hasNativeAmount
        ? (cleanString(event.revenueCurrency) ?? cleanString(event.currency) ?? 'USD')
        : (cleanString(event.currency) ?? 'USD');
      return trackAdRevenue({
        eventId: event.eventId,
        exposureId: event.exposureId,
        amount,
        currency,
        network: event.network,
        mediation: event.mediation,
        placement: event.placement,
        format: event.format,
        revenueSource: event.revenueSource,
      });
    }

    return reject('ignored-event-type');
  }

  async function forwardFeedbackEvents(events: readonly SdkFeedbackEventLike[]): Promise<AttributionForwardResult[]> {
    if (!Array.isArray(events) || events.length === 0) return [];
    const results: AttributionForwardResult[] = [];
    for (const event of events) {
      results.push(await forwardFeedbackEvent(event));
    }
    return results;
  }

  return {
    get provider() {
      return provider;
    },
    get platform() {
      return platform;
    },
    getStatus(): AttributionStatus {
      const consent = resolveConsent();
      const reason = getInactiveReason(consent);
      return {
        provider,
        active: reason === undefined,
        initialized,
        platform,
        consent,
        ...(reason ? { reason } : {}),
        attribution: cachedAttribution ? { ...cachedAttribution } : null,
      };
    },
    async getInstallAttribution(): Promise<InstallAttribution | null> {
      if (cachedAttribution) return { ...cachedAttribution };
      if ((await ensureInitialized(resolveConsent())) !== null) return null;
      recordAttribution(await adapter.readAttribution());
      return cachedAttribution ? { ...cachedAttribution } : null;
    },
    async getAttributionId(): Promise<string | null> {
      if ((await ensureInitialized(resolveConsent())) !== null) return null;
      try {
        return await adapter.readAttributionId();
      } catch {
        return null;
      }
    },
    async setConsent(granted: boolean): Promise<void> {
      consentOverride = granted ? 'granted' : 'denied';
      await applyConsentState();
    },
    async syncConsent(): Promise<void> {
      consentOverride = null;
      await applyConsentState();
    },
    async forgetDevice(): Promise<void> {
      pendingQueue.length = 0;
      if (adapter.unavailableReason) return;
      try {
        await adapter.forgetDevice();
      } catch {
        /* never break game */
      }
    },
    trackPurchase,
    trackAdRevenue,
    forwardFeedbackEvent,
    forwardFeedbackEvents,
  };
}

/**
 * Wrap a monetization `feedbackSink` so every flushed batch from `src/ads.ts`
 * forwards real purchases and ad revenue to attribution while keeping any existing sink intact.
 */
export function createAttributionFeedbackSink<T extends SdkFeedbackEventLike>(
  attribution: Pick<AttributionClient, 'forwardFeedbackEvents'>,
  downstream?: (events: T[]) => void | Promise<void>,
): (events: T[]) => Promise<void> {
  return async (events: T[]): Promise<void> => {
    try {
      await attribution.forwardFeedbackEvents(events);
    } catch {
      /* attribution must never block the downstream feedback sink */
    }
    if (downstream) await downstream(events);
  };
}

// Lazy module singleton for games that import `src/attribution.ts` directly.
let defaultClient: AttributionClient | null = null;

function getDefaultClient(): AttributionClient {
  if (!defaultClient) defaultClient = createAttribution();
  return defaultClient;
}

export function initAttribution(config: AttributionConfig = {}): AttributionClient {
  defaultClient = createAttribution(config);
  return defaultClient;
}

export function getAttributionClient(): AttributionClient {
  return getDefaultClient();
}

export function getAttributionStatus(): AttributionStatus {
  return getDefaultClient().getStatus();
}

export function getInstallAttribution(): Promise<InstallAttribution | null> {
  return getDefaultClient().getInstallAttribution();
}

export function getAttributionId(): Promise<string | null> {
  return getDefaultClient().getAttributionId();
}

export function setAttributionConsent(granted: boolean): Promise<void> {
  return getDefaultClient().setConsent(granted);
}

export function syncAttributionConsent(): Promise<void> {
  return getDefaultClient().syncConsent();
}

export function forgetAttributionDevice(): Promise<void> {
  return getDefaultClient().forgetDevice();
}

export function trackPurchase(input: PurchaseAttributionInput): Promise<AttributionForwardResult> {
  return getDefaultClient().trackPurchase(input);
}

export function trackAdRevenue(input: AdRevenueAttributionInput): Promise<AttributionForwardResult> {
  return getDefaultClient().trackAdRevenue(input);
}

export function forwardFeedbackEvent(event: SdkFeedbackEventLike): Promise<AttributionForwardResult> {
  return getDefaultClient().forwardFeedbackEvent(event);
}

export function forwardFeedbackEvents(events: readonly SdkFeedbackEventLike[]): Promise<AttributionForwardResult[]> {
  return getDefaultClient().forwardFeedbackEvents(events);
}

export function resetAttributionForTests(): void {
  defaultClient = null;
}
