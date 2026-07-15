#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
command -v node >/dev/null 2>&1 || { echo "[ERROR] Node.js 22 or newer is required to initialize local authentication."; exit 1; }
node scripts/bootstrap-security.mjs
python -m pip install -r requirements.txt
python -m streamlit run streamlit_app.py
