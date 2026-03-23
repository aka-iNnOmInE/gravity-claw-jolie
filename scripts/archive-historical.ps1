# Script: Historical Archive Manager

$Timestamp = Get-Date -Format "yyyyMMdd_HHmm"
$ArchiveName = "GravityClaw_Archive_$Timestamp"
$SourceDir = "c:\Users\heinz\Desktop\Gravity Claw\save"
$HistoryRoot = "c:\Users\heinz\Desktop\Gravity Claw\save\audit\history"
$TargetDir = "$HistoryRoot\$ArchiveName"

Write-Host "Starting Historical Archival: $ArchiveName"

if (-not (Test-Path $HistoryRoot)) {
    New-Item -ItemType Directory -Path $HistoryRoot -Force | Out-Null
}

if (-not (Test-Path $TargetDir)) {
    New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null
}

$ExcludeList = @("*.mp3", "*.jpg", "*.sqlite-shm", "*.sqlite-wal", "bot.lock")

Write-Host "Copying state files..."
# Simple copy using Get-ChildItem and Foreach to avoid filter complexities
Get-ChildItem -Path "$SourceDir\*" -Exclude $ExcludeList | ForEach-Object {
    Copy-Item -Path $_.FullName -Destination $TargetDir -Recurse -Force
}

Write-Host "Archival complete: $TargetDir"
