/**
 * skills/store-build/store-check.mjs on throwaway Capacitor projects: a minimal store build passes, and each
 * upload blocker it exists for (missing Gradle wrapper, release signed with the debug key, a bad build record,
 * a test purchase sheet, an old targetSdk, Android and iOS carrying different web builds) is a FAIL line.
 *
 * Run: node --test test/store-build-check.test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHECK = path.join(ROOT, 'skills/store-build/store-check.mjs');
const CREDIT = path.join(ROOT, 'skills/credit/apply.mjs');
const ID = 'com.example.fixture';

const made = [];
afterEach(() => {
  for (const dir of made.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const put = (dir, rel, text, mode) => {
  const f = path.join(dir, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
  if (mode) fs.chmodSync(f, mode);
};

// The web build both platforms ship: index.html with the launch card, a game script that links privacy, the
// privacy page and the build record.
function webBuild(dir, buildInfo) {
  const web = path.join(dir, 'dist');
  put(web, 'index.html', '<!DOCTYPE html>\n<html>\n<head><title>g</title></head>\n<body>\n  <script type="module" src="./assets/game.js"></script>\n</body>\n</html>\n');
  fs.writeFileSync(path.join(dir, 'index.html'), fs.readFileSync(path.join(web, 'index.html')));
  execFileSync(process.execPath, [CREDIT, dir]);
  fs.copyFileSync(path.join(dir, 'index.html'), path.join(web, 'index.html'));
  put(web, 'assets/game.js', 'export const links = { privacy: "legal/privacy.html" };\n');
  put(web, 'legal/privacy.html', '<html><body>Privacy policy of Example Games.</body></html>\n');
  put(web, 'build-info.json', buildInfo);
  return web;
}

const androidManifest = (application = '', activity = '') =>
  `<manifest><application android:appCategory="game">${application}<activity android:screenOrientation="portrait">${activity}</activity></application></manifest>\n`;
const PBX = `PRODUCT_BUNDLE_IDENTIFIER = ${ID};\nMARKETING_VERSION = 1.0.0;\nTARGETED_DEVICE_FAMILY = 1;\n`;
// 1x1, RGB: an app icon that is not Capacitor's placeholder and has no alpha channel
const ICON = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPgqDgBAAHUAUm2TrpbAAAAAElFTkSuQmCC', 'base64');

/** A Capacitor project the gate accepts with no FAIL; `opts` breaks one thing at a time. */
function fixture(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'store-check-'));
  made.push(dir);
  put(dir, 'package.json', JSON.stringify({ name: 'fixture', version: '1.0.0' }));
  put(dir, 'capacitor.config.json', JSON.stringify({ appId: ID, appName: 'Fixture', webDir: 'dist', android: { minWebViewVersion: 107 } }));
  const web = webBuild(dir, opts.buildInfo ?? JSON.stringify({ mode: 'store', version: '1.0.0', ads: 'none', iap: 'store' }));
  fs.cpSync(web, path.join(dir, 'android/app/src/main/assets/public'), { recursive: true });
  put(dir, 'android/variables.gradle', `ext {\n    minSdkVersion = 24\n    targetSdkVersion = ${opts.targetSdk ?? 36}\n}\n`);
  put(dir, 'android/app/build.gradle', `android {
    defaultConfig {
        applicationId "${ID}"
        versionName "1.0.0"
    }
    signingConfigs {
        release { storeFile file("upload.jks") }
    }
    buildTypes {
        release {
            minifyEnabled false
            signingConfig signingConfigs.${opts.signWith ?? 'release'}
        }
    }
}
`);
  put(dir, 'android/keystore.properties', 'storeFile=upload.jks\n');
  put(dir, 'android/app/src/main/AndroidManifest.xml', androidManifest());
  if (!opts.noGradlew) put(dir, 'android/gradlew', '#!/bin/sh\n', 0o755);
  if (opts.ios) {
    fs.cpSync(web, path.join(dir, 'ios/App/App/public'), { recursive: true });
    put(dir, 'ios/App/App.xcodeproj/project.pbxproj', PBX);
    put(dir, 'ios/App/App/Info.plist', '<plist><dict><key>ITSAppUsesNonExemptEncryption</key><false/></dict></plist>\n');
    put(dir, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', ICON);
  }
  return dir;
}

