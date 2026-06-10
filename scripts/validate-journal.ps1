# Journal Continuity Validator
# Path: c:\Users\heinz\Desktop\Gravity Claw\scripts\validate-journal.ps1

$journalPath = "c:\Users\heinz\Desktop\Gravity Claw\save\audit\communication_journal.md"

if (-not (Test-Path $journalPath)) {
    Write-Error "Journal file not found at $journalPath"
    exit 1
}

$content = Get-Content $journalPath
$refs = $content | Select-String -Pattern "^### \[Ref: #v(\d)\.(\d{4})\]"

$lastMajor = -1
$lastMinor = -1
$foundGaps = $false

foreach ($match in $refs) {
    if ($match.Matches.Groups.Count -ge 3) {
        $major = [int]$match.Matches.Groups[1].Value
        $minor = [int]$match.Matches.Groups[2].Value

        if ($lastMajor -ne -1) {
            # Check for gaps within the same major version
            if ($major -eq $lastMajor) {
                if ($minor -ne ($lastMinor + 1)) {
                    Write-Host "⚠️ GAP DETECTED: Between #v$lastMajor.$(( $lastMinor ).ToString('0000')) and #v$major.$(( $minor ).ToString('0000'))" -ForegroundColor Red
                    $foundGaps = $true
                }
            }
            # Check for major version jumps (v1.last to v2.0001)
            elseif ($major -eq ($lastMajor + 1)) {
                if ($minor -ne 1) {
                    Write-Host "⚠️ VERSION JUMP ERROR: #v$major does not start with .0001 (Found #v$major.$(( $minor ).ToString('0000')))" -ForegroundColor Yellow
                    $foundGaps = $true
                }
            }
        }

        $lastMajor = $major
        $lastMinor = $minor
    }
}

if (-not $foundGaps) {
    Write-Host "✅ Journal continuity verified. No gaps found." -ForegroundColor Green
} else {
    exit 1
}
