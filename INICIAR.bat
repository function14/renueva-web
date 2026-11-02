@echo off
cd /d %~dp0
if not exist node_modules call npm install
rem Abre el navegador 2 segundos despues, cuando el servidor ya esta escuchando.
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:7095"
echo No cierres esta ventana: mientras este abierta la pagina funciona.
node src/index.js
pause
