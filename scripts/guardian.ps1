# Project Gravity Claw - Guardian (Ultra-Resilient Singleton)
# Version: v8.5.0 - Multi-Port Liberator & Robust Singleton
$target = "c:/Users/heinz/Desktop/Gravity Claw"
$log = "$target/save/audit/guardian.log"
$lock = "$target/save/bot.lock"
$myPid = $pid

function Write-Log([string]$msg) {
    try {
        $t = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
        "[$t] [GUARDIAN] $msg" | Out-File -FilePath $log -Append -Encoding UTF8 -ErrorAction SilentlyContinue
    } catch {
        # Fallback if log is locked
    }
}

# 🛡️ Singleton Check: Kill other guardians for THIS target (V23.0 - Parent-aware)
try {
    $currentPid = $pid
    # Also protect our parent process (the Start-Process launcher)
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

Write-Log "Sentinel Reborn (v8.5 - Multi-Port Liberator)"

# ─── Helper: Port Liberator (v12.3 - Aggressive Multi-Scan) ────────────────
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

while ($true) {
    try {
        $shouldRestart = $false
        if (Test-Path $lock) {
            $content = Get-Content $lock -Raw -ErrorAction SilentlyContinue
            if ($content) {
                try {
                    $data = $content.Trim() | ConvertFrom-Json -ErrorAction Stop
                    if ($data -and $data.pid -gt 0) {
                        $p = Get-Process -Id $data.pid -ErrorAction SilentlyContinue
                        if (-not $p) {
                            Write-Log "ALERT: Bot PID $($data.pid) missing! Restarting..."
                            $shouldRestart = $true
                        }
                    }
                } catch {
                    Write-Log "Lock-File corrupt. Checking process state directly..."
                }
            }
        } else {
            $nodes = Get-CimInstance Win32_Process -Filter "name = 'node.exe'" | Where-Object { $_.CommandLine -like "*$target*" }
            if (-not $nodes) {
                Write-Log "Bot seems offline (Path Scan). Starting..."
                $shouldRestart = $true
            }
        }

        if ($shouldRestart) {
            Reclaim-Port 3000
            Start-Process -FilePath "cmd" -ArgumentList "/c npm run dev" -WorkingDirectory $target -WindowStyle Hidden
            Start-Sleep -Seconds 60
        }
    } catch {
        Write-Log "Error in Loop: $($_.Exception.Message)"
    }
    
    Write-Log "Pulse"
    Start-Sleep -Seconds 60
}
