@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Selena Live Kurulum

cd /d "%~dp0"

echo ============================================
echo  Selena Telegram Canli Yayin — setup.bat
echo ============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [HATA] Node.js 18+ gerekli: https://nodejs.org/
  exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do echo [OK] Node %%v

where ffmpeg >nul 2>&1
if errorlevel 1 (
  echo [UYARI] ffmpeg PATH'te yok. FFmpeg motoru icin kurun: https://ffmpeg.org/download.html
  echo         OBS motoru icin ffmpeg zorunlu degil.
) else (
  echo [OK] ffmpeg bulundu
)

if not exist "package.json" (
  echo [HATA] package.json yok — ZIP'in tamamini cikardiniz mi?
  exit /b 1
)

if not exist ".env" (
  copy /Y ".env.example" ".env" >nul
  echo [OK] .env olusturuldu. PANEL_SECRET ve Telegram alanlarini duzenleyin.
) else (
  echo [OK] .env mevcut
)

if not exist "data" mkdir data

echo.
echo npm install...
call npm install
if errorlevel 1 (
  echo [HATA] npm install basarisiz
  exit /b 1
)

echo.
echo [OK] Kurulum tamam.
echo Sonraki:
echo   1^) .env icinde PANEL_SECRET ^(min 16 karakter^)
echo   2^) start.bat — panel + bot
echo   3^) Tarayicide http://127.0.0.1:8787 — kimlik / MTProto oturum
echo   4^) veya npm run auth
echo   5^) diagnose.bat
exit /b 0
