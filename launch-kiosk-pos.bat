@echo off
REM ==============================================================================
REM RESTAURANT POS: SILENT 1-CLICK THERMAL KIOSK LAUNCHER
REM Bypasses browser print preview dialogs for instant 80mm / 58mm printing
REM ==============================================================================

set POS_URL=http://localhost:4200
if not "%~1"=="" set POS_URL=%~1

REM Search for Google Chrome executable
set CHROME_PATH=""
if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
    set CHROME_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"
) else if exist "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" (
    set CHROME_PATH="C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
) else if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" (
    set CHROME_PATH="%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
)

if %CHROME_PATH%=="" (
    echo [ERROR] Google Chrome was not found. Please install Chrome to use Silent Kiosk Printing.
    pause
    exit /b 1
)

echo Starting Restaurant POS in Silent Thermal Printing Kiosk Mode...
echo Target URL: %POS_URL%
echo Printer Dialog: SUPPRESSED (Direct Silent Thermal Print Active)

start "" %CHROME_PATH% --kiosk-printing --app=%POS_URL% --disable-pinch --overscroll-history-navigation=0
exit /b 0
