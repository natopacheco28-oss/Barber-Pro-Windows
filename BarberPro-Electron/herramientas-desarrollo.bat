@echo off
rem Compila Barber Pro y genera el portable (ZIP) y el instalador (EXE)
setlocal
cd /d "%~dp0"
set "PATH=%ProgramFiles%\nodejs;%PATH%"

where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo [ERROR] No se encontro Node.js. Instala Node.js LTS desde https://nodejs.org
  echo.
  pause
  exit /b 1
)

echo === Compilando la aplicacion ===
call npm run build
if errorlevel 1 (
  echo [ERROR] Fallo la compilacion.
  pause
  exit /b 1
)

echo.
echo === Generando portable e instalador (puede tardar varios minutos) ===
call npx electron-builder --win --config electron-builder.yml
if errorlevel 1 (
  echo.
  echo [ERROR] Fallo el empaquetado.
  pause
  exit /b 1
)

echo.
echo Listo. Los artefactos estan en la carpeta dist\
pause