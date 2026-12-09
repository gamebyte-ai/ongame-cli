/** Coins, items, reward ledger and optional lives. Every change is one save write that carries its grant id. */
import config from './ongame-services/config';

export type Bundle = { [id: string]: number | undefined; lives?: number; unlimitedLivesMs?: number };
export type GrantResult = 'granted' | 'duplicate';
export type SpendResult = 'spent' | 'insufficient' | 'duplicate';
export interface LivesState { count: number; max: number; nextRefillAt: number | null; unlimitedUntil: number }
export interface WalletConfig {
  gameId: string;
  storageNamespace: string;
  wallet: {
    currencies: { id: string; start: number }[];
    items: { id: string; start: number }[];
    lives?: { max: number; refillMs: number };
  };
}
interface Save {
  gameId: string;
  balances: Record<string, number>;
  claimed: string[];
  lives?: { count: number; since: number; unlimitedUntil: number };
}
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

// Oldest claim ids are dropped past this; every reward source uses ids that do not come back after that long.
const LEDGER_LIMIT = 2000;

export function createWallet(settings: WalletConfig, options: { storage?: Storage; now?: () => number } = {}) {
  const storage = options.storage ?? globalThis.localStorage;
  const now = options.now ?? Date.now;
  const key = `ongame:${settings.gameId}:${settings.storageNamespace}:wallet`;
  const known = new Set([...settings.wallet.currencies, ...settings.wallet.items].map(entry => entry.id));
  const livesConfig = settings.wallet.lives;
  const listeners = new Set<() => void>();

  function fresh(): Save {
    const balances: Record<string, number> = {};
    for (const entry of [...settings.wallet.currencies, ...settings.wallet.items]) balances[entry.id] = entry.start;
    return { gameId: settings.gameId, balances, claimed: [],
      ...(livesConfig ? { lives: { count: livesConfig.max, since: now(), unlimitedUntil: 0 } } : {}) };
  }
  // Read the save on every call so another tab's write is never overwritten with stale state.
  function load(): Save {
    const raw = storage.getItem(key);
    if (!raw) return fresh();
    const save = JSON.parse(raw) as Save;
    if (save.gameId !== settings.gameId) throw Error(`wallet save belongs to ${save.gameId}`);
    for (const entry of [...settings.wallet.currencies, ...settings.wallet.items]) save.balances[entry.id] ??= entry.start;
    if (livesConfig && !save.lives) save.lives = fresh().lives;
    return save;
  }
  function store(save: Save) {
    if (save.claimed.length > LEDGER_LIMIT) save.claimed = save.claimed.slice(-LEDGER_LIMIT);
    storage.setItem(key, JSON.stringify(save));
    for (const listener of listeners) listener();
  }
  // Refill whole lives from timestamps, so time away and restarts count without a timer.
  function refill(save: Save, at: number) {
    const lives = save.lives;
    if (!livesConfig || !lives) return;
    if (lives.count >= livesConfig.max) { lives.since = at; return; }
    const gained = Math.max(0, Math.floor((at - lives.since) / livesConfig.refillMs));
    lives.count = Math.min(livesConfig.max, lives.count + gained);
    lives.since = lives.count >= livesConfig.max ? at : lives.since + gained * livesConfig.refillMs;
  }
  function entries(bundle: Bundle) {
    return Object.entries(bundle).filter(([id, amount]) => id !== 'lives' && id !== 'unlimitedLivesMs' && amount);
  }
  function check(bundle: Bundle) {
    for (const [id, amount] of Object.entries(bundle)) {
      if (amount === undefined) continue;
      if (!Number.isSafeInteger(amount) || amount < 0) throw Error(`wallet amount for ${id} must be a whole number >= 0`);
      if (id !== 'lives' && id !== 'unlimitedLivesMs' && !known.has(id)) throw Error(`unknown wallet id: ${id}`);
      if ((id === 'lives' || id === 'unlimitedLivesMs') && amount && !livesConfig) throw Error('this game has no lives');
    }
  }

  function grant(grantId: string, bundle: Bundle, _source: string): GrantResult {
    if (!grantId) throw Error('grant needs a durable grant id');
    check(bundle);
    const save = load();
    if (save.claimed.includes(grantId)) return 'duplicate';
    for (const [id, amount] of entries(bundle)) save.balances[id] += amount!;
    if (save.lives) {
      const at = now();
      refill(save, at);
      // Granted lives may go above the cap, as in shipped puzzle games; refill only tops up to the cap.
      save.lives.count += bundle.lives ?? 0;
      if (bundle.unlimitedLivesMs) save.lives.unlimitedUntil = Math.max(save.lives.unlimitedUntil, at) + bundle.unlimitedLivesMs;
    }
    save.claimed.push(grantId);
    store(save);
    return 'granted';
  }

  function spend(spendId: string, cost: Bundle, _reason: string): SpendResult {
    if (!spendId) throw Error('spend needs a durable spend id');
    check(cost);
    if (cost.unlimitedLivesMs) throw Error('unlimited lives cannot be spent');
    const save = load();
    if (save.claimed.includes(spendId)) return 'duplicate';
    if (!affordable(save, cost)) return 'insufficient';
    for (const [id, amount] of entries(cost)) save.balances[id] -= amount!;
    if (save.lives && cost.lives) save.lives.count -= cost.lives;
    save.claimed.push(spendId);
    store(save);
    return 'spent';
  }

  function affordable(save: Save, cost: Bundle) {
    if (save.lives) refill(save, now());
    if (cost.lives && (save.lives?.count ?? 0) < cost.lives) return false;
    return entries(cost).every(([id, amount]) => (save.balances[id] ?? 0) >= amount!);
  }
  function canAfford(cost: Bundle) { check(cost); return affordable(load(), cost); }
  function balance(id: string) { return load().balances[id] ?? 0; }
  function hasClaimed(grantId: string) { return load().claimed.includes(grantId); }

  function lives(): LivesState | null {
    if (!livesConfig) return null;
    const save = load();
    const at = now();
    refill(save, at);
    const { count, since, unlimitedUntil } = save.lives!;
    return { count, max: livesConfig.max, unlimitedUntil,
      nextRefillAt: count >= livesConfig.max ? null : since + livesConfig.refillMs };
  }
  /** Start a level. Free while an unlimited-lives window runs; false when no life is left. */
  function useLife(): boolean {
    if (!livesConfig) return true;
    const save = load();
    const at = now();
    if (save.lives!.unlimitedUntil > at) return true;
    refill(save, at);
    if (save.lives!.count < 1) return false;
    // A full bar starts its refill clock when the first life is used.
    if (save.lives!.count >= livesConfig.max) save.lives!.since = at;
    save.lives!.count -= 1;
    store(save);
    return true;
  }
  function onChange(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

  return { grant, spend, balance, canAfford, hasClaimed, lives, useLife, onChange };
}

export const { grant, spend, balance, canAfford, hasClaimed, lives, useLife, onChange } = createWallet(config as WalletConfig);