// The check asks onGame through the installed command; the tests point it at a folder of their own, never at a real sign-in.
const run = (installDir, ...args) => spawnSync(process.execPath, [CHECK, ...args], { encoding: 'utf8', env: { ...process.env, ONGAME_INSTALL_DIR: installDir } });
const check = (...args) => run(path.join(os.tmpdir(), 'store-check-no-ongame'), ...args);
const lines = (r, level) => r.stdout.split('\n').filter((l) => l.startsWith(level));
const failLine = (r, re) => lines(r, 'FAIL').find((l) => re.test(l));

test('no arguments prints usage and exits 2', () => {
  const r = check();
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage/);
});

test('a minimal Capacitor store build has no FAIL and exits 0', () => {
  const r = check(fixture());
  assert.deepEqual(lines(r, 'FAIL'), [], r.stdout);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /PASS {2}Android targetSdk >= 36/);
  assert.match(r.stdout, /PASS {2}android\/gradlew present and executable/);
});

test('a missing Gradle wrapper fails', () => {
  const r = check(fixture({ noGradlew: true }));
  assert.equal(r.status, 1);
  assert.match(failLine(r, /gradlew/) ?? '', /android\/gradlew missing/);
});

test('a release build type signed with the debug key fails', () => {
  const r = check(fixture({ signWith: 'debug' }));
  assert.equal(r.status, 1);
  assert.ok(failLine(r, /not signed with the debug key/), r.stdout);
});

test('a build-info.json that is not JSON fails', () => {
  const r = check(fixture({ buildInfo: '{ "ads": "none", "iap": "store", }' }));
  assert.equal(r.status, 1);
  assert.match(failLine(r, /build-info\.json in the app is valid/) ?? '', /not valid JSON/);
});

test('a build record with iap out of its enum fails', () => {
  const r = check(fixture({ buildInfo: JSON.stringify({ ads: 'none', iap: 'sandbox' }) }));
  assert.equal(r.status, 1);
  assert.match(failLine(r, /build-info\.json in the app is valid/) ?? '', /iap="sandbox"/);
});

test('a build record that says iap: test fails', () => {
  const r = check(fixture({ buildInfo: JSON.stringify({ ads: 'none', iap: 'test' }) }));
  assert.equal(r.status, 1);
  assert.match(failLine(r, /TEST sheet/) ?? '', /iap=test \(from build-info\.json/);
});

test('a targetSdk below the Play requirement fails', () => {
  const r = check(fixture({ targetSdk: 35 }));
  assert.equal(r.status, 1);
  assert.match(failLine(r, /targetSdk >= 36/) ?? '', /targetSdk 35/);
});

test('a shipped store bundle carrying the in-game DEV panel fails', () => {
  const dir = fixture();
  put(dir, 'android/app/src/main/assets/public/assets/game.js',
    'export const links = { privacy: "legal/privacy.html" }; const el = "data-ongame-dev-panel";\n');
  const r = check(dir);
  assert.equal(r.status, 1);
  assert.match(failLine(r, /no in-game DEV panel/) ?? '', /MODE !== "store"/);
});

test('Android and iOS shipping different web builds fails and names the file', () => {
  const dir = fixture({ ios: true });
  const same = check(dir);
  assert.equal(failLine(same, /same web build/), undefined, same.stdout);
  put(dir, 'ios/App/App/public/assets/game.js', 'export const links = { privacy: "legal/privacy.html", v: 2 };\n');
  // Capacitor's per-platform cordova shims are not part of the comparison
  put(dir, 'ios/App/App/public/cordova_plugins.js', 'module.exports = [];\n');
  const r = check(dir);
  assert.equal(r.status, 1);
  const line = failLine(r, /same web build/) ?? '';
  assert.match(line, /1 file\(s\) differ: assets[/\\]game\.js/);
  assert.doesNotMatch(line, /cordova_plugins/);
});

test('an unreadable input is "could not check" (exit 2), not a finding', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
  const dir = fixture();
  const gradle = path.join(dir, 'android/app/build.gradle');
  fs.chmodSync(gradle, 0o000);
  try {
    const r = check(dir);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stderr, /could not check/);
  } finally {
    fs.chmodSync(gradle, 0o644);
  }
});

// ---- must-haves
const MUST = ['crash_reports', 'sdk', 'raw_data', 'attribution', 'ads'];
const LINE = { crash_reports: /crash reports/, sdk: /shared onGame SDK/, raw_data: /raw play data/, attribution: /campaign tracking/, ads: /ads ready/ };

