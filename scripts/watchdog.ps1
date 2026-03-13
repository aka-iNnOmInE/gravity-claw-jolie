# Jolie Watchdog (Windows Version)
# Run this via Task Scheduler

$healthUrl = "http://localhost:3000/health"
$projectDir = Get-Location

Write-Host "[$(Get-Date)] Checking Jolie health..."
try {
    $response = Invoke-WebRequest -Uri $healthUrl -Method Get -TimeoutSec 5
    if ($response.StatusCode -eq 200) {
        Write-Host "✅ Jolie is fine."
        exit 0
    }
} catch {
    Write-Host "⚠️ Jolie is down or frozen! Restarting..."
    
    # Kill existing node processes
    Stop-Process -Name "node" -Force -ErrorAction SilentlyContinue
    
    # Wait a moment
    Start-Sleep -Seconds 2
    
    # Restart (Assumes execution from project root)
    # Using Start-Process to run it in a new window or detached
    Start-Process -FilePath "powershell.exe" -ArgumentList "-NoExit", "-Command", "npx tsx src/index.ts" -WorkingDirectory $projectDir
    
    Write-Host "🚀 Restarted Jolie in a new process."
}
