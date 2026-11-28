@echo off
setlocal
cd /d "%~dp0"
node -e "if(+process.versions.node.split('.')[0]!==24)process.exit(1)"
if errorlevel 1 exit /b 1
call npm ci --no-audit --no-fund
if errorlevel 1 (
  echo Registry install failed. Checking for already installed dependencies.
  node check-installed-dependencies.cjs
  if errorlevel 1 exit /b 1
)
call npm run build
if errorlevel 1 exit /b 1
if not exist ".env" copy ".env.example" ".env" >nul
python -c "import sys; sys.exit(sys.version_info < (3, 11))" 2>nul
if errorlevel 1 (
  echo Python 3.11+ is unavailable. The ML worker will be offline.
) else (
  python -m venv ".venv"
  if not errorlevel 1 ".venv\Scripts\python.exe" -m pip install -r requirements.txt
  if errorlevel 1 echo Python packages could not be installed. The ML worker may be offline.
)
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0runtime.ps1" Install
exit /b %errorlevel%
