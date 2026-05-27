# Project Gravity Claw - Guardian V24.0
# ======================================
# Fixes gegenüber V8.5:
# - Standby-Erkennung (Zeitlücke > 120s = aggressives Cleanup)
# - Post-Restart-Verifikation (prüft ob Bot TATSÄCHLICH läuft)
# - Zombie-Prevention (alle Projekt-Nodes vor Restart killen)
# - Produktion: node dist/index.js statt npm run dev (kein tsx watch PID-Wechsel)
# - Restart-Zähler mit Eskalation nach 3 Fehlversuchen

$target = "c:/Users/heinz/Desktop/Gravity Claw"
$log = "$target/save/audit/guardian.log"
$lock = "$target/save/bot.lock"
$myPid = $pid
$failCount = 0
$maxFailsBeforeFullCleanup = 3
$lastLoopTime = Get-Date

function Write-Log([string]$msg) {
    try {
        $t = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
        "[$t] [GUARDIAN] $msg" | Out-File -FilePath $log -Append -Encoding UTF8 -ErrorAction SilentlyContinue
    } catch {
        # Fallback if log is locked
    }
}

# 🛡️ Singleton Check V23.0 (Parent-aware)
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

Write-Log "Guardian V24.0 gestartet (Standby-Aware, Post-Restart-Verify, Zombie-Prevention)"

# ─── Helper: Kill all Gravity-Claw node processes ───────────────────────────
function Kill-AllProjectNodes {
    try {
        # Try via CIM first (can see CommandLine)
        $projectNodes = Get-CimInstance Win32_Process -Filter "name = 'node.exe'" | Where-Object {
            $_.CommandLine -like "*Gravity*" -or $_.CommandLine -like "*dist/index*" -or $_.CommandLine -like "*dist\index*" -or $_.CommandLine -like "*tsx*"
        }
        if ($projectNodes) {
            $count = ($projectNodes | Measure-Object).Count
            Write-Log "Killing $count project node processes..."
            $projectNodes | ForEach-Object {
                Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
            }
            Start-Sleep -Seconds 3
        }
    } catch {
        Write-Log "Error in Kill-AllProjectNodes: $($_.Exception.Message)"
    }
}

# ─── Helper: Port Liberator (v12.3) ─────────────────────────────────────────
function Reclaim-Port([int]$p) {
    try {
        $owners = Get-NetTCPConnection -LocalPort $p -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess
        if ($owners) {
            $uniqueOwners = $owners | Select-Object -Unique
            foreach ($owner in $uniqueOwners) {
                if ($owner -gt 0) {
                    $proc = Get-Process -Id $owner -ErrorAction SilentlyContinue
                    $name = if ($proc) { $proc.ProcessName } else { "Unknown" }
                    Write-Log "Liberating Port $p (Killing PID $owner - $name)..."
                    Stop-Process -Id $owner -Force -ErrorAction SilentlyContinue
                }
            }
            Start-Sleep -Seconds 2
        }
    } catch {
        Write-Log "Error reclaiming port ${p}: $($_.Exception.Message)"
    }
}

# ─── Helper: Verify bot is actually running after restart ────────────────────
function Test-BotAlive {
    if (-not (Test-Path $lock)) { return $false }
    try {
        $content = Get-Content $lock -Raw -ErrorAction Stop
        $data = $content.Trim() | ConvertFrom-Json -ErrorAction Stop
        if ($data -and $data.pid -gt 0) {
            $p = Get-Process -Id $data.pid -ErrorAction SilentlyContinue
            if ($p) {
                # Extra check: heartbeat must be recent (< 120s)
                $now = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
                $age = $now - $data.heartbeat
                if ($age -lt 120000) {
                    return $true
                } else {
                    Write-Log "Bot PID $($data.pid) exists but heartbeat stale (${age}ms old)"
                    return $false
                }
            }
        }
    } catch {
        Write-Log "Test-BotAlive parse error: $($_.Exception.Message)"
    }
    return $false
}

