@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\telegram-config.ps1"
exit /b %errorlevel%
