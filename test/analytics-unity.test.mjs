/**
 * skills/analytics/unity.mjs on a throwaway Unity project, with a local server standing in for the telemetry host:
 * the package lands in Packages/, the manifest names it, the config is written, a second run changes nothing,
 * and a children's run removes the config.
 *
 * Run: node --test test/analytics-unity.test.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { test, after } from 'node:test';

import { renderPrivacy } from '../skills/analytics/upgrade.mjs';

const SCRIPT = path.resolve(import.meta.dirname, '../skills/analytics/unity.mjs');
const TGZ = zlib.gzipSync(Buffer.from('package/package.json'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'analytics-unity-'));
const server = http.createServer((req, res) => {
  if (req.url === '/com.ongame.telemetry.tgz') res.end(TGZ);
  else res.writeHead(404).end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
after(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

function run(...args) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [SCRIPT, ...args]);
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('close', (code) => resolve({ code, out: JSON.parse(out) }));
  });
}

test('installs the package and config once, and children removes the config', async () => {
  const dir = path.join(tmp, 'game');
  fs.mkdirSync(path.join(dir, 'Packages'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'ProjectSettings'));
  fs.writeFileSync(path.join(dir, 'ProjectSettings/ProjectSettings.asset'), 'PlayerSettings:\n  productName: Demo Game\n');
  fs.writeFileSync(path.join(dir, 'Packages/manifest.json'), '{"dependencies":{"com.unity.ugui":"2.0.0"}}');
  const { port } = server.address();
  const args = [dir, '--sdk-url', `http://127.0.0.1:${port}/sdk.js?v=1`, '--ingest-key', 'k.sig',
    '--endpoint', 'https://t.example/ingest', '--game-id', 'demo'];

  const first = await run(...args);
  assert.equal(first.code, 0);
  assert.equal(first.out.changed.length, 4);
  const privacy = () => fs.readFileSync(path.join(dir, 'privacy.html'), 'utf8');
  assert.equal(privacy(), renderPrivacy('Demo Game', 'general', false));
  assert.deepEqual(fs.readFileSync(path.join(dir, 'Packages/com.ongame.telemetry.tgz')), TGZ);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'Packages/manifest.json'), 'utf8'));
  assert.equal(manifest.dependencies['com.ongame.telemetry'], 'file:com.ongame.telemetry.tgz');
  assert.equal(manifest.dependencies['com.unity.ugui'], '2.0.0');
  const config = JSON.parse(fs.readFileSync(path.join(dir, 'Assets/Resources/OngameTelemetry/config.json'), 'utf8'));
  assert.deepEqual(config, { ingestKey: 'k.sig', endpoint: 'https://t.example/ingest', gameId: 'demo', consent: 'granted' });

  assert.deepEqual((await run(...args)).out.changed, []);

  assert.deepEqual((await run(...args, '--opt-out', 'yes')).out.changed, ['privacy.html']);
  assert.equal(privacy(), renderPrivacy('Demo Game', 'general', true));

  const kids = await run(dir, '--audience', 'children');
  assert.equal(kids.code, 0);
  assert.equal(fs.existsSync(path.join(dir, 'Assets/Resources/OngameTelemetry/config.json')), false);
  assert.equal(privacy(), renderPrivacy('Demo Game', 'children', false));
});

test('refuses a folder that is not a Unity project', async () => {
  const r = await run(tmp, '--audience', 'children');
  assert.equal(r.code, 2);
});

test('a failed download writes no file', async () => {
  const dir = path.join(tmp, 'no-host');
  fs.mkdirSync(path.join(dir, 'Packages'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'ProjectSettings'));
  fs.writeFileSync(path.join(dir, 'Packages/manifest.json'), '{}');
  const { port } = server.address();
  const r = await run(dir, '--sdk-url', `http://127.0.0.1:${port}/missing/sdk.js`, '--ingest-key', 'k',
    '--endpoint', 'https://t.example/ingest', '--game-id', 'demo');
  assert.equal(r.code, 6);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'Packages')), ['manifest.json']);
  assert.equal(fs.readFileSync(path.join(dir, 'Packages/manifest.json'), 'utf8'), '{}');
  assert.equal(fs.existsSync(path.join(dir, 'Assets')), false);
});
