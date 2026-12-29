# Windows Build (`SDES_V3_Setup.exe`)

- **Output location:** `src-tauri/target/release/bundle/nsis/SDES V3_0.2.0_x64-setup.exe`
- **Organized copy:** `C:\Users\Santosh\Downloads\SDES_builds\windows\SDES_V3_Setup.exe`
- **Live website download:** `SDES_website/public/SDES_V3_Setup.exe` (`/SDES_V3_Setup.exe`)

## Build Command (PowerShell)
```powershell
$env:Path = "$env:USERPROFILE\.cargo\bin;C:\Program Files\nodejs;$env:APPDATA\npm;" + $env:Path
.\node_modules\.bin\tsc.cmd --noEmit
pnpm.cmd tauri build --bundles nsis
```

## Windows-Specific Files
- `src-tauri/src/ego_overlay.rs` — Windows foreground overlay blocker + Notepad Demo (`#[cfg(windows)]`)
- `src-tauri/EULA-AND-PRIVACY.txt` — Installer license/privacy page (`bundle.licenseFile`)
- `src-tauri/icons/nsis-header.bmp` & `nsis-sidebar.bmp` — Branded NSIS installer images
- `src-tauri/src/updater.rs` — Silent `/S` NSIS upgrade + automatic executable relaunch
