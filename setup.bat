@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Selena OBS-Telegram Kurulum

cd /d "%~dp0"

echo ============================================
echo  Selena OBS ^<-^> Telegram  —  setup.bat
echo ============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [HATA] Node.js bulunamadi.
  echo Node.js 18+ kurun: https://nodejs.org/
  echo Kurulumdan sonra bu pencereyi kapatip setup.bat'i yeniden calistirin.
  exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set NODEVER=%%v
echo [OK] Node.js %NODEVER%

if not exist "package.json" (
  echo [HATA] package.json yok. Proje klasorunun tamamini indirdiginizden emin olun.
  exit /b 1
)

if not exist ".env" (
  if exist ".env.example" (
    copy /Y ".env.example" ".env" >nul
    echo [OK] .env olusturuldu (.env.example kopyasi).
    echo      Not Defteri ile .env dosyasini duzenleyip OBS/Telegram degerlerini girin.
  ) else (
    echo [UYARI] .env.example bulunamadi; .env elle olusturmaniz gerekebilir.
  )
) else (
  echo [OK] .env zaten var (uzerine yazilmadi).
)

echo.
echo Bagimliliklar yukleniyor (npm install)...
call npm install
if errorlevel 1 (
  echo [HATA] npm install basarisiz.
  exit /b 1
)

echo.
echo [OK] Kurulum tamam.
echo Sonraki adimlar:
echo   1^) .env dosyasini doldurun  ^(KURULUM.md^)
echo   2^) OBS'te WebSocket sunucusunu acin
echo   3^) diagnose.bat calistirin
echo   4^) start.bat ile baslatin
echo.
exit /b 0
