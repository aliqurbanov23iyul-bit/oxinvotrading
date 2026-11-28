@echo off
setlocal
echo ============================================
echo   OXINVO - Lokal Qurasdirma (Windows)
echo ============================================

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [XETA] Node.js tapilmadi. Zəhmət olmasa Node.js 22+ qurasdirin.
  pause
  exit /b 1
)

where npm >nul 2>nul
if %errorlevel% neq 0 (
  echo [XETA] npm tapilmadi.
  pause
  exit /b 1
)

echo [1/4] Node.js paketleri qurasdirilir...
call npm install
if %errorlevel% neq 0 (
  echo [XETA] npm install ugursuz oldu.
  pause
  exit /b 1
)

echo [2/4] Frontend production build hazirlanir...
call npm run build
if %errorlevel% neq 0 (
  echo [XETA] npm run build ugursuz oldu.
  pause
  exit /b 1
)

echo [3/4] Python ML paketleri yoxlanilir...
where python >nul 2>nul
if %errorlevel% equ 0 (
  python -m pip install -r requirements.txt
) else (
  echo [XEBERDARLIQ] Python tapilmadi. Sistem texniki analizle isleyecek, ML modulu ucun Python 3.11+ qurasdirin.
)

if not exist .env (
  echo [4/4] .env fayli yaradilir...
  copy .env.example .env >nul
  echo Zəhmət olmasa .env faylini redakte edib TELEGRAM_BOT_TOKEN daxil edin.
) else (
  echo [4/4] .env fayli artiq movcuddur.
)

echo.
echo Qurasdirma tamamlandi! Sistemi baslatmaq ucun start.bat faylini isə salin.
pause
