# Project Gravity Claw - Guardian V25.0 (Manifest-Driven)
# ========================================================
# V25.0: Kompletter Umbau auf deklaratives Supervision-Manifest.
#   - Liest save/supervision_manifest.json statt hardcodiertem Bot-Check.
#   - Ueberwacht ALLE registrierten Prozesse (Bot, Watchdog, etc.)
#   - Neue Prozesse erfordern NUR einen Manifest-Eintrag, keinen Code.
#
# Fixes gegenueber V24.0:
#   - Watchdog hatte KEINEN Aufpasser → 10 Tage tot ohne Alarm.
#   - Bot-Restart mit veraltetem dist/ → Heartbeat-Freeze-Loop.
#   - Beide Probleme sind durch das Manifest strukturell unmoeglich geworden.

$target = "c:/Users/heinz/Desktop/Gravity Claw"
$log = "$target/save/audit/guardian.log"
$manifestPath = "$target/save/supervision_manifest.json"
$myPid = $pid
$lastLoopTime = Get-Date

# ─── Per-Process State ───────────────────────────────────────────────────────
$processFailCounts = @{}
$maxFailsBeforeFullCleanup = 3

function Write-Log([string]$msg) {
    try {
        $t = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
        "[$t] [GUARDIAN] $msg" | Out-File -FilePath $log -Append -Encoding UTF8 -ErrorAction SilentlyContinue
    } catch {}
}

# ─── Singleton Check V23.0 (Parent-aware) ────────────────────────────────────
try {
    $currentPid = $pid
    $parentPid = (Get-CimInstance Win32_Process -Filter "ProcessId = $currentPid" -ErrorAction SilentlyContinue).ParentProcessId
    $protectedPids = @($currentPid)
    if ($parentPid) { $protectedPids += $parentPid }

    $others = Get-CimInstance Win32_Process -Filter "name = 'powershell.exe'" | Where-Object {
        $_.CommandLine -like "*guardian.ps1*" -and $_.ProcessId -notin $protectedPids
    }
    if ($others) {
        $others | ForEach-Object {
            Write-Log "Killing old guardian PID $($_.ProcessId)"
            Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
        }
        Start-Sleep -Seconds 1
    }
} catch {
    Write-Log "Error in Singleton-Check: $($_.Exception.Message)"
}

Write-Log "Guardian V25.0 gestartet (Manifest-Driven, Multi-Process)"

# ─── Manifest Loading ────────────────────────────────────────────────────────
$manifest = $null
$lastManifestLoad = [datetime]::MinValue

function Load-Manifest {
    $script:lastManifestLoad = Get-Date
    if (-not (Test-Path $manifestPath)) {
        Write-Log "CRITICAL: Manifest nicht gefunden: $manifestPath"
        return $false
    }
    try {
        $raw = Get-Content $manifestPath -Raw -ErrorAction Stop
        $script:manifest = $raw | ConvertFrom-Json -ErrorAction Stop
        $count = ($script:manifest.processes | Measure-Object).Count
        Write-Log "Manifest geladen: $count Prozesse registriert."
        return $true
    } catch {
        Write-Log "CRITICAL: Manifest parse error: $($_.Exception.Message)"
        return $false
    }
}

# Initial load
if (-not (Load-Manifest)) {
    Write-Log "FATAL: Kann ohne Manifest nicht starten. Warte auf manuelle Korrektur..."
    Start-Sleep -Seconds 300
    exit 1
}

# ─── Helper: Read PID from file ──────────────────────────────────────────────
function Read-Pid($entry) {
    $pidFile = Join-Path $target $entry.pidFile
    if (-not (Test-Path $pidFile)) { return $null }

    try {
        $content = Get-Content $pidFile -Raw -ErrorAction Stop
        if ($entry.pidFormat -eq "json") {
            $data = $content.Trim() | ConvertFrom-Json -ErrorAction Stop
            $pidVal = $data.($entry.pidJsonKey)
            return @{ pid = [int]$pidVal; data = $data }
        } else {
            # Plain text: just a number
            $pidVal = [int]($content.Trim())
            return @{ pid = $pidVal; data = $null }
        }
    } catch {
        Write-Log "[$($entry.name)] PID-Datei korrupt: $($_.Exception.Message)"
        return $null
    }
}

