/** Remote config: typed local defaults, then the last valid cached revision, then the server file.
 * Values are fixed for the session once `loadConfig` settles; a later download applies next session.
 */
import config from './ongame-services/config';
import defaults from './ongame-services/remote-defaults';

export type ConfigValues = typeof defaults;
type Json = string | number | boolean | { [key: string]: Json };
type Cohort = { id: string; weight: number; values?: Json };
type Payload = { revision: string; values?: Json; cohorts?: Cohort[] };
export type ConfigSession = { revision: string; cohort: string; source: 'defaults' | 'cache' | 'server' };
type FirebaseConfig = { fetchAndActivate(): Promise<boolean>; getString(key: string): string };
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** Every key and type must already exist in the defaults; numbers are finite and not negative. */
function fits(value: unknown, shape: unknown): boolean {
  if (shape !== null && typeof shape === 'object') {
    return value !== null && typeof value === 'object' && !Array.isArray(value) &&
      Object.entries(value).every(([k, v]) => Object.prototype.hasOwnProperty.call(shape, k) && fits(v, (shape as Record<string, unknown>)[k]));
  }
  if (typeof shape === 'number') return typeof value === 'number' && Number.isFinite(value) && value >= 0;
  return typeof value === typeof shape;
}

function valid(p: unknown, shape: unknown): p is Payload {
  if (!p || typeof p !== 'object') return false;
  const { revision, values, cohorts } = p as Payload;
  if (typeof revision !== 'string' || !/^[\w.:-]{1,64}$/.test(revision)) return false;
  if (values !== undefined && !fits(values, shape)) return false;
  if (cohorts === undefined) return true;
  if (!Array.isArray(cohorts) || cohorts.reduce((sum, c) => sum + (c?.weight ?? 0), 0) > 100) return false;
  return cohorts.every(c => c && /^[\w-]{1,32}$/.test(c.id) && c.id !== 'base' && Number.isInteger(c.weight) &&
    c.weight >= 0 && (c.values === undefined || fits(c.values, shape)));
}

function merge<T>(base: T, patch: Json | undefined): T {
  if (patch === undefined || typeof patch !== 'object') return (patch ?? base) as T;
  const out = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) out[k] = merge(out[k], v);
  return out as T;
}

export function createRemoteConfig<T extends object>(shape: T, options: {
  key: string; url: string; timeoutMs?: number;
  firebase?: FirebaseConfig;
  storage?: Storage | null; fetch?: typeof fetch; random?: () => number;
  track?: (name: string, meta: Record<string, string>) => void;
}) {
  let values: T = shape;
  let current: ConfigSession | null = null;
  let loading: Promise<ConfigSession> | null = null;

  const store = (): Storage | null => {
    if (options.storage !== undefined) return options.storage;
    try { return globalThis.localStorage ?? null; } catch { return null; }
  };
  const readCache = (): Payload | null => {
    try { const p = JSON.parse(store()?.getItem(options.key) ?? 'null'); return valid(p, shape) ? p : null; } catch { return null; }
  };
  /** A stable 0-99 bucket per player, kept beside the cache. */
  function bucket(): number {
    const key = options.key + ':bucket';
    try {
      const storage = store();
      const saved = Number(storage?.getItem(key) ?? NaN);
      if (Number.isInteger(saved) && saved >= 0 && saved < 100) return saved;
      const fresh = Math.floor((options.random ?? Math.random)() * 100);
      storage?.setItem(key, String(fresh));
      return fresh;
    } catch { return 0; }
  }
  function apply(p: Payload, source: ConfigSession['source']): ConfigSession {
    let edge = 0;
    const b = bucket();
    const cohort = p.cohorts?.find(c => b < (edge += c.weight));
    values = merge(merge(shape, p.values), cohort?.values);
    return { revision: p.revision, cohort: cohort?.id ?? 'base', source };
  }
  async function readFirebase(sdk: FirebaseConfig): Promise<Payload | null> {
    try {
      await sdk.fetchAndActivate();
      const p = JSON.parse(sdk.getString('ongame_config'));
      return valid(p, shape) ? p : null;
    } catch { return null; }
  }
  async function download(): Promise<Payload | null> {
    try {
      let p = options.firebase ? await readFirebase(options.firebase) : null;
      if (!p) {
        const res = await (options.fetch ?? globalThis.fetch)(options.url, { cache: 'no-cache' });
        if (!res.ok) return null;
        const body = await res.json();
        if (!valid(body, shape)) return null;
        p = body;
      }
      store()?.setItem(options.key, JSON.stringify(p));
      return p;
    } catch { return null; }
  }
  /** Call once at boot before reading values. Waits for the server at most `timeoutMs`. */
  function loadConfig(): Promise<ConfigSession> {
    loading ??= (async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<null>(r => { timer = setTimeout(() => r(null), options.timeoutMs ?? 1500); });
      const fresh = await Promise.race([download(), late]);
      clearTimeout(timer);
      const cached = fresh ? null : readCache();
      current = fresh ? apply(fresh, 'server') : cached ? apply(cached, 'cache') : { revision: 'defaults', cohort: 'base', source: 'defaults' };
      try { options.track?.('config_applied', { ...current }); } catch { /* analytics must never break the game */ }
      return current;
    })();
    return loading;
  }
  return { loadConfig, configValues: () => values, configSession: () => current };
}

let firebase: FirebaseConfig | undefined;
export function setFirebaseRemoteConfig(sdk?: FirebaseConfig): void {
  firebase = sdk;
}

const remote = createRemoteConfig(defaults, {
  get firebase() { return firebase; },
  key: `ongame:${config.gameId}:${config.storageNamespace}:remote-config`,
  url: config.remoteConfig.url,
  timeoutMs: config.remoteConfig.timeoutMs,
  track: (name, meta) => (globalThis as { ongameTelemetry?: { track: (n: string, m: object) => void } }).ongameTelemetry?.track(name, meta),
});

/** Boot: `await loadConfig()`. It also feeds the ad spacing to the ads package. */
export async function loadConfig(): Promise<ConfigSession> {
  const session = await remote.loadConfig();
  const ads = (remote.configValues() as { ads?: typeof config.ads }).ads;
  if (ads) Object.assign(config.ads, ads);
  return session;
}
export const configValues = remote.configValues as () => ConfigValues;
export const configSession = remote.configSession;
