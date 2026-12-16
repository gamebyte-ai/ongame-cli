// The command scripts below run their main block only when they are the command, not when imported. Before ongame
// PR 1603 they compared argv[1] as typed with import.meta.url, which Node gives as the real path. Started through a
// symlinked folder, the two differed: each script printed nothing and exited 0, which is its pass code.
// This test starts each script by its real path and through a symlinked repo folder, and needs the same result.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '..');

function run(script, args) {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

function withLinkedRepo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'entry-symlink-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const link = path.join(dir, 'linked-repo');
  // 'junction' should let Windows make a folder link without admin rights (a guess, not run on Windows here).
  fs.symlinkSync(repo, link, 'junction');
  return { dir, link };
}

test('polish precheck gives the same output and exit code through a symlinked folder', (t) => {
  const { dir, link } = withLinkedRepo(t);
  const game = path.join(dir, 'game-without-dist');
  fs.mkdirSync(game);
  const rel = path.join('skills', 'phases', 'polish', 'precheck.mjs');
  const real = run(path.join(repo, rel), [game]);
  const linked = run(path.join(link, rel), [game]);
  // Control: by its real path the check runs and reports the missing build.
  assert.equal(real.status, 2);
  assert.match(real.stdout, /"no_dist"/);
  assert.deepEqual(linked, real);
});

test('polish precheck gives the same pass and problem reports through a symlinked folder', (t) => {
  const { dir, link } = withLinkedRepo(t);
  const rel = path.join('skills', 'phases', 'polish', 'precheck.mjs');
  for (const [name, files, status] of [['clean', ['index.html'], 0], ['stray', ['index.html', 'notes.exe'], 1]]) {
    const game = path.join(dir, name);
    fs.mkdirSync(path.join(game, 'dist'), { recursive: true });
    for (const f of files) fs.writeFileSync(path.join(game, 'dist', f), '<!doctype html>');
    const real = run(path.join(repo, rel), [game]);
    const linked = run(path.join(link, rel), [game]);
    assert.equal(real.status, status, `${name}: ${real.stdout}`);
    assert.deepEqual(linked, real);
  }
});

test('reference obligations gives the same output and exit code through a symlinked folder', (t) => {
  const { link } = withLinkedRepo(t);
  const rel = path.join('skills', 'reference', 'obligations.mjs');
  // No arguments: the command prints its usage error and exits 1, with no network call.
  const real = run(path.join(repo, rel), []);
  const linked = run(path.join(link, rel), []);
  assert.equal(real.status, 1);
  assert.match(real.stderr, /Usage: node obligations\.mjs/);
  assert.deepEqual(linked, real);
});

test('reference obligations gives the same error for a missing game folder through a symlinked folder', (t) => {
  const { dir, link } = withLinkedRepo(t);
  const rel = path.join('skills', 'reference', 'obligations.mjs');
  // A game folder that does not exist fails before any network call.
  const args = ['score', path.join(dir, 'no-such-game')];
  const real = run(path.join(repo, rel), args);
  const linked = run(path.join(link, rel), args);
  assert.equal(real.status, 1);
  assert.match(real.stderr, /gameDir must be an existing directory/);
  assert.deepEqual(linked, real);
});

// Six more scripts had the same check (i_b01w873k). Each case below is run by the real path first as the control.
for (const [rel, status, out] of [
  [['skills', 'gradients', 'check.mjs'], 2, /usage: node check\.mjs/],
  [['skills', 'menu-icons', 'check.mjs'], 2, /usage: node check\.mjs/],
  [['skills', 'menu-icons', 'apply.mjs'], 2, /usage: node apply\.mjs/],
  [['skills', 'game-design', 'economy-check.mjs'], 2, /usage: node economy-check\.mjs/],
  [['skills', 'game-design', 'sound-coverage.mjs'], 2, /usage: node sound-coverage\.mjs/],
  [['skills', 'game-services', 'install.mjs'], 1, /refused: usage: install\.mjs/],
  [['skills', 'analytics', 'upgrade.mjs'], 2, /usage: upgrade\.mjs/],
  [['skills', 'dev-panel', 'apply.mjs'], 2, /usage: node apply\.mjs/],
  [['skills', 'dev-panel', 'check.mjs'], 2, /usage: node check\.mjs/],
  [['skills', 'soft-launch-end-card', 'apply.mjs'], 2, /usage: node apply\.mjs/],
  [['skills', 'soft-launch-end-card', 'check.mjs'], 2, /usage: node check\.mjs/],
]) {
  test(`${rel.join('/')} gives the same usage error through a symlinked folder`, (t) => {
    const { link } = withLinkedRepo(t);
    // No arguments: the command prints its usage and exits non-zero, and writes nothing.
    const real = run(path.join(repo, ...rel), []);
    const linked = run(path.join(link, ...rel), []);
    assert.equal(real.status, status);
    assert.match(real.stdout + real.stderr, out);
    assert.deepEqual(linked, real);
  });
}

test('gradient check gives the same pass report through a symlinked folder', (t) => {
  const { dir, link } = withLinkedRepo(t);
  const game = path.join(dir, 'game');
  fs.mkdirSync(path.join(game, 'src'), { recursive: true });
  fs.writeFileSync(path.join(game, 'src', 'main.ts'), 'export const a = 1;\n');
  const rel = path.join('skills', 'gradients', 'check.mjs');
  const real = run(path.join(repo, rel), [game]);
  const linked = run(path.join(link, rel), [game]);
  // A pass is exit 0 with a report line; the old bug was exit 0 with no output.
  assert.equal(real.status, 0);
  assert.match(real.stdout, /gradient-check: ok/);
  assert.deepEqual(linked, real);
});

test('economy check gives the same refusal of a bad report through a symlinked folder', (t) => {
  const { dir, link } = withLinkedRepo(t);
  const report = path.join(dir, 'report.json');
  fs.writeFileSync(report, '{}');
  const rel = path.join('skills', 'game-design', 'economy-check.mjs');
  const real = run(path.join(repo, rel), [report]);
  const linked = run(path.join(link, rel), [report]);
  assert.equal(real.status, 2);
  assert.match(real.stderr, /expected schemaVersion: 1/);
  assert.deepEqual(linked, real);
});
