@echo off
setlocal
cd /d "%~dp0"

set "PY="
py -3 --version >nul 2>&1 && set "PY=py -3"
if not defined PY (
  python --version >nul 2>&1 && set "PY=python"
)
if not defined PY (
  echo [ERREUR] Python 3 est introuvable dans le PATH.
  echo Installez Python depuis https://www.python.org/downloads/ puis relancez start.cmd.
  pause
  exit /b 1
)

echo Demarrage du serveur local DCC...
%PY% "%~dp0server.py" %*
if errorlevel 1 (
  echo.
  echo Le serveur s'est arrete avec une erreur.
  pause
)
endlocal
