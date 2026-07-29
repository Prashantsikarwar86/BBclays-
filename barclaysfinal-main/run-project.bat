
@echo off
echo ======================================
echo Starting Barclays E-Commerce Project
echo ======================================
echo.

REM Navigate to project directory
cd /d "%~dp0"

REM Check if node_modules exists
if not exist "node_modules" (
    echo [1/3] Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo Error installing dependencies!
        pause
        exit /b 1
    )
    echo Dependencies installed successfully!
    echo.
) else (
    echo [1/3] Dependencies already installed!
    echo.
)

REM Check if .env exists
if not exist ".env" (
    echo WARNING: .env file not found!
    echo Make sure your Supabase credentials are set up!
    echo.
)

echo [2/3] Starting development server...
echo Project will be available at http://localhost:8080
echo Press Ctrl+C to stop the server
echo.
echo ======================================
echo.

call npm run dev
pause
