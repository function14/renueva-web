@echo off
cd /d %~dp0
title Conector de WhatsApp - renueva.com
if not exist .env (
  echo.
  echo  Falta el archivo .env. Copia .env.ejemplo como .env y pega los datos del panel.
  echo.
  pause
  exit /b
)
if not exist node_modules call npm install
:otra
node conector.js
echo El conector se cerro. Se vuelve a abrir en 5 segundos...
timeout /t 5 >nul
goto otra
