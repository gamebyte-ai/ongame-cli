// Instruction contracts; the fresh-game acceptance run proves the agent follows them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const command = read('commands/make-game.md');
const polish = read('skills/phases/polish/SKILL.md');

test('the active command gives every new web game an effect during its first build', () => {
  const start = command.indexOf('**Every new web game ships a living shader effect.**');
  assert.ok(start > command.indexOf('## Work and verify'));
  assert.ok(start < command.indexOf('Verify the behavior the user asked for'));
  const rule = command.slice(start, command.indexOf('**Living effects fit the scene.**', start));
  for (const phrase of ['A quick prototype gets one too', 'while you build the first screen',
    'template:shader-effects', 'template:glsl-studies-catalog', 'template:shader-effects-glsl-studies',
    'Fetch only that effect', 'keep every\nlicence notice', 'which effect and where, never whether',
    'DPR 1', '55 fps', '390×844', 'otherwise move it\noff the play screen',
    'Without WebGL2', 'answers gated', 'never write a shader from memory', 'watch the effect draw']) {
    assert.ok(rule.includes(phrase), phrase);
  }
});

test('scene guidance selects the effect without restoring the superseded day-sky exemption', () => {
  for (const text of [command, polish]) {
    for (const key of ['deep-water-swell', 'river-riffle', 'rain-rings-on-a-pond', 'zodiacal-dust-disk',
      'shockwave', 'pattern:shader-effects']) assert.ok(text.includes(key), key);
    assert.doesNotMatch(text, /day sky stays/);
    assert.match(text, /otherwise move it/);
    assert.match(text, /never write a shader from memory/);
  }
  assert.match(polish, /Scene fit decides which effect and where, never whether/);
  assert.match(polish, /auroral-curtain/);
  assert.match(polish, /avoid filters except shader effects placed and checked under the make-game shader rule/);
});

test('the code phase points back to the default and preserves the gated fallback', () => {
  const code = read('skills/phases/code/SKILL.md');
  assert.match(code, /Every new web game ships one glsl-studies effect without being asked, a `prototype` too/);
  assert.match(code, /template:glsl-studies-catalog/);
  assert.match(code, /If the response is gated, keep the gradient and report that no effect was installed/);
});

test('the release manifest, skill lock and changelog carry the combined port', () => {
  const version = JSON.parse(read('.claude-plugin/plugin.json')).version;
  assert.ok(version.localeCompare('1.7.121', undefined, { numeric: true }) >= 0);
  assert.equal(JSON.parse(read('skills/SKILLS.lock.json')).pluginVersion, version);
  assert.match(read('CHANGELOG.md'), /## 1\.7\.121/);
});
