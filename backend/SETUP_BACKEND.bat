@echo off
cd /d "%~dp0"
echo ATAMS backend setup
py -3.12 --version >nul 2>&1
if errorlevel 1 (
  echo Python 3.12 was not found. Install Python 3.12 64-bit, then run this file again.
  pause
  exit /b 1
)
py -3.12 -m venv .venv
if errorlevel 1 goto failed
call .venv\Scripts\activate.bat
python -m pip install --upgrade pip
if errorlevel 1 goto failed
python -m pip install -r requirements.txt
if errorlevel 1 goto failed
if not exist .env copy .env.example .env
echo.
echo Backend setup completed. You can now use START_ATAMS.bat in the main folder.
pause
exit /b 0
:failed
echo Backend setup failed. Please send a screenshot of this window.
pause
exit /b 1
