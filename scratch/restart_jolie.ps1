# Restart Jolie (V17.4)
$target = "c:\Users\heinz\Desktop\Gravity Claw"

# 1. Kill all Gravity Claw node processes
Write-Host "Stopping all Gravity Claw processes..."
$procs = Get-CimInstance Win32_Process -Filter "name = 'node.exe'" 
foreach ($proc in $procs) {
    if ($proc.CommandLine -and $proc.CommandLine -like "*Gravity Claw*") {
        Write-Host "  Killing PID $($proc.ProcessId)..."
        Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
    }
}

Start-Sleep -Seconds 3

# 2. Reclaim Port 3000
Write-Host "Reclaiming port 3000..."
$owners = Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess
foreach ($owner in ($owners | Select-Object -Unique)) {
    if ($owner -gt 0) {
        Stop-Process -Id $owner -Force -ErrorAction SilentlyContinue
        Write-Host "  Killed port holder PID $owner"
    }
}

Start-Sleep -Seconds 2

# 3. Start bot
Write-Host "Starting Jolie (npm run dev)..."
Start-Process -FilePath "cmd" -ArgumentList "/c npm run dev" -WorkingDirectory $target -WindowStyle Hidden
Write-Host "Done! Jolie is booting up."
