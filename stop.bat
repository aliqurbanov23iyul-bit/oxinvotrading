@echo off
setlocal
echo ============================================
echo   OXINVO - Prosesler Dayandirilir...
echo ============================================

if exist data\oxinvo.pid (
  set /p OXINVO_PID=<data\oxinvo.pid
  echo PID %OXINVO_PID% dayandirilir...
  taskkill /PID %OXINVO_PID% /T /F >nul 2>nul
  del /f /q data\oxinvo.pid >nul 2>nul
  echo OXINVO tehlukesiz dayandirildi.
) else (
  echo Aktiv PID fayli tapilmadi. Node tsx prosesleri yoxlanilir...
  wmic process where "commandline like '%%server.ts%%'" call terminate >nul 2>nul
  echo Tamamlandi.
)
pause
