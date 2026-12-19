@echo off
rem Verificación completa: tipos, pruebas de paridad y arranque real de la app.
setlocal
cd /d "%~dp0"
set "PATH=%ProgramFiles%\nodejs;%PATH%"

echo === 1/4 Typecheck (main, preload, renderer, compartido) ===
call npx tsc --noEmit -p tsconfig.node.json || goto :error
call npx tsc --noEmit -p tsconfig.web.json || goto :error
call npx tsc --noEmit -p tsconfig.shared.json || goto :error

echo === 2/4 Pruebas de paridad y servicios ===
call npx vitest run || goto :error

echo === 3/4 Compilacion ===
call npm run build || goto :error

echo === 4/4 Arranque real (la app se abre y se cierra sola) ===
set BARBER_SMOKE_QUIT=20
call node_modules\.bin\electron.cmd . 2>&1 | findstr /V "disk_cache cache_util Gpu Cache"

echo.
echo Todo correcto. Revisa data\logs\app.log para ver el diagnostico.
 pause
goto :eof

:error
echo.
echo [ERROR] La verificacion fallo. Revisa la salida anterior.
pause
exit /b 1