/** Web-only fake checkout. Grants belong to the game; this module never charges money. */
import config from './ongame-services/config';
import { confirmTest, isNativePlatform, type TestConfirmation } from './ongame-services/confirm';

export interface PurchaseProduct { id: string; title: string; price: string }
export type PurchaseOutcome = 'bought' | 'pending' | 'cancelled' | 'unavailable' | 'failed';
export type Grant = (key: string) => void | Promise<unknown>;
export interface StoreConfig {
  gameId: string;
  storageNamespace: string;
  mode: string;
  products: { id: string; title: string; kind: 'consumable' | 'entitlement'; entitlement?: string }[];
}

export function createFakePurchases(settings: StoreConfig, options: {
  confirm?: TestConfirmation;
  isNative?: () => boolean;
} = {}) {
  const confirm = options.confirm ?? confirmTest;
  const native = options.isNative ?? isNativePlatform;
  const entitlements = new Set<string>();
  let busy = false;
  let sequence = 0;
  const session = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  function enabled() {
    try { return settings.mode === 'fake' && !native(); } catch { return false; }
  }
  function purchasesReady() { return enabled() && !busy; }
  function products(): PurchaseProduct[] {
    return enabled() ? settings.products.map(({ id, title }) => ({ id, title, price: 'TEST — no charge' })) : [];
  }
  /** Await the game's save. The result is a receipt status: never grant again on 'bought'.
   * Keys identify simulated attempts, not durable exactly-once billing transactions.
   */
  async function buy(id: string, grant?: Grant): Promise<PurchaseOutcome> {
    const product = settings.products.find(item => item.id === id);
    if (!purchasesReady() || !product || (product.kind === 'consumable' && !grant)) return 'unavailable';
    busy = true;
    try {
      if (await confirm(`Simulate purchase: ${product.title}?`) !== true) return 'cancelled';
      if (!enabled()) return 'unavailable';
      const key = `test:${encodeURIComponent(settings.gameId)}:${encodeURIComponent(settings.storageNamespace)}:${session}:${++sequence}`;
      if (grant) await grant(key);
      if (product.kind === 'entitlement') entitlements.add(product.entitlement ?? product.id);
      return 'bought';
    } catch { return 'failed'; }
    finally { busy = false; }
  }
  function owns(entitlement: string) { return enabled() && entitlements.has(entitlement); }
  // Fake entitlements last for this instance only; restore never replays consumables.
  async function restorePurchases() { return purchasesReady(); }
  // Fake checkout has no delayed transactions. Never double-deliver a synchronous grant.
  function onPurchaseCompleted(_handler: (id: string, key: string) => void | Promise<unknown>): void {}
  return { purchasesReady, products, buy, owns, restorePurchases, onPurchaseCompleted };
}

export const { purchasesReady, products, buy, owns, restorePurchases, onPurchaseCompleted } = createFakePurchases(config);

// The ads package asks this registry who owns No Ads. A purchases bridge that registered first stays.
(globalThis as { ongamePurchases?: { owns: (entitlement: string) => boolean } }).ongamePurchases ??= { owns };
