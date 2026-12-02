# ongame-cli installer for Windows.
#
#   irm https://cli.ongame.ai/install.ps1 | iex
#
# The Windows twin of install.sh, and deliberately the SAME SHAPE: this script does only what genuinely
# differs per platform — architecture detection, download, checksum verification, putting the binary in
# place, PATH — and then hands every remaining step to `ongame-cli install`, the one implementation both
# installers share. Anything added here that install.sh does not also do is a future drift bug.
#
# Job, in order:
#   1. Detect the architecture (WoW64-correct), download the matching `ongame-cli-windows-x64.exe` +
#      `checksums.txt` from this repo's latest GitHub Release, verify sha256, move it into
#      %USERPROFILE%\.ongame\bin\ongame-cli.exe.
#   2. Add that bin directory to the PER-USER PATH (registry, idempotent, non-truncating) and broadcast
#      the change so newly launched processes pick it up.
#   3. Hand off to `ongame-cli install` — the binary detects the coding agents present on this machine
#      (Claude Code, Codex, Gemini CLI, Cursor, Windsurf, Copilot CLI, opencode, Amp), asks which of them
#      to set up when it has a console to ask on (the usual ones are pre-selected; Enter accepts), wires
#      each one, verifies by reading back, prints per agent what to type, and records the version file.
#
# Choosing agents without the prompt — the same controls install.sh has, as PowerShell parameters:
#
#   $env:ONGAME_AGENTS='codex,gemini'; irm https://cli.ongame.ai/install.ps1 | iex     # env var (one-liner)
#   iex "& {$(irm https://cli.ongame.ai/install.ps1)} -All"                            # parameters (Scoop's form)
#   ongame-cli install --agents codex,gemini                                           # re-run, any time later
#
#   -Agents a,b   set up exactly these agents         -All        set up every agent detected
#   -Yes          accept the defaults, never ask      -NoAgents   install the binary only (was -NoPluginSetup)
#
# They are forwarded to `ongame-cli install` as `--agents a,b` / `--all` / `--yes` / `--no-agents`; an explicit
# -Agents beats $env:ONGAME_AGENTS. Re-running `ongame-cli install` on its own re-detects and offers again —
# that is also how an agent installed later gets added.
#
# macOS/Linux have their own installer: `curl -fsSL https://cli.ongame.ai/install.sh | sh`.
#
# Must run on a STOCK Windows 11 box under BOTH Windows PowerShell 5.1 (the one that is always present,
# .NET Framework, no `Invoke-RestMethod` niceties from PS7) and PowerShell 7. Every construct below is
# chosen for that intersection; see the individual comments before "simplifying" any of them.

param(
  # `irm ... | iex` cannot pass parameters (the pipeline hands `iex` a plain string), so EVERY control below
  # is also readable from the environment — that is the ONLY way to reach them there:
  # `$env:ONGAME_AGENTS` (-Agents), `$env:ONGAME_ALL` (-All), `$env:ONGAME_YES` (-Yes),
  # `$env:ONGAME_NO_AGENTS` (-NoAgents), `$env:ONGAME_NO_PATH_UPDATE` (-NoPathUpdate). Any non-empty value
  # counts. Every parameter also works in the invocation form that DOES carry arguments (the one Scoop
  # documents): `iex "& {$(irm https://cli.ongame.ai/install.ps1)} -Agents codex,gemini -Yes"`.
  [switch]$NoPathUpdate,
  # Which coding agents `ongame-cli install` sets up. `[string[]]`, NOT `[string]`: PowerShell parses an
  # unquoted `-Agents claude,codex` as an ARRAY (the comma is the array operator), and a `[string]` parameter
  # would coerce that array by joining it with SPACES — the binary would receive "claude codex". Declared as
  # an array and re-joined with commas below, `-Agents claude,codex` and `-Agents 'claude,codex'` both arrive
  # as `claude,codex`.
  [string[]]$Agents = @(),
  # Set up every coding agent detected on this machine.
  [switch]$All,
  # Accept the default selection without asking.
  [switch]$Yes,
  # Install the binary only; run `ongame-cli install` later to set up coding agents.
  [switch]$NoAgents,
  # The previous name of -NoAgents. Kept as an alias, and via $env:ONGAME_NO_PLUGIN_SETUP, because users have
  # already read it in the README — renaming a documented switch out from under them is a support ticket.
  [switch]$NoPluginSetup
)

$ErrorActionPreference = 'Stop'
# Windows PowerShell 5.1's Invoke-WebRequest renders a progress bar per chunk, which on a ~100MB download
# costs FAR more wall-clock time than the transfer itself (an order of magnitude, routinely). PS7 does not
# have the problem, but silencing it is harmless there.
$ProgressPreference = 'SilentlyContinue'

