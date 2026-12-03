@echo off
cd /d "%~dp0"
if not exist backend\.venv\Scripts\python.exe (
  echo Please run backend\SETUP_BACKEND.bat first.
  pause
  exit /b 1
)
if not exist frontend\node_modules (
  echo Please run frontend\SETUP_FRONTEND.bat first.
  pause
  exit /b 1
)
start "ATAMS Python API" cmd /k "cd /d "%~dp0backend" ^&^& .venv\Scripts\python.exe src\api_server.py"
timeout /t 3 /nobreak >nul
start "ATAMS React Dashboard" cmd /k "cd /d "%~dp0frontend" ^&^& npm run dev -- --host 127.0.0.1"
timeout /t 5 /nobreak >nul
start http://localhost:3000
