// Tests for universal cross-game UI/UX standards and genre-specific lessons
// (word-puzzle and time-management-cafe) wired into build-time entrypoints.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const cache = new Map();
const read = (rel) => {
  if (!cache.has(rel)) cache.set(rel, readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'));
  return cache.get(rel);
};

test('universal UI/UX standards cover all nine areas with scope and goal, and are linked from build entrypoints', () => {
  const uiUx = read('skills/game-design/ui-ux-standards.md');
  const sections = [
    '## 1. Rescue / Out-of-moves menu',
    '## 2. Win Endcard',
    '## 3. Typography',
    '## 4. Ribbons & Banners',
    '## 5. Buttons & HUD',
    '## 6. Boosters',
    '## 7. Early levels: gameplay only, no lobby',
    '## 8. Level-by-level pacing',
    '## 9. Rate Us & Conversion Popups (Behavioral UX)',
  ];
  for (let i = 0; i < sections.length; i += 1) {
    const start = uiUx.indexOf(sections[i]);
    assert.ok(start >= 0, `ui-ux-standards.md includes ${sections[i]}`);
    const end = i + 1 < sections.length ? uiUx.indexOf(sections[i + 1]) : uiUx.length;
    const block = uiUx.slice(start, end);
    assert.ok(block.includes('**Applies when:**'), `${sections[i]} states when it applies`);
    assert.ok(block.includes('**Why (game goal):**'), `${sections[i]} states why in terms of the game goal`);
  }

  for (const needle of [
    'STUDIO_PLAY_ON_PRICES',
    'Cube Land',
    'Fruit Stand',
    'onGame Curve',
    'Zero baked text underneath live text',
    'always-on',
    'Sequential level-gated unlocks',
    'Pop-out, eye-catching icons',
    'tap-safe',
    'Not Now',
    'subtle top-right close',
    'StudioRateUsPopup',
    'RateUsManager',
    'SKStoreReviewController',
    'ReviewManager.launchReviewFlow',
    'sequentially 1 → 5',
  ]) {
    assert.ok(uiUx.includes(needle), `ui-ux-standards.md mentions ${needle}`);
  }

  assert.ok(read('skills/game-design/game-rules.md').includes('ui-ux-standards.md'), 'game-rules.md links ui-ux-standards.md');
  assert.ok(read('skills/game-design/game-rules.md').includes('StudioRateUsPopup'), 'game-rules.md covers Rate Us & conversion popup behavioral UX');
  assert.ok(read('skills/strategy/principles.md').includes('principles/7'), 'principles.md includes behavioral UX button principle');
  assert.ok(read('commands/make-game.md').includes('skills/game-design/ui-ux-standards.md'), 'make-game.md links ui-ux-standards.md');
  assert.ok(read('skills/studio-ui-kit/SKILL.md').includes('skills/game-design/ui-ux-standards.md'), 'studio-ui-kit links ui-ux-standards.md');
  assert.ok(read('skills/studio-ui-kit/SKILL.md').includes('StudioRateUsPopup'), 'studio-ui-kit documents StudioRateUsPopup');
  assert.ok(read('skills/soft-launch-end-card/SKILL.md').includes('skills/game-design/ui-ux-standards.md'), 'soft-launch-end-card links ui-ux-standards.md');
});

test('every build entrypoint teaches the same lobby-open level as the kit and end-card code', () => {
  const until = (rel) => Number(/DIRECT_NEXT_UNTIL_LEVEL = (\d+);/.exec(read(rel))[1]);
  const last = until('skills/studio-ui-kit/shell/studioScreens.ts');
  assert.equal(until('skills/soft-launch-end-card/shell/endCardChoreography.ts'), last);
  for (const rel of [
    'commands/make-game.md', 'skills/game-design/ui-ux-standards.md', 'skills/game-design/onboarding.md',
    'skills/game-design/game-rules.md', 'skills/phases/polish/SKILL.md', 'skills/studio-ui-kit/SKILL.md',
    'skills/soft-launch-end-card/SKILL.md',
  ]) {
    assert.match(read(rel), new RegExp(`through level ${last}|levels 1–${last}`), `${rel} names the level`);
    if (!rel.includes('end-card')) assert.ok(read(rel).includes('Retry'), `${rel} teaches Retry`);
    assert.doesNotMatch(read(rel), /1–3\)|level 4 onward|level 4\+/, `${rel} keeps no old threshold`);
  }
});

