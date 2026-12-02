@echo off
setlocal
cd /d "%~dp0"
set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"

if not exist "node_modules" (
  echo Installing dependencies...
  call npm.cmd install
)

echo Starting Online School Management System (OSMS)...
echo Open http://localhost:3000 in your browser.
node server.js
pause
