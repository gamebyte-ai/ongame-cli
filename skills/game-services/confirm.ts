/** Explicit development confirmation. Closing or cancelling never grants a reward. */
export type TestConfirmation = (message: string) => boolean | Promise<boolean>;

export const confirmTest: TestConfirmation = (message) => {
  if (typeof globalThis.confirm !== 'function') return false;
  return globalThis.confirm(`TEST — no charge, no real purchase or ad.\n\n${message}\n\nOK confirms this simulated action. Cancel grants nothing.`);
};

/** Fail closed on native shells, including a broken platform detector. */
export function isNativePlatform(): boolean {
  try {
    const env = (import.meta as ImportMeta & { env?: { MODE?: string } }).env;
    if (env?.MODE === 'store') return true;
    const capacitor = (globalThis as typeof globalThis & {
      Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
    }).Capacitor;
    return capacitor?.isNativePlatform?.() === true ||
      (typeof capacitor?.getPlatform === 'function' && capacitor.getPlatform() !== 'web');
  } catch {
    return true;
  }
}
