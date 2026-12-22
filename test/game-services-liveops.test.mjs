import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripTypeScriptTypes } from 'node:module';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const DAY = 86_400_000;
const T0 = Date.parse('2026-12-10T00:00:00Z');
const settings = {
  gameId: 'fixture-game', storageNamespace: 'fixture-save',
  wallet: { currencies: [{ id: 'coins', start: 100 }], items: [{ id: 'hammer', start: 0 }] },
  liveops: {
    daily: { start: '2026-12-10T00:00:00Z', hours: 24, everyDays: 1, rewards: [{ coins: 10 }, { coins: 20 }, { hammer: 1 }] },
    offers: [{ id: 'weekend', start: '2026-12-12T00:00:00Z', hours: 48, everyDays: 7, cost: { coins: 50 }, reward: { hammer: 3 } }],
    events: [{ id: 'race', start: '2026-12-11T00:00:00Z', hours: 72, tiers: [{ points: 5, reward: { coins: 30 } }] }],
  },
};
const memoryStorage = () => { const data = new Map(); return { getItem: k => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); } }; };

async function withLiveOps(run, { blockStorage = false } = {}) {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const dir = await mkdtemp(join(tmpdir(), 'game-services-liveops-'));
  try {
    await writeFile(join(dir, 'config.mjs'), `export default ${JSON.stringify(settings)}`);
    if (blockStorage) {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        get() { throw new DOMException("Failed to read the 'localStorage' property from 'Window': Access is denied for this document.", 'SecurityError'); },
      });
    } else {
      globalThis.localStorage = memoryStorage();
    }
    for (const name of ['wallet', 'liveops']) {
      const code = (await readFile(new URL(`../skills/game-services/packages/${name}/index.ts`, import.meta.url), 'utf8'))
        .replaceAll("'./ongame-services/config'", "'./config.mjs'").replaceAll("'./wallet'", "'./wallet.mjs'");
      await writeFile(join(dir, `${name}.mjs`), stripTypeScriptTypes(code));
    }
    const walletMod = await import(pathToFileURL(join(dir, 'wallet.mjs')));
    const { createWallet } = walletMod;
    const { createLiveOps } = await import(pathToFileURL(join(dir, 'liveops.mjs')));
    // A "device" is one save; start() is a fresh app launch on it with the clock the test sets.
    const storage = memoryStorage();
    const device = { t: T0 + 3_600_000, storage, createLiveOps, walletMod };
    device.start = () => {
      const now = () => device.t;
      const wallet = createWallet(settings, { storage, now });
      return { wallet, live: createLiveOps(settings, wallet, { storage, now }) };
    };
    await run(device);
  } finally {
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage); else delete globalThis.localStorage;
    await rm(dir, { recursive: true, force: true });
  }
}

test('the daily reward is paid once per day across restarts and clock changes, and the streak advances', () => withLiveOps(device => {
  let { wallet, live } = device.start();
  assert.equal(live.claimDaily(), 'granted');
  assert.equal(live.claimDaily(), 'unavailable');
  ({ wallet, live } = device.start());
  assert.equal(live.claimDaily(), 'unavailable', 'a restart does not reopen today');
  // The player moves the clock forward one day, claims, then sets it back: yesterday stays closed.
  device.t += DAY;
  ({ wallet, live } = device.start());
  assert.equal(live.daily().day, 1);
  assert.equal(live.claimDaily(), 'granted');
  device.t -= DAY;
  ({ wallet, live } = device.start());
  assert.equal(live.claimDaily(), 'unavailable', 'a clock set back cannot claim again');
  assert.equal(wallet.balance('coins'), 130);
  // Two days later: a missed day restarts the streak at day 1.
  device.t += 3 * DAY;
  ({ wallet, live } = device.start());
  assert.equal(live.daily().day, 0);
}));

test('an event starts and ends on its calendar and pays each tier once', () => withLiveOps(device => {
  let { live, wallet } = device.start();
  assert.equal(live.events()[0].active, false);
  assert.equal(live.addPoints('race', 5), 0, 'no progress before the start');
  device.t = Date.parse('2026-12-11T00:00:00Z');
  ({ live, wallet } = device.start());
  assert.equal(live.events()[0].active, true);
  assert.equal(live.claimTier('race', 0), 'unavailable');
  assert.equal(live.addPoints('race', 5), 5);
  assert.equal(live.claimTier('race', 0), 'granted');
  assert.equal(device.start().live.claimTier('race', 0), 'duplicate');
  device.t = Date.parse('2026-12-14T00:00:00Z');
  ({ live, wallet } = device.start());
  assert.equal(live.events()[0].active, false, 'ends exactly at start + hours');
  assert.equal(live.addPoints('race', 1), 0);
  assert.equal(wallet.balance('coins'), 130);
}));

test('a repeating offer is bought once per run and comes back on its next run', () => withLiveOps(device => {
  let { live, wallet } = device.start();
  assert.equal(live.buyOffer('weekend'), 'unavailable');
  device.t = Date.parse('2026-12-12T10:00:00Z');
  ({ live, wallet } = device.start());
  assert.equal(live.buyOffer('weekend'), 'bought');
  assert.equal(device.start().live.buyOffer('weekend'), 'duplicate');
  device.t += 7 * DAY;
  ({ live, wallet } = device.start());
  assert.equal(live.offers()[0].bought, false);
  assert.equal(live.buyOffer('weekend'), 'bought');
  device.t += 7 * DAY;
  ({ live, wallet } = device.start());
  assert.equal(live.buyOffer('weekend'), 'insufficient');
  assert.equal(wallet.balance('hammer'), 6);
  assert.equal(wallet.balance('coins'), 0);
}));

test('a crash between saving and paying is retried once: same daily reward, offer paid for once', () => withLiveOps(device => {
  device.t = Date.parse('2026-12-11T10:00:00Z');
  assert.equal(device.start().live.claimDaily(), 'granted', 'streak day 0: 10 coins');
  device.t += DAY;
  // The app dies inside the grant, after liveops saved streak day 1 and the offer took its 50 coins.
  const crashing = { ...device.start().wallet, grant: () => { throw Error('crash'); } };
  const live = device.createLiveOps(settings, crashing, { storage: device.storage, now: () => device.t });
  assert.throws(() => live.claimDaily());
  assert.throws(() => live.buyOffer('weekend'));
  const after = device.start();
  assert.equal(after.live.claimDaily(), 'granted');
  assert.equal(after.live.buyOffer('weekend'), 'bought');
  assert.equal(after.wallet.balance('coins'), 80, '100 + 10 + 20 for streak day 1 - 50 for the offer once');
  assert.equal(after.wallet.balance('hammer'), 3);
}));

test('importing liveops when localStorage throws still starts and runs without storage', () => withLiveOps(({ createLiveOps, walletMod }) => {
  const live = createLiveOps(settings, walletMod, { now: () => Date.parse('2026-12-11T01:00:00Z') });
  assert.equal(live.claimDaily(), 'granted');
  assert.equal(live.claimDaily(), 'unavailable');
  assert.equal(live.addPoints('race', 5), 5);
  assert.equal(live.claimTier('race', 0), 'granted');
  assert.equal(walletMod.balance('coins'), 140);
}, { blockStorage: true }));
