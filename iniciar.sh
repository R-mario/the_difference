#!/usr/bin/env bash
cd "$(dirname "$0")" || exit 1
PORT=${1:-8000}
if command -v node >/dev/null && [ -f guion/investigacion_es.txt ]; then
  node herramientas/guion.js a-json || echo "AVISO: el guion tiene errores; se usa el JSON anterior."
fi
exec python3 herramientas/servir.py "$PORT"
