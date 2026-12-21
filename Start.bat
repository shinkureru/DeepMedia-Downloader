@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Start.ps1"
if errorlevel 1 (
  echo.
  echo Startup failed. Check the message above or README.md.
  pause
  exit /b 1
)
endlocal
