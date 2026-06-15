Add-Type -AssemblyName System.Drawing

# Map of AppID to user-friendly Start Menu name
$startApps = @{}
try {
    Get-StartApps | ForEach-Object {
        $startApps[$_.AppID.ToLower()] = $_.Name
    }
} catch {}

function Get-IconBase64($path) {
    if (-not $path) { return $null }
    $path = $path.Replace('"', '').Split(',')[0].Trim()
    $path = [System.Environment]::ExpandEnvironmentVariables($path)
    try {
        if (Test-Path $path -PathType Leaf -ErrorAction SilentlyContinue) {
            $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($path)
            if ($icon) {
                $bitmap = $icon.ToBitmap()
                $ms = New-Object System.IO.MemoryStream
                $bitmap.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
                $bytes = $ms.ToArray()
                $bitmap.Dispose()
                $icon.Dispose()
                $ms.Dispose()
                return [Convert]::ToBase64String($bytes)
            }
        }
    } catch {}
    return $null
}

function Find-ExePath($installPath, $displayIcon, $uninstallString, $displayName) {
    if ($displayIcon) {
        $clean = $displayIcon.Replace('"', '').Split(',')[0].Trim()
        $clean = [System.Environment]::ExpandEnvironmentVariables($clean)
        try {
            if (Test-Path $clean -PathType Leaf -ErrorAction SilentlyContinue) {
                if ($clean.EndsWith(".exe") -or $clean.EndsWith(".ico")) {
                    return $clean
                }
            }
        } catch {}
    }
    if ($uninstallString) {
        $clean = $uninstallString.Replace('"', '').Split(',')[0].Trim()
        if ($clean -match '^.*\.exe') {
            $clean = $Matches[0]
            $clean = [System.Environment]::ExpandEnvironmentVariables($clean)
            try {
                if (Test-Path $clean -PathType Leaf -ErrorAction SilentlyContinue) {
                    return $clean
                }
            } catch {}
        }
    }
    if ($installPath) {
        $installPath = [System.Environment]::ExpandEnvironmentVariables($installPath)
        try {
            if (Test-Path $installPath -PathType Container -ErrorAction SilentlyContinue) {
                $cleanName = $displayName -replace '[^a-zA-Z0-9]', ''
                $files = Get-ChildItem -Path $installPath -Filter "*.exe" -File -Recurse -ErrorAction SilentlyContinue
                if ($files) {
                    $best = $files | Where-Object { $_.BaseName -replace '[^a-zA-Z0-9]', '' -like "*$cleanName*" } | Select-Object -First 1
                    if ($best) { return $best.FullName }
                    $best = $files | Sort-Object -Descending -Property Length | Select-Object -First 1
                    if ($best) { return $best.FullName }
                }
            }
        } catch {}
    }
    return $null
}

function Get-UwpLogoBase64($installLoc, $relativeLogoPath) {
    if (-not $relativeLogoPath) { return $null }
    $relativeLogoPath = $relativeLogoPath.Trim()
    if ($relativeLogoPath -like "ms-resource:*") { return $null }
    $relativeLogoPath = $relativeLogoPath -replace '\\', '/'
    $fullLogoPath = [System.IO.Path]::Combine($installLoc, $relativeLogoPath)
    
    try {
        if (Test-Path $fullLogoPath -PathType Leaf -ErrorAction SilentlyContinue) {
            $bytes = [System.IO.File]::ReadAllBytes($fullLogoPath)
            return [Convert]::ToBase64String($bytes)
        }
    } catch {}

    $dir = [System.IO.Path]::GetDirectoryName($fullLogoPath)
    $fileName = [System.IO.Path]::GetFileNameWithoutExtension($fullLogoPath)
    $ext = [System.IO.Path]::GetExtension($fullLogoPath)
    if (-not $ext) { $ext = ".png" }

    try {
        if (Test-Path $dir -PathType Container -ErrorAction SilentlyContinue) {
            $files = Get-ChildItem -Path $dir -Filter "$fileName*$ext" -File -ErrorAction SilentlyContinue
            if ($files) {
                $preferred = $files | Where-Object { $_.Name -like "*scale-200*" -or $_.Name -like "*scale-150*" -or $_.Name -like "*scale-100*" -or $_.Name -like "*targetsize-48*" -or $_.Name -like "*targetsize-32*" -or $_.Name -like "*targetsize-256*" }
                if (-not $preferred) { $preferred = $files }
                $bestFile = $preferred | Sort-Object -Descending -Property Length | Select-Object -First 1
                if ($bestFile) {
                    $bytes = [System.IO.File]::ReadAllBytes($bestFile.FullName)
                    return [Convert]::ToBase64String($bytes)
                }
            }
        }
    } catch {}
    return $null
}

$apps = @{}

