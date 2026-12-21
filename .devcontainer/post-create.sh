#!/bin/sh
# Runs ONCE when the Codespace is created: installs everything.
set -eu
cd "$(dirname "$0")/.."

echo "==> backend deps"
python3 -m venv backend/.venv
backend/.venv/bin/pip install -q --upgrade pip
backend/.venv/bin/pip install -q -r backend/requirements.txt -r backend/requirements-dev.txt

echo "==> frontend deps"
(cd frontend && npm install)

if [ ! -f backend/.env ]; then
  echo "==> creating backend/.env from example (add an LLM key to enable /ask)"
  cp backend/.env.example backend/.env
fi

echo "==> setup complete — servers start automatically"
