@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Selena Live Panel

cd /d "%~dp0"
echo Kontrol paneli start.bat ile birlikte acilir.
echo Yalnizca paneli acmak icin yine start.bat kullanin ^(bot + panel^).
start "" "http://127.0.0.1:8787/"
exit /b 0
