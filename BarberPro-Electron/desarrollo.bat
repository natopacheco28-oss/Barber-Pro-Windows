@echo off
rem ============================================================
rem  SOLO PARA DESARROLLO (no lo uses para probar la app).
rem  Para probar la app usa el portable ya descomprimido:
rem     dist\Barber Pro V1.3.0\Barber Pro.exe
rem  o el instalador: dist\Barber Pro V1.3.0-Setup.exe
rem ============================================================
setlocal
cd /d "%~dp0"
set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Instala Node.js LTS desde https://nodejs.org
  pause
  exit /b 1
)
echo Iniciando modo desarrollo de Barber Pro...
echo (esta ventana se cierra al salir de la aplicacion)
call npm run dev
exit /b 0
