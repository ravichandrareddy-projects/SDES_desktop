param([string]$OutputFile = "")

[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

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
            if ($path.ToLower().EndsWith(".ico")) {
                $icon = New-Object System.Drawing.Icon($path)
            } else {
                $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($path)
            }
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

function Is-UninstallerName($name, $path) {
    $n = if ($name) { $name.ToLower() } else { "" }
    $p = if ($path) { [System.IO.Path]::GetFileName($path).ToLower() } else { "" }
    return ($n -match '\buninstall\b|\bsetup\b|\binstaller\b' -or $p -match '^unins\d*\.exe$|uninstall|updater\.exe$|-amd64\.exe$')
}

function Resolve-AppCategory($displayName, $exeName, $publisher) {
    $n = if ($displayName) { $displayName.ToLower() } else { "" }
    $e = if ($exeName) { $exeName.ToLower() } else { "" }
    $p = if ($publisher) { $publisher.ToLower() } else { "" }
    $all = "$n $e"

    if ($all -match 'vscode|visual studio|pycharm|intellij|webstorm|clion|goland|rider|android studio|eclipse|sublime|notepad\+\+|cursor|windsurf|zed|python|anaconda|spyder|jupyter|git|nodejs|node\.exe|postman|insomnia|docker|windowsterminal|wt\.exe|cmd\.exe|powershell|pwsh|rust|cargo|jdk|dbeaver|pgadmin') {
        return "development"
    }
    if ($all -match 'chrome|msedge|microsoft edge|firefox|brave|opera|vivaldi|chromium|arc\.exe') {
        return "browser"
    }
    if ($all -match 'word|winword|excel|powerpoint|powerpnt|onenote|outlook|notion|obsidian|libreoffice|acrobat|sumatra|foxit|notepad\.exe|calc\.exe|calculator|typora|anki|pdf') {
        return "office"
    }
    if ($all -match 'figma|photoshop|illustrator|blender|canva|gimp|inkscape|premiere|davinci|afterfx|mspaint|paint') {
        return "design"
    }
    if ($all -match 'slack|teams|zoom|skype|telegram|whatsapp|discord|signal|thunderbird') {
        return "communication"
    }
    if ($all -match 'spotify|vlc|audacity|obs|netflix|youtube|itunes|foobar|mpv|media player|potplayer') {
        return "media"
    }
    if ($all -match 'steam|epic games|riot|valorant|minecraft|battle\.net|ubisoft|roblox|game') {
        return "game"
    }
    if ($all -match '7-zip|7zfm|winrar|everything|powertoys|snipping|screen|taskmgr|driver|redistributable|webview2|runtime') {
        if ($all -match 'driver|redistributable|webview2|runtime') { return "system" }
        return "utility"
    }
    if ($n -like "*windows update*" -or $n -like "*windows sdk*" -or ($p -like "*microsoft*" -and $n -like "*runtime*")) {
        return "system"
    }
    return "application"
}

function Find-ExePath($installPath, $displayIcon, $uninstallString, $displayName) {
    if ($displayIcon) {
        $clean = $displayIcon.Replace('"', '').Split(',')[0].Trim()
        $clean = [System.Environment]::ExpandEnvironmentVariables($clean)
        try {
            if ((Test-Path $clean -PathType Leaf -ErrorAction SilentlyContinue) -and $clean.ToLower().EndsWith(".exe")) {
                if (-not (Is-UninstallerName "" $clean)) { return $clean }
            }
        } catch {}
    }
    if ($installPath) {
        $expanded = [System.Environment]::ExpandEnvironmentVariables($installPath).TrimEnd('\')
        try {
            if (Test-Path $expanded -PathType Leaf -ErrorAction SilentlyContinue) {
                if ($expanded.ToLower().EndsWith(".exe")) { return $expanded }
            } elseif (
                (Test-Path $expanded -PathType Container -ErrorAction SilentlyContinue) -and
                ($expanded -notmatch '^[A-Za-z]:$|^.*\\Program Files( \(x86\))?$|^.*\\Windows$|^.*\\Users\\[^\\]+$')
            ) {
                $cleanName = $displayName -replace '[^a-zA-Z0-9]', ''
                $files = Get-ChildItem -Path $expanded -Filter "*.exe" -File -Depth 1 -ErrorAction SilentlyContinue | Where-Object { -not (Is-UninstallerName $_.BaseName $_.FullName) }
                if ($files) {
                    $best = $files | Where-Object { ($_.BaseName -replace '[^a-zA-Z0-9]', '') -like "*$cleanName*" } | Select-Object -First 1
                    if ($best) { return $best.FullName }
                    $best = $files | Sort-Object -Descending -Property Length | Select-Object -First 1
                    if ($best) { return $best.FullName }
                }
            }
        } catch {}
    }
    if ($uninstallString) {
        $clean = $uninstallString.Replace('"', '').Split(',')[0].Trim()
        if ($clean -match '^.*\.exe') {
            $clean = [System.Environment]::ExpandEnvironmentVariables($Matches[0])
            try {
                if ((Test-Path $clean -PathType Leaf -ErrorAction SilentlyContinue) -and -not (Is-UninstallerName "" $clean)) {
                    return $clean
                }
            } catch {}
        }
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
    $searchDirs = @($dir)
    $assetsDir = [System.IO.Path]::Combine($installLoc, "Assets")
    if ((Test-Path $assetsDir -PathType Container -ErrorAction SilentlyContinue) -and ($searchDirs -notcontains $assetsDir)) {
        $searchDirs += $assetsDir
    }
    foreach ($sd in $searchDirs) {
        try {
            if (Test-Path $sd -PathType Container -ErrorAction SilentlyContinue) {
                $files = Get-ChildItem -Path $sd -Filter "$fileName*$ext" -File -Recurse -Depth 2 -ErrorAction SilentlyContinue
                if ($files) {
                    $preferred = $files | Where-Object { $_.Name -like "*altform-unplated*" -or $_.Name -like "*targetsize-48*" -or $_.Name -like "*scale-200*" -or $_.Name -like "*scale-150*" -or $_.Name -like "*scale-100*" -or $_.Name -like "*targetsize-32*" }
                    if (-not $preferred) { $preferred = $files }
                    $bestFile = $preferred | Sort-Object -Descending -Property Length | Select-Object -First 1
                    if ($bestFile) {
                        $bytes = [System.IO.File]::ReadAllBytes($bestFile.FullName)
                        return [Convert]::ToBase64String($bytes)
                    }
                }
            }
        } catch {}
    }
    return $null
}

$appsByExe = @{}

function Add-DiscoveredApp($displayName, $exeName, $exePath, $category, $iconBase64) {
    if (-not $displayName -or -not $exeName) { return }
    $d = $displayName.Trim()
    $e = $exeName.Trim()
    if (-not $d -or -not $e) { return }
    if (Is-UninstallerName $d $exePath) { return }

    $key = $e.ToLower()
    $existing = $appsByExe[$key]
    if ($existing) {
        if ((-not $existing.installPath -or -not ($existing.installPath.ToLower().EndsWith(".exe"))) -and $exePath -and $exePath.ToLower().EndsWith(".exe")) {
            $existing.installPath = $exePath
        }
        if (-not $existing.iconBase64 -and $iconBase64) {
            $existing.iconBase64 = $iconBase64
        }
        return
    }

    $appsByExe[$key] = [PSCustomObject]@{
        displayName = $d
        exeName     = $e
        installPath = $exePath
        category    = $category
        iconBase64  = $iconBase64
    }
}

# 1. BUILT-IN WINDOWS PRODUCTIVITY TOOLS FIRST (keeps clean official display names)
$builtins = @(
    @{ name = "Notepad"; exe = "notepad.exe"; path = "$env:SystemRoot\System32\notepad.exe"; cat = "office" },
    @{ name = "Command Prompt"; exe = "cmd.exe"; path = "$env:SystemRoot\System32\cmd.exe"; cat = "development" },
    @{ name = "Windows PowerShell"; exe = "powershell.exe"; path = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"; cat = "development" },
    @{ name = "Calculator"; exe = "calc.exe"; path = "$env:SystemRoot\System32\calc.exe"; cat = "office" },
    @{ name = "Paint"; exe = "mspaint.exe"; path = "$env:SystemRoot\System32\mspaint.exe"; cat = "design" },
    @{ name = "Snipping Tool"; exe = "SnippingTool.exe"; path = "$env:SystemRoot\System32\SnippingTool.exe"; cat = "utility" },
    @{ name = "Windows Terminal"; exe = "wt.exe"; path = "$env:LOCALAPPDATA\Microsoft\WindowsApps\wt.exe"; cat = "development" }
)
foreach ($b in $builtins) {
    $resolved = if (Test-Path $b.path -ErrorAction SilentlyContinue) { $b.path } else { $b.exe }
    $icon = Get-IconBase64 $resolved
    Add-DiscoveredApp $b.name $b.exe $resolved $b.cat $icon
}

# 2. START MENU & DESKTOP SHORTCUTS (.lnk) — yields exact real executable targets
try {
    $shell = New-Object -ComObject WScript.Shell
    $shortcutDirs = @(
        "$env:ProgramData\Microsoft\Windows\Start Menu\Programs",
        "$env:APPDATA\Microsoft\Windows\Start Menu\Programs",
        "$env:USERPROFILE\Desktop",
        "$env:PUBLIC\Desktop"
    )
    foreach ($dir in $shortcutDirs) {
        if (Test-Path $dir -ErrorAction SilentlyContinue) {
            Get-ChildItem -Path $dir -Filter "*.lnk" -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
                try {
                    $sc = $shell.CreateShortcut($_.FullName)
                    $target = [System.Environment]::ExpandEnvironmentVariables($sc.TargetPath)
                    if ($target -and $target.ToLower().EndsWith(".exe") -and (Test-Path $target -PathType Leaf -ErrorAction SilentlyContinue)) {
                        $exeName = [System.IO.Path]::GetFileName($target)
                        $displayName = [System.IO.Path]::GetFileNameWithoutExtension($_.Name)
                        $cat = Resolve-AppCategory $displayName $exeName ""
                        $iconLocRaw = $sc.IconLocation
                        $icon = $null
                        if ($iconLocRaw -and -not $iconLocRaw.StartsWith(",")) {
                            $icon = Get-IconBase64 $iconLocRaw
                        }
                        if (-not $icon) {
                            $icon = Get-IconBase64 $target
                        }
                        Add-DiscoveredApp $displayName $exeName $target $cat $icon
                    }
                } catch {}
            }
        }
    }
} catch {}

# 3. REGISTRY APP PATHS (Chrome, Edge, Office, IDEs, etc.)
foreach ($appPathsReg in @(
    "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths",
    "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths"
)) {
    try {
        if (Test-Path $appPathsReg -ErrorAction SilentlyContinue) {
            Get-ChildItem -Path $appPathsReg -ErrorAction SilentlyContinue | ForEach-Object {
                $rawPath = $_.GetValue("")
                if ($rawPath) {
                    $clean = [System.Environment]::ExpandEnvironmentVariables($rawPath.Replace('"', '').Trim())
                    if ($clean.ToLower().EndsWith(".exe") -and (Test-Path $clean -PathType Leaf -ErrorAction SilentlyContinue)) {
                        $exeName = [System.IO.Path]::GetFileName($clean)
                        $base = [System.IO.Path]::GetFileNameWithoutExtension($clean)
                        $cat = Resolve-AppCategory $base $exeName ""
                        $icon = Get-IconBase64 $clean
                        Add-DiscoveredApp $base $exeName $clean $cat $icon
                    }
                }
            }
        }
    } catch {}
}

# 4. UNINSTALL REGISTRY KEYS
$roots = @(
    "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
    "HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
    "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"
)
foreach ($regPath in $roots) {
    try {
        if (Test-Path $regPath -ErrorAction SilentlyContinue) {
            Get-ChildItem -Path $regPath -ErrorAction SilentlyContinue | ForEach-Object {
                $key = $_
                $displayName = $key.GetValue("DisplayName")
                if ($displayName -and $displayName.Trim() -ne "") {
                    if ($key.GetValue("SystemComponent") -eq 1) { return }
                    $installLoc = $key.GetValue("InstallLocation")
                    $displayIcon = $key.GetValue("DisplayIcon")
                    $uninstallString = $key.GetValue("UninstallString")
                    $publisher = $key.GetValue("Publisher")

                    $exePath = Find-ExePath $installLoc $displayIcon $uninstallString $displayName
                    $exeName = if ($exePath) { [System.IO.Path]::GetFileName($exePath) } else { $null }
                    if (-not $exeName) {
                        $slug = ($displayName -replace '[^a-zA-Z0-9]', '')
                        if ($slug.Length -gt 32) { $slug = $slug.Substring(0, 32) }
                        if ($slug -ne "") { $exeName = "$($slug.ToLower()).exe" }
                    }
                    if ($exeName) {
                        $cat = Resolve-AppCategory $displayName $exeName $publisher
                        $iconBase64 = if ($exePath) { Get-IconBase64 $exePath } else { $null }
                        $effectivePath = if ($exePath) { $exePath } else { $installLoc }
                        Add-DiscoveredApp $displayName $exeName $effectivePath $cat $iconBase64
                    }
                }
            }
        }
    } catch {}
}

# 5. STORE / UWP PACKAGES (skip pure framework/runtime dependency packs)
try {
    Get-AppxPackage | Where-Object { -not $_.IsFramework -and -not $_.IsResourcePackage } | ForEach-Object {
        $pkg = $_
        $installLoc = $pkg.InstallLocation
        if ($installLoc -and (Test-Path $installLoc -ErrorAction SilentlyContinue)) {
            $manifestPath = [System.IO.Path]::Combine($installLoc, "AppxManifest.xml")
            if (Test-Path $manifestPath -ErrorAction SilentlyContinue) {
                try {
                    [xml]$manifest = [System.IO.File]::ReadAllText($manifestPath)
                    $manifest.Package.Applications.Application | ForEach-Object {
                        $app = $_
                        $exe = $app.Executable
                        if ($exe) {
                            $exeName = [System.IO.Path]::GetFileName($exe)
                            $appId = $app.Id
                            $aumid = "$($pkg.PackageFamilyName)!$appId".ToLower()
                            $displayName = $startApps[$aumid]
                            if (-not $displayName) {
                                foreach ($key in $startApps.Keys) {
                                    if ($key -like "$($pkg.PackageFamilyName.ToLower())*") {
                                        $displayName = $startApps[$key]
                                        break
                                    }
                                }
                            }
                            if (-not $displayName) {
                                $displayName = $app.VisualElements.DisplayName
                                if ($displayName -like "ms-resource:*") { $displayName = $appId }
                                if (-not $displayName) { $displayName = $app.VisualElements.Description }
                                if (-not $displayName) { $displayName = $pkg.Name }
                            }
                            $logoPath = $app.VisualElements.Square44x44Logo
                            if (-not $logoPath) { $logoPath = $app.VisualElements.Square150x150Logo }
                            if (-not $logoPath) { $logoPath = $manifest.Package.Properties.Logo }
                            $iconBase64 = Get-UwpLogoBase64 $installLoc $logoPath
                            $fullExe = [System.IO.Path]::Combine($installLoc, $exe)
                            if (-not $iconBase64 -and (Test-Path $fullExe -ErrorAction SilentlyContinue)) {
                                $iconBase64 = Get-IconBase64 $fullExe
                            }
                            $effectivePath = if (Test-Path $fullExe -ErrorAction SilentlyContinue) { $fullExe } else { $installLoc }
                            $cat = Resolve-AppCategory $displayName $exeName $pkg.Publisher
                            if ($cat -eq "application") { $cat = "uwp" }
                            Add-DiscoveredApp $displayName $exeName $effectivePath $cat $iconBase64
                        }
                    }
                } catch {}
            }
        }
    }
} catch {}

$list = @($appsByExe.Values)
$json = if ($list.Count -eq 0) {
    "[]"
} elseif ($list.Count -eq 1) {
    "[" + ($list[0] | ConvertTo-Json -Compress -Depth 4) + "]"
} else {
    ConvertTo-Json -InputObject $list -Compress -Depth 4
}

if ($OutputFile -and $OutputFile.Trim() -ne "") {
    $outDir = [System.IO.Path]::GetDirectoryName($OutputFile)
    if ($outDir -and -not (Test-Path $outDir)) {
        New-Item -ItemType Directory -Path $outDir -Force | Out-Null
    }
    [System.IO.File]::WriteAllText($OutputFile, $json, (New-Object System.Text.UTF8Encoding($false)))
} else {
    Write-Output $json
}
