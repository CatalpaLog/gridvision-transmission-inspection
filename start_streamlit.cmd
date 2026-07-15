@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js 22 or newer is required to initialize local authentication.
  exit /b 1
)
node scripts\bootstrap-security.mjs
if errorlevel 1 exit /b 1
python -m pip install -r requirements.txt
if errorlevel 1 exit /b 1
python -m streamlit run streamlit_app.py
