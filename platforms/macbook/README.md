# macOS / MacBook Build (`.app` / `.dmg` / `.command`)

- **Organized copy:** `C:\Users\Santosh\Downloads\SDES_builds\macbook\install-sdes-mac.command`
- **Live website download:** `SDES_website/public/install-sdes-mac.command`

## Build on macOS (Apple Silicon / Intel)
```bash
pnpm install
pnpm tauri build --bundles dmg,app
```

## Notes
- macOS objective-c bindings (`objc`) are guarded with `#[cfg(target_os = "macos")]`.
- Auto-updater reads `macos.url` from `https://sdes-website.vercel.app/version.json`.
- Supabase browser login uses loopback callback (`127.0.0.1:<port>/auth/callback`) via the system browser.
