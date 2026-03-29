# Jolie Watchdog Service (V2.1)
# Technical Monitor for Silent Hangs

$TargetPath = "c:\Users\heinz\Desktop\Gravity Claw"
$LockFile = "$TargetPath\save\bot.lock"
$DiagLog = "$TargetPath\save\diagnostics.log"
$GuardianLog = "$TargetPath\save\audit\guardian.log"
$RecoveryFlag = "$TargetPath\save\recovery_event.json"

# Thresholds (Seconds)
$HeartbeatThreshold = 300 # 5 Minutes
$LogStagnationThreshold = 900 # 15 Minutes
$StartupGracePeriod = 900 # 15 Minutes (Ignore stagnation during warm-up)

$LastStartTimestamp = [DateTimeOffset]::Now.ToUnixTimeSeconds()

function Write-GuardianLog {
    param([string]$Message)
    $Timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $Entry = "[$Timestamp] [GUARDIAN] $Message"
    Write-Output $Entry
    $Entry | Out-File -FilePath $GuardianLog -Append -Encoding UTF8
}

function Show-Notification {
    param([string]$Message)
    try {
        Add-Type -AssemblyName System.Windows.Forms
        $global:notification = New-Object System.Windows.Forms.NotifyIcon
        $path = (Get-Process -id $pid).Path
        $global:notification.Icon = [System.Drawing.Icon]::ExtractAssociatedIcon($path)
        $global:notification.BalloonTipIcon = [System.Drawing.Icon]::ExtractAssociatedIcon($path)
        $global:notification.BalloonTipText = $Message
        $global:notification.BalloonTipTitle = "Gravity Claw (Jolie) Guard"
        $global:notification.Visible = $true
        $global:notification.ShowBalloonTip(5000)
    } catch {}
}

Write-GuardianLog "Sentinel starting... Monitoring Heartbeat and Trace-Activity."

while ($true) {
    $RestartRequired = $false
    $Reason = ""
    $NowSec = [DateTimeOffset]::Now.ToUnixTimeSeconds()
    $Uptime = $NowSec - $LastStartTimestamp

    # 1. Instance Census (Gegenstrategie)
    # Checks for multi-instance process explosions
    $Processes = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -like "*$TargetPath*" }
    
    if ($Processes.Count -gt 1) {
        $RestartRequired = $true
        $Reason = "Multi-Instance Explosion ($($Processes.Count) clones)"
    } elseif (-not $Processes) {
        $RestartRequired = $true
        $Reason = "Process missing"
    } else {
        # 2. Check Heartbeat (bot.lock)
        if (Test-Path $LockFile) {
            try {
                $Content = Get-Content $LockFile -Raw
                $LockData = $Content | ConvertFrom-Json
                $LastHeartbeatMs = $LockData.heartbeat
                $NowMs = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
                $AgeSec = ($NowMs - $LastHeartbeatMs) / 1000
                
                if ($AgeSec -gt $HeartbeatThreshold) {
                    $RestartRequired = $true
                    $Reason = "Stale heartbeat ($([Math]::Round($AgeSec))s)"
                }
            } catch {
                Write-GuardianLog "Warning: Failed to parse lock file."
                $RestartRequired = $true
                $Reason = "Lock file corruption"
            }
        } else {
            $RestartRequired = $true
            $Reason = "Lock file missing"
        }

        # 3. Check Log Stagnation (diagnostics.log)
        # 🛡️ ONLY CHECK IF UPTIME > GRACE PERIOD
        if ((-not $RestartRequired) -and ($Uptime -gt $StartupGracePeriod) -and (Test-Path $DiagLog)) {
            $LastLogWrite = (Get-Item $DiagLog).LastWriteTime
            $LogAgeSec = (New-TimeSpan -Start $LastLogWrite -End (Get-Date)).TotalSeconds
            
            if ($LogAgeSec -gt $LogStagnationThreshold) {
                $RestartRequired = $true
                $Reason = "Log stagnation ($([Math]::Round($LogAgeSec))s)"
            }
        }
    }

    # Recovery Routine
    if ($RestartRequired) {
        Write-GuardianLog "ALERT: $Reason! Initiating recovery..."
        
        # 🧹 HARD PURGE: Kill ALL node processes associated with this workspace
        $ToKill = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -like "*$TargetPath*" }
        foreach ($p in $ToKill) {
            Write-GuardianLog "Stopping zombie PID $($p.ProcessId)..."
            Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
        }

        if (Test-Path $LockFile) { Remove-Item $LockFile -Force }

        # Drop Recovery Flag
        $Flag = @{
            timestamp = (Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ")
            reason = $Reason
            uptime = $Uptime
        }
        $Flag | ConvertTo-Json | Out-File -FilePath $RecoveryFlag -Encoding UTF8

        Show-Notification "ALERT: $Reason! Restarting Jolie..."
        Write-GuardianLog "Restarting Jolie..."
        $LastStartTimestamp = [DateTimeOffset]::Now.ToUnixTimeSeconds()
        Start-Process -FilePath "cmd" -ArgumentList "/c npm run dev" -WorkingDirectory $TargetPath -WindowStyle Hidden
        
        Start-Sleep -Seconds 60
    }

    Start-Sleep -Seconds 60
}
