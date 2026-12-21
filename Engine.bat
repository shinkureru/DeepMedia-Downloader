@echo off
setlocal
cd /d "%~dp0"
if not exist ".runtime\bin\yt-dlp.exe" (
  echo Run Start.bat once to install the official engine.
  exit /b 1
)
set "PATH=%CD%\.runtime\node;%CD%\.runtime\bin;%PATH%"
".runtime\bin\yt-dlp.exe" --js-runtimes node --ffmpeg-location "%CD%\.runtime\bin" %*
exit /b %errorlevel%
