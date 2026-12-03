@echo off
cd /d "%~dp0.."

REM 1. Update NIFTY 50 & constituent stock datasets (waits up to 60s for network on boot)
"%~dp0..\venv\Scripts\python.exe" -m backend.scheduler.daily_updater --startup

REM 2. Start StockVision FastAPI backend if port 8000 is not already listening
netstat -ano | findstr ":8000 " | findstr "LISTENING" >nul 2>&1
if errorlevel 1 (
    start "" /B "%~dp0..\venv\Scripts\python.exe" -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
)
