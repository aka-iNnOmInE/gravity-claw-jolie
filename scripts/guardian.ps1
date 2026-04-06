# Project Gravity Claw - Guardian (Ultra-Resilient Singleton)
$target = "c:/Users/heinz/Desktop/Gravity Claw"
$log = "$target/save/audit/guardian.log"
$lock = "$target/save/bot.lock"
$myPid = $pid

function Write-Log([string]$msg) {
    $t = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    "[$t] [GUARDIAN] $msg" | Out-File -FilePath $log -Append -Encoding UTF8
}

# 🛡️ Singleton Check: Kill other guardians for THIS target
$others = Get-CimInstance Win32_Process -Filter "name = 'powershell.exe'" | Where-Object { 
    $_.CommandLine -like "*guardian.ps1*" -and $_.ProcessId -ne $myPid 
}
if ($others) {
    Write-Host "🛡️ Found redundant Guardians. Terminating..."
    $others | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 2
}

Write-Log "Sentinel Reborn (v7.8.0 - Singleton)"

while ($true) {
    try {
        if (Test-Path $lock) {
            # 🛡️ Safe JSON parsing with fallback
            $content = Get-Content $lock -Raw -ErrorAction SilentlyContinue
            if ($content) {
                $data = $content | ConvertFrom-Json -ErrorAction SilentlyContinue
                if ($data -and $data.pid -gt 0) {
                    $p = Get-Process -Id $data.pid -ErrorAction SilentlyContinue
                    if (-not $p) {
                        Write-Log "ALERT: Bot PID $($data.pid) missing! Restarting Jolie..."
                        Start-Process -FilePath "cmd" -ArgumentList "/c npm run dev" -WorkingDirectory $target -WindowStyle Hidden
                        Start-Sleep -Seconds 60
                    }
                }
            }
        } else {
            # No lock file? Bot might have crashed without lock cleanup
            Write-Log "No bot.lock found. Checking if node is running..."
            $node = Get-Process -Name node -ErrorAction SilentlyContinue
            if (-not $node) {
                Write-Log "Bot seems offline. Starting..."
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
