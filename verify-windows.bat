@echo off
setlocal
pushd "%~dp0"
call setup.bat
if errorlevel 1 goto failed
call npm.cmd run typecheck
if errorlevel 1 goto failed
call npm.cmd run lint
if errorlevel 1 goto failed
call npm.cmd test
if errorlevel 1 goto failed
call restart.bat
if errorlevel 1 goto failed
set "verifyStatus=0"
call startup.bat
if errorlevel 1 set "verifyStatus=1"
call diagnose.bat
if errorlevel 1 set "verifyStatus=1"
node.exe scripts/verify-live.mjs
if errorlevel 1 set "verifyStatus=1"
popd
exit /b %verifyStatus%
:failed
popd
exit /b 1
