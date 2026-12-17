import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyTo } from '../skills/studio-ui-kit/apply.mjs';
import { checkGame } from '../skills/studio-ui-kit/check.mjs';
import { scan } from '../skills/gradients/check.mjs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('shop-bundles.md codifies the two-zone Cube Land bundle standard and four tier themes', () => {
  const doc = read('skills/game-design/shop-bundles.md');
  for (const needle of [
    'ContentBg',
    'BottomPayArea',
    'royal-amber',
    'magenta-gold',
    'cyan-cobalt',
    'purple-lavender',
    '#ffd300',
    'FillGradient',
    'StudioRewardSparkle',
    'StudioShopBundleCard',
    'StudioBundleTheme',
    '44',
  ]) {
    assert.ok(doc.includes(needle), `shop-bundles.md missing ${needle}`);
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
