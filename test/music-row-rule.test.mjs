// Background music: every game gets a menu track and a play track by default, each built from the game's theme,
// through sound_request with music: true. It replaced the opt-in single music row of ongame PR 1110.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8').replace(/\s+/g, ' ');

test('the audio phase adds a menu track and a play track by default', () => {
  const text = read('skills/phases/audio/SKILL.md');
  const i = text.indexOf('- **Music**: by default add both `music-menu` and `music-play`');
  assert.ok(i > -1);
  assert.ok(i < text.indexOf('## 3. Generation via the `sound_request` tool'));
  assert.ok(text.slice(i).includes('Leave them out only when the design says the game has no music.'));
  assert.ok(!text.includes('A game without one gets no music row.'), 'the old opt-in music row is gone');
});

test('Step 3 builds each track from the theme and asks for a seamless loop', () => {
  const text = read('skills/phases/audio/SKILL.md');
  const step = text.indexOf('## 3. Generation via the `sound_request` tool');
  const line = text.indexOf('call **`sound_request({ text, music: true, loop: true, durationSeconds?, gameId? })`**');
  assert.ok(step > -1 && line > step && line < text.indexOf('## 4. Materialize'));
  const part = text.slice(line, line + 400);
  for (const needle of ['one track for the menu and one for play', 'theme, setting and pace', 'no intro, no fade-out', 'ask for it once more']) {
    assert.ok(part.includes(needle), needle);
  }
});

test('the game switches between the menu and play tracks with a fade', () => {
  const text = read('skills/phases/audio/SKILL.md');
  for (const needle of ["playMusic('music-menu', { loop: true, fadeInMs: 600 })", 'stopMusic({ fadeOutMs: 400 })',
    "playMusic('music-play', { loop: true, fadeInMs: 400 })"]) {
    assert.ok(text.includes(needle), needle);
  }
});

test('the plugin version and the changelog name the release that carries it', () => {
  const version = JSON.parse(read('.claude-plugin/plugin.json')).version;
  assert.ok(version.localeCompare('1.7.125', undefined, { numeric: true }) >= 0, `plugin ${version} is 1.7.125 or later`);
  assert.ok(read('CHANGELOG.md').includes('## 1.7.125'));
});
