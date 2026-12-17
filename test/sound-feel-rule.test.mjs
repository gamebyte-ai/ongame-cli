// The sound rule from ongame PR 1081 and bundled coin defaults from ongame PR 2146: every game's sounds fit the game
// and feel good, never 8-bit unless retro/pixel, and coin rewards use bundled coin-count-chime + coin-hit-hud with haptics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const flat = (s) => s.replace(/\s+/g, ' ');

test('make-game carries the sound rule and bundled coin defaults', () => {
  const text = flat(read('commands/make-game.md'));
  for (const needle of [
    'Sound fits the game and feels good',
    'No 8-bit sound',
    'retro or pixel',
    'coin-count-chime.mp3',
    'coin-hit-hud.mp3',
    'pattern:audio-sound-design',
  ]) {
    assert.ok(text.includes(needle), needle);
  }
  assert.match(text, /haptic/i);
});

test('the audio phase asks for game-fitting, non-8-bit sound text', () => {
  const text = read('skills/phases/audio/SKILL.md');
  const i = text.indexOf('**Every `text` fits the game and feels good.**');
  assert.ok(i > -1);
  assert.ok(i < text.indexOf('## 3. Generation via the `sound_request` tool'));
  for (const needle of ['No 8-bit', 'retro or pixel', 'the listening check']) assert.ok(text.slice(i).includes(needle), needle);
});

test('ships default coin-hit-hud and coin-count-chime MP3 assets and wires them with haptics across audio, polish, and game rules', () => {
  const expectedAssets = [
    {
      file: 'skills/phases/audio/assets/coin-hit-hud.mp3',
      bytes: 8821,
      sha256: '3e390f393f0fb9158bf5d97e9250bc3e2d963da0e3e232986fdbee225a860984',
    },
    {
      file: 'skills/phases/audio/assets/coin-count-chime.mp3',
      bytes: 8285,
      sha256: 'b7af6869beb8badcea40c6181c1e75642b788ff6f075d44a26e2498a5ebb21c0',
    },
  ];
  for (const { file, bytes: expectedLen, sha256 } of expectedAssets) {
    const buf = readFileSync(new URL(`../${file}`, import.meta.url));
    assert.equal(buf.length, expectedLen, `${file} byte size`);
    assert.equal(createHash('sha256').update(buf).digest('hex'), sha256, `${file} sha256`);
  }
  for (const [doc, hasUnityCall] of [
    ['skills/phases/audio/SKILL.md', true],
    ['skills/phases/polish/SKILL.md', true],
    ['skills/game-design/game-rules.md', false],
  ]) {
    const text = read(doc);
    assert.ok(text.includes('coin-hit-hud'), `${doc} references coin-hit-hud`);
    assert.ok(text.includes('coin-count-chime'), `${doc} references coin-count-chime`);
    assert.match(text, /haptic/i, `${doc} references haptics`);
    assert.ok(!text.includes('Haptics.Pulse'), `${doc} must not use missing Haptics.Pulse helper`);
    if (hasUnityCall) {
      assert.ok(
        text.includes('GameEvents.RaiseHaptic(HapticStrength.Light)'),
        `${doc} uses GameEvents.RaiseHaptic(HapticStrength.Light) for Unity haptics`,
      );
      assert.match(
        text,
        /honouring\s+the\s+(?:game's\s+)?haptics\s+(?:setting|toggle)/i,
        `${doc} honours the haptics setting`,
      );
    }
  }
});
