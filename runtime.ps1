param([ValidateSet('Install','InstallAtBoot','Start','Stop','Restart','Status','Run')][string]$Action = 'Status')
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$taskName = 'OXINVO-Trading'
if ($Action -eq 'Run') {
    $runtimeDir = Join-Path $PSScriptRoot 'data'
    New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
    $node = (Get-Command node.exe).Source
    & $node --input-type=module -e "import.meta.resolve('tsx')"
    if ($LASTEXITCODE -ne 0) { throw 'Run setup.bat before starting the scheduled task.' }
    $env:NODE_ENV = 'production'
    Push-Location -LiteralPath $PSScriptRoot
    try {
        & $node --import tsx server.ts --prod >> (Join-Path $runtimeDir 'runtime.log') 2>&1
        exit $LASTEXITCODE
    } finally {
        Pop-Location
    }
}
if ($Action -in 'Install','InstallAtBoot') {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    $hostPowerShell = (Get-Command powershell.exe).Source
    $scriptPath = Join-Path $PSScriptRoot 'runtime.ps1'
    $taskAction = New-ScheduledTaskAction -Execute $hostPowerShell -Argument ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "{0}" Run' -f $scriptPath) -WorkingDirectory $PSScriptRoot
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User $identity
    $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
    $principal = New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited

    if ($Action -eq 'InstallAtBoot') {
        $credential = Get-Credential -UserName $identity -Message 'Windows account password for OXINVO to run before sign-in'
        if (!$credential) { throw 'Task registration cancelled.' }
        $trigger = New-ScheduledTaskTrigger -AtStartup
        Register-ScheduledTask -TaskName $taskName -Action $taskAction -Trigger $trigger -Settings $settings -User $credential.UserName -Password ($credential.GetNetworkCredential().Password) -RunLevel Limited -Force | Out-Null
    } else {
        Register-ScheduledTask -TaskName $taskName -Action $taskAction -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
    }
    Write-Output 'OXINVO scheduled task registered.'
    exit
}
$task = Get-ScheduledTask -TaskName $taskName
if ($Action -in 'Stop','Restart' -and $task.State -eq 'Running') {
    Stop-ScheduledTask -TaskName $taskName
    for ($attempt = 0; $attempt -lt 20 -and (Get-ScheduledTask -TaskName $taskName).State -eq 'Running'; $attempt++) {
        Start-Sleep -Milliseconds 250
    }
}
if ($Action -in 'Start','Restart') { Start-ScheduledTask -TaskName $taskName }
Get-ScheduledTask -TaskName $taskName | Select-Object TaskName,State
if ($Action -eq 'Status') {
    $port = 3000
    if (Test-Path -LiteralPath .env) {
        $line = Get-Content -LiteralPath .env | Where-Object { $_ -match '^PORT=\d+$' } | Select-Object -Last 1
        if ($line) { $port = [int]$line.Substring(5) }
    }
    try { Invoke-RestMethod "http://127.0.0.1:$port/api/health" -TimeoutSec 3 }
    catch { Write-Output 'Backend Offline' }
}
