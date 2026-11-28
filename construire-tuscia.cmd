@echo off
rem ================================================================
rem  Tuscia Motors - construieste versiunea finala (dupa modificari in cod),
rem  apoi reporneste aplicatia. Ruleaza-l din Windows (dublu-click), nu din Git Bash:
rem  Git Bash transforma BASE_PATH "/" intr-o cale Windows si strica interfata.
rem ================================================================
cd /d "%~dp0"
set PATH=C:\Program Files\nodejs;%APPDATA%\npm;%PATH%
set BASE_PATH=/
set PORT=3000

echo [1/3] Construiesc serverul...
call pnpm --filter @workspace/api-server run build || goto :error

echo [2/3] Construiesc interfata...
for /f "usebackq tokens=1,* delims==" %%A in ("artifacts\service-auto-manager\.env") do if /i "%%A"=="VITE_CLERK_PUBLISHABLE_KEY" set VITE_CLERK_PUBLISHABLE_KEY=%%B
call pnpm --filter @workspace/service-auto-manager run build || goto :error

echo [3/3] Repornesc aplicatia...
call "%~dp0oprire-tuscia.cmd" >nul
ping -n 3 127.0.0.1 >nul
start "" wscript.exe "%~dp0pornire-ascunsa.vbs"
echo Gata. Aplicatia ruleaza la http://localhost:3000
exit /b 0

:error
echo.
echo EROARE la construire. Aplicatia veche a ramas pornita.
exit /b 1