/** An installed ongame-cli that prints `answer` to `tool-call whoami -` and nothing to any other call. */
function ongame(answer, exit = 0) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'store-check-cli-'));
  made.push(dir);
  put(dir, 'answer', typeof answer === 'string' ? answer : JSON.stringify(answer));
  put(dir, 'bin/ongame-cli', `#!/bin/sh\n[ "$*" = "tool-call whoami -" ] || exit 9\ncat "${dir}/answer"\nexit ${exit}\n`, 0o755);
  return dir;
}

const TELEMETRY = { endpoint: 'https://telemetry.example.com/ingest', ingestKey: 'k.s', gameId: 'fixture' };
// The ads SDK reads the app id from the application's own meta-data on Android and from one Info.plist key on iOS.
const APP_ID = 'ca-app-pub-1234567890123456~1234567890';
const APP_ID_ENTRY = '<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="@string/admob_app_id"/>';
const APP_ID_STRINGS = `<resources><string name="admob_app_id">${APP_ID}</string></resources>\n`;
const infoPlist = (key) => `<plist><dict><key>${key}</key><string>ca-app-pub-1234567890123456~1234567891</string></dict></plist>\n`;

/** A store build on both platforms with all five in place; `opts` takes one away. */
function complete(opts = {}) {
  const dir = fixture({ ios: true, buildInfo: JSON.stringify({ ads: opts.ads ?? 'admob', iap: 'store' }) });
  // `initBrowserTelemetry` in the game's own JS is not the SDK file the page loads
  const js = ['privacy', 'SentryCapacitor', `https://${'a1'.repeat(16)}@o1.ingest.example.com/42`, 'abc123def456',
    'ca-app-pub-1234567890123456/1234567890', 'ad_revenue', 'initBrowserTelemetry'].filter((s) => s !== opts.without);
  const gradle = ['com.android.installreferrer:installreferrer:2.2', 'com.google.ads.mediation:applovin:13.0.0.0'].filter((s) => s !== opts.without);
  for (const web of ['android/app/src/main/assets/public', 'ios/App/App/public']) {
    // The Sentry SDK always reads `_sentryDebugIds`; only an uploaded source map adds the line that sets one.
    const debugId = opts.without === 'debug id' ? '' : 'e._sentryDebugIds[t]=`bce8abfe-e9a5-455d-ad65-29f80ae233dc`;';
    put(dir, `${web}/assets/game.js`, `export const s = ${JSON.stringify(js)};const m=B._sentryDebugIds;${debugId}\n`);
    const page = path.join(dir, web, 'index.html');
    const sdk = opts.without === 'sdk.js' ? '' : `<script type="module" src="${opts.sdk ?? 'https://telemetry.example.com/sdk.js'}"></script>`;
    const snippet = `<script>window.__ONGAME_TELEMETRY__=${JSON.stringify({ ...TELEMETRY, ...opts.telemetry })};</script>\n${sdk}`;
    fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('</head>', `${opts.commented ? `<!-- ${snippet} -->` : snippet}</head>`));
    if (opts.without !== 'plugin') put(dir, `${web}/cordova_plugins.js`, 'module.exports = [{ pluginId: "com.adjust.sdk" }];\n');
  }
  put(dir, '.env.store', `VITE_${opts.appsflyer ? 'APPSFLYER_DEV_KEY' : 'ADJUST_APP_TOKEN'}=abc123def456\n`);
  if (opts.appsflyer) {
    put(dir, 'android/capacitor.settings.gradle', "include ':appsflyer-capacitor-plugin'\n");
    put(dir, 'ios/App/CapApp-SPM/Package.swift', '.product(name: "AppsflyerCapacitorPlugin", package: "AppsflyerCapacitorPlugin"),\n');
  }
  // `opts.adapter` rewrites the line that installs the mediation adapter; it gets the line and the file's comment mark
  const adapter = opts.adapter ?? ((line) => line);
  put(dir, 'android/capacitor-cordova-android-plugins/build.gradle',
    gradle.map((g) => `implementation "${g}"`).map((line) => (line.includes('mediation') ? adapter(line, '//') : line)).join('\n'));
  put(dir, 'android/app/src/main/AndroidManifest.xml', opts.manifest ?? androidManifest(APP_ID_ENTRY));
  put(dir, `android/app/src/${opts.without === 'app id' ? 'debug' : 'main'}/res/values/strings.xml`, APP_ID_STRINGS);
  put(dir, 'ios/App/App/Info.plist', opts.plist ?? infoPlist('GADApplicationIdentifier'));
  put(dir, 'ios/App/Podfile', `${adapter("pod 'GoogleMobileAdsMediationAppLovin'", '#')}\n`);
  for (const [rel, text] of Object.entries(opts.files ?? {})) put(dir, rel, text);
  return dir;
}
const mustFails = (r) => lines(r, 'FAIL').filter((l) => l.includes('must-have'));
const posix = { skip: process.platform === 'win32' };

