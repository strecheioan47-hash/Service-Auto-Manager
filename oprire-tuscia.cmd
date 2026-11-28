@echo off
rem Opreste aplicatia Tuscia Motors (procesul care asculta pe portul 3000).
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /r /c:":3000 .*LISTENING"') do taskkill /PID %%P /F >nul 2>&1
echo Tuscia Motors a fost oprita.
