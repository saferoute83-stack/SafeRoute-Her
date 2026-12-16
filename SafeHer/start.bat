@echo off
REM ============================================================
REM  SafeHer Route - one-click local launcher (Windows)
REM  Double-click this file. No commands to type.
REM  Keep the window that opens OPEN while you use the app;
REM  close it (or press Ctrl+C) to stop the server.
REM ============================================================
cd /d "%~dp0"
set NODE_ENV=production
set PORT=5000

echo ================================================
echo    SafeHer Route - starting local web app
echo ================================================
echo.
echo [1/3] Installing dependencies (first run only - can take a few minutes)...
call npm --prefix server install
call npm --prefix client install
echo.
echo [2/3] Building the web app...
call npm --prefix client run build
if errorlevel 1 (
  echo.
  echo Build failed. Scroll up to see the error, then close this window and tell Claude.
  pause
  exit /b 1
)
echo.
echo [3/3] Starting the server and opening your browser...
REM Open the browser a few seconds later, once the server is up.
start "SafeHer Browser" cmd /c "timeout /t 6 >nul && start http://localhost:5000"
echo.
echo  SafeHer is now running at:  http://localhost:5000
echo  KEEP THIS WINDOW OPEN while you use the app.
echo  Close this window (or press Ctrl+C) to stop it.
echo.
call npm --prefix server start
pause
