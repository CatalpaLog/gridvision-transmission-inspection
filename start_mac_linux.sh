#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Node.js 22.5+ is required"; exit 1; }
command -v npm >/dev/null || { echo "npm is required"; exit 1; }
if command -v python3 >/dev/null; then PYTHON_CMD=python3; elif command -v python >/dev/null; then PYTHON_CMD=python; else echo "Python 3.10+ is required"; exit 1; fi
"$PYTHON_CMD" -c 'import cv2,numpy,PIL,sklearn,joblib' >/dev/null 2>&1 || "$PYTHON_CMD" -m pip install -r inference_service/requirements.txt
if ! npm ls --depth=0 >/dev/null 2>&1; then
  npm ci --no-audit --no-fund || { npm cache verify; npm install --no-audit --no-fund; }
fi
npm run security:bootstrap
npm run materials:seed
npm run demo
