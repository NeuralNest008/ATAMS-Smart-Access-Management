@echo off
cd /d "%~dp0"
echo ATAMS frontend setup
node --version
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 22 LTS, then run this file again.
  pause
  exit /b 1
)
npm install
if errorlevel 1 goto failed
echo.
echo Frontend setup completed.
pause
exit /b 0
:failed
echo Frontend setup failed. Please send a screenshot of this window.
pause
exit /b 1
