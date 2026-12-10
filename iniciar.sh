#!/usr/bin/env bash
cd "$(dirname "$0")" || exit 1
PORT=${1:-8000}
if command -v node >/dev/null; then
  for guion in guion/investigacion_*.txt; do
    [ -f "$guion" ] || continue
    idioma=${guion#guion/investigacion_}
    idioma=${idioma%.txt}
    node herramientas/guion.js a-json --lang "$idioma" ||
      echo "AVISO: el guion ($idioma) tiene errores; se usa el JSON anterior."
  done
fi
exec python3 herramientas/servir.py "$PORT"
