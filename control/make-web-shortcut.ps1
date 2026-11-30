$ErrorActionPreference='Stop'
$node=(Get-Command node.exe).Source
if((Get-AuthenticodeSignature -LiteralPath $node).Status -ne 'Valid'){throw 'Node.js publisher signature is not valid.'}
$root=Split-Path -Parent $PSScriptRoot
$desktop=[Environment]::GetFolderPath('DesktopDirectory')
$temporary=Join-Path ([IO.Path]::GetTempPath()) ('OXINVO-Control-Center-'+[Guid]::NewGuid().ToString('N')+'.lnk')
$shell=New-Object -ComObject WScript.Shell
try {
  $link=$shell.CreateShortcut($temporary)
  $link.TargetPath=$node
  $link.WindowStyle=7
  $link.Description='OXINVO Control Center (Local)'
  $link.Save()
  $verified=$shell.CreateShortcut($temporary)
  if($verified.TargetPath -ne $node){throw 'Windows could not verify the shortcut target.'}
  Push-Location -LiteralPath $root
  try {
    & $node 'control/shortcut-paths.mjs' $temporary $desktop
    if($LASTEXITCODE -ne 0){throw 'Could not save the OXINVO shortcut.'}
  } finally { Pop-Location }
} finally {
  if(Test-Path -LiteralPath $temporary){Remove-Item -LiteralPath $temporary}
}
