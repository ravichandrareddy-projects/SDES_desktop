# SDES V3 — MASTER REWORK PLAN

Cross-platform: **Linux · Windows · macOS**. Every setting works REAL-TIME (ON = works, OFF = off).

```
SDES V3 — MASTER REWORK PLAN
│
├── 0. SAVE THIS PLAN → SDES_V3_PLAN.md
│
├── 1. WINDOW CONTROLS (- □ X)
│   ├── X button: session ACTIVE → minimize() to taskbar + toast "Minimized — session running"
│   │             session OFF    → real close()
│   ├── Remove disabled state/toast on X
│   ├── Verify titlebar renders on Linux/macOS/Windows (decorations:false everywhere)
│   └── Keep: drag region, dbl-click maximize, 8-edge resize handles
│
├── 2. EXTENSION WARNING + BLOCKING FIX
│   ├── DELETE "EXTENSION INACTIVE" card
│   ├── Replace with tiny status dot in top bar (green=connected, red=not, hover tooltip)
│   ├── Exemption fixes so extension NEVER blocks SDES/app pages:
│   │   ├── sdes-browser-extension/background.js → skip localhost, 127.0.0.1, *.localhost, tauri.localhost
│   │   └── src-tauri/web_enforcer.rs::is_url_permitted → hard-allow tauri.localhost host
│   └── Register missing updater plugin in lib.rs (UpdateModal currently dead)
│
├── 3. APPLICATIONS SCANNING REWORK
│   ├── Windows: keep PowerShell registry+UWP scan (already good)
│   ├── Linux: NEW .desktop parser (/usr/share/applications, ~/.local/share/applications,
│   │          AppImages) + filter coreutils noise; fix dead dedup set
│   ├── macOS: fix broken fallback — .app bundles ARE directories; drop is_file() check;
│   │          prefer mdfind/lsregister over fragile system_profiler parsing
│   ├── RESCAN PRESERVES USER RULES → UPSERT instead of DELETE-all
│   ├── Icons on all OS (Linux: desktop-entry icons via theme lookup; macOS: NSWorkspace/.icns best effort)
│   ├── Fix dedup mismatch (sorted by display_name, deduped by exe_name)
│   └── Cross-platform fixes: enforcement test (drop hardcoded notepad.exe),
│       launch_resource macOS uses `open`, reboot branch non-Windows
│
├── 4. FILES SCANNING — NEW SEPARATE FEATURE + SCREEN
│   ├── NEW backend module file_scanner.rs:
│   │   ├── Scan targets: Documents / Downloads / Desktop / custom folders (all 3 OS)
│   │   ├── Categorize: docs, PDFs, images, video, audio, archives, code, other
│   │   ├── Report: size-per-category, largest-files list, junk detection (temp/cache/old-downloads)
│   │   ├── Async with progress events + cancel command
│   │   └── Persist snapshot to DB → get_file_scan_report command
│   ├── NEW nav item "Files" (separate from Applications, own report screen)
│   └── FilesView.tsx: storage donut by category, filterable file table,
│       open-in-file-manager buttons, rescan, empty/loading/error states
│
├── 5. SCHEDULE SCREEN — FULL REDESIGN (the core)
│   ├── CONCEPT: "Focus Blocks + Templates + System Ticks"
│   ├── A) FOCUS TEMPLATES (no AI yet, AI-ready):
│   │   ├── Bundled preset files (JSON in app-data, seeded on first run):
│   │   │   AI/ML Learning · Web Dev · Exam Study · Deep Work · Custom
│   │   │   → each contains preallowed APPS + WEBSITES
│   │   ├── Template picker when creating/editing a block → chips prefilled, editable
│   │   ├── Stored as editable JSON files → future AI generates same schema
│   │   └── Writes into schedule_permitted_apps / _urls (enforcement reads these LIVE)
│   ├── B) SYSTEM TICKS (done/missed marked BY SYSTEM):
│   │   ├── Track focus_seconds per block (guardian accumulates while session in block)
│   │   ├── Block ends → auto-tick: DONE (>=80% covered) / MISSED / upcoming / NOW
│   │   ├── New columns: tick_status, focus_seconds on schedules
│   │   └── Live event -> frontend tick animates instantly
│   ├── C) TODAY VIEW (one clean screen):
│   │   ├── Header: date nav + progress ring + total focus time
│   │   ├── Vertical timeline, real NOW line, block cards w/ tick badge + template icon
│   │   ├── Click block -> INLINE expand editor (rename/times/template/apps/websites)
│   │   ├── Quick-add slot between blocks (template-suggested)
│   │   └── REMOVED fakes: Auto Arrange, Week/Month selector, dead drag handles
│   ├── D) HISTORY:
│   │   ├── get_schedule_history(from,to) command over dated rows
│   │   └── Sub-screen: last 7 days bar strip + day detail ticks/focus minutes
│   ├── E) BACKEND FIXES: date-filter today's schedule, bulk-save keeps resources,
│   │   single delete path, cross-platform resource paths, keep AI-generate endpoint
│   └── F) Cross-platform verified: Win/Linux/macOS
│
├── 6. SETTINGS — REAL-TIME EVERYTHING
│   ├── FIX silent-save failures: focus_mode→default_focus_mode,
│   │   block_level→distraction_block_level, daily_goal→daily_focus_goal, auto_lock→auto_lock_time
│   ├── FIX startup_enabled: write "true"/"false"
│   ├── WIRE UP (guardian/enforcer read settings every tick):
│   │   ├── Distraction Block Level: Off/Light(warn only)/Moderate(grace+kill)/Strict(instant)
│   │   ├── Grace Period slider → real grace secs
│   │   ├── Break engine: interval/duration/long_break_after/smart_breaks
│   │   ├── Quiet hours suppress non-critical notifications
│   │   ├── break_reminders/distraction_alerts gate notifications
│   │   ├── Daily goal → dashboard progress ring
│   │   ├── stealth_mode gates analytics
│   │   ├── accent_color + compact_mode live CSS
│   │   ├── auto_updates gates update checker
│   │   └── Password lock overlay (enforcement_password + auto_lock_time)
│   ├── REMOVE honestly-unimplementable: Language, Weekend Schedule, dup notification_profile
│   └── System tray (tray_enabled): Tauri v2 tray-icon, graceful Linux fallback
│
└── 7. GLOBAL UI POLISH PASS
    ├── Standardize .glass-card (uniform radius/border/padding)
    ├── Interactions: hover lift+glow, pressed scale(0.98), focus-visible rings, 150ms transitions
    ├── Unified checkbox/radio/switch/select styling
    ├── Animations: page transitions, staggered lists, animated counters (respect OFF setting)
    └── Restyle violation/warning cards to glass system

BUILD ORDER: 0→2→1→7(basics)→3→5→4→6→7(premium). Build + typecheck after each phase.
```