# Every selection control has an environment form, because `irm | iex` cannot pass parameters and the
# environment is the ONLY way to reach them in the one-liner. Without ONGAME_ALL / ONGAME_YES /
# ONGAME_NO_AGENTS a Windows user simply could not do what `sh -s -- --all` / `--no-agents` do on POSIX.
# A parameter given explicitly always wins; the env var only fills in what was not passed.
#
# `$Explicit` is the set of parameters that were actually PASSED. Explicitness is ContainsKey, NOT the
# switch's value: `-NoAgents:$false` and `-NoAgents` both bind the parameter and only the value differs, so
# the old `-not $NoAgents` test could not tell "not passed" from "passed as false" — with
# `$env:ONGAME_NO_AGENTS=1` set, an explicit `-NoAgents:$false` still sent `--no-agents`, reversing the
# documented precedence in the one case where the user was most explicit.
$Explicit = $PSBoundParameters
if (-not $Explicit.ContainsKey('NoPathUpdate') -and $env:ONGAME_NO_PATH_UPDATE) { $NoPathUpdate = $true }
if (-not $Explicit.ContainsKey('All')  -and $env:ONGAME_ALL) { $All = $true }
if (-not $Explicit.ContainsKey('Yes')  -and $env:ONGAME_YES) { $Yes = $true }
# -NoPluginSetup is the retired spelling of -NoAgents; it and both environment forms all mean the same thing,
# and an explicit -NoAgents (either value) is more specific than any of them.
if (-not $Explicit.ContainsKey('NoAgents') -and ($NoPluginSetup -or $env:ONGAME_NO_AGENTS -or $env:ONGAME_NO_PLUGIN_SETUP)) {
  $NoAgents = $true
}
# An explicit -Agents beats the env var (flag > env > prompt > defaults — the Homebrew/deno precedence). The
# env var is one string, so it becomes a one-element array and the join below leaves it untouched.
if (-not $Explicit.ContainsKey('Agents') -and $env:ONGAME_AGENTS) { $Agents = @($env:ONGAME_AGENTS) }
$AgentList = ($Agents -join ',')

# .NET Framework's default protocol selection on a stock 5.1 does not include TLS 1.2, and github.com /
# api.github.com refuse anything older — without this, every web call below fails with a bare
# "The request was aborted: Could not create SSL/TLS secure channel". PS7 (.NET Core) negotiates TLS 1.2+
# on its own and exposes SecurityProtocol as a legacy no-op, so only touch it on the old host.
if ($PSVersionTable.PSVersion.Major -lt 6) {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
}

$Repo        = 'gamebyte-ai/ongame-cli'
# TEST-ONLY SEAMS, the same two names install.sh and cli/src/updater.ts already honour — so this script's
# download path (release lookup, asset URL construction, checksum verification) is exercised end to end against a
# local mock server in CI rather than being the one production path nothing ever tests. Production never sets
# them. NOT a weakening of the trust chain: the sha256 check is unconditional and checksums.txt is fetched from
# the SAME root as the binary, so the seam moves the whole chain and cannot skip a link.
$ApiRoot     = if ($env:ONGAME_LAUNCHER_API_ROOT) { $env:ONGAME_LAUNCHER_API_ROOT } else { 'https://api.github.com' }
$Api         = "$ApiRoot/repos/$Repo/releases/latest"
$GitHub      = if ($env:ONGAME_LAUNCHER_DOWNLOAD_ROOT) { $env:ONGAME_LAUNCHER_DOWNLOAD_ROOT } else { 'https://github.com' }
$UserAgent   = 'ongame-cli-install.ps1'
$BinName     = 'ongame-cli.exe'
# Same root, and the same precedence, that bin/win/ongame-launcher.c resolves at launch (%ONGAME_INSTALL_DIR%
# else %USERPROFILE%) and that install.sh uses on POSIX. If they ever disagree, the launcher looks in a
# directory the installer never wrote to and the plugin appears simply not to exist.
if (-not $env:ONGAME_INSTALL_DIR -and -not $env:USERPROFILE) {
  throw 'neither ONGAME_INSTALL_DIR nor USERPROFILE is set — cannot work out where to install. This is unusual; check how this shell was started.'
}
$InstallDir  = if ($env:ONGAME_INSTALL_DIR) { $env:ONGAME_INSTALL_DIR } else { Join-Path $env:USERPROFILE '.ongame' }
$BinDir      = Join-Path $InstallDir 'bin'
$BinPath     = Join-Path $BinDir $BinName

