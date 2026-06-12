@echo off
title Gravity Claw Bot
echo =========================================
echo   Gravity Claw - Automated Restart Tool
echo =========================================

echo Beende alte Node-Prozesse...
taskkill /F /IM node.exe

echo.
echo Warte kurz auf Freigabe der Ports...
timeout /t 2 /nobreak >nul

echo.
echo Starte Bot neu...
cd /d "%~dp0.."
call npm start

echo.
echo Der Bot wurde beendet oder ist gecrasht.
pause
