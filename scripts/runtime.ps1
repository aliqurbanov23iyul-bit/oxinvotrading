param([ValidateSet('Setup','Start','Stop','Restart','Status','Update','Backup','Diagnose','Startup')][string]$Action)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$runtime = Join-Path $root 'runtime'
$healthUrl = 'http://127.0.0.1:3000/api/health'
function Get-Health {
  try {
    $response = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
    $payload = $response.Content | ConvertFrom-Json
    [pscustomobject]@{ StatusCode=[int]$response.StatusCode; Status=$payload.status; Instance=[string]$response.Headers['X-Oxinvo-Instance'] }
  } catch { $null }
}
function Get-State {
  try { Get-Content -LiteralPath (Join-Path $runtime 'state.json') -Raw | ConvertFrom-Json -ErrorAction Stop } catch { $null }
}
function Get-Supervisor {
  try {
    $processId = [int](Get-Content -LiteralPath (Join-Path $runtime 'supervisor.pid') -Raw)
    if ($processId -gt 0) { Get-Process -Id $processId -ErrorAction Stop }
  } catch { $null }
}
function Get-PortOwners {
  $rows = & netstat.exe -ano -p tcp 2>$null
  $seen = @{}
  foreach ($line in $rows) {
    if ($line -notmatch '^\s*TCP\s+(?:127\.0\.0\.1|0\.0\.0\.0|\[::\]|\[::1\]):3000\s+\S+:0\s+\S+\s+(\d+)\s*$') { continue }
    $listenPid = [int]$Matches[1]
    if ($seen.ContainsKey($listenPid)) { continue }
    $seen[$listenPid] = $true
    $owner = $null
    try { $owner = Get-CimInstance Win32_Process -Filter "ProcessId = $listenPid" -ErrorAction Stop } catch {}
    $family = 'unverified'
    if ($owner.CommandLine) {
      $mainPath = Join-Path $root 'server\main.mjs'
      if ($owner.CommandLine.IndexOf($mainPath, [StringComparison]::OrdinalIgnoreCase) -ge 0) { $family = 'OXINVO local' }
      elseif ($owner.CommandLine -match '\bcurrent-signal-bot\b') { $family = 'legacy OXINVO' }
      else { $family = 'other process' }
    }
    [pscustomobject]@{ PID=$listenPid; Family=$family }
  }
}
function Start-Oxinvo {
  if (-not (Test-Path -LiteralPath 'dist/index.html')) { throw 'Frontend build is missing. Run setup.bat.' }
  if (Get-Supervisor) { throw 'OXINVO supervisor is already running.' }
  $owners = @(Get-PortOwners)
  if ($owners.Count) {
    $description = ($owners | ForEach-Object { "$($_.PID) ($($_.Family))" }) -join ', '
    throw "Port 3000 is already bound: $description. No process was stopped."
  }
  if (Get-Health) { throw 'Port 3000 already responds to an HTTP health request. No process was stopped.' }
  $node = (Get-Command node.exe).Source
  $supervisor = Join-Path $PSScriptRoot 'supervisor.mjs'
  $started = Start-Process -FilePath $node -ArgumentList ('"' + $supervisor + '"') -WorkingDirectory $root -WindowStyle Hidden -PassThru
  for ($i=0; $i -lt 25; $i++) {
    $state = Get-State
    $health = Get-Health
    if ($state.supervisorPid -eq $started.Id -and $state.instance -and $state.instance -eq $health.Instance -and $health.StatusCode -eq 200 -and $health.Status -eq 'online') {
      Write-Output "OXINVO Online - HTTP 200 (PID $($state.backendPid))"
      return
    }
    if ($started.HasExited) { throw "OXINVO supervisor exited with code $($started.ExitCode). See diagnose.bat." }
    Start-Sleep -Milliseconds 450
  }
  throw 'OXINVO failed the HTTP health check. See diagnose.bat.'
}
function Stop-Oxinvo {
  if (-not (Get-Supervisor)) { Write-Output 'OXINVO supervisor is stopped.'; return }
  New-Item -ItemType File -Force -Path (Join-Path $runtime 'stop') | Out-Null
  for ($i=0; $i -lt 40; $i++) {
    if (-not (Get-Supervisor)) { Write-Output 'OXINVO stopped.'; return }
    Start-Sleep -Milliseconds 300
  }
  throw 'OXINVO did not finish graceful shutdown.'
}
function Invoke-Npm([string[]]$Arguments) {
  & npm.cmd @Arguments
  if ($LASTEXITCODE -ne 0) { throw "npm failed ($LASTEXITCODE)" }
}
switch ($Action) {
  'Setup' {
    & node.exe -e "if (!require('node:crypto').argon2Sync || +process.versions.node.split('.')[0] < 24) process.exit(1)"
    if ($LASTEXITCODE -ne 0) { throw 'Node.js 24 LTS with Argon2 is required.' }
    & node.exe scripts/verify-dependencies.mjs
    if ($LASTEXITCODE -ne 0) { Invoke-Npm -Arguments @('ci') }
    Invoke-Npm -Arguments @('run','build')
    $env:OXINVO_MIGRATE_ONLY = '1'
    try { & node.exe server/main.mjs; if ($LASTEXITCODE -ne 0) { throw 'SQLite setup failed.' } } finally { Remove-Item Env:OXINVO_MIGRATE_ONLY -ErrorAction SilentlyContinue }
  }
  'Start' { Start-Oxinvo }
  'Stop' { Stop-Oxinvo }
  'Restart' { Stop-Oxinvo; Start-Oxinvo }
  'Status' {
    $state = Get-State
    $health = Get-Health
    $cf = Get-Service cloudflared -ErrorAction SilentlyContinue
    $owners = @(Get-PortOwners)
    $instanceMatches = $null
    if ($state.instance -and $health.Instance) { $instanceMatches = $state.instance -eq $health.Instance }
    $reportedHealth = if ($health) { $health.Status } else { 'unreachable from this session' }
    [pscustomobject]@{
      SupervisorPID=$state.supervisorPid; BackendPID=$state.backendPid; Port3000=($owners.Count -gt 0 -or $null -ne $health)
      PortOwners=($owners | ForEach-Object { "$($_.PID) ($($_.Family))" }) -join ', '
      Health=$reportedHealth; HttpStatus=$health.StatusCode; InstanceMatches=$instanceMatches; Cloudflared=$cf.Status
    } | Format-List
    if (Test-Path -LiteralPath 'runtime/backend.log') { Get-Content -LiteralPath 'runtime/backend.log' -Tail 8 }
  }
  'Diagnose' {
    & $PSCommandPath Status
    & node.exe --version
    if (Test-Path -LiteralPath 'data/oxinvo.sqlite') { & node.exe scripts/database.mjs check }
    & node.exe scripts/live.mjs
    exit $LASTEXITCODE
  }
  'Backup' { & node.exe scripts/database.mjs backup; exit $LASTEXITCODE }
  'Update' {
    & git.exe -C $root pull --ff-only
    if ($LASTEXITCODE -ne 0) { throw 'Git update failed.' }
    Stop-Oxinvo
    & $PSCommandPath Setup
    Start-Oxinvo
  }
  'Startup' {
    $folder = [Environment]::GetFolderPath('Startup')
    if (-not $folder) { throw 'Windows startup folder is unavailable.' }
    $vbs = @"
Set shell = CreateObject("WScript.Shell")
shell.Run chr(34) & "$root\start.bat" & chr(34), 0, False
"@
    $startupEntry = Join-Path $folder 'OXINVO-Local.vbs'
    try {
      Set-Content -LiteralPath $startupEntry -Value $vbs -Encoding Unicode -ErrorAction Stop
      if ((Get-Content -LiteralPath $startupEntry -Raw) -notlike '*start.bat*') { throw 'Startup entry could not be verified.' }
    } catch [System.UnauthorizedAccessException] {
      throw "Windows denied write access to this session's user Startup folder: $folder"
    }
    Write-Output 'OXINVO startup registered for this Windows user at sign-in.'
  }
}