# ─── Helper: Test if process is alive ────────────────────────────────────────
function Test-ProcessAlive($entry) {
    $pidInfo = Read-Pid $entry
    if (-not $pidInfo -or $pidInfo.pid -le 0) { return $false }

    $p = Get-Process -Id $pidInfo.pid -ErrorAction SilentlyContinue
    if (-not $p) {
        Write-Log "[$($entry.name)] PID $($pidInfo.pid) existiert nicht."
        return $false
    }

    # If heartbeat is configured, check staleness
    if ($entry.heartbeatMaxAgeMs -and $entry.heartbeatJsonKey -and $pidInfo.data) {
        $heartbeat = $pidInfo.data.($entry.heartbeatJsonKey)
        if ($heartbeat) {
            $nowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
            $ageMs = $nowMs - $heartbeat
            if ($ageMs -gt $entry.heartbeatMaxAgeMs) {
                Write-Log "[$($entry.name)] PID $($pidInfo.pid) lebt, aber Heartbeat eingefroren (${ageMs}ms, Max: $($entry.heartbeatMaxAgeMs)ms)."
                return $false
            }
        }
    }

    return $true
}

# ─── Helper: Kill process by manifest entry ──────────────────────────────────
function Kill-ManagedProcess($entry) {
    $pidInfo = Read-Pid $entry
    if ($pidInfo -and $pidInfo.pid -gt 0) {
        Write-Log "[$($entry.name)] Beende PID $($pidInfo.pid)..."
        Stop-Process -Id $pidInfo.pid -Force -ErrorAction SilentlyContinue
    }

    # Also kill any node processes matching the restart command pattern
    if ($entry.restart -like "*index*" -or $entry.restart -like "*migration_watchdog*") {
        try {
            $pattern = if ($entry.name -eq "bot") { "*dist/index*" } else { "*migration_watchdog*" }
            $projectNodes = Get-CimInstance Win32_Process -Filter "name = 'node.exe'" | Where-Object {
                $_.CommandLine -like $pattern -or $_.CommandLine -like "*tsx*src/index*"
            }
            if ($projectNodes) {
                $count = ($projectNodes | Measure-Object).Count
                Write-Log "[$($entry.name)] Bereinige $count zugehoerige Node-Prozesse..."
                $projectNodes | ForEach-Object {
                    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
                }
            }
        } catch {
            Write-Log "[$($entry.name)] Cleanup-Fehler: $($_.Exception.Message)"
        }
    }

    # Clear port if configured
    if ($entry.portToClear) {
        try {
            $port = [int]$entry.portToClear
            $owners = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess
            if ($owners) {
                $uniqueOwners = $owners | Select-Object -Unique
                foreach ($owner in $uniqueOwners) {
                    if ($owner -gt 0) {
                        Write-Log "[$($entry.name)] Port $port freigeben (Kill PID $owner)..."
                        Stop-Process -Id $owner -Force -ErrorAction SilentlyContinue
                    }
                }
                Start-Sleep -Seconds 2
            }
        } catch {
            Write-Log "[$($entry.name)] Port-Cleanup fehlgeschlagen: $($_.Exception.Message)"
        }
    }

    # Remove PID file
    $pidFile = Join-Path $target $entry.pidFile
    Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}

# ─── Helper: Start process by manifest entry ─────────────────────────────────
function Start-ManagedProcess($entry) {
    $cwd = $entry.restartCwd
    $cmd = $entry.restart

    Write-Log "[$($entry.name)] Starte: $cmd (CWD: $cwd)"

    try {
        if ($cmd -like "cmd.exe*") {
            # For cmd.exe /c commands: pass the full argument string
            $cmdArgs = $cmd.Substring(8).Trim()  # Remove "cmd.exe " prefix
            Start-Process -FilePath "cmd.exe" -ArgumentList $cmdArgs -WorkingDirectory $cwd -WindowStyle Hidden
        } else {
            # Generic: split into exe + args
            $parts = $cmd -split ' ', 2
            $exe = $parts[0]
            $args = if ($parts.Length -gt 1) { $parts[1] } else { "" }
            Start-Process -FilePath $exe -ArgumentList $args -WorkingDirectory $cwd -WindowStyle Hidden
        }
    } catch {
        Write-Log "[$($entry.name)] Start fehlgeschlagen: $($_.Exception.Message)"
    }
}

