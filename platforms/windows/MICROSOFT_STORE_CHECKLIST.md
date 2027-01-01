# SDOES — Microsoft Store Submission & Offline MSI Checklist

## Package Identity
- **Product Name:** `SDOES`
- **Publisher:** `SDOES`
- **Version:** `0.2.0`
- **Identifier:** `com.sdoes.app`
- **WiX Upgrade Code (LOCKED — never change):** `95961cb8-735e-50d8-af80-b0852d4c1f41`
- **WebView2 Mode:** `offlineInstaller` (`silent: true`) — embeds the Microsoft Edge WebView2 Runtime offline installer (~127–160 MB) so no internet connection is required during setup.
- **Website / Privacy Policy:** `https://sdoes.indevs.in/` · `https://sdoes.indevs.in/privacy` · `https://sdoes.indevs.in/terms`
- **Support Email:** `sdoes141225@gmail.com`

---

## Build Standalone Offline MSI
```powershell
$env:VITE_APP_CHANNEL = "production"
pnpm.cmd tauri build --bundles msi
```
Output: `src-tauri\target\release\bundle\msi\SDOES_0.2.0_x64_en-US.msi`

---

## Authenticode Signing (Required for Win32 MSI Store Submission)
**Never commit `.pfx`, `.p12`, `.key`, `.pem`, `.cer`, or passwords.**

Set environment variables locally or in CI secrets:
```powershell
# Option A — Certificate Store / EV USB Token (recommended)
$env:WINDOWS_CERT_THUMBPRINT = "<40-char-thumbprint>"
.\src-tauri\scripts\sign-windows.ps1

# Option B — PFX file
$env:WINDOWS_PFX_PATH = "C:\secure\codesign.pfx"
$env:WINDOWS_PFX_PASSWORD = "<secret>"
.\src-tauri\scripts\sign-windows.ps1
```
**Order matters:** sign `src-tauri\target\release\tauri-app.exe` **before** building the final signed MSI (or pass both to `sign-windows.ps1` / configure Tauri's `bundle.windows.signCommand`).

---

## Silent Install, Upgrade, and Uninstall Commands
```powershell
# Silent install (with log)
msiexec /i "SDOES_0.2.0_x64_en-US.msi" /qn /l*v "sdoes-install.log"

# Silent upgrade (uses locked UpgradeCode 95961cb8-735e-50d8-af80-b0852d4c1f41)
msiexec /i "SDOES_0.3.0_x64_en-US.msi" /qn /l*v "sdoes-upgrade.log"

# Silent uninstall
msiexec /x "SDOES_0.2.0_x64_en-US.msi" /qn /l*v "sdoes-uninstall.log"
```

---

## Microsoft Store Submission Checklist (Partner Center)
- [ ] **Account:** Register individual/company developer account at `https://storedeveloper.microsoft.com` (individual registration is \$0 globally).
- [ ] **Signing / Packaging Choice (CRITICAL):**
  - **Win32 MSI path:** Requires your **own trusted OV/EV Authenticode certificate** (signed `.exe` inside signed `.msi`, matching Publisher legal name).
  - **MSIX path (free Microsoft signing):** Package as `.msix` so Microsoft signs and hosts the app with zero certificate cost and zero SmartScreen warnings.
- [ ] **Installer Requirements:**
  - [x] Standalone offline MSI (embeds WebView2 Runtime offline installer)
  - [x] Silent install supported (`msiexec /i ... /qn`)
  - [x] Fixed `upgradeCode` for clean major upgrades
  - [x] Official Production `SDOES` icons (`icon.ico`, `Square*Logo.png`, `StoreLogo.png`)
  - [x] `EULA-AND-PRIVACY.txt` bundled
  - [ ] **Sign `.exe` + `.msi` with trusted OV/EV certificate** *(blocker until cert is obtained)*
  - [ ] **Clean Windows 10/11 VM test** (fresh OS without WebView2 preinstalled, test install → launch → upgrade → uninstall) *(blocker: Windows Sandbox not enabled on build host)*
- [ ] **Store Policies Check:**
  - [ ] Review **self-updating behavior** (`src-tauri/src/updater.rs`): Microsoft Store policies restrict Store-distributed Win32 apps from silently replacing binaries outside Store updates — disable or gate in-app auto-updater for Store-channel builds if required during certification.
  - [ ] Upload Store screenshots (1366×768 or 1920×1080), description, privacy policy URL (`https://sdoes.indevs.in/privacy`), and support email (`sdoes141225@gmail.com`).
  - [ ] Complete age rating questionnaire & declare local-only process monitoring behavior clearly in certification notes.
  - [ ] Note on `SDES` vs `SDOES` binary: `src-tauri/Cargo.toml` package name is `tauri-app` (`tauri-app.exe`); preserved to avoid breaking existing process-allowlist checks.
