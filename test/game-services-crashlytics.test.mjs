import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectCrashlytics } from '../skills/game-services/packages/crashlytics/index.ts';

const error = new Error('level_load');
test('unconfigured builds never load Firebase', async () => {
  let loads = 0;
  const report = await connectCrashlytics(false, async () => { loads++; });
  assert.equal(await report(error), false);
  assert.equal(loads, 0);
});

test('web preserves the exception and Capacitor receives its message', async () => {
  const calls = [];
  const web = await connectCrashlytics(true, async () => ({ recordError: e => calls.push(e) }));
  const phone = await connectCrashlytics(true, async () => ({ recordException: async options => calls.push(options) }));
  assert.equal(await web(error), true);
  assert.equal(await phone(error), true);
  assert.deepEqual(calls, [error, { message: 'level_load' }]);
});

test('missing SDK, sync throws and rejected sends stay local. The next send can succeed', async () => {
  const fail = () => { throw error; };
  const missing = await connectCrashlytics(true, fail);
  const web = await connectCrashlytics(true, async () => ({ recordError: fail }));
  let attempts = 0;
  const phone = await connectCrashlytics(true, async () => ({
    async recordException() { if (++attempts === 1) fail(); },
  }));
  for (const report of [missing, web, phone]) assert.equal(await report(error), false);
  assert.equal(await phone(error), true);
  assert.equal(attempts, 2);
});
