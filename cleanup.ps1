# Emergency Cleanup Script
$target = "c:/Users/heinz/Desktop/Gravity Claw"
$myPid = $pid
$botLock = "$target/save/bot.lock"
$guardianLog = "$target/save/audit/guardian.log"

Write-Host "Starting Emergency Cleanup..."

# 1. Kill all Node processes (Bot & Dashboard)
Write-Host "Killing all node.exe processes..."
Get-Process -Name node -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

# 2. Kill all PowerShell processes EXCEPT myself
Write-Host "Killing other powershell.exe processes..."
Get-Process -Name powershell -ErrorAction SilentlyContinue | Where-Object { $_.Id -ne $myPid } | Stop-Process -Force -ErrorAction SilentlyContinue

# 3. Clear Locks & Logs
Write-Host "Clearing bot.lock and guardian.log..."
if (Test-Path $botLock) { Remove-Item -Force $botLock }
if (Test-Path $guardianLog) { 
    # Reset file to UTF8
    "[" + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + "] [SYSTEM] Log Reset (Cleanup)" | Out-File -FilePath $guardianLog -Encoding UTF8 -Force
}

Write-Host "Cleanup complete."
