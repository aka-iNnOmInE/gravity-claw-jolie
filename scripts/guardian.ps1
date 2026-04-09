# Project Gravity Claw - Guardian (Ultra-Resilient Singleton)
# Version: v8.4.0 - Anti-Zombie & Path-Aware Deep Scan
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

# 🛡️ Singleton Check: Kill other guardians for THIS target
try {
    $others = Get-CimInstance Win32_Process -Filter "name = 'powershell.exe'" | Where-Object { 
        $_.CommandLine -like "*guardian.ps1*" -and $_.ProcessId -ne $myPid 
    }
    if ($others) {
        Write-Host "🛡️ Found redundant Guardians. Terminating..."
        $others | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
        Start-Sleep -Seconds 2
    }
} catch {
    Write-Log "Error in Singleton-Check: $($_.Exception.Message)"
}

Write-Log "Sentinel Reborn (v8.4.0 - Deep Scan)"

while ($true) {
    try {
        if (Test-Path $lock) {
            $content = Get-Content $lock -Raw -ErrorAction SilentlyContinue
            if ($content) {
                # 🛡️ Robust JSON parsing
                try {
                    $jsonContent = $content.Trim()
                    $data = $jsonContent | ConvertFrom-Json -ErrorAction Stop
                    if ($data -and $data.pid -gt 0) {
                        $p = Get-Process -Id $data.pid -ErrorAction SilentlyContinue
                        if (-not $p) {
                            Write-Log "ALERT: Bot PID $($data.pid) missing (PID lock)! Restarting Jolie..."
                            Start-Process -FilePath "cmd" -ArgumentList "/c npm run dev" -WorkingDirectory $target -WindowStyle Hidden
                            Start-Sleep -Seconds 60
                        }
                    }
                } catch {
                    Write-Log "Lock-File corrupt. Checking process state directly..."
                }
            }
        } else {
            # 🛡️ [V8.4] Deep Scan: Check specifically for node processes in THIS target path
            $nodes = Get-CimInstance Win32_Process -Filter "name = 'node.exe'" | Where-Object { 
                $_.CommandLine -like "*$target*" 
            }
            
            if (-not $nodes) {
                Write-Log "Bot seems offline (Path Scan). Starting..."
                Start-Process -FilePath "cmd" -ArgumentList "/c npm run dev" -WorkingDirectory $target -WindowStyle Hidden
                Start-Sleep -Seconds 60
            }
        }
    } catch {
        Write-Log "Error in Loop: $($_.Exception.Message)"
    }
    
    Write-Log "Pulse"
    Start-Sleep -Seconds 60
}