# Everything this script says goes to the information stream / stderr, never stdout — same rule install.sh
# follows, and the same reason: a piped stdout must stay clean.
function Write-Step([string]$Message) { [Console]::Error.WriteLine($Message) }

# Failure reporting, kept in the same shape as install.sh's `error()`: `error: <what went wrong>` on stderr,
# then stop.
#
# ADVERSARIAL-REVIEW FIX — do NOT let the actionable text be the exception message. PowerShell renders an
# uncaught `throw` as a full error record: the "Exception: <path>:74" header, the source line of THIS helper,
# a `~~~~` squiggle under `throw $Message`, and the message itself word-wrapped into a `|`-gutter with ANSI
# colour codes. MEASURED on a real run: the multi-line antivirus/checksum guidance came out shredded across
# six gutter lines pointing at a script the user never opened (`irm | iex` — there is no file to look at).
# Printing the message plainly FIRST and throwing a short marker second keeps the record to one line and puts
# the part the user must act on in front of them, exactly as the POSIX installer does.
#
# Still `throw`, deliberately NOT `exit 1`: the documented front door is `irm ... | iex` typed at a prompt,
# where `exit` terminates the USER'S SHELL — taking the error message off the screen with it. A terminating
# error stops the install, leaves the window open, and still gives `pwsh -File` / `pwsh -Command` callers
# (and therefore CI) a non-zero exit code.
function Stop-Install([string]$Message) {
  [Console]::Error.WriteLine("error: $Message")
  throw 'ongame-cli was not installed (see the error above).'
}

# ---------------------------------------------------------------------------
# Native-command invocation, made safe under $ErrorActionPreference='Stop'.
#
# TWO separate traps, both of which would abort a perfectly successful install:
#   1. PowerShell converts a native command's STDERR into ErrorRecords whenever that stream is captured.
#      Under 'Stop' that is a terminating error. `ongame-cli install` reports EVERY outcome on stderr by
#      contract (its stdout is reserved), so a healthy run looks like a failure.
#   2. PowerShell 7.4 turns $PSNativeCommandUseErrorActionPreference on by default, which makes a non-zero
#      EXIT CODE throw as well. The liveness probe below deliberately expects exit 1.
# Assigning the two preference variables inside this function shadows them for its scope only.
# ---------------------------------------------------------------------------
function Invoke-Native {
  param(
    [Parameter(Mandatory = $true)][string]$FilePath,
    [string[]]$Arguments = @(),
    [switch]$Capture
  )
  $ErrorActionPreference = 'Continue'
  $PSNativeCommandUseErrorActionPreference = $false
  $global:LASTEXITCODE = $null
  try {
    if ($Capture) {
      $output = (& $FilePath @Arguments 2>&1 | Out-String)
    } else {
      & $FilePath @Arguments
      $output = ''
    }
    # `Launched` is keyed on $LASTEXITCODE having been SET, not on the absence of an exception: PowerShell
    # does not reliably throw when a file cannot be executed (MEASURED — invoking a non-executable file just
    # does nothing and leaves $LASTEXITCODE untouched). A never-set exit code is the one signal that means
    # "no process ever ran", which is exactly the antivirus/blocked-image case this has to catch.
    if ($null -eq $LASTEXITCODE) {
      return [pscustomobject]@{ Launched = $false; ExitCode = $null; Output = $output; Error = 'the file could not be executed (no process was started)' }
    }
    return [pscustomobject]@{ Launched = $true; ExitCode = $LASTEXITCODE; Output = $output; Error = $null }
  } catch {
    # The process could not be STARTED at all (blocked by policy/antivirus, not a real PE, ...) — a
    # different and much more actionable failure than any exit code.
    return [pscustomobject]@{ Launched = $false; ExitCode = $null; Output = ''; Error = $_.Exception.Message }
  }
}

# ---------------------------------------------------------------------------
# 1. Architecture detection → this repo's release-asset naming convention.
#
# VERIFIED (not guessed) against `cli/package.json`'s build scripts + `.github/workflows/release-cli.yml`'s
# publish list: the release carries FIVE binaries, of which exactly one is reachable from here —
# `ongame-cli-windows-x64.exe`. (The other four are macOS/Linux and are install.sh's business.)
#
# PROCESSOR_ARCHITECTURE alone is WRONG under WoW64: a 32-bit PowerShell on a 64-bit machine (the
# "Windows PowerShell (x86)" shortcut, or any 32-bit host embedding PS) reports `x86` for the PROCESS,
# not the machine. Windows sets PROCESSOR_ARCHITEW6432 only in that case, carrying the real machine
# architecture — so it wins when present. Getting this wrong would dead-end a perfectly capable x64 box.
# ---------------------------------------------------------------------------
# The `''` fallback is not decoration: with both variables unset, `$null.ToUpperInvariant()` would throw
# "You cannot call a method on a null-valued expression" — a message that tells the user nothing. An empty
# string lands in the `default` branch below and reports the actual problem.
$archRaw = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } elseif ($env:PROCESSOR_ARCHITECTURE) { $env:PROCESSOR_ARCHITECTURE } else { '' }

