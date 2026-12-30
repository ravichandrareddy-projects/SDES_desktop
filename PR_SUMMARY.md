# SDOES V3 — Release & PR Summary (`v0.2.0`)

## Repositories
- **Desktop (`SDES_desktop`):** `https://github.com/ravichandrareddy-projects/SDES_desktop.git`
- **Website (`SDES_website`):** `https://github.com/ravichandrareddy-projects/SDES_website.git`
- **Mobile (`SDES_mobile`):** `https://github.com/ravichandrareddy-projects/SDES_mobile.git`

## Summary of Changes
1. **In-App Auto-Updater & Silent Restart (`updater.rs`, `UpdateModal.tsx`, `public/version.json`)**
   - Replaces broken unconfigured `@tauri-apps/plugin-updater` calls with a live HTTPS updater reading `https://sdes-website.vercel.app/version.json` (`no-cache`).
   - Streams download progress (`sdes-update-progress`) with live MB and `%`.
   - On Windows, runs NSIS `/S` silently via a detached helper script and automatically relaunches the updated binary.
   - Runs quietly 4s after startup and on demand from **Settings -> Advanced -> Check for updates**.
2. **Supabase Auth — Google & Email/Password (Free Early Access v1)**
   - **Website:** Env-driven `/login` page (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) + Navbar **Sign In** button. Zero secrets committed.
   - **Desktop:** Daz Studio-style browser redirect (`supabase_auth.rs`) via ephemeral loopback `127.0.0.1:<port>/auth/callback` with random CSRF `state` token. Accessible under **Settings -> General -> SDOES Account**.
   - **Mobile (Flutter):** `supabase_config.dart`, `supabase_login_screen.dart`, and **SDOES Account** row in `settings_screen.dart`.
3. **UI, Layout & Branding**
   - Full-height left sidebar with integrated logo header (`SDOES V3`), blinking red `E`, and collapsed Mobile/Extension Shield icons.
   - Centered 3-column topbar status card; removed fullscreen caption button; synchronous `getCurrentWindow().startDragging()` fix.
   - Logo-colored **S / D / S** wordmark with blinking red **E** across Navbar, Hero, Footer, and desktop header; SDOES `S` logo favicon.
   - 12 themes + fixed theme-matched native `<input type="time">` and Schedule Builder Wizard.
4. **Schedule & Enforcement Fixes**
   - Fixed `ScheduleView.tsx` so `ManualScheduleModal.onSaved()` no longer closes the wizard before the AI Picker step.
   - Replaced dead `Day/Week/Month` dropdown with real **Today / Tomorrow / Next 7 Days** schedule views + **View Tomorrow ->** empty-state action.
   - Added tester access code gate (SHA-256 hashed only) and moved Privacy Policy/EULA strictly to **installation time** (inside NSIS `licenseFile`).
   - Added Notepad Block Overlay Demo, EGO Guardian waist rig & directional slash, logo+name splitting card, and YouTube Shorts hiding.

## Testing Auto-Update (`0.2.0` -> `0.2.1`)
1. Install `0.2.0` from `https://sdes-website.vercel.app/` (or `SDES_builds/windows/SDES_V3_Setup.exe`).
2. Bump `"version"` in `src-tauri/tauri.conf.json` to `"0.2.1"`, rebuild Windows NSIS installer.
3. Copy new `.exe` to `SDES_website/public/SDES_V3_Setup.exe` and update `SDES_website/public/version.json` `"version": "0.2.1"`.
4. Push `SDES_website` -> Vercel deploys -> open installed `0.2.0` -> auto-update modal appears, downloads with progress bar, installs silently, and restarts into `0.2.1`.

## Required Vercel & Supabase Config
- **Vercel Env Vars:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable/anon key only — never `service_role` / `sb_secret_*`).
- **Supabase Redirect URL:** `https://sdes-website.vercel.app/login`
- **Supabase Providers:** Enable **Google** and **Email**.

## Security Notes
- Never commit `.env` files, `service_role` keys, or `sb_secret_*` keys.
- Rotate any previously pasted `service_role` key in Supabase Dashboard -> Settings -> API.
