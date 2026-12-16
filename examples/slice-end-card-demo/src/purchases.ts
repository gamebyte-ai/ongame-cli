/**
 * In-app purchases: coin packs, "remove ads", a starter bundle. Sold through RevenueCat, which talks to the App Store,
 * Google Play and its own web checkout, so one product list works in the browser and in a store app.
 *
 * Like `ads.ts`, this is a seam, not a store SDK. The handle (`globalThis.ongamePurchases`) only appears once the
 * finished game has a RevenueCat key: the published page installs RevenueCat's web checkout, and a store app wrapped
 * with RevenueCat installs the App Store / Google Play one. During development it is absent, so the shop shows no
 * prices and every purchase answers `unavailable`. Write the shop against these calls now; it starts selling later.
 *
 * Ids are RevenueCat PACKAGE ids in the game's current offering (e.g. `coins_100`, `remove_ads`), not store product
 * ids: a package id is the same on web, Android and iOS, while each store names its products its own way.
 *
 * THREE RULES, all load-bearing:
 *
 * 1. Call `buy` from the player's tap on that item. A checkout no tap started is refused, or opens behind the game.
 * 2. Grant a consumable (coins) inside `buy(id, (key) => grant)`: it runs only when the payment went through, once.
 *    Save the grant and its `key` in ONE write, exactly as in `onPurchaseCompleted`. A tab closed before that save
 *    gets the payment through the handler on the next visit, with the same key.
 *    `'pending'` means the store takes the money later (a parent approving, a slow payment method): say so, grant
 *    nothing. When it goes through, an unlock shows up in `owns()`, and the handler given to `onPurchaseCompleted`
 *    is called once with the item's id: grant a consumable there. Register that handler at start-up.
 * 3. A non-consumable ("remove ads", a level pack) is never stored as a flag of the game's own: ask `owns()` each
 *    time, so a refund takes it away and a restore on a new phone brings it back.
 */

/** One item the shop can show. `price` is already formatted in the player's currency by the store: show it as is. */
export interface PurchaseProduct {
  id: string;
  title: string;
  price: string;
}

/** What a tap on "Buy" ended in. Only `bought` grants anything. */
export type PurchaseOutcome = 'bought' | 'pending' | 'cancelled' | 'unavailable' | 'failed';

/** The handle the deploy step or the store wrapper installs. Absent during development, and that is the normal case. */
interface PurchasesHandle {
  ready: () => boolean;
  products: () => PurchaseProduct[];
  buy: (id: string, grant?: (key: string) => void | Promise<unknown>) => Promise<PurchaseOutcome>;
  owns: (entitlement: string) => boolean;
  restore: () => Promise<boolean>;
  onCompleted?: (handler: (id: string, key: string) => void | Promise<unknown>) => void;
}

const handle = (): PurchasesHandle | undefined => (globalThis as { ongamePurchases?: PurchasesHandle }).ongamePurchases;

/** Show the shop's real-money items only while this is true; check it each time the shop opens. */
export function purchasesReady(): boolean {
  try {
    return handle()?.ready() === true;
  } catch {
    return false;
  }
}

/** The items on sale, in the order the offering lists them. Empty until the store answered. */
export function products(): PurchaseProduct[] {
  try {
    return handle()?.products() ?? [];
  } catch {
    return [];
  }
}

/**
 * From the "Buy" tap. Pause the game while it is open. `grant(key)` runs once, before this resolves, only when the
 * payment went through (`'bought'`); a grant that awaits something returns its promise. A grant that throws or rejects
 * has not granted: the same payment comes back through `onPurchaseCompleted` with the same key.
 */
export async function buy(id: string, grant?: (key: string) => void | Promise<unknown>): Promise<PurchaseOutcome> {
  let ran = false;
  const once = grant && ((key: string) => { ran = true; return grant(key); });
  let outcome: PurchaseOutcome;
  try {
    outcome = (await handle()?.buy(id, once)) ?? 'unavailable';
  } catch {
    return 'failed';
  }
  // A store app's handle may predate `grant`: then it never called it, and the game grants here. That handle never
  // hands a bought payment again, so a key of this purchase alone is enough; an empty one would match every purchase.
  if (outcome === 'bought' && once && !ran) {
    try {
      await once(`bought-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    } catch {
      /* a game error must never break the shop */
    }
  }
  return outcome;
}

/** Whether the player owns an entitlement (RevenueCat's name for an unlock, e.g. `no_ads`). False when unknown. */
export function owns(entitlement: string): boolean {
  try {
    return handle()?.owns(entitlement) === true;
  } catch {
    return false;
  }
}

/**
 * From a "Restore purchases" button in settings. The App Store requires one in every app that sells unlocks.
 * True only when the store answered: say "Purchases restored" then. False with no store (development), on a store
 * error, or while a checkout is open: say it did not work and to try again.
 */
export async function restorePurchases(): Promise<boolean> {
  try {
    return (await handle()?.restore()) === true;
  } catch {
    return false; // a store error must never break the game
  }
}

/**
 * At start-up: `handler(id, key)` is called for each purchase that answered `'pending'` and went through later, even
 * one that went through while the game was closed. Grant the item there, exactly as on `'bought'`. A tab closed
 * mid-grant gets the same `key` again on the next visit: skip a key your save already holds, and save the grant and
 * its key in one write. A grant that awaits something returns its promise.
 */
export function onPurchaseCompleted(handler: (id: string, key: string) => void | Promise<unknown>): void {
  try {
    const h = handle();
    if (h?.onCompleted) {
      h.onCompleted(handler);
      return;
    }
    // The published page starts the store AFTER the game's own script, so the handler waits here and the store takes
    // it over when it starts. In development nothing ever takes it, which is fine: nothing is ever sold there.
    const g = globalThis as { __ongamePurchasesCompleted?: ((id: string, key: string) => void | Promise<unknown>)[] };
    (g.__ongamePurchasesCompleted ??= []).push(handler);
  } catch {
    /* a store error must never break the game */
  }
}
