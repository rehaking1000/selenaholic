@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Selena OBS-Telegram Tani

cd /d "%~dp0"

echo ============================================
echo  Selena OBS ^<-^> Telegram  —  diagnose.bat
echo ============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [HATA] Node.js bulunamadi. https://nodejs.org/
  exit /b 1
)

if not exist "node_modules\obs-websocket-js" (
  echo [UYARI] npm paketleri eksik — once setup.bat onerilir.
)

node src\diagnose.js %*
set ERR=%ERRORLEVEL%
echo.
echo Rapor WINDOWS-TESTLERI.md dosyasindaki kontrol listesiyle birlikte kullanin.
exit /b %ERR%
