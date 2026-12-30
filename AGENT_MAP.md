# SDOES Desktop — Token-Safe Agent Map

Read this file first before searching the repo. All code lives in standard Tauri v2 paths so builds stay cross-platform.

## Platform Build Guides & Binaries
- `platforms/windows/README.md` — Windows NSIS build (`.exe`)
- `platforms/linux/README.md` — Linux `.rpm` & `.sh` build
- `platforms/deb/README.md` — Debian/Ubuntu `.deb` build
- `platforms/macbook/README.md` — macOS `.app`/`.dmg`/`.command` build
- Pre-copied binaries folder: `C:\Users\Santosh\Downloads\SDES_builds\{windows,linux,deb,macbook}\`

## Frontend (`src/`)
- `src/App.tsx` — Window shell, frameless titlebar (sync `getCurrentWindow().startDragging()`), full-height sidebar (integrated brand header + blinking red `E` + collapsed Mobile/Extension icons), topbar (centered status grid), 4s startup auto-update check, `sdes-auth-updated` listener, `BootGate` (tester code gate).
- `src/App.css` — Global design system, glass cards, `.sdes-input:focus` (theme-aware), `.sdes-time-input`, `@keyframes sdes-e-blink`, responsive dashboard grids.
- `src/main.tsx` — React root entry + `ego-overlay` window route.
- `src/themes/themes.css` — All 12 themes (`greenForest` default, `aurora_night`, `galaxy`, `seabath`, `light`, `skinPlain`, `crimsonNight`, `midnightGold`, `cyberpunkNeon`, `synthwaveSunset`, `royalEmerald`, `arcticSlate`).
- `src/context/AppearanceContext.tsx` — Theme definitions, CSS vars (`--glass-tint-rgb`, `--tab-active-color`, `--tab-active-color-rgb`).
- `src/context/AnimationContext.tsx` / `ThemeContext.tsx` / `TelemetryContext.tsx` / `TutorialContext.tsx` — App-wide state providers.
- `src/lib/sdesClientServices.ts` — Typed invoke wrappers for auto-updater (`checkAppUpdate`, `downloadAndInstallUpdate`) and browser Supabase auth (`startBrowserLogin`, `getAuthSession`, `clearAuthSession`).
- `src/lib/tauriApi.ts` — Core Tauri IPC bindings (schedules, apps, settings, enforcement, discovery, pairing).
- `src/lib/aiScheduleBridge.ts` — 5-LLM prompt builder (`buildSdesMasterPrompt`), YouTube channel/Shorts helpers, JSON schedule parser.
- `src/lib/appSuggestions.ts` / `dashboard.ts` / `deviceMode.ts` / `focusAudio.ts` / `rainPiano.ts` — Domain helpers.
- `src/lib/firebaseAuthSync.ts` / `firebaseConfig.ts` — Legacy Firebase helpers (keys blank; Supabase is primary).
- `src/components/ManualScheduleModal.tsx` — 6-step Schedule Builder Wizard (`create` -> `preview` -> `ai_select` -> `ai_paste` -> `ai_preview` -> `done`), theme-matched CSS vars, saves without closing before AI picker.
- `src/components/AiBridgeModal.tsx` — Standalone AI schedule bridge modal (5 LLMs, YouTube channels, Block Shorts, repeat/jumble).
- `src/components/shared/TimePickerInput.tsx` — Native theme-matched `<input type="time">` (replaces old blue popup).
- `src/components/shared/UpdateModal.tsx` — Real in-app update modal with live `sdes-update-progress` MB/% bar & silent restart messaging.
- `src/components/shared/TesterAccessGate.tsx` — SHA-256 hashed 4-4-4 tester access code gate (cross-platform).
- `src/components/shared/WhatsNewModal.tsx` — Release notes modal (suppressed while onboarding tour is active).
- `src/components/shared/GlassSelect.tsx` — Theme-styled dropdown select.
- `src/components/Ego.tsx` / `Ego.css` — Desktop overlay UI + Notepad Demo toolbar (`Full/Large/Med/Small/Short/Tiny/Complete/Exit`).
- `src/components/shared.tsx` — Shared UI cards, gauges, `ProductivityChart` (`gradientUnits="userSpaceOnUse"`).
- `src/components/ui/*` — Standard Radix/shadcn primitives (rarely need editing).
- `src/views/DashboardView.tsx` — Main focus dashboard (rings, score, resume, trend chart).
- `src/views/ScheduleView.tsx` — Schedule creator + **Today / Tomorrow / Next 7 Days** views (`fetchDaySchedule(date)`); `ManualScheduleModal.onSaved` refreshes in place without closing wizard.
- `src/views/SettingsView.tsx` — **SDOES Account** (Supabase browser login), **Focus Engine** (Close/Block app + Notepad Demo), **Appearance** (12-theme swatch grid), **Advanced** (Check for updates).
- `src/views/ApplicationsView.tsx`, `EnforcementView.tsx`, `FilesView.tsx`, `FocusHistoryView.tsx`, `FocusMusicView.tsx`, `ReportsView.tsx`, `RulesView.tsx`, `OnboardingView.tsx`, `MobilePairingModal.tsx` — Feature views.

## Rust Backend (`src-tauri/src/`)
- `lib.rs` — App builder, plugin init (`opener`, `notification`), all Tauri command registrations.
- `updater.rs` — Fetches `https://sdes-website.vercel.app/version.json`, streams download (`sdes-update-progress`), Windows silent NSIS `/S` install + detached auto-relaunch script.
- `supabase_auth.rs` — Daz Studio-style loopback OAuth/email login (`axum` ephemeral `127.0.0.1:0/auth/callback`, CSRF `state`), persists session in SQLite `system_settings`, emits `sdes-auth-updated`.
- `ego_overlay.rs` — Windows-only foreground block overlay + Notepad Demo + live `RECT` resize tracking.
- `guardian.rs` / `guardian_watchdog.rs` / `process_policy.rs` — Focus enforcement engine.
- `web_enforcer.rs` — Local HTTP/WS server (`127.0.0.1:4721`) for browser extension.
- `db.rs` — SQLite schema & settings helpers (`read_system_setting`, `update_system_setting`).
- `commands.rs` — Main IPC commands (schedules, apps, settings, discovery, pairing).
- `scheduler.rs` / `analytics.rs` / `reports.rs` / `telemetry.rs` / `scanner.rs` / `file_scanner.rs` / `launcher.rs` / `notifications.rs` / `startup.rs` / `tray.rs` / `workspace.rs` / `templates.rs` / `ai_client.rs` — Core subsystems.

## Config & Packaging (`src-tauri/`)
- `tauri.conf.json` — App version (`0.2.0`), CSP (allows `sdes-website.vercel.app` & `*.supabase.co`), `licenseFile`, NSIS icon/header/sidebar BMPs.
- `capabilities/default.json` — Window & plugin permissions.
- `EULA-AND-PRIVACY.txt` — Shown inside Windows installer during installation.

## Browser Extension & 3D Guardian
- `guardian/scene.ts`, `egoModel.ts`, `egoSurface.ts` — Three.js Reaper rig (waist pivot, locked head/mask, directional tip-guided slash); rebuild with `npm run build --prefix guardian`.
- `sdes-browser-extension/ego.js`, `ego.css`, `guardian.js`, `content.js` (includes YouTube Shorts hiding), `blocked.*`, `background.js`, `popup.*`, `manifest*.json`.
- Synced extension zip: `sdes-browser-extension.zip` (and `SDES_website/public/sdes-browser-extension.zip`).
