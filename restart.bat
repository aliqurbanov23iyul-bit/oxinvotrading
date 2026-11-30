@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\runtime.ps1" restart
exit /b %errorlevel%
