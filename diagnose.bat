@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Selena Live Tani

cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [HATA] Node.js yok.
  exit /b 1
)

node src\diagnose.js %*
exit /b %ERRORLEVEL%
