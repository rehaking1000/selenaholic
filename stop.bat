@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Selena Live Durdur

cd /d "%~dp0"

echo ============================================
echo  Selena Live — stop.bat
echo ============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [HATA] Node.js yok.
  exit /b 1
)

if not exist ".env" (
  echo [HATA] .env yok. Once setup.bat / PANEL_SECRET.
  exit /b 2
)

echo Panel uzerinden yayin durduruluyor (sahiplenilen OBS/FFmpeg + MTProto cleanup)...
node src\stop-cli.js
set ERR=%ERRORLEVEL%
if not "%ERR%"=="0" (
  echo.
  echo [HATA] Durdurma basarisiz ^(kod %ERR%^).
  echo Panel acik mi? start.bat calisiyor mu?
  echo Gerekirse: taskkill /F /IM node.exe  ^(dikkat: tum node sureclerini kapatir^)
  exit /b %ERR%
)
echo [OK] Tamam.
exit /b 0
