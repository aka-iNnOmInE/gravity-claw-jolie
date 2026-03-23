# 🚀 Setup: Gravity Claw Autostart (Windows)

$ShortcutPath = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\GravityClaw.lnk"
$TargetDir = "c:\Users\heinz\Desktop\Gravity Claw"
$TargetFile = "Powershell.exe"
$Arguments = "-WindowStyle Hidden -Command `"cd '$TargetDir'; npm run dev`""

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = $TargetFile
$Shortcut.Arguments = $Arguments
$Shortcut.WorkingDirectory = $TargetDir
$Shortcut.Description = "Gravity Claw (Jolie) Background Service"
$Shortcut.Save()

Write-Host "✅ Autostart-Verknüpfung erstellt: $ShortcutPath" -ForegroundColor Green
Write-Host "Jolie wird nun bei jedem Systemstart automatisch im Hintergrund gestartet."
