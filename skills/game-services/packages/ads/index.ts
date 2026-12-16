/** Rewarded-only fake ads for web development. The caller pauses and resumes its game.
 *  `placements` gives a placement its own first level (Cube Land: `double` from 11). `dailyCap` limits rewarded
 *  ads per UTC day once the player reaches `fromLevel` (Cube Land: 5 a day from level 54); the count is saved per game and save. */
import config from './ongame-services/config';
import { confirmTest, isNativePlatform, type TestConfirmation } from './ongame-services/confirm';

export interface AdsConfig {
  gameId: string;
  storageNamespace: string;
  mode: string;
  ads: { firstLevel: number; cooldownMs: number; placements?: Record<string, number>; dailyCap?: { count: number; fromLevel: number } };
}
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
export function createFakeAds(settings: AdsConfig, options: {
  confirm?: TestConfirmation;
  isNative?: () => boolean;
  now?: () => number;
  storage?: Storage | null;
} = {}) {
  const confirm = options.confirm ?? confirmTest;
  const native = options.isNative ?? isNativePlatform;
  const now = options.now ?? Date.now;
  let level = 1;
  let busy = false;
  let nextReward = -Infinity;
  const storage = options.storage === undefined ? globalThis.localStorage ?? null : options.storage;
  const capKey = `ongame:${settings.gameId}:${settings.storageNamespace}:ads-daily`;
  const today = () => Math.floor(now() / 86_400_000);
  function watchedToday() {
    try {
      const saved = JSON.parse(storage?.getItem(capKey) ?? 'null');
      return saved?.day === today() && Number.isFinite(saved.count) ? saved.count : 0;
    } catch { return 0; }
  }
  function rewardedReady(placement?: string) {
    try {
      const { firstLevel, placements, dailyCap } = settings.ads;
      const capped = !!dailyCap && level >= dailyCap.fromLevel && watchedToday() >= dailyCap.count;
      return settings.mode === 'fake' && !native() && !busy && !capped &&
        level >= (placements?.[placement ?? ''] ?? firstLevel) && now() >= nextReward;
    } catch { return false; }
  }
  function setLevel(value: number) { level = Number.isFinite(value) ? value : 0; }
  function watchRewardedReady(onChange: (ready: boolean) => void, placement?: string) {
    let previous = rewardedReady(placement);
    onChange(previous);
    const timer = setInterval(() => {
      const ready = rewardedReady(placement);
      if (ready !== previous) { previous = ready; onChange(ready); }
    }, 250);
    return () => clearInterval(timer);
  }
  async function showRewarded(placement: string): Promise<boolean> {
    if (!rewardedReady(placement)) return false;
    busy = true;
    try {
      if (await confirm(`Simulate rewarded ad for ${placement}? Confirm to earn the test reward.`) !== true) return false;
      if (settings.mode !== 'fake' || native()) return false;
      nextReward = now() + settings.ads.cooldownMs;
      try { storage?.setItem(capKey, JSON.stringify({ day: today(), count: watchedToday() + 1 })); } catch {}
      return true;
    } catch { return false; }
    finally { busy = false; }
  }
  async function showInterstitial(_placement: string): Promise<void> {}
  function privacyOptionsRequired() { return false; }
  async function showPrivacyOptions(): Promise<void> {}
  return { rewardedReady, setLevel, watchRewardedReady, showRewarded, showInterstitial, privacyOptionsRequired, showPrivacyOptions };
}
export const { rewardedReady, setLevel, watchRewardedReady, showRewarded, showInterstitial, privacyOptionsRequired, showPrivacyOptions } = createFakeAds(config);
