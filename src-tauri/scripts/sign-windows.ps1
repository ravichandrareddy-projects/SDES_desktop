<#
.SYNOPSIS
  Signs SDOES Windows executable(s) and MSI installer with Authenticode (SHA-256 + RFC 3161 timestamp).

.DESCRIPTION
  Reads credentials strictly from environment variables. NEVER hardcode certificates,
  passwords, or signing secrets in scripts or git history.

  Supported modes:
    1. Certificate Store / EV USB Token (recommended):
         $env:WINDOWS_CERT_THUMBPRINT = "<40-char SHA-1 thumbprint>"
    2. PFX File:
         $env:WINDOWS_PFX_PATH     = "C:\secure\path\codesign.pfx"
         $env:WINDOWS_PFX_PASSWORD = "<secret>"

  Optional:
    $env:WINDOWS_TIMESTAMP_URL = "http://timestamp.digicert.com"
    $env:SDOES_MSI_PATH        = "src-tauri\target\release\bundle\msi\SDOES_0.2.0_x64_en-US.msi"
#>

[CmdletBinding()]
param(
  [string[]]$Targets = @()
)

$ErrorActionPreference = "Stop"

$timestampUrl = if ($env:WINDOWS_TIMESTAMP_URL) { $env:WINDOWS_TIMESTAMP_URL } else { "http://timestamp.digicert.com" }

$signtool = Get-ChildItem "C:\Program Files (x86)\Windows Kits\10\bin" -Filter "signtool.exe" -Recurse -ErrorAction SilentlyContinue |
  Where-Object { $_.FullName -match '\\x64\\signtool\.exe$' } |
  Sort-Object FullName -Descending |
  Select-Object -First 1 -ExpandProperty FullName

if (-not $signtool) {
  throw "signtool.exe (x64) not found under Windows Kits\10\bin. Install the Windows 10/11 SDK."
}
Write-Host "Using signtool: $signtool"

$useThumbprint = [bool]($env:WINDOWS_CERT_THUMBPRINT -and $env:WINDOWS_CERT_THUMBPRINT.Trim().Length -gt 0)
$usePfx = [bool]($env:WINDOWS_PFX_PATH -and $env:WINDOWS_PFX_PATH.Trim().Length -gt 0)

if (-not $useThumbprint -and -not $usePfx) {
  throw "No signing certificate configured. Set WINDOWS_CERT_THUMBPRINT or WINDOWS_PFX_PATH + WINDOWS_PFX_PASSWORD."
}

if ($usePfx -and -not (Test-Path $env:WINDOWS_PFX_PATH)) {
  throw "PFX file not found at WINDOWS_PFX_PATH."
}

if ($Targets.Count -eq 0) {
  $repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
  $releaseDir = Join-Path $repoRoot "src-tauri\target\release"
  $msiDir = Join-Path $releaseDir "bundle\msi"

  $exeList = @()
  foreach ($binName in @("tauri-app.exe", "tauri_app_lib.dll")) {
    $binPath = Join-Path $releaseDir $binName
    if (Test-Path $binPath) { $exeList += $binPath }
  }

  $msiList = @()
  if ($env:SDOES_MSI_PATH -and (Test-Path $env:SDOES_MSI_PATH)) {
    $msiList += (Resolve-Path $env:SDOES_MSI_PATH).Path
  } elseif (Test-Path $msiDir) {
    $msiList += (Get-ChildItem $msiDir -Filter "*.msi" | Select-Object -ExpandProperty FullName)
  }

  $Targets = @($exeList + $msiList)
}

if ($Targets.Count -eq 0) {
  throw "No .exe or .msi targets found to sign."
}

foreach ($file in $Targets) {
  if (-not (Test-Path $file)) {
    throw "Target file missing: $file"
  }
  Write-Host "Signing: $file"

  if ($useThumbprint) {
    & $signtool sign /sha1 $env:WINDOWS_CERT_THUMBPRINT.Trim() /fd SHA256 /tr $timestampUrl /td SHA256 /d "SDOES" /du "https://sdoes.indevs.in/" $file
  } else {
    $args = @("sign", "/f", $env:WINDOWS_PFX_PATH.Trim(), "/fd", "SHA256", "/tr", $timestampUrl, "/td", "SHA256", "/d", "SDOES", "/du", "https://sdoes.indevs.in/")
    if ($env:WINDOWS_PFX_PASSWORD) {
      $args += @("/p", $env:WINDOWS_PFX_PASSWORD)
    }
    $args += $file
    & $signtool @args
  }

  if ($LASTEXITCODE -ne 0) {
    throw "signtool sign failed (exit $LASTEXITCODE) for $file"
  }

  Write-Host "Verifying: $file"
  & $signtool verify /pa /all /v $file
  if ($LASTEXITCODE -ne 0) {
    throw "signtool verify failed (exit $LASTEXITCODE) for $file"
  }
}

Write-Host "All targets signed and verified successfully."
