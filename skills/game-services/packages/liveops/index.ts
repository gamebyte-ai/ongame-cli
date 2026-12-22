/** Daily rewards, offers and timed events on one calendar. Every reward is paid once through wallet.grant. */
import config from './ongame-services/config';
import * as walletModule from './wallet';
import type { Bundle, GrantResult } from './wallet';

export interface Schedule { start: string; hours: number; everyDays?: number }
export interface Offer extends Schedule { id: string; reward: Bundle; cost?: Bundle; sku?: string }
export interface GameEvent extends Schedule { id: string; tiers: { points: number; reward: Bundle }[] }
export interface LiveOpsConfig {
  gameId: string;
  storageNamespace: string;
  liveops: { daily?: Schedule & { rewards: Bundle[] }; offers: Offer[]; events: GameEvent[] };
}
export interface Occurrence { key: string; index: number; active: boolean; startsAt: number; endsAt: number }
type Wallet = Pick<typeof walletModule, 'grant' | 'spend' | 'hasClaimed'>;
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
interface Save { highWater: number; daily?: { period: number; day: number }; points: Record<string, number> }

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** The occurrence of a schedule at time t: the current one, the next one if none runs, or the last one. */
export function occurrence(id: string, s: Schedule, t: number): Occurrence {
  const first = Date.parse(s.start);
  const length = s.hours * HOUR;
  const period = (s.everyDays ?? 0) * DAY;
  let index = period && t > first ? Math.floor((t - first) / period) : 0;
  if (period && t >= first + index * period + length) index++;
  const startsAt = first + index * period;
  return { key: `${id}#${index}`, index, active: t >= startsAt && t < startsAt + length, startsAt, endsAt: startsAt + length };
}

function resolveStorage(explicit?: Storage | null): Storage {
  if (explicit) return explicit;
  if (explicit === undefined) {
    try {
      if (globalThis.localStorage) return globalThis.localStorage;
    } catch { /* blocked storage */ }
  }
  let saved: string | null = null;
  return { getItem: () => saved, setItem: (_key, value) => { saved = value; } };
}

export function createLiveOps(settings: LiveOpsConfig, wallet: Wallet, options: { storage?: Storage | null; now?: () => number } = {}) {
  const storage = resolveStorage(options.storage);
  const clock = options.now ?? Date.now;
  const key = `ongame:${settings.gameId}:${settings.storageNamespace}:liveops`;
  const { daily: dailyConfig, offers: offerList, events: eventList } = settings.liveops;
  const listeners = new Set<() => void>();

  function load(): Save { const raw = storage.getItem(key); return raw ? JSON.parse(raw) as Save : { highWater: 0, points: {} }; }
  function store(save: Save) { storage.setItem(key, JSON.stringify(save)); for (const listener of listeners) listener(); }
  /** Time never runs backwards: a device clock set back cannot reopen a period reached by a stored claim. */
  function now(save = load()): number { save.highWater = Math.max(save.highWater, clock()); return save.highWater; }

  function dailyState() {
    if (!dailyConfig) return null;
    const save = load();
    const t = now(save);
    const { index: period, active, endsAt } = occurrence('daily', dailyConfig, t);
    const last = save.daily;
    // A started claim keeps its day so a retry after a crash pays the same reward; a missed day restarts the streak.
    const day = last?.period === period ? last.day
      : last?.period === period - 1 && wallet.hasClaimed(`daily:${period - 1}`) ? (last.day + 1) % dailyConfig.rewards.length : 0;
    return { save, period, day, reward: dailyConfig.rewards[day], claimable: active && !wallet.hasClaimed(`daily:${period}`), nextAt: endsAt };
  }
  function daily() {
    const state = dailyState();
    if (!state) return null;
    const { save: _save, period: _period, ...shown } = state;
    return shown;
  }
  function claimDaily(): GrantResult | 'unavailable' {
    const state = dailyState();
    if (!state?.claimable) return 'unavailable';
    state.save.daily = { period: state.period, day: state.day };
    store(state.save);
    return wallet.grant(`daily:${state.period}`, state.reward, 'daily');
  }

  function offers() {
    const t = now();
    return offerList.map(offer => {
      const o = occurrence(offer.id, offer, t);
      return { id: offer.id, reward: offer.reward, cost: offer.cost, sku: offer.sku, active: o.active,
        startsAt: o.startsAt, endsAt: o.endsAt, bought: wallet.hasClaimed(`offer:${o.key}`) };
    });
  }
  function activeOffer(id: string) {
    const offer = offerList.find(o => o.id === id);
    const o = offer && occurrence(id, offer, now());
    return offer && o?.active ? { offer, grantId: `offer:${o.key}` } : null;
  }
  /** Buy a coin-priced offer once per occurrence. A retry after a crash between pay and grant pays nothing twice. */
  function buyOffer(id: string): 'bought' | 'insufficient' | 'duplicate' | 'unavailable' {
    const found = activeOffer(id);
    if (!found?.offer.cost) return 'unavailable';
    if (wallet.hasClaimed(found.grantId)) return 'duplicate';
    if (wallet.spend(`${found.grantId}:pay`, found.offer.cost, 'offer') === 'insufficient') return 'insufficient';
    wallet.grant(found.grantId, found.offer.reward, 'offer');
    return 'bought';
  }
  /** For a store-priced offer: buy(offer.sku, () => grantOffer(offer.id)). Throws when the offer is not running. */
  function grantOffer(id: string): GrantResult {
    const found = activeOffer(id);
    if (!found?.offer.sku) throw Error(`offer ${id} is not running`);
    return wallet.grant(found.grantId, found.offer.reward, 'offer');
  }

  function events() {
    const save = load();
    const t = now(save);
    return eventList.map(event => {
      const o = occurrence(event.id, event, t);
      const points = save.points[o.key] ?? 0;
      return { id: event.id, active: o.active, startsAt: o.startsAt, endsAt: o.endsAt, points,
        tiers: event.tiers.map((tier, i) => ({ ...tier, claimed: wallet.hasClaimed(`event:${o.key}:${i}`), reached: points >= tier.points })) };
    });
  }
  function runningEvent(id: string) {
    const event = eventList.find(e => e.id === id);
    const save = load();
    const o = event && occurrence(id, event, now(save));
    return event && o?.active ? { event, save, o } : null;
  }
  /** Add progress to a running event; returns the new total, or 0 when the event is not running. */
  function addPoints(id: string, amount: number): number {
    const running = runningEvent(id);
    if (!running || !Number.isSafeInteger(amount) || amount <= 0) return 0;
    const { save, o } = running;
    save.points[o.key] = (save.points[o.key] ?? 0) + amount;
    store(save);
    return save.points[o.key];
  }
  function claimTier(id: string, tier: number): GrantResult | 'unavailable' {
    const running = runningEvent(id);
    const goal = running?.event.tiers[tier];
    if (!running || !goal || (running.save.points[running.o.key] ?? 0) < goal.points) return 'unavailable';
    return wallet.grant(`event:${running.o.key}:${tier}`, goal.reward, 'event');
  }
  function onChange(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

  return { daily, claimDaily, offers, buyOffer, grantOffer, events, addPoints, claimTier, onChange };
}

export const { daily, claimDaily, offers, buyOffer, grantOffer, events, addPoints, claimTier, onChange } =
  createLiveOps(config as LiveOpsConfig, walletModule);