test('an account with must-haves: a plain store build fails on each of the five', posix, () => {
  const r = run(ongame({ authenticated: true, storeMustHaves: MUST }), fixture());
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(mustFails(r).length, 5, r.stdout);
  for (const id of MUST) assert.ok(mustFails(r).some((l) => LINE[id].test(l)), id);
});

test('an account with must-haves: a complete build passes all five on both platforms', posix, () => {
  const r = run(ongame({ authenticated: true, storeMustHaves: MUST }), complete());
  assert.deepEqual(lines(r, 'FAIL'), [], r.stdout);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(lines(r, 'PASS').filter((l) => l.includes('must-have')).length, 10, r.stdout);
});

test('must-haves: a game that tracks campaigns with AppsFlyer instead of Adjust passes', () => {
  const r = check(complete({ appsflyer: true, without: 'plugin' }), '--must-haves', MUST.join(','));
  assert.deepEqual(mustFails(r), [], r.stdout);
});

test('must-haves: the SDK file that onGame bundles for an offline first start passes', () => {
  const dir = complete({ sdk: 'ongame-telemetry.js' });
  for (const web of ['android/app/src/main/assets/public', 'ios/App/App/public']) put(dir, `${web}/ongame-telemetry.js`, 'function initBrowserTelemetry(){}\n');
  const r = check(dir, '--must-haves', MUST.join(','));
  assert.deepEqual(mustFails(r), [], r.stdout);
});

test('must-haves: a telemetry snippet inside an HTML comment fails on the SDK and on the raw data', () => {
  const r = check(complete({ commented: true }), '--must-haves', MUST.join(','));
  assert.equal(mustFails(r).length, 4, r.stdout);
  assert.ok(mustFails(r).every((l) => LINE.sdk.test(l) || LINE.raw_data.test(l)), r.stdout);
});

for (const [id, what, opts] of [
  ['crash_reports', 'the Sentry address', { without: `https://${'a1'.repeat(16)}@o1.ingest.example.com/42` }],
  ['crash_reports', 'the native Sentry plugin', { without: 'SentryCapacitor' }],
  ['crash_reports', 'the source map ids', { without: 'debug id' }],
  ['sdk', 'the SDK script', { without: 'sdk.js' }],
  ['sdk', 'the SDK from its own telemetry host', { sdk: 'https://other.example.com/sdk.js' }],
  ['sdk', 'the bundled SDK file its page names', { sdk: 'ongame-telemetry.js' }],
  ['raw_data', 'the ingest key', { telemetry: { ingestKey: '' } }],
  ['raw_data', 'a lasting player id', { telemetry: { privacyMode: 'anonymous' } }],
  ['raw_data', 'events without a question', { telemetry: { consentDefault: 'ask' } }],
  ['attribution', 'a campaign tracker', { without: 'plugin' }],
  ['attribution', 'a single campaign tracker', { appsflyer: true }],
  ['attribution', 'the Adjust token', { without: 'abc123def456' }],
  ['attribution', 'the install referrer', { without: 'com.android.installreferrer:installreferrer:2.2' }],
  ['ads', 'ads turned on', { ads: 'none' }],
  ['ads', 'AdMob as its network', { ads: 'applovin' }],
  ['ads', 'the AdMob app id', { without: 'app id' }],
  ['ads', 'an ad unit', { without: 'ca-app-pub-1234567890123456/1234567890' }],
  ['ads', 'a mediation adapter', { without: 'com.google.ads.mediation:applovin:13.0.0.0' }],
  ['ads', 'an uncommented mediation adapter', { adapter: (line, mark) => `${mark} ${line}` }],
  ['ads', 'a named mediation adapter', { adapter: () => 'mediation = false' }],
  ['ads', 'a mediation adapter outside a block comment', { adapter: (line, mark) => (mark === '//' ? `/*\n${line}\n*/` : line) }],
  ['ads', 'a mediation adapter before the comment mark of its line', { adapter: (line, mark) => `noop() ${mark} ${line}` }],
  ['ads', 'a mediation adapter outside the debug build', { adapter: (line) => line.replace('implementation', 'debugImplementation') }],
  ['ads', 'paid events', { without: 'ad_revenue' }],
]) {
  test(`must-haves: a build without ${what} fails only on ${id}`, () => {
    const r = check(complete(opts), '--must-haves', MUST.join(','));
    assert.equal(r.status, 1);
    assert.ok(mustFails(r).length > 0 && mustFails(r).every((l) => LINE[id].test(l)), r.stdout);
  });
}

