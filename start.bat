@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\runtime.ps1" start
exit /b %errorlevel%