# ─── Main Loop ──────────────────────────────────────────────────────────────
while ($true) {
    try {
        $now = Get-Date
        $gapSeconds = ($now - $lastLoopTime).TotalSeconds

        # ─── Standby-Detection ──────────────────────────────────────────
        if ($gapSeconds -gt 120) {
            Write-Log "STANDBY DETECTED (gap: $([math]::Round($gapSeconds))s). Performing full cleanup..."
            Kill-AllProjectNodes
            Reclaim-Port 3000
            Remove-Item $lock -Force -ErrorAction SilentlyContinue
            $failCount = 0
            Start-Sleep -Seconds 5
        }

        $lastLoopTime = $now
        $shouldRestart = $false

        # ─── Check if bot is alive ──────────────────────────────────────
        if (Test-Path $lock) {
            $content = Get-Content $lock -Raw -ErrorAction SilentlyContinue
            if ($content) {
                try {
                    $data = $content.Trim() | ConvertFrom-Json -ErrorAction Stop
                    if ($data -and $data.pid -gt 0) {
                        $p = Get-Process -Id $data.pid -ErrorAction SilentlyContinue
                        if (-not $p) {
                            Write-Log "ALERT: Bot PID $($data.pid) missing!"
                            $shouldRestart = $true
                        } else {
                            # Process exists - check heartbeat freshness
                            $nowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
                            $ageMs = $nowMs - $data.heartbeat
                            if ($ageMs -gt 120000) {
                                Write-Log "ALERT: Bot PID $($data.pid) alive but heartbeat frozen (${ageMs}ms)"
                                $shouldRestart = $true
                            }
                        }
                    }
                } catch {
                    Write-Log "Lock-File corrupt. Forcing restart..."
                    $shouldRestart = $true
                }
            }
        } else {
            # No lock file - check if any Gravity Claw node is running
            $projectNodes = Get-CimInstance Win32_Process -Filter "name = 'node.exe'" | Where-Object {
                $_.CommandLine -like "*Gravity*" -or $_.CommandLine -like "*dist/index*" -or $_.CommandLine -like "*dist\index*"
            }
            if (-not $projectNodes) {
                Write-Log "Bot offline (no lock, no process). Starting..."
                $shouldRestart = $true
            } else {
                Write-Log "Bot running without lock file. Waiting for lock..."
            }
        }

        # ─── Restart Logic ──────────────────────────────────────────────
        if ($shouldRestart) {
            # ZOMBIE PREVENTION: Kill ALL existing project nodes before starting a new one
            Kill-AllProjectNodes
            Reclaim-Port 3000
            Remove-Item $lock -Force -ErrorAction SilentlyContinue

            Start-Sleep -Seconds 3

            Write-Log "Starting bot: node dist/index.js"
            Start-Process -FilePath "node" -ArgumentList "dist/index.js" -WorkingDirectory $target -WindowStyle Hidden
            
            # POST-RESTART VERIFICATION: Wait 30s, then check if bot actually started
            Write-Log "Waiting 30s for boot verification..."
            Start-Sleep -Seconds 30

            if (Test-BotAlive) {
                $lockContent = Get-Content $lock -Raw | ConvertFrom-Json
                Write-Log "SUCCESS: Bot alive and verified (PID $($lockContent.pid))"
                $failCount = 0
            } else {
                $failCount++
                Write-Log "WARN: Bot did NOT come alive after restart ($failCount/$maxFailsBeforeFullCleanup)"
                
                if ($failCount -ge $maxFailsBeforeFullCleanup) {
                    Write-Log "CRITICAL: $maxFailsBeforeFullCleanup consecutive failures. Full cleanup + extended wait..."
                    Kill-AllProjectNodes
                    Reclaim-Port 3000
                    Remove-Item $lock -Force -ErrorAction SilentlyContinue
                    $failCount = 0
                    Start-Sleep -Seconds 30
                }
            }

            # Skip the normal 60s sleep - we already waited 30s for verification
            $lastLoopTime = Get-Date
            Start-Sleep -Seconds 30
            continue
        }
    } catch {
        Write-Log "Error in Loop: $($_.Exception.Message)"
    }

    Write-Log "Pulse"
    Start-Sleep -Seconds 60
}
