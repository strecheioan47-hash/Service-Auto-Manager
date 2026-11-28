@echo off
rem ================================================================
rem  Tuscia Motors - porneste aplicatia (server + interfata) pe portul 3000.
rem  Pornit automat la deschiderea calculatorului (vezi folderul Startup).
rem  Calculator:  http://localhost:3000
rem  Tableta:     http://<adresa calculatorului>:3000  (aceeasi retea WiFi)
rem ================================================================
cd /d "%~dp0"

rem Daca aplicatia ruleaza deja, nu o mai pornim a doua oara.
netstat -ano | findstr /r /c:":3000 .*LISTENING" >nul && exit /b 0

set PORT=3000
set NODE_ENV=production
set LOG_LEVEL=warn
set STATIC_DIR=%~dp0artifacts\service-auto-manager\dist\public
if not exist logs mkdir logs

rem Jurnalul se pastreaza mic: daca trece de ~5 MB, il arhivam si incepem altul.
for %%F in (logs\server.log) do if %%~zF GTR 5000000 move /y logs\server.log logs\server-vechi.log >nul

"C:\Program Files\nodejs\node.exe" --env-file=.env --enable-source-maps artifacts\api-server\dist\index.mjs >> logs\server.log 2>&1
