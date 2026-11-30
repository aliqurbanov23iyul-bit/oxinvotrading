$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if(!(Test-Path -LiteralPath $csc)){$csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'}
if(!(Test-Path -LiteralPath $csc)){throw 'Windows .NET Framework C# compiler was not found.'}
$target=Join-Path $root 'OXINVO-Control-Center.exe'
& $csc /nologo /target:winexe /codepage:65001 /optimize+ "/out:$target" /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.ServiceProcess.dll /r:System.Web.Extensions.dll /r:Microsoft.CSharp.dll (Join-Path $PSScriptRoot 'Program.cs') (Join-Path $PSScriptRoot 'Runtime.cs')
if($LASTEXITCODE -ne 0){throw 'Control Center compilation failed.'}
Write-Output 'Created OXINVO-Control-Center.exe'