switch ($archRaw.ToUpperInvariant()) {
  'AMD64' { $arch = 'x64' }
  'ARM64' {
    # There is no native arm64 Windows build yet. Windows 11 on ARM emulates x64 transparently, so the
    # x64 binary genuinely works — say so plainly rather than silently installing something slower than
    # the user expects (the same call install.sh makes for the Rosetta case, in the other direction:
    # there a native build exists, so it switches to it; here one does not, so it explains).
    $arch = 'x64'
    Write-Step 'Detected Windows on ARM64 — installing the x64 build, which runs under Windows'' built-in x64 emulation. It works; a native arm64 build is not published yet.'
  }
  default {
    Stop-Install "unsupported architecture: $archRaw (ongame-cli ships an x64 Windows build; 32-bit Windows is not supported)"
  }
}

$assetName = "ongame-cli-windows-$arch.exe"
Write-Step "Detected platform: windows/$arch (asset: $assetName)"

# ---------------------------------------------------------------------------
# 2. Resolve the latest release, download the binary + checksums.txt, verify.
# ---------------------------------------------------------------------------
New-Item -ItemType Directory -Force -Path $BinDir | Out-Null

Write-Step 'Looking up the latest release...'
try {
  # Invoke-RestMethod deserializes the JSON into a real object, so unlike install.sh (POSIX sh, no jq)
  # there is nothing to scrape with a regex here. GitHub rejects requests with no user-agent.
  $release = Invoke-RestMethod -Uri $Api -Headers @{ 'User-Agent' = $UserAgent } -UseBasicParsing
} catch {
  Stop-Install "could not reach the GitHub Releases API ($Api): $($_.Exception.Message)"
}
$tagName = $release.tag_name
if (-not $tagName) { Stop-Install 'could not read a release tag from the GitHub API response' }
Write-Step "Latest release: $tagName"

# CONSTRUCT the download URL; do NOT go looking for it in the `assets` array. install.sh learned this the
# expensive way (its comment at the same step records the incident): parsing the asset list is brittle
# against the real API response, while GitHub's release-download URL is a documented, stable convention
# `.../releases/download/<tag>/<filename>`. A genuinely missing or renamed asset still fails loudly — the
# download below 404s with a clear message.
function Get-DownloadUrl([string]$FileName) { "$GitHub/$Repo/releases/download/$tagName/$FileName" }

