@echo off
setlocal
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0runtime.ps1" restart
exit /b %errorlevel%
