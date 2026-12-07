#!/usr/bin/env bash
cd "$(dirname "$0")" || exit 1
PORT=${1:-8000}
URL="http://localhost:$PORT"
if command -v node >/dev/null && [ -f guion/investigacion_es.txt ]; then
  node herramientas/guion.js a-json || echo "AVISO: el guion tiene errores; se usa el JSON anterior."
fi
( sleep 1
  if command -v wslview >/dev/null; then wslview "$URL"
  elif command -v xdg-open >/dev/null; then xdg-open "$URL"
  elif command -v open >/dev/null; then open "$URL"
  else cmd.exe /c start "" "$URL" 2>/dev/null; fi ) &
echo "Sirviendo en $URL (Ctrl+C para detener)"
exec python3 -m http.server "$PORT"