test('every build entrypoint teaches the same Cube Land booster levels', () => {
  const uiUx = read('skills/game-design/ui-ux-standards.md');
  const slots = [...uiUx.matchAll(/^  \| \d\w\w (?:in|pre)-level[^|]*\| (\d+) \|/gm)].map((row) => Number(row[1]));
  assert.deepEqual(slots, [4, 6, 8, 10, 12, 20, 25]);
  assert.match(uiUx, /Teach each in-level booster once, inside play/);
  assert.match(uiUx, /Teach each pre-level booster once, on the pick screen, before level 20 or 25 starts/);
  for (const rel of ['commands/make-game.md', 'skills/game-design/game-rules.md']) {
    assert.ok(read(rel).includes('at levels 4, 6, 8, 10 and 12'), `${rel} names the booster levels`);
  }
  assert.match(read('skills/game-design/onboarding.md'), /Boosters are the exception/);
  assert.doesNotMatch(read('skills/strategy/genres/time-management-cafe.md'), /measured play-time unlock schedule/);
});

test('word-puzzle and time-management-cafe genre playbooks are linked and carry their key lessons', () => {
  const rules = read('skills/game-design/game-rules.md');
  assert.ok(rules.includes('../strategy/genres/word-puzzle.md'), 'game-rules.md links word-puzzle.md');
  assert.ok(rules.includes('../strategy/genres/time-management-cafe.md'), 'game-rules.md links time-management-cafe.md');

  const word = read('skills/strategy/genres/word-puzzle.md');
  for (const needle of [
    'plural',
    'bonus',
    'World Tour',
    'Wordscapes',
    'Kelime Gezmece',
    'Adaptive Monetization SDK',
    'Dev tab',
  ]) {
    assert.ok(word.includes(needle), `word-puzzle.md covers ${needle}`);
  }

  const cafe = read('skills/strategy/genres/time-management-cafe.md');
  for (const needle of [
    'cohesive cartoon',
    'external item',
    'contra-lateral',
    'perspective scale',
    'front-facing and back-facing',
    'lobby',
    'pop-out circular',
    'Fruit Stand',
  ]) {
    assert.ok(cafe.includes(needle), `time-management-cafe.md covers ${needle}`);
  }
  assert.equal(/\bcharacter,/.test(cafe.split('\n')[5]), false, 'time-management-cafe match list does not match bare "character"');

  const principles = read('skills/strategy/principles.md');
  assert.ok(principles.includes('`word-puzzle/5`'), 'principles.md cites word-puzzle');
  assert.ok(principles.includes('`time-management-cafe/7`'), 'principles.md cites time-management-cafe');
});

test('new UI/UX and genre lesson files stay public-safe', () => {
  const codenames = ['lettergrove', 'late-latte', 'late latte', 'lll'];
  const uiUxLower = read('skills/game-design/ui-ux-standards.md').toLowerCase();
  for (const banned of ['gamebyte', 'fleet', 'board item', ...codenames]) {
    assert.equal(uiUxLower.includes(banned), false, `ui-ux-standards.md must not contain "${banned}"`);
  }
  // Generic internal words on strategy files are already checked by test/strategy-layer.test.mjs.
  for (const rel of ['skills/strategy/genres/word-puzzle.md', 'skills/strategy/genres/time-management-cafe.md']) {
    const lower = read(rel).toLowerCase();
    for (const banned of codenames) {
      assert.equal(lower.includes(banned), false, `${rel} must not contain internal codename "${banned}"`);
    }
  }
});