# ─── Helper: Kill ALL project nodes (for Standby recovery) ───────────────────
function Kill-AllProjectNodes {
    try {
        $projectNodes = Get-CimInstance Win32_Process -Filter "name = 'node.exe'" | Where-Object {
            $_.CommandLine -like "*Gravity*" -or $_.CommandLine -like "*dist/index*" -or $_.CommandLine -like "*dist\index*" -or $_.CommandLine -like "*tsx*" -or $_.CommandLine -like "*migration_watchdog*"
        }
        if ($projectNodes) {
            $count = ($projectNodes | Measure-Object).Count
            Write-Log "Standby-Cleanup: Beende $count Node-Prozesse..."
            $projectNodes | ForEach-Object {
                Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
            }
            Start-Sleep -Seconds 3
        }
    } catch {
        Write-Log "Error in Kill-AllProjectNodes: $($_.Exception.Message)"
    }
}

# ─── Main Loop ───────────────────────────────────────────────────────────────
while ($true) {
    try {
        $now = Get-Date
        $gapSeconds = ($now - $lastLoopTime).TotalSeconds

        # ─── Manifest Hot-Reload (alle 10 Minuten) ──────────────────────
        if (($now - $lastManifestLoad).TotalMinutes -gt 10) {
            Load-Manifest | Out-Null
        }

        # ─── Standby-Detection ──────────────────────────────────────────
        if ($gapSeconds -gt 120) {
            Write-Log "STANDBY DETECTED (gap: $([math]::Round($gapSeconds))s). Full Cleanup..."
            Kill-AllProjectNodes

            # Clear all PID files
            foreach ($entry in $manifest.processes) {
                $pidFile = Join-Path $target $entry.pidFile
                Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
            }

            # Clear port 3000
            try {
                $owners = Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess | Select-Object -Unique
                foreach ($owner in $owners) {
                    if ($owner -gt 0) { Stop-Process -Id $owner -Force -ErrorAction SilentlyContinue }
                }
            } catch {}

            $processFailCounts = @{}
            Start-Sleep -Seconds 5
        }

        # ─── Check each managed process ─────────────────────────────────
        if ($manifest -and $manifest.processes) {
            foreach ($entry in $manifest.processes) {
                $name = $entry.name

                if (-not (Test-ProcessAlive $entry)) {
                    $pidFile = Join-Path $target $entry.pidFile
                    $hasPidFile = Test-Path $pidFile

                    if ($hasPidFile) {
                        Write-Log "[$name] ALERT: Prozess tot oder Heartbeat eingefroren."
                    } else {
                        Write-Log "[$name] Offline (keine PID-Datei). Starte..."
                    }

                    # Cleanup
                    Kill-ManagedProcess $entry
                    Start-Sleep -Seconds 3

                    # Start
                    Start-ManagedProcess $entry

                    # Post-Restart Verification (60s for bot, 15s for others)
                    $waitSec = if ($name -eq "bot") { 60 } else { 15 }
                    Write-Log "[$name] Warte ${waitSec}s auf Boot-Verifikation..."
                    Start-Sleep -Seconds $waitSec

                    if (Test-ProcessAlive $entry) {
                        $pidInfo = Read-Pid $entry
                        Write-Log "[$name] SUCCESS: Prozess alive (PID $($pidInfo.pid))."
                        $processFailCounts[$name] = 0
                    } else {
                        $fc = if ($processFailCounts.ContainsKey($name)) { $processFailCounts[$name] + 1 } else { 1 }
                        $processFailCounts[$name] = $fc
                        Write-Log "[$name] WARN: Prozess NOT alive nach Restart ($fc/$maxFailsBeforeFullCleanup)."

                        if ($fc -ge $maxFailsBeforeFullCleanup) {
                            Write-Log "[$name] CRITICAL: $maxFailsBeforeFullCleanup Fehlversuche. Full cleanup + extended wait."
                            Kill-ManagedProcess $entry
                            $processFailCounts[$name] = 0
                            Start-Sleep -Seconds 30
                        }
                    }
                }
            }
        }
    } catch {
        Write-Log "Error in Loop: $($_.Exception.Message)"
    }

    $lastLoopTime = Get-Date
    Write-Log "Pulse"
    Start-Sleep -Seconds 60
}