# Staged INSIDE the destination directory, never $env:TEMP: the final move must be a rename on the same
# volume (an atomic metadata operation), not a cross-volume copy that can leave a torn file behind. The
# `.update-` prefix is the one the binary's own updater already sweeps, so an interrupted install cleans
# itself up on the next launch instead of leaving ~100MB behind forever.
$tmpDir = Join-Path $BinDir ('.update-' + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() + '-' + [System.IO.Path]::GetRandomFileName())
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null
try {
  $stagedBin = Join-Path $tmpDir $assetName
  $stagedSums = Join-Path $tmpDir 'checksums.txt'

  Write-Step "Downloading $assetName..."
  foreach ($item in @(@{ Url = (Get-DownloadUrl $assetName); Path = $stagedBin }, @{ Url = (Get-DownloadUrl 'checksums.txt'); Path = $stagedSums })) {
    try {
      Invoke-WebRequest -Uri $item.Url -OutFile $item.Path -Headers @{ 'User-Agent' = $UserAgent } -UseBasicParsing
    } catch {
      Stop-Install "download failed: $($item.Url) — $($_.Exception.Message)"
    }
  }

  # An antivirus that dislikes a freshly downloaded, unsigned executable deletes or truncates it WITHOUT
  # failing the download. Checking here means the user is told what actually happened instead of hitting a
  # baffling "file not found" three steps later.
  $staged = Get-Item -LiteralPath $stagedBin -ErrorAction SilentlyContinue
  if (-not $staged -or $staged.Length -eq 0) {
    Stop-Install "the downloaded file is missing or empty at $stagedBin — this is almost always antivirus/Defender quarantining a freshly downloaded unsigned executable. Allow $BinPath (or the ongame-cli publisher) and re-run this installer."
  }

  Write-Step 'Verifying checksum...'
  # Match on BASENAME, exactly as install.sh does and for the same measured reason: `cli/package.json`'s
  # `checksums` script `cd`s into dist-bin before running shasum, so the published file records bare
  # names. Splitting off the last path segment keeps this correct if a path prefix ever comes back, and
  # TrimStart('*') strips the binary-mode marker `sha256sum` emits (`shasum` does not).
  $expected = $null
  foreach ($line in (Get-Content -LiteralPath $stagedSums)) {
    $fields = ($line.Trim() -split '\s+')
    if ($fields.Count -lt 2) { continue }
    $base = ($fields[1] -split '/')[-1].TrimStart('*')
    if ($base -eq $assetName) { $expected = $fields[0]; break }
  }
  if (-not $expected) { Stop-Install "checksums.txt has no entry for $assetName" }

  $actual = (Get-FileHash -LiteralPath $stagedBin -Algorithm SHA256).Hash
  if ($actual -ine $expected) {
    Stop-Install "checksum mismatch for $assetName (expected $expected, got $actual) — refusing to install a binary that doesn't match its published checksum"
  }

  # -------------------------------------------------------------------------
  # Move into place. The target may be a RUNNING ongame-cli.exe (a Claude Code or Codex session that is
  # open right now), and Windows will not let a running image be overwritten or deleted — but it WILL let
  # it be renamed aside (both MEASURED on a real windows-latest runner). This is the same three-step
  # strategy the binary's own updater uses (cli/src/updater.ts, swapIntoPlace); keep them in step.
  #   a. If something is already installed, rename it aside to `.old-<ms>-<rand>` FIRST.
  #   b. Move the new file into the (now empty) target path.
  #   c. If (b) fails, PUT THE OLD ONE BACK — leaving the target missing would break every future launch,
  #      and a broken existing install is far worse than a failed upgrade.
  #
  # Why not `Move-Item -Force` over the target: -Force is not an atomic replace. It DELETES the destination
  # and then moves (PowerShell's FileSystemProvider does exactly that), so an interruption or a failure
  # between the two leaves NO ongame-cli at all — and there is nothing left to detect that from, which is
  # how the previous version could exit without restoring anything. Renaming aside first keeps a working
  # copy on disk at every instant, which is what makes (c) possible.
  #
  # The `.old-*` aside cannot be deleted while the old process still holds it (EPERM, also measured); it is
  # removed here when it can be, and the binary sweeps the rest at the start of a later launch.
  # -------------------------------------------------------------------------
  $movedAside = $null
  if (Test-Path -LiteralPath $BinPath) {
    $movedAside = Join-Path $BinDir ('.old-' + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() + '-' + [System.IO.Path]::GetRandomFileName())
    try {
      Move-Item -LiteralPath $BinPath -Destination $movedAside                                            # (a)
    } catch {
      Stop-Install "could not move the existing ongame-cli aside to replace it ($($_.Exception.Message)) — your existing install is untouched and still works. Close any open Claude Code / Codex session and re-run this installer."
    }
  }

  $swapError = $null
  try {
    Move-Item -LiteralPath $stagedBin -Destination $BinPath                                               # (b)
  } catch {
    $swapError = $_.Exception.Message
  }

  if ($swapError) {
    if ($movedAside) {
      $restoreError = $null
      try { Move-Item -LiteralPath $movedAside -Destination $BinPath } catch { $restoreError = $_.Exception.Message }   # (c)
      if ($restoreError) {
        Stop-Install "could not install the new binary ($swapError) AND could not restore the previous one ($restoreError). Your working ongame-cli is saved at $movedAside — rename it back to $BinPath. The binary also restores the newest aside automatically on its next launch."
      }
      Stop-Install "could not install the new binary ($swapError) — the previous one was restored and still works."
    }
    Stop-Install "could not install $BinPath — $swapError"
  }

  if ($movedAside) {
    # Gone in the common case (nothing was holding it). Still there = a live ongame-cli process has the old
    # image open; that is not a failure, but say so, because the leftover only disappears once it is closed.
    Remove-Item -LiteralPath $movedAside -Force -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $movedAside) {
      Write-Step "An ongame-cli process is still holding the previous binary, so it was left at $movedAside — close any open Claude Code / Codex session and it will be swept on the next launch."
    }
  }
} finally {
  # Best-effort: a lock on the temp dir must never turn a successful install into a failure.
  Remove-Item -LiteralPath $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
}

