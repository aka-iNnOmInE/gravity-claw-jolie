# ============================================================
# Gravity Claw: Guardian Scheduled Task Registration (V23.0)
# ============================================================
# Dieses Skript registriert guardian.ps1 als Windows Task,
# der automatisch bei Login und nach Standby startet.
#
# Aufruf (als Administrator):
#   powershell -ExecutionPolicy Bypass -File scripts/register_guardian_task.ps1
# ============================================================

$TaskName = "GravityClawGuardian"
$ProjectDir = "C:\Users\heinz\Desktop\Gravity Claw"
$GuardianScript = Join-Path $ProjectDir "scripts\guardian.ps1"

# Prüfe ob der Task bereits existiert
$existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($existing) {
    Write-Host "[GUARDIAN-TASK] Task '$TaskName' existiert bereits. Wird aktualisiert..." -ForegroundColor Yellow
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}

# Action: PowerShell startet guardian.ps1 im Hintergrund
$action = New-ScheduledTaskAction `
    -Execute "powershell.exe" `
    -Argument "-ExecutionPolicy Bypass -WindowStyle Hidden -File `"$GuardianScript`"" `
    -WorkingDirectory $ProjectDir

# Trigger 1: Bei jedem Login des Users "heinz"
$triggerLogon = New-ScheduledTaskTrigger -AtLogon -User "heinz"

# Trigger 2: Alle 10 Minuten periodisch (fängt Standby-Recovery ab)
# Da guardian.ps1 einen Singleton-Check hat, ist Mehrfachstart harmlos.
$triggerPeriodic = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 10)

# Settings: Überlebe Standby, starte bei verpasstem Zeitpunkt, kein Timeout
$settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -RestartCount 999 `
    -ExecutionTimeLimit (New-TimeSpan -Days 365) `
    -MultipleInstances Parallel          # V24.0: Parallel statt IgnoreNew — guardian.ps1 hat Singleton-Check

# Registrieren
try {
    Register-ScheduledTask `
        -TaskName $TaskName `
        -Action $action `
        -Trigger @($triggerLogon, $triggerPeriodic) `
        -Settings $settings `
        -Description "Gravity Claw Bot Guardian - Startet Jolie automatisch bei Login und nach Standby" `
        -RunLevel Highest `
        -Force

    Write-Host ""
    Write-Host "[GUARDIAN-TASK] Erfolgreich registriert!" -ForegroundColor Green
    Write-Host "[GUARDIAN-TASK] Name:    $TaskName" -ForegroundColor Cyan
    Write-Host "[GUARDIAN-TASK] Trigger: Bei Login (User: heinz)" -ForegroundColor Cyan
    Write-Host "[GUARDIAN-TASK] Aktion:  $GuardianScript" -ForegroundColor Cyan
    Write-Host "[GUARDIAN-TASK] Features:" -ForegroundColor Cyan
    Write-Host "  - Startet automatisch nach Standby/Hibernate" -ForegroundColor White
    Write-Host "  - Neustart nach 1 Minute bei Absturz (max 999x)" -ForegroundColor White
    Write-Host "  - Laeuft unbegrenzt (365 Tage Timeout)" -ForegroundColor White
    Write-Host ""
} catch {
    Write-Host "[GUARDIAN-TASK] FEHLER: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "[GUARDIAN-TASK] Tipp: Fuehre dieses Skript als Administrator aus." -ForegroundColor Yellow
    exit 1
}
