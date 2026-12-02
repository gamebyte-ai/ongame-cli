import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync, mkdirSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const root = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');

test('served installers match the reviewed PATH writers', () => {
  for (const name of ['install.sh', 'install.ps1']) assert.equal(read(`docs/${name}`), read(name));
});

test('Windows PATH ordering preserves compatible Node, raw text, retries and opt-out', { skip: process.platform !== 'win32' }, () => {
  const source = read('install.ps1');
  // Run the production PATH section with a registry fixture; never change the user's real registry.
  const start = source.indexOf('function Get-NormalizedPathEntry');
  const end = source.indexOf('# 4. Post-install wiring', start);
  assert.ok(start > 0 && end > start);
  const section = source.slice(start, end)
    .replace("[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)", '$script:Key')
    .replace("[Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')", '$script:Key')
    .replace("[Environment]::GetEnvironmentVariable('Path', 'Machine')", '$script:MachinePath');
  const script = String.raw`
$ErrorActionPreference = 'Stop'
class PathKey {
  [string] $Raw
  [Microsoft.Win32.RegistryValueKind] $Kind
  [int] $Writes = 0
  [bool] $Fail = $false
  [int] $FailAt = 0
  PathKey([string] $raw, [Microsoft.Win32.RegistryValueKind] $kind) { $this.Raw = $raw; $this.Kind = $kind }
  [object] GetValue([string] $name, [string] $fallback, [Microsoft.Win32.RegistryValueOptions] $options) {
    if ($options -ne [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames) { throw 'expanded read' }
    return $this.Raw
  }
  [Microsoft.Win32.RegistryValueKind] GetValueKind([string] $name) { return $this.Kind }
  [void] SetValue([string] $name, [object] $value, [Microsoft.Win32.RegistryValueKind] $kind) {
    if ($this.Fail -or ($this.FailAt -gt 0 -and $this.Writes + 1 -eq $this.FailAt)) { throw 'fixture write refused' }
    $this.Raw = [string]$value; $this.Kind = $kind; $this.Writes++
  }
  [void] Dispose() {}
}
function Write-Step([string] $message) { $script:Messages.Add($message) }
$script:Messages = [System.Collections.Generic.List[string]]::new()
$script:MachinePath = ''
function Check($actual, $expected, [string] $label) {
  if ($actual -cne $expected) { throw "$label expected <$expected>, got <$actual>" }
}
$InstallDir = "C:\maker's home\custom install"
$BinDir = Join-Path $InstallDir 'bin'
$BinPath = Join-Path $BinDir 'ongame-cli.exe'
$NoPathUpdate = $true
` + section + String.raw`
# Suppress only the desktop broadcast. Registry reads, ordering and option handling stay production code.
function Publish-EnvironmentChange { }
Check (Get-NodeVersion $env:ONGAME_REAL_NODE) $env:ONGAME_REAL_NODE_VERSION 'real Node version subprocess'
# Only the version subprocess is stubbed. File discovery, version rules and ordering are production code.
function Get-NodeVersion([string]$NodePath) { return $script:Versions[$NodePath] }
$existing = Join-Path $env:ONGAME_FIXTURE_ROOT 'existing node'
New-Item -ItemType Directory -Path $existing | Out-Null
foreach ($tool in @('node.exe', 'npm.cmd', 'npx.cmd')) { Set-Content -LiteralPath (Join-Path $existing $tool) -Value '' }
$nodePath = Join-Path $existing 'node.exe'
$script:Versions = @{ $nodePath = 'v22.12.0' }
$section = [scriptblock]::Create($env:ONGAME_PATH_SECTION)
foreach ($kind in @([Microsoft.Win32.RegistryValueKind]::String, [Microsoft.Win32.RegistryValueKind]::ExpandString)) {
  foreach ($raw in @('', '%USERPROFILE%\tools;; C:\existing tools ;', 'C:\node;C:\Git\cmd')) {
    $script:Key = [PathKey]::new($raw, $kind)
    $env:Path = $existing + ';C:\existing git'
    $NoPathUpdate = $false
    . $section
    $separator = if ($raw.Length -eq 0 -or $raw.EndsWith(';')) { '' } else { ';' }
    $expected = $raw + $separator + $BinDir + ';' + (Join-Path $InstallDir 'runtime\git\cmd') + ';' + (Join-Path $InstallDir 'runtime\node')
    Check $script:Key.Raw $expected 'raw PATH append'
    Check $script:Key.Kind $kind 'registry kind'
    Check $script:Key.Writes 3 'three additions'
    . $section
    Check $script:Key.Raw $expected 'repeat bytes'
    Check $script:Key.Writes 3 'repeat has no writes'
    $NoPathUpdate = $true
    $session = $env:Path
    . $section
    Check $script:Key.Raw $expected 'opt-out registry'
    Check $env:Path $session 'opt-out process'
  }
}
# Boundaries come from ^20.19.0 || >=22.12.0, including rejected Node 21.
foreach ($version in @('v20.19.0', 'v22.12.0', 'v24.0.0', 'v18.20.0', 'v20.18.9', 'v21.7.3', 'v22.11.0', 'v22.12.0-rc.1', 'v24.0.0-nightly', 'bad')) {
  $script:Versions[$nodePath] = $version
  $raw = '%USERPROFILE%\tools;; ' + $existing + ' ;'
  $script:Key = [PathKey]::new($raw, [Microsoft.Win32.RegistryValueKind]::ExpandString)
  $env:Path = $existing
  $NoPathUpdate = $false
  . $section
  $runtime = Join-Path $InstallDir 'runtime\node'
  $tail = $raw + $BinDir + ';' + (Join-Path $InstallDir 'runtime\git\cmd')
  $compatible = $version -in @('v20.19.0', 'v22.12.0', 'v24.0.0')
  $expected = if ($compatible) { $tail + ';' + $runtime } else { $runtime + ';' + $tail }
  Check $script:Key.Raw $expected "version $version order"
  $writes = $script:Key.Writes
  . $section
  Check $script:Key.Raw $expected "version $version repeat bytes"
  Check $script:Key.Writes $writes "version $version repeat writes"
}
$script:Versions[$nodePath] = 'v22.12.0'
foreach ($missing in @('npm.cmd', 'npx.cmd')) {
  Remove-Item -LiteralPath (Join-Path $existing $missing)
  $script:Key = [PathKey]::new($existing, [Microsoft.Win32.RegistryValueKind]::String)
  $env:Path = $existing
  . $section
  Check ($script:Key.Raw.Split(';')[0]) $runtime "missing $missing chooses private Node"
  Set-Content -LiteralPath (Join-Path $existing $missing) -Value ''
}
# Upgrade the original append-only installer block, preserving all other raw bytes.
$script:Key = [PathKey]::new($existing + ';;' + $runtime, [Microsoft.Win32.RegistryValueKind]::ExpandString)
$env:Path = $existing + ';' + $runtime
$script:Versions[$nodePath] = 'v18.20.0'
. $section
Check $script:Key.Raw ($runtime + ';' + $existing + ';;' + $BinDir + ';' + (Join-Path $InstallDir 'runtime\git\cmd')) 'move prior runtime entry'
# A compatible replacement of the user's old Node regains precedence on rerun.
$script:Versions[$nodePath] = 'v22.12.0'
. $section
Check ($script:Key.Raw.Split(';')[0]) $existing 'upgraded existing Node regains precedence'
$script:Versions[$nodePath] = 'v18.20.0'
# The machine conflict is diagnosed, never presented as fixed by the user PATH write.
$script:MachinePath = $existing
$script:Messages.Clear()
. $section
Check (@($script:Messages | Where-Object { $_.Contains($nodePath) -and $_.Contains('Windows Environment Variables') }).Count) 1 'machine conflict names path and fix'
$script:Versions[$nodePath] = 'v22.12.0'
$script:Messages.Clear()
. $section
Check (@($script:Messages | Where-Object { $_.Contains('Windows Environment Variables') }).Count) 0 'compatible machine Node has no conflict'
$script:MachinePath = ''
Check (Find-NodeOnPath ('ongameMissingDrive:\tools;' + $existing)) $nodePath 'stale drive does not hide later Node'
$script:Key = [PathKey]::new('', [Microsoft.Win32.RegistryValueKind]::String)
$env:Path = ''
. $section
Check ($script:Key.Raw.Split(';')[0]) $runtime 'no existing Node chooses private folder'
$env:Path = $existing
$script:Key = [PathKey]::new('C:\existing;;%USERPROFILE%\tools', [Microsoft.Win32.RegistryValueKind]::ExpandString)
$before = $script:Key.Raw
$script:Key.Fail = $true
$NoPathUpdate = $false
. $section
Check $script:Key.Raw $before 'failed write leaves old value'
$script:Key.Fail = $false
$script:Versions[$nodePath] = 'v22.12.0'
. $section
Check $script:Key.Writes 3 'retry completes additions'
Check (Get-PathWithEntry (';' + $runtime) $runtime $true $true) ($runtime + ';') 'moving retains empty entry'
Check (Get-PathWithEntry ($runtime + ';') $runtime $false $true) (';' + $runtime) 'demoting retains empty entry'
$script:Key = [PathKey]::new('%USERPROFILE%\tools;;', [Microsoft.Win32.RegistryValueKind]::ExpandString)
$script:Key.FailAt = 2
$env:Path = $existing
. $section
Check $script:Key.Raw ('%USERPROFILE%\tools;;' + $BinDir) 'mid-update retains completed addition'
$script:Key.FailAt = 0
. $section
Check $script:Key.Writes 3 'mid-update retry adds only missing entries'
Write-Output 'PASS: raw text, kinds, ordering, repeat, opt-out and failed-write retry'
`;
  // The repeated section must retain the stub broadcast declared above.
  const repeated = section
    .replace(/function Publish-EnvironmentChange \{[\s\S]*?\n\}\n/, '')
    .replace(/function Get-NodeVersion\(.*?\n\}\n/s, '');
  const folder = mkdtempSync(join(tmpdir(), 'ongame-path-test-'));
  try {
    const file = join(folder, 'check.ps1');
    writeFileSync(file, '\uFEFF' + script, 'utf8');
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], {
      encoding: 'utf8', timeout: 30000, env: { ...process.env, ONGAME_PATH_SECTION: repeated, ONGAME_FIXTURE_ROOT: folder, ONGAME_REAL_NODE: process.execPath, ONGAME_REAL_NODE_VERSION: process.version },
    });
    assert.equal(result.status, 0, `${result.error ?? ''}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /PASS: raw text/);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

const fish = process.env.ONGAME_TEST_FISH || 'fish';
const hasFish = process.platform !== 'win32' && spawnSync(fish, ['--version']).status === 0;
test('fish startup selects compatible Node, including fish_user_paths and empty PATH', { skip: !hasFish }, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'ongame-fish-path-'));
  const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
  try {
    const home = join(folder, "maker's home");
    const install = join(home, 'custom runtime');
    const runtime = join(install, 'runtime/node/bin');
    const existing = join(home, 'existing');
    for (const dir of [runtime, existing, join(install, 'bin')]) mkdirSync(dir, { recursive: true });
    for (const dir of [runtime, existing]) for (const tool of ['node', 'npm', 'npx']) {
      writeFileSync(join(dir, tool), '#!/bin/sh\nexit 0\n');
      chmodSync(join(dir, tool), 0o755);
    }
    const source = read('install.sh');
    const helpers = source.slice(source.indexOf('shell_quote()'), source.indexOf('patched_any=0'));
    const body = source.slice(source.indexOf('  fish_body="'), source.indexOf('\n  if ! mkdir', source.indexOf('  fish_body="')));
    const generated = spawnSync('/bin/sh', ['-c', helpers + body + '\nprintf %s "$fish_body"'], {
      encoding: 'utf8', env: { ...process.env, INSTALL_DIR: install, BIN_DIR: join(install, 'bin') },
    });
    assert.equal(generated.status, 0, generated.stderr);
    const startup = join(folder, 'ongame.fish');
    writeFileSync(startup, generated.stdout);
    for (const [version, missing, userPaths] of [
      ['22.12.0', '', false], ['18.20.0', '', false], ['22.12.0-rc.1', '', false],
      ['22.12.0', 'npm', false], ['22.12.0', 'npx', false], ['18.20.0', '', true], ['', '', false],
    ]) {
      writeFileSync(join(existing, 'node'), '#!/bin/sh\nexec ' + quote(process.execPath) + ' -e ' +
        quote('Object.defineProperty(process.versions,"node",{value:' + JSON.stringify(version) + '});') + '"$2"\n');
      if (missing) rmSync(join(existing, missing));
      const setup = process.env.ONGAME_TEST_FISH_DATA
        ? 'set -g __fish_data_dir "$ONGAME_TEST_FISH_DATA"; source "$__fish_data_dir/config.fish"; ' : '';
      const command = setup + 'set -gx PATH "$TEST_EXISTING"; ' +
        (userPaths ? 'set -g fish_user_paths "$TEST_EXISTING"; ' : '') +
        'source "$TEST_STARTUP"; command -s node';
      const child = spawn(fish, ['-c', command], { detached: true, env: {
        ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local/share'),
        TEST_EXISTING: version ? existing : '/nonexistent', TEST_STARTUP: startup, FISH_UNIT_TESTS_RUNNING: '1',
      } });
      let stdout = '', stderr = '';
      child.stdout.on('data', data => { stdout += data; });
      child.stderr.on('data', data => { stderr += data; });
      // Leave stdin open: an accidental string command reading it must hit this elapsed-time deadline.
      const timer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, 5000);
      const code = await new Promise((resolve, reject) => {
        child.once('error', reject); child.once('close', resolve);
      }).finally(() => { clearTimeout(timer); child.stdin.destroy(); });
      assert.equal(code, 0, `${version}/${missing}: ${stderr}`);
      const wanted = version === '22.12.0' && !missing ? existing : runtime;
      assert.equal(stdout.trim(), join(wanted, 'node'), `${version}/${missing}/userPaths=${userPaths}`);
      if (missing) { writeFileSync(join(existing, missing), '#!/bin/sh\nexit 0\n'); chmodSync(join(existing, missing), 0o755); }
    }
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
