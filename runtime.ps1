param([ValidateSet('Install','InstallAtBoot','Start','Stop','Restart','Status','Run')][string]$Action = 'Status')
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$taskName = 'OXINVO-Trading'
$data = Join-Path $PSScriptRoot 'data'
$lease = Join-Path $data 'runtime-supervisor.json'
$supervisor = Join-Path $PSScriptRoot 'runtime-supervisor.cjs'

function Find-Task {
    try { Get-ScheduledTask -TaskName $taskName -ErrorAction Stop } catch { $null }
}

function Install-Task([bool]$AtBoot) {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    $node = (Get-Command node.exe).Source
    $taskAction = New-ScheduledTaskAction -Execute $node -Argument ('"{0}"' -f $supervisor) -WorkingDirectory $PSScriptRoot
    $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
    if ($AtBoot) {
        $credential = Get-Credential -UserName $identity -Message 'Windows account password for OXINVO to run before sign-in'
        if (!$credential) { throw 'Task registration cancelled.' }
        Register-ScheduledTask -TaskName $taskName -Action $taskAction -Trigger (New-ScheduledTaskTrigger -AtStartup) -Settings $settings -User $credential.UserName -Password ($credential.GetNetworkCredential().Password) -RunLevel Limited -Force | Out-Null
    } else {
        $principal = New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
        Register-ScheduledTask -TaskName $taskName -Action $taskAction -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $identity) -Settings $settings -Principal $principal -Force | Out-Null
    }
    Write-Output 'OXINVO scheduled task registered.'
}

function Install-StartupFallback {
    $startup = [Environment]::GetFolderPath('Startup')
    if (!$startup) { throw 'The Windows Startup folder is unavailable.' }
    $launcher = Join-Path $startup 'OXINVO-Trading.vbs'
    $node = (Get-Command node.exe).Source
    $vbs = 'CreateObject("WScript.Shell").Run """' + $node + '"" ""' + $supervisor + '""", 0, False'
    [IO.File]::WriteAllText($launcher, $vbs, [Text.Encoding]::Unicode)
    Write-Output 'OXINVO will start after this Windows user signs in.'
}

function Get-Supervisor {
    if (!(Test-Path -LiteralPath $lease)) { return }
    try {
        $record = Get-Content -LiteralPath $lease -Raw | ConvertFrom-Json
        if ($record.nonce -notmatch '^[0-9a-f-]{36}$' -or !$record.pid) { return }
        if (Get-Process -Id $record.pid -ErrorAction SilentlyContinue) { $record }
    } catch { return }
}

if ($Action -eq 'Run') {
    & (Get-Command node.exe).Source $supervisor
    exit $LASTEXITCODE
}
if ($Action -in 'Install','InstallAtBoot') {
    try {
        if ($Action -eq 'InstallAtBoot' -or !(Find-Task)) { Install-Task ($Action -eq 'InstallAtBoot') }
        else { Write-Output 'OXINVO scheduled task is already registered.' }
    } catch {
        if ($Action -eq 'InstallAtBoot') { throw }
        Write-Warning "Scheduled Task unavailable: $($_.Exception.Message)"
        try { Install-StartupFallback } catch { Write-Warning "Windows Startup unavailable: $($_.Exception.Message)" }
    }
    exit
}

$task = Find-Task
if ($Action -in 'Stop','Restart') {
    $active = Get-Supervisor
    if ($active) {
        $stopFile = Join-Path $data ('runtime-stop-' + $active.nonce)
        [IO.File]::WriteAllText($stopFile, '')
        for ($i = 0; $i -lt 40 -and (Get-Supervisor); $i++) { Start-Sleep -Milliseconds 250 }
        if (Get-Supervisor) { throw 'The OXINVO supervisor is still stopping.' }
    } elseif ($task -and $task.State -eq 'Running') {
        Stop-ScheduledTask -TaskName $taskName -ErrorAction Stop
    }
}
if ($Action -in 'Start','Restart') {
    if (!(Get-Supervisor)) {
        if (!$task) {
            try { Install-Task $false; $task = Find-Task } catch {
                Write-Warning "Scheduled Task unavailable: $($_.Exception.Message)"
                try { Install-StartupFallback } catch { Write-Warning "Windows Startup unavailable: $($_.Exception.Message)" }
            }
        }
        $started = $false
        if ($task) {
            try { Start-ScheduledTask -TaskName $taskName -ErrorAction Stop; $started = $true } catch {
                Write-Warning "Scheduled Task could not start: $($_.Exception.Message)"
            }
        }
        if (!$started) {
            $node = (Get-Command node.exe).Source
            Start-Process -FilePath $node -ArgumentList ('"{0}"' -f $supervisor) -WorkingDirectory $PSScriptRoot -WindowStyle Hidden
        }
        for ($i = 0; $i -lt 20 -and !(Get-Supervisor); $i++) { Start-Sleep -Milliseconds 250 }
        if (!(Get-Supervisor)) { throw 'OXINVO supervisor did not start. See data/runtime.log.' }
    }
}
$supervisorStatus = Get-Supervisor
[PSCustomObject]@{ ScheduledTask = $(if ($task) { $task.State } else { 'Unavailable or not registered' }); SupervisorPid = $supervisorStatus.pid }
if ($Action -eq 'Status') {
    $port = 3000
    if (Test-Path -LiteralPath .env) {
        $line = Get-Content -LiteralPath .env | Where-Object { $_ -match '^PORT=\d+$' } | Select-Object -Last 1
        if ($line) { $port = [int]$line.Substring(5) }
    }
    try {
        $result = Invoke-WebRequest "http://127.0.0.1:$port/api/health" -UseBasicParsing -TimeoutSec 3
        "Backend HTTP $($result.StatusCode) $($result.Content)"
    } catch { Write-Output "Backend health request failed: $($_.Exception.Message)"; exit 1 }
}