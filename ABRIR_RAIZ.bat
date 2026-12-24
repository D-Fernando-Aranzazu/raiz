@echo off
rem Abre Raiz en este computador. Necesita Node.js.
cd /d "%~dp0"
title Raiz - cierra esta ventana para detenerla
start "" http://localhost:8530
node herramientas\servidor.mjs
pause
