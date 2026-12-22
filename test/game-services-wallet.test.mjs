import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripTypeScriptTypes } from 'node:module';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const settings = {
  gameId: 'fixture-game', storageNamespace: 'fixture-save',
  wallet: { currencies: [{ id: 'coins', start: 10 }], items: [{ id: 'hammer', start: 0 }], lives: { max: 3, refillMs: 1000 } },
};
const memoryStorage = (data = new Map()) => ({ data, getItem: k => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); } });

async function withWallet(run, { blockStorage = false } = {}) {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const dir = await mkdtemp(join(tmpdir(), 'game-services-wallet-'));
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
    const code = (await readFile(new URL('../skills/game-services/packages/wallet/index.ts', import.meta.url), 'utf8'))
      .replaceAll("'./ongame-services/config'", "'./config.mjs'");
    await writeFile(join(dir, 'wallet.mjs'), stripTypeScriptTypes(code));
    await run(await import(pathToFileURL(join(dir, 'wallet.mjs'))));
  } finally {
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage); else delete globalThis.localStorage;
    await rm(dir, { recursive: true, force: true });
  }
}

test('a grant survives a restart once; a repeated grant id is not paid twice', () => withWallet(({ createWallet }) => {
  const storage = memoryStorage();
  const first = createWallet(settings, { storage });
  assert.equal(first.grant('daily:2026-12-09', { coins: 50, hammer: 1 }, 'daily'), 'granted');
  // A restart is a new wallet on the same save: the retry of the same reward is refused.
  const restarted = createWallet(settings, { storage });
  assert.equal(restarted.grant('daily:2026-12-09', { coins: 50, hammer: 1 }, 'daily'), 'duplicate');
  assert.equal(restarted.balance('coins'), 60);
  assert.equal(restarted.balance('hammer'), 1);
  assert.equal(restarted.hasClaimed('daily:2026-12-09'), true);
  // A crash before the one write leaves nothing: the save is unchanged and the retry pays once.
  const crashing = createWallet(settings, { storage: { getItem: k => storage.getItem(k), setItem() { throw Error('power loss'); } } });
  assert.throws(() => crashing.grant('event:e1', { coins: 5 }, 'event'), /power loss/);
  assert.equal(restarted.grant('event:e1', { coins: 5 }, 'event'), 'granted');
  assert.equal(restarted.balance('coins'), 65);
}));

test('a spend never makes a balance negative', () => withWallet(({ createWallet }) => {
  const wallet = createWallet(settings, { storage: memoryStorage() });
  assert.equal(wallet.spend('buy:1', { coins: 11 }, 'shop'), 'insufficient');
  assert.equal(wallet.spend('buy:2', { coins: 5, hammer: 1 }, 'shop'), 'insufficient');
  assert.equal(wallet.balance('coins'), 10);
  assert.equal(wallet.spend('buy:3', { coins: 10 }, 'shop'), 'spent');
  assert.equal(wallet.spend('buy:3', { coins: 10 }, 'shop'), 'duplicate');
  assert.equal(wallet.balance('coins'), 0);
  assert.throws(() => wallet.spend('buy:4', { coins: -5 }, 'shop'), /whole number/);
  assert.throws(() => wallet.grant('x', { gems: 1 }, 'shop'), /unknown wallet id/);
}));

test('two games never share a save', () => withWallet(({ createWallet }) => {
  const storage = memoryStorage();
  const a = createWallet(settings, { storage });
  const b = createWallet({ ...settings, gameId: 'other-game' }, { storage });
  a.grant('g1', { coins: 90 }, 'test');
  assert.equal(b.balance('coins'), 10);
  assert.equal(b.grant('g1', { coins: 1 }, 'test'), 'granted');
  assert.deepEqual([...storage.data.keys()].sort(),
    ['ongame:fixture-game:fixture-save:wallet', 'ongame:other-game:fixture-save:wallet']);
}));

test('lives refill on a timer and an unlimited window costs none', () => withWallet(({ createWallet }) => {
  let now = 0;
  const wallet = createWallet(settings, { storage: memoryStorage(), now: () => now });
  for (let i = 0; i < 3; i++) assert.equal(wallet.useLife(), true);
  assert.equal(wallet.useLife(), false);
  assert.deepEqual(wallet.lives(), { count: 0, max: 3, nextRefillAt: 1000, unlimitedUntil: 0 });
  now = 2500;
  assert.equal(wallet.lives().count, 2);
  wallet.grant('unlimited:1', { unlimitedLivesMs: 10000 }, 'event');
  for (let i = 0; i < 5; i++) assert.equal(wallet.useLife(), true);
  assert.equal(wallet.lives().count, 2);
  const noLives = createWallet({ ...settings, wallet: { ...settings.wallet, lives: undefined } }, { storage: memoryStorage() });
  assert.equal(noLives.lives(), null);
  assert.equal(noLives.useLife(), true);
}));

test('importing wallet when localStorage throws still starts and runs without storage', () => withWallet(({ balance, grant, spend, hasClaimed }) => {
  assert.equal(balance('coins'), 10);
  assert.equal(grant('ad:1', { coins: 25 }, 'ad'), 'granted');
  assert.equal(grant('ad:1', { coins: 25 }, 'ad'), 'duplicate');
  assert.equal(hasClaimed('ad:1'), true);
  assert.equal(balance('coins'), 35);
  assert.equal(spend('shop:1', { coins: 15 }, 'shop'), 'spent');
  assert.equal(balance('coins'), 20);
}, { blockStorage: true }));
