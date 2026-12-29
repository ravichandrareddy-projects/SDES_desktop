# Debian / Ubuntu Build (`.deb`)

- **Organized copy:** `C:\Users\Santosh\Downloads\SDES_builds\deb\SDES_V3_amd64.deb`
- **Live website download:** `SDES_website/public/SDES_V3_amd64.deb`

## System Deps (Ubuntu / Debian)
```bash
sudo apt update
sudo apt install -y libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

## Build Command
```bash
pnpm install
pnpm tauri build --bundles deb
```

## Notes
- Output: `src-tauri/target/release/bundle/deb/SDES V3_0.2.0_amd64.deb`.
- Auto-updater downloads the `.deb` from `version.json` (`linux.deb`) and opens it cleanly.
