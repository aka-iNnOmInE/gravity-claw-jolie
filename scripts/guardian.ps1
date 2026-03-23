# 🛡️ The Silent Sentinel: Jolie Watchdog Service

$TargetPath = "c:\Users\heinz\Desktop\Gravity Claw"
$LockFile = "$TargetPath\save\bot.lock"
$LogFile = "$TargetPath\save\audit\guardian.log"

function Write-GuardianLog($Message) {
    $Timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    "[$Timestamp] [GUARDIAN] $Message" | Out-File -FilePath $LogFile -Append -Encoding UTF8
}

Write-GuardianLog "Sentinel starting... Monitoring Jolie."

while ($true) {
    # 1. Check Main Bot (Node Process)
    $Process = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -like "*$TargetPath*" }
    
    if (-not $Process) {
        Write-GuardianLog "⚠️ Jolie (Node) is NOT running! Initiating rescue..."
        if (Test-Path $LockFile) { Remove-Item $LockFile -Force }
        Start-Process -FilePath "cmd" -ArgumentList "/c npm run dev" -WorkingDirectory $TargetPath -WindowStyle Hidden
        Write-GuardianLog "✅ Node Rescue complete."
    }

    # 2. Check VoIP Sidecar (Port 6005)
    $TcpCheck = Test-NetConnection -ComputerName "127.0.0.1" -Port 6005 -InformationLevel Quiet
    if (-not $TcpCheck.TcpTestSucceeded) {
        Write-GuardianLog "⚠️ VoIP Sidecar (Port 6005) is NOT responding! (Logic Check)"
    }

    # 3. Check System Load
    try {
        $OS = Get-CimInstance Win32_OperatingSystem
        $FreeMem = $OS.FreePhysicalMemory / 1MB
        $TotalMem = $OS.TotalVisibleMemorySize / 1MB
        $MemUsage = 100 - ($FreeMem / $TotalMem * 100)
        
        $CPU = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
        
        if ($MemUsage -gt 90 -or $CPU -gt 90) {
            Write-GuardianLog "⚠️ [PERF] High System Load detected! CPU: $($CPU.ToString('F1'))%, RAM: $($MemUsage.ToString('F1'))% ($($FreeMem.ToString('F1')) GB free)"
        }
    } catch {
        Write-GuardianLog "⚠️ [PERF] Failed to poll system load: $_"
    }
    
    Start-Sleep -Seconds 60
}
