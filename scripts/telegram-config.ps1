$ErrorActionPreference = 'Stop'
$secureToken = Read-Host -Prompt 'Telegram bot token from BotFather' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
$rawToken = $null
try {
  $rawToken = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  if ($rawToken -cnotmatch '^[0-9]{5,16}:[A-Za-z0-9_-]{20,100}$') { throw 'Invalid Telegram bot token format.' }
  $ids = @(Read-Host -Prompt 'Allowed private Telegram user IDs, separated by commas') -split ',' | ForEach-Object { $_.Trim() } | Select-Object -Unique
  if (!$ids.Count -or $ids.Count -gt 50 -or @($ids | Where-Object { $_ -cnotmatch '^[1-9][0-9]{0,15}$' }).Count) { throw 'Enter 1 to 50 positive Telegram IDs.' }
  $localData = [Environment]::GetFolderPath('LocalApplicationData')
  if (!$localData) { throw 'Windows LocalApplicationData is unavailable.' }
  $folder = Join-Path $localData 'OXINVO'
  New-Item -ItemType Directory -Force -Path $folder | Out-Null
  $file = Join-Path $folder 'telegram.env'
  $temporary = Join-Path $folder ([IO.Path]::GetRandomFileName())
  try {
    [IO.File]::WriteAllLines($temporary, @(('TELEGRAM_BOT_TOKEN=' + $rawToken), ('TELEGRAM_ALLOWED_IDS=' + ($ids -join ','))))
    if ([IO.File]::Exists($file)) { [IO.File]::Replace($temporary, $file, $null) }
    else { [IO.File]::Move($temporary, $file) }
  } finally {
    if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
  }
  Write-Output ('Telegram configuration saved. Allowed ID count: ' + $ids.Count)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  $secureToken.Dispose()
  $rawToken = $null
}
