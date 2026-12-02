import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');

test('served installers match the reviewed PATH writers', () => {
  for (const name of ['install.sh', 'install.ps1']) assert.equal(read(`docs/${name}`), read(name));
});

test('Windows PATH append preserves raw registry text, retries and opt-out', { skip: process.platform !== 'win32' }, () => {
  const source = read('install.ps1');
  // Run the production PATH section with a registry fixture; never change the user's real registry.
  const start = source.indexOf('function Get-NormalizedPathEntry');
  const end = source.indexOf('# 4. Post-install wiring', start);
  assert.ok(start > 0 && end > start);
  const section = source.slice(start, end)
    .replace("[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)", '$script:Key')
    .replace("[Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')", '$script:Key');
  const script = String.raw`
$ErrorActionPreference = 'Stop'
class PathKey {
  [string] $Raw
  [Microsoft.Win32.RegistryValueKind] $Kind
  [int] $Writes = 0
  [bool] $Fail = $false
  PathKey([string] $raw, [Microsoft.Win32.RegistryValueKind] $kind) { $this.Raw = $raw; $this.Kind = $kind }
  [object] GetValue([string] $name, [string] $fallback, [Microsoft.Win32.RegistryValueOptions] $options) {
    if ($options -ne [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames) { throw 'expanded read' }
    return $this.Raw
  }
  [Microsoft.Win32.RegistryValueKind] GetValueKind([string] $name) { return $this.Kind }
  [void] SetValue([string] $name, [object] $value, [Microsoft.Win32.RegistryValueKind] $kind) {
    if ($this.Fail) { throw 'fixture write refused' }
    $this.Raw = [string]$value; $this.Kind = $kind; $this.Writes++
  }
  [void] Dispose() {}
}
function Write-Step([string] $message) { }
function Check($actual, $expected, [string] $label) {
  if ($actual -cne $expected) { throw "$label expected <$expected>, got <$actual>" }
}
$InstallDir = "C:\maker's home\custom install"
$BinDir = Join-Path $InstallDir 'bin'
$BinPath = Join-Path $BinDir 'ongame-cli.exe'
$NoPathUpdate = $true
` + section + String.raw`
# Suppress only the desktop broadcast. Registry read/append and option handling stay production code.
function Publish-EnvironmentChange { }
$section = [scriptblock]::Create($env:ONGAME_PATH_SECTION)
foreach ($kind in @([Microsoft.Win32.RegistryValueKind]::String, [Microsoft.Win32.RegistryValueKind]::ExpandString)) {
  foreach ($raw in @('', '%USERPROFILE%\tools;; C:\existing tools ;', 'C:\node;C:\Git\cmd')) {
    $script:Key = [PathKey]::new($raw, $kind)
    $env:Path = 'C:\existing node;C:\existing git'
    $NoPathUpdate = $false
    . $section
    $separator = if ($raw.Length -eq 0 -or $raw.EndsWith(';')) { '' } else { ';' }
    $expected = $raw + $separator + $BinDir + ';' + (Join-Path $InstallDir 'runtime\node') + ';' + (Join-Path $InstallDir 'runtime\git\cmd')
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
$script:Key = [PathKey]::new('C:\existing;;%USERPROFILE%\tools', [Microsoft.Win32.RegistryValueKind]::ExpandString)
$before = $script:Key.Raw
$script:Key.Fail = $true
$NoPathUpdate = $false
. $section
Check $script:Key.Raw $before 'failed write leaves old value'
$script:Key.Fail = $false
. $section
Check $script:Key.Writes 3 'retry completes additions'
Write-Output 'PASS: raw text, kinds, ordering, repeat, opt-out and failed-write retry'
`;
  // The repeated section must retain the stub broadcast declared above.
  const repeated = section.replace(/function Publish-EnvironmentChange \{[\s\S]*?\n\}\n/, '');
  const folder = mkdtempSync(join(tmpdir(), 'ongame-path-test-'));
  try {
    const file = join(folder, 'check.ps1');
    writeFileSync(file, '\uFEFF' + script, 'utf8');
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], {
      encoding: 'utf8', timeout: 30000, env: { ...process.env, ONGAME_PATH_SECTION: repeated },
    });
    assert.equal(result.status, 0, `${result.error ?? ''}\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /PASS: raw text/);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
