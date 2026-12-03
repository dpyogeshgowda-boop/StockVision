@echo off
cd /d "%~dp0.."
echo Starting StockVision Backend (http://127.0.0.1:8000)...
start "StockVision Backend" cmd /k ""%~dp0..\venv\Scripts\python.exe" -m uvicorn backend.main:app --host 127.0.0.1 --port 8000"

echo Starting StockVision Frontend (http://localhost:5173)...
cd /d "%~dp0..\frontend"
start "StockVision Frontend" cmd /k "npm run dev"