// An id that sits in the project but not where the SDK reads it is never used. The FAIL names the manifest that decides.
const releaseManifest = (entry) => ({ files: { 'android/app/src/release/AndroidManifest.xml': androidManifest(entry) } });
for (const [what, platform, opts, where = ''] of [
  ['that only strings.xml holds', 'android', { manifest: androidManifest() }],
  ['that only another source set holds', 'android', { manifest: androidManifest(), files: { 'android/app/src/staging/AndroidManifest.xml': androidManifest(APP_ID_ENTRY) } }],
  ['that only another module holds', 'android', { manifest: androidManifest(), files: { 'android/feature/src/main/AndroidManifest.xml': androidManifest(APP_ID_ENTRY) } }],
  ['in a manifest entry that is commented out', 'android', { manifest: androidManifest(`<!-- ${APP_ID_ENTRY} -->`) }],
  ['on an activity instead of the application', 'android', { manifest: androidManifest('', APP_ID_ENTRY) }],
  ["that the release manifest replaces with Google's sample id", 'android',
    releaseManifest(APP_ID_ENTRY.replace('@string/admob_app_id"', 'ca-app-pub-3940256099942544~3347511713" tools:replace="android:value"')), 'src/release/'],
  ['that the release manifest removes', 'android', releaseManifest('<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" tools:node="remove"/>'), 'src/release/'],
  ['under another Info.plist key', 'ios', { plist: infoPlist('AdMobAppId') }],
]) {
  test(`must-haves: an AdMob app id ${what} fails on ads`, () => {
    const r = check(complete(opts), '--must-haves', MUST.join(','));
    assert.equal(r.status, 1, r.stdout);
    assert.equal(mustFails(r).length, 1, r.stdout);
    assert.match(mustFails(r)[0], new RegExp(`ads ready \\(AdMob\\) \\[${platform}\\].*no AdMob app id of your own.*${where}`));
  });
}

// Other right places for a part. Each row takes the fixture's own place away, so only the place under test can pass:
// `without: 'app id'` keeps the string out of the main source set, and the adapter row empties the Podfile.
for (const [what, opts] of [
  ['an AdMob app id written into the manifest entry itself', { without: 'app id', manifest: androidManifest(APP_ID_ENTRY.replace('@string/admob_app_id', APP_ID)) }],
  ['an AdMob app id in a string of the release source set', { without: 'app id', files: { 'android/app/src/release/res/values/strings.xml': APP_ID_STRINGS } }],
  ['a mediation adapter added in Xcode as a Swift package', { files: { 'ios/App/Podfile': '',
    'ios/App/App.xcodeproj/project.pbxproj': `${PBX}\t\t\trepositoryURL = "https://github.com/googleads/googleads-mobile-ios-mediation-applovin.git";\n` } }],
]) {
  test(`must-haves: ${what} passes`, () => {
    const r = check(complete(opts), '--must-haves', MUST.join(','));
    assert.deepEqual(mustFails(r), [], r.stdout);
  });
}

test('another maker, a refused call, a broken answer and no onGame all give the output of today', posix, () => {
  const dir = fixture();
  const today = check(dir);
  assert.equal(today.status, 0, today.stdout);
  assert.doesNotMatch(today.stdout, /must-have/);
  for (const [name, cli] of Object.entries({
    'another maker': ongame({ tenantId: 't', authenticated: true }),
    'an empty list': ongame({ authenticated: true, storeMustHaves: [] }),
    'a list of another type': ongame({ authenticated: true, storeMustHaves: 'ads' }),
    'null': ongame('null'),
    'not JSON': ongame('<html>'),
    'not signed in': ongame({ storeMustHaves: MUST }, 1),
  })) {
    const r = run(cli, dir);
    assert.equal(r.stdout, today.stdout, name);
    assert.equal(r.stderr, today.stderr, name);
    assert.equal(r.status, 0, name);
  }
});

test('--must-haves without a list is a usage error, and an unknown item only warns', () => {
  assert.equal(check(fixture(), '--must-haves').status, 2);
  assert.equal(check(fixture(), '--must-haves', '--json').status, 2);
  const r = check(fixture(), '--must-haves', 'new_thing');
  assert.equal(r.status, 0, r.stdout);
  assert.ok(lines(r, 'WARN').some((l) => /must-have: new_thing/.test(l)));
});
