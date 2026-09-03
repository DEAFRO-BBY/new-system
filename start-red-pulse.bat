@echo off
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel% equ 0 (
  start "Red Pulse Server" py -m http.server 8000
) else (
  where python >nul 2>nul
  if %errorlevel% equ 0 (
    start "Red Pulse Server" python -m http.server 8000
  ) else (
    echo Python is required to run Red Pulse locally.
    echo Install Python from https://www.python.org/downloads/ and try again.
    pause
    exit /b 1
  )
)
timeout /t 1 /nobreak >nul
start "" http://localhost:8000/index.html