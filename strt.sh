#!/bin/bash
set -e

# APP_PORT is injected by the sandbox (3000-3099 range)
# Vite dev server listens on APP_PORT so the sandbox proxy can reach it
# FastAPI backend runs on an internal port, proxied by Vite
VITE_PORT=${APP_PORT:-5173}
BACKEND_PORT=$((VITE_PORT + 100))
export VITE_BACKEND_PORT=$BACKEND_PORT

bunx vite --host 0.0.0.0 --port $VITE_PORT --strictPort
