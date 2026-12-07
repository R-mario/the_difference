@echo off
cd /d "%~dp0"
set PORT=8000
where node >nul 2>nul && if exist guion\investigacion_es.txt (node herramientas\guion.js a-json || (echo AVISO: el guion tiene errores; se usa el JSON anterior. & pause))
where py >nul 2>nul && (set PY=py) || (set PY=python)
start "" "http://localhost:%PORT%"
echo Sirviendo The Difference en http://localhost:%PORT%  (cierra esta ventana para detenerlo)
%PY% -m http.server %PORT%
