# Syncs the single master Firebase config file into both SDES Desktop (Windows/Linux) and SDES Mobile (Android)
$ErrorActionPreference = "Stop"
$source = "c:\Users\Admin\Desktop\SDES\sdes_firebase_config.json"
$desktopTarget = "c:\Users\Admin\Desktop\SDES\sdes_tm_yes\src\lib\firebaseConfig.json"
$mobileTarget = "c:\Users\Admin\Desktop\SDES\SDES_mobile\assets\firebase_config.json"

if (-not (Test-Path $source)) {
    Write-Error "Master config not found at $source"
    exit 1
}

$json = Get-Content $source -Raw | ConvertFrom-Json
if ([string]::IsNullOrWhiteSpace($json.apiKey) -or [string]::IsNullOrWhiteSpace($json.projectId)) {
    Write-Warning "apiKey or projectId is still blank in $source. Copying template anyway — fill in your Firebase keys and re-run this script."
}

Copy-Item -Path $source -Destination $desktopTarget -Force
Copy-Item -Path $source -Destination $mobileTarget -Force

Write-Host "Synced Firebase config to:" -ForegroundColor Green
Write-Host "  Desktop: $desktopTarget"
Write-Host "  Mobile:  $mobileTarget"
