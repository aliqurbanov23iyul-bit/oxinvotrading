param([ValidateSet('Setup','Start','Stop','Restart','Status','Update','Backup','Diagnose','Startup')][string]$Action)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$runtime = Join-Path $root 'runtime'
$healthUrl = 'http://127.0.0.1:3000/api/health'
function Get-Health {
  try { Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2 -ErrorAction Stop } catch { $null }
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
function Test-Port {
  $client = [System.Net.Sockets.TcpClient]::new()
  try { $client.Connect('127.0.0.1',3000); $true } catch { $false } finally { $client.Dispose() }
}
function Start-Oxinvo {
  if (-not (Test-Path -LiteralPath 'dist/index.html')) { throw 'Frontend build is missing. Run setup.bat.' }
  if (Get-Supervisor) { throw 'OXINVO supervisor is already running.' }
  if (Test-Port) { throw 'Port 3000 belongs to another process. No process was stopped.' }
  $node = (Get-Command node.exe).Source
  $supervisor = Join-Path $PSScriptRoot 'supervisor.mjs'
  Start-Process -FilePath $node -ArgumentList ('"' + $supervisor + '"') -WorkingDirectory $root -WindowStyle Hidden
  for ($i=0; $i -lt 25; $i++) {
    if ((Get-Health).status -eq 'online' -and (Get-State)) { Write-Output 'OXINVO Online - HTTP 200'; return }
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
    [pscustomobject]@{ SupervisorPID=$state.supervisorPid; BackendPID=$state.backendPid; Port3000=(Test-Port); Health=$health.status; Cloudflared=$cf.Status } | Format-List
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
    Set-Content -LiteralPath (Join-Path $folder 'OXINVO-Local.vbs') -Value $vbs -Encoding Unicode
    Write-Output 'OXINVO startup registered for this Windows user at sign-in.'
  }
}
