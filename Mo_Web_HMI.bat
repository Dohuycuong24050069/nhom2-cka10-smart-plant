@echo off
cd /d "%~dp0backend"
start "" http://127.0.0.1:8080
python -m uvicorn app:app --host 0.0.0.0 --port 8080
pause
