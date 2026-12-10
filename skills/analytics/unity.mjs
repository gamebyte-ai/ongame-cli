#!/usr/bin/env node
/**
 * Puts onGame analytics (the Unity package com.ongame.telemetry) into a Unity project. Safe to run again: a second
 * run with the same inputs changes no file.
 *
 *   node unity.mjs <projectDir> --sdk-url <url> --ingest-key <key> --endpoint <url> --game-id <id> [--title T] [--opt-out yes|no]
 *   node unity.mjs <projectDir> --audience children [--title T]
 *
 * The four values come from telemetry_provision. The package is served next to sdk.js on the same host, so its
 * address is sdkUrl with sdk.js swapped for com.ongame.telemetry.tgz.
 *
 * General audience:
 * 1. Downloads the package to Packages/com.ongame.telemetry.tgz.
 * 2. Adds "com.ongame.telemetry": "file:com.ongame.telemetry.tgz" to Packages/manifest.json.
 * 3. Writes Assets/Resources/OngameTelemetry/config.json, which the package reads at start.
 * Children: removes that config.json, so the package sends nothing and makes no id.
 * Both: writes privacy.html at the project root, the same page a web game serves at /privacy.html. It promises the
 * Analytics switch only with --opt-out yes. --title defaults to productName in ProjectSettings/ProjectSettings.asset.
 *
 * Prints one JSON line {changed: [...]}. Exit codes: 0 done, 2 refused (nothing written), 6 download failed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { renderPrivacy } from './upgrade.mjs';

const PKG = 'com.ongame.telemetry';
const TGZ = `${PKG}.tgz`;
const CONFIG = 'Assets/Resources/OngameTelemetry/config.json';

function fail(code, error) {
  console.log(JSON.stringify({ error }));
  process.exit(code);
}

let dir, opts;
try {
  const names = ['sdk-url', 'ingest-key', 'endpoint', 'game-id', 'audience', 'title', 'opt-out'];
  const parsed = parseArgs({ allowPositionals: true, options: Object.fromEntries(names.map((n) => [n, { type: 'string' }])) });
  [dir] = parsed.positionals;
  opts = parsed.values;
} catch (e) {
  fail(2, e.message);
}
if (opts.audience && !['general', 'children'].includes(opts.audience)) fail(2, '--audience must be general or children');
if (opts['opt-out'] && !['yes', 'no'].includes(opts['opt-out'])) fail(2, '--opt-out must be yes or no');
if (!dir) fail(2, 'usage: unity.mjs <projectDir> --sdk-url U --ingest-key K --endpoint E --game-id G');
const manifestPath = path.join(dir, 'Packages/manifest.json');
if (!fs.existsSync(manifestPath) || !fs.existsSync(path.join(dir, 'ProjectSettings'))) {
  fail(2, `${dir} is not a Unity project (no Packages/manifest.json or ProjectSettings/)`);
}

const changed = [];
function writeIfDifferent(rel, data) {
  const file = path.join(dir, rel);
  if (fs.existsSync(file) && Buffer.compare(fs.readFileSync(file), Buffer.from(data)) === 0) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  changed.push(rel);
}

function productName() {
  const file = path.join(dir, 'ProjectSettings/ProjectSettings.asset');
  return fs.existsSync(file) && fs.readFileSync(file, 'utf8').match(/^\s*productName: *(.+)$/m)?.[1].trim();
}
const title = opts.title || productName() || path.basename(path.resolve(dir));

if (opts.audience === 'children') {
  writeIfDifferent('privacy.html', renderPrivacy(title, 'children', false));
  if (fs.existsSync(path.join(dir, CONFIG))) {
    fs.rmSync(path.join(dir, CONFIG));
    changed.push(CONFIG);
  }
  console.log(JSON.stringify({ audience: 'children', changed }));
  process.exit(0);
}

const missing = ['sdk-url', 'ingest-key', 'endpoint', 'game-id'].filter((k) => !opts[k]);
if (missing.length) fail(2, `missing --${missing.join(', --')} (from telemetry_provision)`);
if (!opts.endpoint.startsWith('https://') || !opts.endpoint.endsWith('/ingest')) {
  fail(2, 'endpoint must be https://…/ingest, as telemetry_provision returns it');
}

const sdkUrl = new URL(opts['sdk-url']);
if (!sdkUrl.pathname.endsWith('/sdk.js')) fail(2, 'sdk-url must end in /sdk.js, as telemetry_provision returns it');
sdkUrl.pathname = sdkUrl.pathname.replace(/sdk\.js$/, TGZ);
sdkUrl.search = '';

const res = await fetch(sdkUrl).catch((e) => fail(6, `GET ${sdkUrl} failed: ${e.message}`));
if (!res.ok) fail(6, `GET ${sdkUrl} answered ${res.status}`);
const tgz = Buffer.from(await res.arrayBuffer());
if (tgz[0] !== 0x1f || tgz[1] !== 0x8b) fail(6, `GET ${sdkUrl} did not return a .tgz`);

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
manifest.dependencies = { ...manifest.dependencies, [PKG]: `file:${TGZ}` };

writeIfDifferent(`Packages/${TGZ}`, tgz);
writeIfDifferent('Packages/manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);
const config = { ingestKey: opts['ingest-key'], endpoint: opts.endpoint, gameId: opts['game-id'], consent: 'granted' };
writeIfDifferent(CONFIG, `${JSON.stringify(config, null, 2)}\n`);
writeIfDifferent('privacy.html', renderPrivacy(title, 'general', opts['opt-out'] === 'yes'));
console.log(JSON.stringify({ audience: 'general', changed }));
