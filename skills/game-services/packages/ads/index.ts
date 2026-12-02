/** Rewarded-only fake ads for web development. The caller pauses and resumes its game. */
import config from './ongame-services/config';
import { confirmTest, isNativePlatform, type TestConfirmation } from './ongame-services/confirm';

export interface AdsConfig {
  gameId: string;
  storageNamespace: string;
  mode: string;
  ads: { firstLevel: number; cooldownMs: number };
}
export function createFakeAds(settings: AdsConfig, options: {
  confirm?: TestConfirmation;
  isNative?: () => boolean;
  now?: () => number;
} = {}) {
  const confirm = options.confirm ?? confirmTest;
  const native = options.isNative ?? isNativePlatform;
  const now = options.now ?? Date.now;
  let level = 1;
  let busy = false;
  let nextReward = -Infinity;
  function rewardedReady() {
    try {
      return settings.mode === 'fake' && !native() && !busy &&
        level >= settings.ads.firstLevel && now() >= nextReward;
    } catch { return false; }
  }
  function setLevel(value: number) { level = Number.isFinite(value) ? value : 0; }
  function watchRewardedReady(onChange: (ready: boolean) => void) {
    let previous = rewardedReady();
    onChange(previous);
    const timer = setInterval(() => {
      const ready = rewardedReady();
      if (ready !== previous) { previous = ready; onChange(ready); }
    }, 250);
    return () => clearInterval(timer);
  }
  async function showRewarded(placement: string): Promise<boolean> {
    if (!rewardedReady()) return false;
    busy = true;
    try {
      if (await confirm(`Simulate rewarded ad for ${placement}? Confirm to earn the test reward.`) !== true) return false;
      if (settings.mode !== 'fake' || native()) return false;
      nextReward = now() + settings.ads.cooldownMs;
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
