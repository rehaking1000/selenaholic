@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Selena OBS-Telegram Baslat

cd /d "%~dp0"

echo ============================================
echo  Selena OBS ^<-^> Telegram  —  start.bat
echo ============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [HATA] Node.js yok. Once setup.bat calistirin.
  exit /b 1
)

if not exist "node_modules\obs-websocket-js" (
  echo [UYARI] Bagimliliklar eksik. setup.bat calistiriliyor...
  call "%~dp0setup.bat"
  if errorlevel 1 exit /b 1
)

if not exist ".env" (
  echo [UYARI] .env yok. setup.bat ile olusturun ve degerleri doldurun.
)

echo OBS'e baglaniliyor...
echo Ipucu: RTMP'yi OBS'e yazmak icin:  start.bat --apply-rtmp
echo Ipucu: Yayini baslatmak icin:       start.bat --start
echo.

node src\index.js %*
set ERR=%ERRORLEVEL%
echo.
if not "%ERR%"=="0" (
  echo [HATA] Cikis kodu %ERR%. Ayrinti icin diagnose.bat calistirin.
  exit /b %ERR%
)
echo [OK] Tamamlandi.
exit /b 0
