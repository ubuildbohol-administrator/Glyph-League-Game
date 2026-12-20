@echo off
setlocal
cd /d "%~dp0"
title Glyph - Arcane Survival
node -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)" >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 or later from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)
set "HOST=127.0.0.1"
set "PORT=8055"
set "PUBLIC_ORIGIN="
echo Starting your local league. Keep the server window open while playing.
start "Glyph league server" cmd /k "node server\start.js"
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8055/"
endlocal
