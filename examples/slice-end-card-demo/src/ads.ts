/**
 * Ads: an interstitial between levels, and a rewarded ad the player chooses (extra moves, a revive, double coins).
 *
 * Like `telemetry.ts`, this is a seam, not an ad SDK. The handle (`globalThis.ongameAds`) only appears once the
 * finished game has an ad id: the published page installs Google's browser game ads, and a store app wrapped with
 * AdMob installs native ads. During development it is absent, so every call returns at once and no ad shows. Write the
 * calls while writing the level flow; they start showing ads by themselves later.
 *
 * TWO RULES, both load-bearing:
 *
 * 1. Call these from the player's tap (the "Next level" or rewarded-ad button handler). Ad networks are expected to
 *    refuse an ad that no user action started, silently (studio rule, not measured in this repo).
 * 2. AWAIT them, and keep the game paused and muted until they resolve. A rewarded ad gives the reward only when it
 *    resolves `true`; never grant it on `false`.
 */

/** The handle the deploy step or the store wrapper installs. Absent during development, and that is the normal case. */
interface AdsHandle {
  interstitial: (placement: string) => Promise<void>;
  rewardedReady: () => boolean;
  rewarded: (placement: string) => Promise<boolean>;
  privacyOptionsRequired?: () => boolean;
  showPrivacyOptions?: () => Promise<void>;
}

const handle = (): AdsHandle | undefined => (globalThis as { ongameAds?: AdsHandle }).ongameAds;

/** Between levels, from the "Next" tap. `placement` names the spot in reports (e.g. `level_end`). */
export async function showInterstitial(placement: string): Promise<void> {
  try {
    await handle()?.interstitial(placement);
  } catch {
    /* an ad must never break the game */
  }
}

/** Current readiness only: offers can arrive later. Use watchRewardedReady while the reward screen is open. */
export function rewardedReady(): boolean {
  try {
    return handle()?.rewardedReady() === true;
  } catch {
    return false;
  }
}

/**
 * On screen open: `const stop = watchRewardedReady(ready => { watchButton.visible = ready; });`
 * On screen close or destruction: `stop()`. Start one watcher each time the screen opens.
 * Reports immediately, then only when readiness changes. Polls every 250 ms so a delayed offer appears without
 * reopening the screen; the ad handle keeps its own request throttle (30 seconds on the web after no fill).
 * This never shows an ad: keep showRewarded in the player's tap handler and await its result before rewarding.
 */
export function watchRewardedReady(onChange: (ready: boolean) => void): () => void {
  let previous = rewardedReady();
  onChange(previous);
  const timer = setInterval(() => {
    const ready = rewardedReady();
    if (ready !== previous) {
      previous = ready;
      onChange(ready);
    }
  }, 250);
  return () => clearInterval(timer);
}

/** From the tap on a button with the video icon and a short reward label, never "Watch ad". Resolves `true` only when the player earned the reward. */
export async function showRewarded(placement: string): Promise<boolean> {
  try {
    return (await handle()?.rewarded(placement)) === true;
  } catch {
    return false;
  }
}

/**
 * Show a "Privacy choices" button in the settings screen while this is true. Where the law requires it, a player who
 * gave ad consent must be able to change it, and the store app reports that here.
 */
export function privacyOptionsRequired(): boolean {
  try {
    return handle()?.privacyOptionsRequired?.() === true;
  } catch {
    return false;
  }
}

/** From the "Privacy choices" tap: opens Google's consent form again. */
export async function showPrivacyOptions(): Promise<void> {
  try {
    await handle()?.showPrivacyOptions?.();
  } catch {
    /* a consent form must never break the game */
  }
}