# 1. SCAN REGISTRY
$roots = @(
    @("HKLM", "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
    @("HKLM", "SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
    @("HKCU", "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall")
)

foreach ($root in $roots) {
    $hive = $root[0]
    $path = $root[1]
    $regPath = "$($hive):\$($path)"
    try {
        if (Test-Path $regPath -ErrorAction SilentlyContinue) {
            Get-ChildItem -Path $regPath -ErrorAction SilentlyContinue | ForEach-Object {
                $key = $_
                $displayName = $key.GetValue("DisplayName")
                if ($displayName -and $displayName.Trim() -ne "") {
                    $systemComponent = $key.GetValue("SystemComponent")
                    if ($systemComponent -eq 1) { return }
                    
                    $installPath = $key.GetValue("InstallLocation")
                    $displayIcon = $key.GetValue("DisplayIcon")
                    $uninstallString = $key.GetValue("UninstallString")
                    $publisher = $key.GetValue("Publisher")
                    
                    # Deduce category
                    $pubLower = if ($publisher) { $publisher.ToLower() } else { "" }
                    $nameLower = $displayName.ToLower()
                    $category = "application"
                    if ($pubLower -like "*microsoft*" -or $nameLower -like "*windows*" -or $nameLower -like "*update*") {
                        $category = "system"
                    } elseif ($nameLower -like "*game*" -or $pubLower -like "*steam*") {
                        $category = "game"
                    } elseif ($nameLower -like "*driver*" -or $nameLower -like "*redistributable*") {
                        $category = "utility"
                    }
                    
                    $exePath = Find-ExePath $installPath $displayIcon $uninstallString $displayName
                    $exeName = $null
                    if ($exePath) {
                        $exeName = [System.IO.Path]::GetFileName($exePath)
                    }
                    
                    if (-not $exeName) {
                        $slug = $displayName -replace '[^a-zA-Z0-9]', ''
                        if ($slug.Length -gt 32) { $slug = $slug.Substring(0, 32) }
                        if ($slug -ne "") { $exeName = "$($slug.ToLower()).exe" }
                    }
                    
                    if ($exeName) {
                        $iconBase64 = $null
                        if ($exePath) {
                            $iconBase64 = Get-IconBase64 $exePath
                        }
                        
                        $appKey = "$($displayName.ToLower())|$($exeName.ToLower())"
                        if (-not $apps.ContainsKey($appKey)) {
                            $apps[$appKey] = [PSCustomObject]@{
                                displayName = $displayName
                                exeName = $exeName
                                installPath = $installPath
                                category = $category
                                iconBase64 = $iconBase64
                            }
                        }
                    }
                }
            }
        }
    } catch {}
}

# 2. SCAN UWP/STORE APPS
try {
    Get-AppxPackage | ForEach-Object {
        $pkg = $_
        $installLoc = $pkg.InstallLocation
        if ($installLoc) {
            try {
                if (Test-Path $installLoc -ErrorAction SilentlyContinue) {
                    $manifestPath = [System.IO.Path]::Combine($installLoc, "AppxManifest.xml")
                    if (Test-Path $manifestPath -ErrorAction SilentlyContinue) {
                        [xml]$manifest = [System.IO.File]::ReadAllText($manifestPath)
                        $manifest.Package.Applications.Application | ForEach-Object {
                            $app = $_
                            $exe = $app.Executable
                            if ($exe) {
                                $exeName = [System.IO.Path]::GetFileName($exe)
                                $appId = $app.Id
                                
                                # Determine friendly name using Get-StartApps map
                                $aumid = "$($pkg.PackageFamilyName)!$appId".ToLower()
                                $displayName = $startApps[$aumid]
                                
                                if (-not $displayName) {
                                    # Try fallback match
                                    foreach ($key in $startApps.Keys) {
                                        if ($key -like "$($pkg.PackageFamilyName.ToLower())*") {
                                            $displayName = $startApps[$key]
                                            break
                                        }
                                    }
                                }
                                
                                if (-not $displayName) {
                                    $displayName = $app.VisualElements.DisplayName
                                    if ($displayName -like "ms-resource:*") {
                                        $displayName = $appId
                                    }
                                    if (-not $displayName) {
                                        $displayName = $app.VisualElements.Description
                                    }
                                    if (-not $displayName) {
                                        $displayName = $pkg.Name
                                    }
                                }
                                
                                # Extract Icon/Logo
                                $logoPath = $app.VisualElements.Square44x44Logo
                                if (-not $logoPath) { $logoPath = $app.VisualElements.Square150x150Logo }
                                if (-not $logoPath) { $logoPath = $manifest.Package.Properties.Logo }
                                
                                $iconBase64 = Get-UwpLogoBase64 $installLoc $logoPath
                                if (-not $iconBase64) {
                                    # Fallback to extracting from UWP exe
                                    $fullExePath = [System.IO.Path]::Combine($installLoc, $exe)
                                    $iconBase64 = Get-IconBase64 $fullExePath
                                }
                                
                                $appKey = "$($displayName.ToLower())|$($exeName.ToLower())"
                                $apps[$appKey] = [PSCustomObject]@{
                                    displayName = $displayName
                                    exeName = $exeName
                                    installPath = $installLoc
                                    category = "uwp"
                                    iconBase64 = $iconBase64
                                }
                            }
                        }
                    }
                }
            } catch {}
        }
    }
} catch {}

$apps.Values | ConvertTo-Json -Compress
