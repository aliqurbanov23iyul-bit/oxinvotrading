@echo off
setlocal
echo ============================================
echo   OXINVO - 24/7 Sistem Basladilir...
echo ============================================

if exist data\oxinvo.pid (
  echo [MELUMAT] Movcud PID fayli yoxlanilir...
)

if not exist dist\index.html (
  echo [MELUMAT] Production build tapilmadi, qurulur...
  call npm run build
)

echo Server http://127.0.0.1:3000 unvaninda basladilir...
start "OXINVO-Server" cmd /c "npx tsx server.ts --prod"
timeout /t 3 /nobreak >nul
start http://127.0.0.1:3000
echo OXINVO arxa planda isleyir. Dayandirmaq ucun stop.bat icra edin.
