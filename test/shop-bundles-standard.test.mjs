import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyTo } from '../skills/studio-ui-kit/apply.mjs';
import { checkGame } from '../skills/studio-ui-kit/check.mjs';
import { scan } from '../skills/gradients/check.mjs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('shop-bundles.md codifies the two-zone Cube Land bundle standard and four measured tier themes', () => {
  const doc = read('skills/game-design/shop-bundles.md');
  for (const needle of [
    'ContentBg',
    'BottomPayArea',
    'royal-amber',
    'magenta-gold',
    'cyan-cobalt',
    'purple-lavender',
    '#2b72fb',
    '#fdfcca',
    '#fbda81',
    '#d22aeb',
    '#f6d525',
    '#0962c5',
    '#08ccfb',
    '#982bfb',
    '#e7cafd',
    '#ffd300',
    'FillGradient',
    'StudioRewardSparkle',
    'StudioShopBundleCard',
    'StudioBundleTheme',
    '44',
  ]) {
    assert.ok(doc.includes(needle), `shop-bundles.md missing ${needle}`);
  }
  for (const stale of ['#3b82f6', '#1d4ed8', '#f43f8e', '#38bdf8', '#a855f7']) {
    assert.ok(!doc.includes(stale), `shop-bundles.md should not contain unmeasured Tailwind hex ${stale}`);
  }
});

test('shop-bundles standard is linked from mandatory game rules and shell skills', () => {
  for (const rel of [
    'skills/game-design/game-rules.md',
    'skills/game-design/visual-quality.md',
    'skills/studio-ui-kit/SKILL.md',
    'skills/game-code/SKILL.md',
    'skills/phases/polish/SKILL.md',
    'commands/make-game.md',
  ]) {
    const text = read(rel);
    assert.ok(text.includes('shop-bundles.md'), `${rel} should reference shop-bundles.md`);
  }
});

test('studio-ui-kit applies StudioShopBundleCard and passes checkGame and gradients scan', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ongame-shop-bundle-'));
  try {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'bundle-test', private: true }));
    assert.equal(applyTo(dir).ok, true);
    assert.equal(checkGame(dir).status, 0);

    const themePath = join(dir, 'src/shell/studioKitTheme.ts');
    const screensPath = join(dir, 'src/shell/studioScreens.ts');
    const themeSrc = readFileSync(themePath, 'utf8');
    const screensSrc = readFileSync(screensPath, 'utf8');
    assert.deepEqual(scan(themeSrc, themePath), []);
    assert.deepEqual(scan(screensSrc, screensPath), []);

    for (const sym of [
      'STUDIO_BUNDLE_THEMES',
      'StudioBundleThemeInput',
      'resolveBundleTheme',
      'bundleCardMetrics',
      'studioBundleGradients',
      'paintStudioBundleCard',
      'paintStudioBundleRibbon',
      'coinGold: 0xffd300',
      'frame: 0x2b72fb',
      'topLight: 0xfdfcca',
      'frame: 0xd22aeb',
      'frame: 0x0962c5',
      'frame: 0x982bfb',
    ]) {
      assert.ok(themeSrc.includes(sym), `studioKitTheme.ts missing ${sym}`);
    }
    for (const sym of [
      'export class StudioShopBundleCard',
      'StudioRewardSparkle',
      'paintStudioBundleCard',
      'paintStudioBundleRibbon',
      'setReducedMotion',
    ]) {
      assert.ok(screensSrc.includes(sym), `studioScreens.ts missing ${sym}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
