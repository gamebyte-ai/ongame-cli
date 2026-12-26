// The build start is the only step that knows a new game's repository before its first commit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('make-game passes the named GitHub repository to the build start', () => {
  const text = readFileSync(new URL('../commands/make-game.md', import.meta.url), 'utf8').replace(/\s+/g, ' ');
  assert.match(text, /`state_init\(gameId, plan, repo\)`.*Pass `repo` whenever the user or your task names the GitHub repository/);
  assert.ok(text.includes('even before the first push'));
});
