@echo off
rem Programme la mise a jour quotidienne des cartes et des prix sur ce PC (chaque jour a 9 h).
rem Double-cliquez une fois sur ce fichier. Pour annuler : schtasks /Delete /TN "Riftdex prix" /F
cd /d "%~dp0.."
where python >nul 2>nul && (set PY=python) || (where py >nul 2>nul && (set PY=py) || (
  echo Python n'est pas installe. Installez-le depuis https://www.python.org/downloads/ puis relancez ce fichier.
  pause
  exit /b 1
))
schtasks /Create /F /SC DAILY /ST 09:00 /TN "Riftdex prix" /TR "cmd /c cd /d \"%CD%\" && %PY% scripts\mettre-a-jour.py > scripts\derniere-mise-a-jour.log 2>&1"
if errorlevel 1 (echo La programmation a echoue. & pause & exit /b 1)
echo Mise a jour programmee chaque jour a 9 h. Lancement d'une premiere mise a jour...
%PY% scripts\mettre-a-jour.py
echo Termine.
pause
