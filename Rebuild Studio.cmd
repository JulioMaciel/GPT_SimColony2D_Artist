@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\start-desktop.ps1" -Rebuild
if errorlevel 1 (
  pause
  exit /b 1
)
echo Rebuild complete. Open Start Studio.cmd to use the app.
pause
