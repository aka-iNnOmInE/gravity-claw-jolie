$ErrorActionPreference = "SilentlyContinue"

Write-Host "========================================="
Write-Host "  Gravity Claw - Automated Restart Tool"
Write-Host "========================================="
Write-Host "Beende alte Node-Prozesse..."

# Harter Kill aller Node-Prozesse
taskkill /F /IM node.exe

Write-Host "Warte auf Freigabe der Ports..."
Start-Sleep -Seconds 2

$projectRoot = Split-Path -Parent $PSScriptRoot

Write-Host "Starte Bot in neuem Fenster..."
Start-Process cmd -ArgumentList "/k title Gravity Claw Bot && cd /d `"$projectRoot`" && npm start"

Write-Host "Neustart eingeleitet! Du kannst dieses Fenster schliessen."
Start-Sleep -Seconds 2
