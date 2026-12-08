@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Selena Live Baslat

cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [HATA] Node.js yok. setup.bat calistirin.
  exit /b 1
)

if not exist "node_modules\telegraf" (
  echo Bagimliliklar eksik — setup.bat...
  call "%~dp0setup.bat"
  if errorlevel 1 exit /b 1
)

if not exist ".env" (
  echo [HATA] .env yok. setup.bat calistirin ve PANEL_SECRET girin.
  exit /b 1
)

echo Panel + bot baslatiliyor...
echo Tarayici: http://127.0.0.1:8787/
echo.
start "" "http://127.0.0.1:8787/"
node src\app.js %*
set ERR=%ERRORLEVEL%
echo.
if not "%ERR%"=="0" (
  echo [HATA] Cikis %ERR%. diagnose.bat calistirin.
  exit /b %ERR%
)
exit /b 0
