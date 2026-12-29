# Linux Build (`.rpm` / `.sh`)

- **Organized copy:** `C:\Users\Santosh\Downloads\SDES_builds\linux\` (`SDES_V3_x86_64.rpm`, `install-sdes-linux.sh`)
- **Live website download:** `SDES_website/public/SDES_V3_x86_64.rpm`, `/install-sdes-linux.sh`

## Build on Linux (Fedora / openSUSE / Arch)
```bash
pnpm install
pnpm tauri build --bundles rpm
```

## Notes
- Windows-only modules (`ego_overlay.rs`, `winreg`, `windows` crate) are guarded with `#[cfg(windows)]`.
- Auto-updater checks `https://sdes-website.vercel.app/version.json`, downloads the `.rpm`, and opens it via `tauri-plugin-opener`.
- Supabase browser login uses the same loopback callback (`127.0.0.1:<port>/auth/callback`) with zero OS-specific registry setup.
