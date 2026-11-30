@echo off
chcp 65001 >nul
title VR-Banken Atlas Deutschland
cd /d "%~dp0"

echo ============================================================
echo   VR-Banken Atlas Deutschland
echo ============================================================
echo.

rem Sprachunabhaengig pruefen, ob Port 5173 lokal bereits erreichbar ist
powershell -NoProfile -Command "try { $c = New-Object System.Net.Sockets.TcpClient; $ok = $c.ConnectAsync('127.0.0.1', 5173).Wait(250) -and $c.Connected; $c.Close(); if ($ok) { exit 0 } else { exit 1 } } catch { exit 1 }"
if %errorlevel%==0 (
    echo Server laeuft bereits auf http://127.0.0.1:5173/
    echo Oeffne Browser...
    start "" "http://127.0.0.1:5173/"
    timeout /t 2 >nul
    exit /b 0
)

echo Starte lokalen Webserver und oeffne automatisch den Browser...
echo (Zum Beenden dieses Fenster schliessen oder Strg + C druecken)
echo.

call npm run dev -- --open
pause
