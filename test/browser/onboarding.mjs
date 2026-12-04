import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { playOnboarding } from '../../skills/game-verify/onboarding.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const model = { schemaVersion: 1, tutorialLevels: 4,
  measurement: { driver: 'test/browser/onboarding.mjs', profile: 'fixture taps', clock: 'browser-monotonic' },
  levels: Array.from({length:6}, (_, i) => ({level:i+1, seconds:0.2, samples:1})),
  features:[{id:'shop', targetSeconds:0.9, afterLevel:5},{id:'league',targetSeconds:1.19,afterLevel:6}] };
const html = readFileSync(new URL('./onboarding-fixture/index.html', import.meta.url));
const server = createServer((req, res) => { res.setHeader('content-type','text/html'); res.end(html); });
let browser, vite, viteCache;
let checkOnboarding = playOnboarding;
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args:['--no-sandbox'] });
  const url = `http://127.0.0.1:${server.address().port}/`;
  const play = async page => {
    for (let level = 1; level <= 6; level++) {
      await page.locator('#screen').filter({hasText:`Guided level ${level}`}).waitFor();
      await page.locator('#piece').tap();
      if (level === 6) await page.locator('#screen').filter({hasText:'Main menu'}).waitFor();
    }
  };
  const run = (mode, extra = {}) => checkOnboarding({browser, url:`${url}?mode=${mode}`, model, play,
    timeoutMs:10000, contextOptions:{viewport:{width:390,height:844},hasTouch:true}, ...extra});
  // Control before trusting a failure. The fixture numbers exercise the schedule; returned timings are actual input durations.
  const good = await run('good');
  assert.equal(good.completedLevels, 6);
  assert.equal(good.levels.length, 6);
  assert.ok(good.levels.every(row => row.seconds > 0));
  console.log('PASS control: six guided levels, measured durations, two scheduled unlocks');
  if (process.argv.includes('--vite')) {
    const { createServer: createViteServer } = await import(pathToFileURL(createRequire(import.meta.url).resolve('vite')).href);
    viteCache = mkdtempSync(join(tmpdir(), 'onboarding-vite-'));
    vite = await createViteServer({ root:fileURLToPath(new URL('../../', import.meta.url)),
      cacheDir:viteCache, configFile:false, server:{middlewareMode:true}, appType:'custom' });
    ({ playOnboarding: checkOnboarding } = await vite.ssrLoadModule('/skills/game-verify/onboarding.mjs'));
    const transformed = await run('good');
    assert.equal(transformed.completedLevels, 6);
    assert.ok(transformed.levels.every(row => row.seconds > 0));
    assert.equal(browser.contexts().length, 0);
    console.log('PASS Vite SSR control: six guided levels with browser timestamps');
  }
  // A same-page history entry, and the back press that closes it, keep the page: neither is a navigation.
  const backKey = await run('history-entry', {play:async page => { await play(page); await page.goBack(); }});
  assert.equal(backKey.completedLevels, 6);
  assert.equal(browser.contexts().length, 0);
  console.log('PASS history entry at start-up and back press: six guided levels');
  for (const [mode, reason] of [['menu-first', /first game screen/], ['menu-between', /menu before/], ['offer-between', /offer before/]]) {
    await assert.rejects(run(mode), error => { console.log(`RED ${mode}: ${error.message}`); return reason.test(error.message); });
    assert.equal(browser.contexts().length, 0);
  }
  let inputCalled = false;
  await assert.rejects(run('menu-first', {play:async () => { inputCalled = true; }}), /first game screen/);
  assert.equal(inputCalled, false);
  console.log('PASS menu rejected before player input');
  for (const [name, operation, reason] of [
    ['timing drift', () => run('timing-drift'), /timing drift/],
    ['missing instrumentation', () => run('missing', {timeoutMs:1000}), /deadline|Timeout/],
    ['play deadline', () => run('good', {timeoutMs:1000,play:() => new Promise(() => {})}), /deadline/],
    ['navigation', () => run('good', {play:async page => { await play(page); await page.reload(); }}), /navigation/],
    ['reload after a history entry', () => run('history-entry', {play:async page => { await play(page); await page.reload(); }}), /navigation/],
    ['move to another page', () => run('good', {play:async page => { await play(page); await page.goto(`${url}other`); }}), /navigation/],
    ['page error', () => run('good', {play:async page => { await play(page); const error = page.waitForEvent('pageerror'); await page.evaluate(() => { setTimeout(() => { throw Error('fixture error'); },0); }); await error; }}), /page errors: fixture error/],
  ]) {
    await assert.rejects(operation(), reason);
    assert.equal(browser.contexts().length, 0);
    console.log(`PASS ${name} blocks and closes context`);
  }
  const again = await run('good');
  assert.equal(again.completedLevels,6);
  assert.equal(browser.contexts().length,0);
  console.log('GREEN corrected game: fresh storage despite prior completed run; six levels and two unlocks pass');
  console.log(`PASS ${vite ? 15 : 14} browser checks, 0 failures`);
} finally {
  try { if (browser) await browser.close(); }
  finally {
    try { if (vite) await vite.close(); }
    finally {
      try { if (viteCache) rmSync(viteCache, {recursive:true, force:true}); }
      finally { await new Promise(resolve => server.close(resolve)); }
    }
  }
}
