// Every plugin version needs its own changelog section. PR 211 raised the plugin to 1.7.132 without one,
// and only its review caught it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('the changelog has a section for the plugin version', () => {
  const { version } = JSON.parse(read('.claude-plugin/plugin.json'));
  const heading = `## ${version} `;
  assert.ok(read('CHANGELOG.md').split('\n').some((line) => line.startsWith(heading)),
    `CHANGELOG.md needs a "${heading}" section for plugin ${version}`);
});