## Tick threshold
DONE = focus coverage >= 80% of block duration (configurable later).

## Status
- [x] Plan approved (user, 2026-08-26)
- [x] Phase 2 Extension fixes (warning card removed → status chip; loopback/*.localhost exemptions; updater plugin registered)
- [x] Phase 1 Window controls (X = minimize during session / close otherwise; faster close hook)
- [x] Phase 3 Scanner rework (Linux .desktop parser + icons; macOS .app dir fix + Info.plist/icns via plutil/sips; rule-preserving rescan upsert)
- [x] Phase 5 Schedule redesign (templates w/ allowlists, system ticks ≥80% rule, focus_seconds tracking, history command + screen, date-filtered queries, bulk-save scoped to today)
- [x] Phase 4 Files scanning (file_scanner.rs + FilesView screen + cancel/progress events + DB snapshots)
- [x] Phase 6 Settings real-time (block level Off/Light/Moderate/Strict live in guardian+web enforcer; dynamic grace period; break reminder engine honoring interval/duration/quiet hours/toggles; startup_enabled flag parsing fixed; key-name fixes default_focus_mode/distraction_block_level/daily_focus_goal/auto_lock_time; daily goal → dashboard bar; auto_updates gate; accent_color + compact_mode live CSS; password lock overlay + verify_password; real system tray w/ live toggle; removed Language/Weekend/Encryption fakes)
- [x] Phase 7 Polish (glass card standardization, interactive hover/press states, focus-visible rings, animations-off respect)

## Verification
- `cargo check` + `cargo build`: PASS (Linux host; Windows/macOS targets are cfg-isolated)
- `tsc --noEmit` + `vite build`: PASS
