@echo off
cd /d "%~dp0"
set PORT=8000
where node >nul 2>nul && (
  for %%F in ("guion\investigacion_*.txt") do if exist "%%~fF" (
    for /f "tokens=1,* delims=_" %%A in ("%%~nF") do (
      node herramientas\guion.js a-json --lang "%%B" || (echo AVISO: el guion "%%B" tiene errores; se usa el JSON anterior. & pause)
    )
  )
)
where py >nul 2>nul && (set PY=py) || (set PY=python)
%PY% herramientas\servir.py %PORT%
