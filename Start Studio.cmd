@echo off
setlocal
set "STUDIO_REPO_ROOT=%~dp0"
set "ELECTRON_RUN_AS_NODE="
if not exist "%~dp0build\win-unpacked\Stronghold Art Studio Next.exe" (
  echo Run Rebuild Studio.cmd first to create the app.
  pause
  exit /b 1
)
start "" /D "%~dp0" "%~dp0build\win-unpacked\Stronghold Art Studio Next.exe" %*
