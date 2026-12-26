/**
 * Core data that `src/telemetry.ts` has no call for yet: ad results, ad income, real sales, coin balances and the
 * campaign that brought the player. Copy this file to `src/game-data.ts`. Do not rename an event or a key: the
 * numbers of every game are read by these exact names.
 *
 * Like the shim, it never throws into the game. Calls made before the onGame SDK has loaded wait here (at most 100)
 * and go out, in order, with the first call after it. Without the SDK nothing is ever sent.
 */
type Meta = Record<string, string | number | boolean | undefined>;
interface Handle {
  track?: (name: string, meta?: Record<string, string | number | boolean>) => void;
  attribution?: (source: string, campaign: string) => void;
}

const HELD_MAX = 100;
let held: ((sdk: Handle) => void)[] = [];

function toSdk(call: (sdk: Handle) => void): void {
  held.push(call);
  if (held.length > HELD_MAX) held.shift();
  const sdk = (globalThis as { ongameTelemetry?: Handle }).ongameTelemetry;
  if (!sdk) return;
  const out = held;
  held = [];
  for (const f of out) {
    try { f(sdk); } catch { /* analytics must never break the game */ }
  }
}

function send(name: string, meta: Meta): void {
  const clean: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (typeof v === 'string' ? v !== '' : typeof v === 'number' ? Number.isFinite(v) : typeof v === 'boolean') {
      clean[k] = typeof v === 'string' ? v.slice(0, 64) : (v as number | boolean); // the server drops a longer text
    }
  }
  toSdk((sdk) => sdk.track?.(name, clean));
}

const isMoney = (amount: number, currency: string): boolean => Number.isFinite(amount) && amount > 0 && /^[A-Z]{3}$/.test(currency);
let n = 0;

export type AdFormat = 'rewarded' | 'interstitial' | 'banner';

/** How an ad ended. `viewed`: watched to the end. `dismissed`: closed early. `notReady`: there was none to show. `error`: it failed. */
export function adResult(format: AdFormat, placement: string, status: 'viewed' | 'dismissed' | 'notReady' | 'error'): void {
  send('ad_break', { format, placement, status });
}

/**
 * What one shown ad earned, from the ad network's paid event (AdMob: valueMicros / 1e6 and currencyCode). Once per ad.
 * Never convert the currency here. A game that forwards the events of the `ads` package does not call this: the
 * package reports the same ad.
 */
export function adRevenue(format: AdFormat, placement: string, amount: number, currency: string, network = 'admob'): void {
  if (!isMoney(amount, currency)) return;
  send('ad_impression', {
    eventId: `ad_${Date.now().toString(36)}_${(++n).toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    format, placement, network, currency, revenueAmount: amount, revenueCurrency: currency, revenueSource: 'real',
    revenueUsd: currency === 'USD' ? amount : undefined,
  });
}

/**
 * A confirmed real sale, with the store's own price and currency. Once per transaction; never for a restore, a test
 * purchase or a retry. The onGame web checkout (`ongamePurchases`) reports its own sales: do not call it there.
 */
export function sale(item: string, amount: number, currency: string): void {
  if (isMoney(amount, currency)) send('purchase', { item, status: 'bought', amount, currency });
}

/** A purchase that did not end in a sale. `reason` is a short code: `store_not_ready`, `network`, `declined`. */
export function saleLost(item: string, status: 'cancelled' | 'pending' | 'failed' | 'unavailable', reason?: string): void {
  send('purchase', { item, status, reason });
}

/** An in-game balance changed by `delta`, to `balance`. Use it in place of `economy()`: one call for one change. */
export function moved(currency: string, delta: number, balance: number, source: string): void {
  if (Number.isFinite(delta) && delta !== 0) {
    send('economy', { kind: delta > 0 ? 'earn' : 'spend', currency, amount: Math.abs(delta), balance, source });
  }
}

/** The campaign that brought the player, from the attribution SDK. Once per install, codes only, never a link. */
export function campaign(source: string, name: string): void {
  const code = /^[A-Za-z0-9._-]{1,64}$/;
  if (code.test(source) && code.test(name)) toSdk((sdk) => sdk.attribution?.(source, name));
}