# Assert the installed file, not the downloaded one: a real-time scanner commonly lets the download through
# and pounces on the executable the moment it lands in its final location.
$installed = Get-Item -LiteralPath $BinPath -ErrorAction SilentlyContinue
if (-not $installed -or $installed.Length -eq 0) {
  Stop-Install "$BinPath is missing or empty right after a verified install — this is almost always antivirus/Defender quarantining it. Allow that path and re-run this installer."
}

# ... and that it actually EXECUTES. ongame-cli has no `--version` subcommand, so the cheapest proof of life
# is a no-argument run: it prints its usage line to stderr and exits 1. What is being asserted is that the
# process STARTS — an image blocked by policy or a partially-quarantined file fails right here, with a
# message that names the cause, instead of surfacing later as a Claude Code MCP server that silently never
# connects.
$probe = Invoke-Native -FilePath $BinPath -Capture
if (-not $probe.Launched) {
  Stop-Install "$BinPath was installed but could not be executed ($($probe.Error)) — antivirus, SmartScreen or an execution policy is blocking it. Allow that path and re-run this installer."
}
if ($probe.Output -notmatch 'ongame-cli') {
  Write-Step "Warning: $BinPath ran but did not print the expected usage line. Continuing; if ongame does not appear in your coding agent, re-run this installer."
}

# The release tag the updater compares against to decide whether to self-update. `ongame-cli install`
# below writes the same bytes to the same path (install.sh has the same overlap) — kept here as well so a
# wiring step that could not be launched (antivirus, execution policy) still leaves the updater a correct
# baseline instead of forcing a redundant ~100MB re-download on the first launch. The NAME is a contract
# with cli/src/updater.ts, which derives it as
# `.<binary file name>.version` — on Windows that includes the `.exe`.
# WriteAllText with an explicit no-BOM UTF8: Windows PowerShell 5.1's Set-Content/Out-File -Encoding utf8
# prepends a BOM, and the updater compares the file's contents to the release tag as a string — a BOM
# would never match, so it would re-download on every single launch.
try {
  [System.IO.File]::WriteAllText((Join-Path $BinDir ".$BinName.version"), $tagName, (New-Object System.Text.UTF8Encoding($false)))
} catch {
  Write-Step "Could not record the installed version ($($_.Exception.Message)) — ongame-cli will re-check the release API on next launch."
}

Write-Step "Installed ongame-cli $tagName -> $BinPath"

