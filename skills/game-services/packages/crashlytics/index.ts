/** The host supplies its configured Firebase app or Capacitor plugin after consent. */
type Provider =
  | { recordError(error: Error): unknown }
  | { recordException(options: { message: string }): Promise<void> };

export async function connectCrashlytics(
  configured: boolean,
  load: () => Promise<Provider>,
): Promise<(error: Error) => Promise<boolean>> {
  const disabled = async () => false;
  if (!configured) return disabled;
  let provider: Provider;
  try {
    provider = await load();
  } catch {
    return disabled;
  }
  return async error => {
    try {
      if ('recordError' in provider) await provider.recordError(error);
      else await provider.recordException({ message: error.message });
      return true;
    } catch {
      return false;
    }
  };
}