# ---------------------------------------------------------------------------
# 3. PATH — persisted to the per-user environment, in the registry.
#
# NEVER `setx`: it silently TRUNCATES the value it writes at 1024 characters, which on a developer machine
# with a normal PATH quietly destroys the tail of it. This writes the registry value directly instead.
#
# The read uses DoNotExpandEnvironmentNames, which is the whole point: a user PATH is usually REG_EXPAND_SZ
# and full of `%USERPROFILE%`-style references. Reading it normally (e.g. via
# [Environment]::GetEnvironmentVariable(...,'User')) hands back the EXPANDED text, and writing that back
# permanently bakes today's values into the user's PATH — a corruption that only shows up later, on a
# machine where those variables have changed.
# ---------------------------------------------------------------------------
function Get-NormalizedPathEntry([string]$Entry) { $Entry.Trim().TrimEnd('\') }

# Return the original text plus our entry; only our own entry may move.
function Get-PathWithEntry([string]$Raw, [string]$Directory, [bool]$First = $false, [bool]$Move = $false) {
  $want = Get-NormalizedPathEntry $Directory
  $entries = @($Raw -split ';')
  $present = @($entries | Where-Object { (Get-NormalizedPathEntry $_) -ieq $want }).Count -gt 0
  if (-not $First -and (-not $Move -or -not $present)) {
    if ($present) { return $Raw }
    $separator = if ($Raw.Length -eq 0 -or $Raw.EndsWith(';')) { '' } else { ';' }
    return $Raw + $separator + $Directory
  }
  $remaining = @($entries | Where-Object { (Get-NormalizedPathEntry $_) -ine $want })
  if ($Raw.Length -eq 0 -or $remaining.Count -eq 0) { return $Directory }
  $rest = $remaining -join ';'
  if ($First) { return $Directory + ';' + $rest }
  return $rest + ';' + $Directory
}

function Find-NodeOnPath([string]$PathValue, [string]$ExcludeDirectory = '') {
  foreach ($entry in ($PathValue -split ';')) {
    if (-not $entry.Trim()) { continue }
    $directory = [Environment]::ExpandEnvironmentVariables($entry.Trim().Trim('"'))
    if ((Get-NormalizedPathEntry $directory) -ieq (Get-NormalizedPathEntry $ExcludeDirectory)) { continue }
    try {
      $candidate = Join-Path $directory 'node.exe' -ErrorAction Stop
      if (Test-Path -LiteralPath $candidate -PathType Leaf -ErrorAction Stop) { return $candidate }
    } catch { continue }
  }
  return ''
}

function Get-NodeVersion([string]$NodePath) {
  try {
    $version = & $NodePath --version 2>$null
    if ($LASTEXITCODE -eq 0) { return [string]$version }
  } catch { }
  return ''
}

function Test-NodeToolchain([string]$NodePath) {
  if (-not $NodePath) { return $false }
  $version = Get-NodeVersion $NodePath
  if ($version -notmatch '^v(\d+)\.(\d+)\.\d+$') { return $false }
  $major = [int]$Matches[1]; $minor = [int]$Matches[2]
  if (-not (($major -eq 20 -and $minor -ge 19) -or ($major -eq 22 -and $minor -ge 12) -or $major -gt 22)) { return $false }
  $directory = Split-Path -Parent $NodePath
  return (Test-Path -LiteralPath (Join-Path $directory 'npm.cmd') -PathType Leaf) -and
    (Test-Path -LiteralPath (Join-Path $directory 'npx.cmd') -PathType Leaf)
}

function Add-UserPathEntry([string]$Directory, [bool]$First = $false, [bool]$Move = $false) {
  $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
  if (-not $key) { $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment') }
  try {
    $raw = [string]$key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
    # Preserve both the raw references and their existing expansion kind.
    $kind = [Microsoft.Win32.RegistryValueKind]::ExpandString
    try {
      if ($key.GetValueKind('Path') -eq [Microsoft.Win32.RegistryValueKind]::String) { $kind = [Microsoft.Win32.RegistryValueKind]::String }
    } catch { }
    $updated = Get-PathWithEntry $raw $Directory $First $Move
    if ($updated -ceq $raw) { return $false }
    $key.SetValue('Path', $updated, $kind)
    return $true
  } finally {
    if ($key) { $key.Dispose() }
  }
}

# A persisted environment variable is only picked up by processes started AFTER the change, and only if
# they inherit a refreshed block — Explorer (and therefore every shortcut launched from it) refreshes its
# own copy on WM_SETTINGCHANGE. Without this broadcast the user has to sign out before `ongame-cli` is
# reachable from a new terminal. Best-effort by design: a machine where Add-Type cannot compile (locked
# down, constrained language mode) still got the persisted PATH, which is the part that matters.
function Publish-EnvironmentChange {
  try {
    if (-not ('OngameNative.Win32' -as [type])) {
      Add-Type -Namespace OngameNative -Name Win32 -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll", SetLastError = true, CharSet = System.Runtime.InteropServices.CharSet.Auto)]
public static extern System.IntPtr SendMessageTimeout(System.IntPtr hWnd, uint Msg, System.UIntPtr wParam, string lParam, uint fuFlags, uint uTimeout, out System.UIntPtr lpdwResult);
'@
    }
    $result = [UIntPtr]::Zero
    # HWND_BROADCAST = 0xFFFF, WM_SETTINGCHANGE = 0x001A, SMTO_ABORTIFHUNG = 0x0002, 5s timeout so one
    # hung top-level window cannot stall the installer.
    [void][OngameNative.Win32]::SendMessageTimeout([IntPtr]0xFFFF, 0x001A, [UIntPtr]::Zero, 'Environment', 0x0002, 5000, [ref]$result)
  } catch {
    Write-Step 'Note: could not broadcast the environment change; open a new terminal (or sign out and back in) for PATH to take effect.'
  }
}

if ($NoPathUpdate) {
  Write-Step "Skipping the PATH update (-NoPathUpdate). ongame-cli is at $BinPath."
} else {
  try {
    if (Add-UserPathEntry $BinDir) {
      Publish-EnvironmentChange
      Write-Step "Added $BinDir to your user PATH."
    } else {
      Write-Step "$BinDir is already on your user PATH."
    }
    # Git for Windows' portable MinGit, which `ongame-cli setup` installs only when no git is on PATH: onGame's
    # builds commit each step, and Claude Code adds onGame's plugin with git. Keep existing Git first.
    $GitDir = Join-Path $InstallDir 'runtime\git\cmd'
    if (Add-UserPathEntry $GitDir) { Publish-EnvironmentChange }
    # Ignore our runtime when choosing precedence, so rerunning keeps the same user PATH order.
    $RuntimeDir = Join-Path $InstallDir 'runtime\node'
    $existingNode = Find-NodeOnPath $env:Path $RuntimeDir
    $privateFirst = -not (Test-NodeToolchain $existingNode)
    if (Add-UserPathEntry $RuntimeDir $privateFirst $true) { Publish-EnvironmentChange }
    $machineNode = Find-NodeOnPath ([Environment]::GetEnvironmentVariable('Path', 'Machine'))
    if ($machineNode -and -not (Test-NodeToolchain $machineNode)) {
      Write-Step "Windows system PATH has an incompatible Node at $machineNode, ahead of user PATH. Update that Node to a supported version with npm/npx, or remove its directory from system PATH in Windows Environment Variables. This installer changes only user PATH."
    }

  } catch {
    Write-Step "Could not update your user PATH ($($_.Exception.Message)) — add $BinDir by hand if you want to run ongame-cli directly."
  }
  # The persisted value does not reach THIS already-running process; set it here too so the `& $exe`
  # handoff below and anything the user types next in this same window can find the binary by name.
  $env:Path = Get-PathWithEntry $env:Path $BinDir $true
  Write-Step "Open a new terminal to use ongame-cli directly."
}

# ---------------------------------------------------------------------------
# 4. Post-install wiring — HANDED TO THE BINARY.
#
# `ongame-cli install` detects the coding agents on this machine, asks which to set up when it has a console
# to ask on (the forwarded selection flags settle it without asking), wires each one — every write is
# read-first, so a re-run reports "already wired" and changes nothing — verifies by reading back, prints per
# agent what to type, and records the installed release tag. Where a platform needs the ABSOLUTE path to
# ongame-cli.exe rather than a PATH lookup (Codex resolves its `command` without PATHEXT), the binary knows.
#
# Why it lives in the binary and not here: install.sh needs exactly the same logic, and two copies of it
# (one sh, one PowerShell) would drift within a release or two. This script keeps only what is genuinely
# per-platform. The subcommand reports every outcome on stderr and ALWAYS exits 0 by contract, so an
# absent agent or a broken agent CLI can never turn a good install into a failed one.
#
# THE CONSOLE HAND-OFF — the twin of install.sh's /dev/tty step, which Windows makes simpler: under
# `irm … | iex` the pipeline carries the script TEXT into `iex`, the process's stdin is never redirected, and
# a native child started with `&` inherits the console — so the binary can prompt on its own stdin with no
# /dev/tty analogue needed. The one thing this script must decide is when there is NOBODY to ask: stdin
# redirected (a `pwsh -File … < NUL`, a scheduled task, a remoting session) or `CI` set. Then `--yes` is
# appended so the binary takes the defaults and can never block. `[Console]::IsInputRedirected` is the
# documented probe (.NET 4.5+, so Windows PowerShell 5.1 has it); should it throw in an exotic host, the safe
# reading is "not interactive" — a wrong default is recoverable with `ongame-cli install`, a hung installer
# is not. The binary owns the prompt itself; this script never calls Read-Host.
# ---------------------------------------------------------------------------
Write-Step ''
$wiringArgs = @('install', '--version', $tagName)
$needTty = $true   # rustup-init.sh's name: does the binary still have a question to ask?
if ($AgentList) { $wiringArgs += @('--agents', $AgentList); $needTty = $false }
if ($All)       { $wiringArgs += '--all';                    $needTty = $false }
if ($Yes)       { $wiringArgs += '--yes';                    $needTty = $false }
if ($NoAgents)  { $wiringArgs += '--no-agents';              $needTty = $false }
if ($needTty) {
  # Two different reasons not to ask, reported as two different messages — same split, same words as
  # install.sh. Collapsing them told anyone debugging a CI install that there was "no interactive console",
  # which is not what happened and sends them looking at the wrong thing.
  $redirected = $true
  try { $redirected = [Console]::IsInputRedirected } catch { $redirected = $true }
  if ($env:CI) {
    Write-Step 'CI is set — using the default agent selection without asking. Change it any time with:  ongame-cli install'
    $wiringArgs += '--yes'
  } elseif ($redirected) {
    Write-Step 'No interactive console to ask on — using the default agent selection. Change it any time with:  ongame-cli install'
    $wiringArgs += '--yes'
  }
}
$wiring = Invoke-Native -FilePath $BinPath -Arguments $wiringArgs
if (-not $wiring.Launched) {
  Write-Step "Could not run ``$BinPath install`` ($($wiring.Error)) — the binary is installed; run ``ongame-cli install`` yourself to set up your coding agents."
}

Write-Step ''
Write-Step "Done. ongame-cli $tagName is installed at $BinPath."
