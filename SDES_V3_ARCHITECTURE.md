# SDES V3 — System Architecture & Real-World Flow

> **Strict Discipline Enforcement System V3**
> React 19 + Tauri 2 + Rust backend, targeting Windows 10/11

---

## 1. The Boot Sequence & Lifecycle

### 1.1 Windows Auto-Start

When the user turns on their Windows laptop and logs in, the SDES V3 executable is launched automatically. This is achieved via a **Windows Registry Run key**:

- **`HKCU\Software\Microsoft\Windows\CurrentVersion\Run\SDES_V3`** points to the full path of the installed `.exe`.
- The file `src-tauri/src/startup.rs` manages this: on every launch, `ensure_windows_startup_on_launch()` is called inside the Tauri `setup` hook. It reads the `startup_enabled` setting from the database. If the setting is absent (first launch), it defaults to **enabled**, registers the Run key, and writes `startup_enabled = "1"` to the DB. If the setting is `"0"`, it removes the Run key.
- The user can toggle this behavior in **Settings → General → Start on System Startup**, which calls `updateSystemSetting("startup_enabled", "1"|"0")` via Tauri IPC, which in turn calls `sync_startup_registration()` in the Rust backend.

### 1.2 The Boot Gate (Frontend)

The React entry point (`src/main.tsx`) renders `<App />` wrapped in `BrowserRouter`. Inside `App.tsx`:

1. **`TelemetryProvider`** wraps everything, initializing the telemetry system.
2. **`DemoModeProvider`** wraps everything, adding demo mode state.
3. **`BootGate`** runs on mount. It calls `checkInitStatus()` (Tauri `"check_init_status"`), which checks whether the database is ready and whether `system_status.init_complete == 1`.
   - If **not in Tauri** (browser preview): immediately goes to `"ready"`.
   - If `initComplete == false`: displays `OnboardingView` — the first-run setup wizard.
   - If `initComplete == true`: renders `AppShell` — the main application.

### 1.3 Rust Backend Initialization (`lib.rs`)

The function `run()` in `src-tauri/src/lib.rs` executes the following in order:

1. **Resolves the database path** → `%APPDATA%/SDES_V3/sdes_v3.db`
2. **Initializes the SQLite connection pool** (r2d2 + rusqlite, max 8 connections)
3. **Runs migrations** — creates 8 tables if they don't exist:
   - `installed_apps` — discovered Windows applications
   - `system_status` — singleton row (id=1) with focus_score, health_poll settings, init_complete, password_hash
   - `schedules` — daily schedule blocks with start/end times and date_stamp
   - `assigned_resources` — resources (IDE paths, URLs, folders) linked to schedule blocks
   - `focus_logs` — all events: VIOLATION, SCORE_ADJUST, COMPLETION
   - `focus_sessions` — singleton row (id=1) tracking active focus session
   - `workspace_snapshots` — captured workspace state as JSON
   - `system_settings` — key-value store for user preferences
4. **Creates a `HealthMonitor`** instance (tracks system CPU/memory).
5. **In the Tauri `setup` hook** (runs after window creation):
   - `ensure_windows_startup_on_launch()` — syncs the Windows Run key
   - `spawn_health_monitor()` — background async loop that emits `"pc-health-update"` events every N minutes (default 20)
   - `spawn_guardian_loop()` — **the enforcement engine** (see Section 3)
   - `initialize_guardian_watchdog()` — self-healing watchdog (see Section 3.4)
   - `spawn_web_enforcer()` — local Axum HTTP server for browser extension enforcement (see Section 3.3)
6. **Registers 34 Tauri IPC commands** via `invoke_handler`.
7. **Stores `AppState`** (db pool + health monitor) in Tauri managed state.

### 1.4 The Loading Screen

While the Rust backend initializes, the frontend shows **"Initializing SDES V3…"** on a dark background. Once `checkInitStatus()` resolves (or fails), the user is either sent to onboarding or to the main app shell.

### 1.5 First-Time Onboarding

If the database has `init_complete = 0`, the user sees `OnboardingView`. This triggers `trigger_system_discovery()` which scans the Windows Registry (`HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall`, etc.) to discover installed applications. After discovery completes, `init_complete` is set to 1, and the main app shell loads.

---

## 2. Data Flow: Real vs. Demo Mode

### 2.1 The Demo Mode Toggle

The `DemoModeContext` (`src/context/DemoModeContext.tsx`) is a simple React context that holds a `boolean isDemoMode` state and a `setDemoMode` setter. The toggle switch lives in the **sidebar footer** of `AppShell`. It is a pure client-side toggle with no backend involvement.

### 2.2 How Views Use Demo Mode

Each view switches between real and demo data at the highest level:

```typescript
// DashboardView.tsx
const s = useMemo(() => (isDemoMode ? DEMO_SUMMARY : summary), [isDemoMode, summary]);
const h = useMemo(() => (isDemoMode ? DEMO_HEALTH : health), [isDemoMode, health]);
const v = useMemo(() => (isDemoMode ? DEMO_VIOLATIONS : violations), [isDemoMode, violations]);
```

**Demo data is hardcoded** in `DemoModeContext.tsx`:
- `DEMO_SUMMARY` — mock dashboard with 100 focus score, current task "Python Programming", 75% mission progress, 4 upcoming schedule blocks, 6 recommended resources.
- `DEMO_HEALTH` — 32% CPU, 78% RAM, 55% disk.
- `DEMO_VIOLATIONS` — 4 mock entries: blocked youtube.com, terminated steam.exe, warned reddit.com, blocked twitter.com.

**In SettingsView**, `isDemoMode` acts as an **interaction lock** — all toggle, dropdown, button, and slider handlers return early if `isDemoMode === true`. The UI appears fully functional but no state changes or IPC calls occur.

### 2.3 Real Data Flow (Demo Mode OFF)

When demo mode is OFF, every piece of data flows through this pipeline:

```
User Action (click/navigate)
    ↓
React Component (e.g., DashboardView)
    ↓
useTelemetry() hook (TelemetryContext)
    ↓
useAppTelemetry.ts — refresh() function
    ↓
src/lib/tauriApi.ts / src/lib/dashboard.ts
    ↓
Tauri IPC: invoke("command_name", { ...args })
    ↓
Rust commands.rs — #[tauri::command] handler
    ↓
Rust module (db.rs / telemetry.rs / guardian.rs / etc.)
    ↓
SQLite database (sdes_v3.db) or system API (sysinfo / Win32)
    ↓
JSON response flows back up through the same chain
```

**The 5 data-fetch endpoints called by `refresh()` in parallel:**

| Endpoint | Tauri Command | Data Returned |
|----------|---------------|---------------|
| `fetchDashboardSummary()` | `"get_dashboard_summary"` | Current task, schedule, mission status, focus score, productivity stats, 7-day trend |
| `fetchAnalyticsSummary()` | `"get_analytics_summary"` | Total apps, whitelisted apps, violation count, session history, distraction sites, category breakdown, daily focus |
| `fetchRecentViolations(12)` | `"get_recent_violations"` | Last 12 enforcement log entries with type, target, score_delta |
| `fetchSystemHealth()` | `"cmd_get_current_system_health"` | Live CPU%, memory (used/total/percent), disk%, uptime |
| `fetchHealthPollSettings()` | `"get_health_poll_settings"` | Current health poll interval with min/max/default |

### 2.4 Polling Architecture

The `useAppTelemetry` hook (`src/hooks/useAppTelemetry.ts`) starts 3 independent polling intervals on mount:

| Timer | Interval | Endpoint(s) |
|-------|----------|-------------|
| `summaryTimer` | **5 minutes** | `fetchDashboardSummary()` + `fetchAnalyticsSummary()` |
| `violationsTimer` | **1 minute** | `fetchRecentViolations(12)` |
| `healthTimer` | **User-configurable** (default 20 min) | `fetchSystemHealth()` |

Additionally, the Rust backend **pushes** real-time data via Tauri events:

| Event | Trigger | Payload |
|-------|---------|---------|
| `"pc-health-update"` | Background health monitor loop | `{ cpuUsagePercent, memoryUsedPercent, ... }` |
| `"warning-animation"` | Guardian detects violating process | `{ process_name, grace_seconds, message }` |
| `"enforcement-violation"` | Guardian kills a process / blocks a URL | `{ process_name, score_delta, focus_score }` |
| `"focus-session-started"` | Schedule sync starts a session | `{ schedule_id, task_name, message }` |
| `"focus-session-stopped"` | Schedule sync ends a session | `{ message }` |

---

## 3. The Enforcement Engine (Crucial)

The enforcement engine is the heart of SDES. It consists of **three subsystems** that run continuously in the background:

### 3.1 The Guardian Loop (`guardian.rs`) — Process Enforcement

A background `tokio::spawn` loop that runs **every 5 seconds**. It is started once per application lifetime via `spawn_guardian_loop()`.

#### Step-by-step enforcement flow:

**Step 1 — Generation check:** Each loop iteration checks an atomic generation counter. If a new loop has been spawned (e.g., after watchdog restart), the old loop exits. This prevents duplicate enforcement loops.

**Step 2 — Schedule sync (every 60 seconds):** `schedule_sync_tick()` checks the current time against the `schedules` table. It:
- Looks for today's schedule blocks ordered by `start_time`
- If the current time falls within a block's range and no session is active → **auto-starts a focus session** via `start_session()`
- If the current time no longer falls within any block and a session is active → **auto-stops the session**, awards a block-completion bonus (+5 focus score) if there were zero violations during the session
- If the current time falls within a *different* block → **switches** the active session to the new block

**Step 3 — Enforcement tick (every 5 seconds):** `enforcement_tick()` runs only if a focus session is active. It:

1. Acquires the **enforcement mutex** (prevents concurrent enforcement processing).
2. Reads the current focus session from the `focus_sessions` table.
3. If no session is active → clears all pending grace periods and returns.
4. `build_database_permitted_set()` queries two sources to build the allowed-process list:
   - All apps in `installed_apps` where `is_whitelisted = 1`
   - All resources assigned to the current schedule block from `assigned_resources`
5. Enumerates **all running processes** on the system using the `sysinfo` crate (`System::refresh_processes()`).
6. For each process:
   - Skips the SDES process itself and system processes with PID ≤ 4
   - Normalizes the exe name (lowercase, strips path, ensures `.exe` suffix)
   - **Exempted if** it's in the `SYSTEM_INFRASTRUCTURE_WHITELIST` (10 hardcoded processes: `sdes.exe`, `taskmgr.exe`, `explorer.exe`, etc.) OR in the database-permitted set (whitelisted apps + assigned resources)
   - **Otherwise** → it's a violating process

**Step 4 — Grace period & termination** (`handle_violating_process()`):
1. On first detection of a violating PID, a 15-second grace timer starts via a `HashMap<u32, PendingGrace>` in memory. A **`"warning-animation"`** Tauri event is emitted with the process name and grace seconds. The frontend shows a red warning overlay.
2. If the same PID is still running after 15 seconds:
   - Checks `recently_logged()` to avoid duplicate violations within 60 seconds
   - **Kills the process** via `process.kill()` (terminates with extreme prejudice)
   - Logs a **VIOLATION** event to `focus_logs` with `score_delta = -5`
   - Applies the score delta: `new_score = clamp(current_score + (-5), 0, 100)`
   - Emits **`"enforcement-violation"`** Tauri event with process name, score delta, and new score
3. If the process closes itself within the grace period (is no longer in the process list), the grace entry is removed silently.

**Step 5 — Block completion bonus:** When a schedule block ends and no violations occurred during its entire duration, the focus score is increased by **+5** and the schedule block's status is set to `"completed"`.

### 3.2 The Permitted-Process Resolution

The `build_database_permitted_set()` function in `guardian.rs` builds the allowed-process list for the current focus session. It queries:

```sql
SELECT exe_name FROM installed_apps WHERE is_whitelisted = 1;
```
This returns all apps the user has whitelisted in the Applications view.

```sql
SELECT resource_value FROM assigned_resources WHERE schedule_id = ?1;
```
This returns resources (IDE paths, browser URLs, folders) assigned to the current schedule block. For each resource, it attempts to extract an `.exe` name from the path using `exe_from_resource_path()`. Both the raw resource value (e.g., `"https://stackoverflow.com"`) and the extracted exe (if any) are added to the permit set.

The **10 unbreakable system processes** (`SYSTEM_INFRASTRUCTURE_WHITELIST`) are always exempted: SDES itself, Task Manager, Explorer, System Settings, Application Frame Host, Start Menu Experience Host, Search Host.

### 3.3 Web Enforcement (`web_enforcer.rs`) — Browser URL Blocking

A **local Axum HTTP server** runs on `127.0.0.1:4721` inside the SDES process. It exposes two endpoints:

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `GET /health` | Health check | Returns `"ok"` |
| `POST /api/check-url` | URL evaluation | Accepts `{ url, title? }`, returns `{ allowed, action, score_delta, focus_score, reason }` |

**How it works in practice:**

1. A companion browser extension (or any HTTP client) POSTs the URL the user is visiting to `http://127.0.0.1:4721/api/check-url`.
2. The server:
   - Opens a direct SQLite connection to the database
   - Reads the current `focus_sessions` state
   - If **no active session**: URL is automatically allowed
   - If **active session**: evaluates the URL against assigned resources and a hardcoded blocklist
3. **Blocked domains** (12 hardcoded): `facebook.com`, `instagram.com`, `twitter.com`, `x.com`, `tiktok.com`, `reddit.com`, `youtube.com`, `netflix.com`, `twitch.tv`, `discord.com`, `snapchat.com`, `pinterest.com`.
4. **Permitted URLs**: Any URL matching assigned documentation resources (`resource_type IN ('documentation', 'learning_domain')`), any URL containing `localhost` or `127.0.0.1`, and any page whose HTML title contains "docs" or "documentation".
5. On violation: logs a VIOLATION event with `score_delta = -2`, decrements the focus score, emits `"enforcement-violation"` and `"warning-animation"` events. The response tells the extension to block the page.

**Important:** The web enforcer requires a browser extension to function. It does not perform MITM or DNS-level blocking. SDES V3 ships with the server endpoint ready; companion browser extensions must be installed separately.

### 3.4 Guardian Watchdog (`guardian_watchdog.rs`) — Self-Healing

A background loop that runs **every 15 seconds**. It monitors:

1. **Database integrity** — runs `PRAGMA integrity_check`. If it fails, performs `VACUUM` + re-runs migrations.
2. **Guardian loop health** — checks the atomic heartbeat timestamp. If the heartbeat is stale (>30 seconds), restarts the guardian loop with a new generation counter. If the loop isn't running at all, spawns a new one.
3. **Health monitor heartbeat** — warns if stale (>2 hours, which would indicate a serious issue given the user-configurable 5-90 minute poll interval).
4. **Orphaned sessions** — detects active focus sessions with no `schedule_id` binding and auto-terminates them.

All issues are collected and, if any are found, a **Windows native notification** is sent via `tauri-plugin-notification` and a `"guardian-watchdog-alert"` event is emitted.

---

## 4. Schedule Execution

### 4.1 Schedule Generation (AI-Powered)

In the Schedule view, the user enters their goals, total focus hours, subjects, and break duration. Clicking "Generate" triggers `generate_ai_schedule()`:

1. Reads the `groq_api_key` from `system_settings` (or uses a hardcoded default key).
2. Sends a detailed prompt to **Groq API** using `llama-3.1-8b-instant` with `response_format: json_object`.
3. The prompt instructs the AI to generate a JSON schedule for today with task blocks, break blocks, sequential times starting at 09:00, and exactly the requested number of focus hours.
4. The AI response is parsed, validated, and date stamps are injected if missing.
5. A database transaction:
   - Clears all existing resources and schedule blocks for today
   - Inserts all new schedule blocks (with `status = 'scheduled'`)
   - Commits the transaction
6. The generated blocks (with their new DB IDs) are returned to the frontend.

### 4.2 Manual Schedule Editing

Users can also add, edit, or delete schedule blocks directly. Changes are persisted via `saveScheduleBulk()` which runs a full transaction (DELETE + INSERT) for the given date.

### 4.3 Starting a Focus Session

**Two paths lead to an active focus session:**

**Path A — Manual start (Dashboard):** The user clicks the Play button on the Dashboard. This calls `startFocusSession(scheduleId?)` which:
1. Validates the schedule ID exists (or auto-resolves the current time block)
2. Sets `focus_sessions.is_active = 1`, `schedule_id`, `started_at = datetime('now')`
3. Emits `"focus-session-started"` Tauri event
4. Frontend updates the timer (displayed in the title bar and dashboard)

**Path B — Auto-start (Schedule Sync):** The guardian loop's `schedule_sync_tick` runs every 60 seconds. If the current time falls within a scheduled block's range and no session is active, it **automatically** starts a focus session. This means: if the user has a schedule set, they don't need to manually start anything — SDES enforces automatically.

### 4.4 Timer Behavior

The timer countdown displayed in the title bar and dashboard is **frontend-side** (React state in `useCountdownTimer` from `shared.tsx`). It uses `currentTask.remainingSeconds` from the dashboard summary as its initial value and decrements every second. The backend does not maintain a real-time countdown; it only records `started_at` and `ended_at` timestamps in the `focus_sessions` table.

### 4.5 Computer Restart / State Persistence

**If the user restarts their computer mid-session:**

1. The `focus_sessions` table has `is_active = 1` with a `schedule_id` and `started_at` timestamp.
2. On next boot, the guardian loop starts (as part of app launch) and runs `schedule_sync_tick()`.
3. The schedule sync reads the current time. If the time still falls within the same schedule block's range, it calls `start_session()` which **updates** the session record (refreshing `started_at`).
4. If the time has moved past the block's end time, `stop_session()` is called (setting `ended_at`), and the block's completion bonus is evaluated based on violations since the original `started_at`.
5. The **focus score** is persisted in the database, so it survives restarts.
6. The **enforcement loop** resumes monitoring processes immediately.

**Caveat:** The `PENDING_GRACE` map is held in memory only. On restart, any pending grace periods for violating processes are cleared. The user gets a clean slate.

---

## 5. Missing Links / Pre-Flight Check

Based on thorough analysis of the entire codebase (14 Rust files, 5,347 lines + React frontend), here is the critical inventory:

### ✅ COMPLETE — Ready for Production

| System | Status | Details |
|--------|--------|---------|
| Database schema + migrations | ✅ Complete | 8 tables, ALTER TABLE evolution, connection pool |
| Settings persistence | ✅ Complete | Key-value `system_settings` with 14 allowed keys, upsert logic |
| Focus session management | ✅ Complete | Start/stop/status with schedule binding |
| Process enforcement | ✅ Complete | Every 5s guardian loop, grace period, process killing |
| Web enforcement server | ✅ Complete | Axum HTTP server on port 4721, URL evaluation |
| Guardian watchdog | ✅ Complete | Self-healing every 15s for DB, guardian, sessions |
| Health monitoring | ✅ Complete | CPU/memory polling via sysinfo, configurable interval |
| Dashboard summary | ✅ Complete | Current task, schedule, mission status, productivity stats |
| Schedule generation (AI) | ✅ Complete | Groq API integration with llama-3.1-8b-instant |
| Workspace capture/resume | ✅ Complete | Win32 EnumWindows, process map, folder/URL restore |
| Password hashing | ✅ Complete | Custom SHA-256 implementation (manual, no external crate) |
| Factory reset | ✅ Complete | Drops all tables, re-runs migrations, restarts app |
| Windows auto-start | ✅ Complete | HKCU Run registry management |
| App discovery scanner | ✅ Complete | Windows Registry scan for installed apps |
| Analytics/reports | ✅ Complete | 7-day trends, CSV/PDF export, category breakdown |
| Frontend IPC bridge | ✅ Complete | 34 invoke commands mapped, TypeScript interfaces |
| Telemetry polling | ✅ Complete | 3 independent timers (1m/5m/configurable) |
| Demo mode | ✅ Complete | Context provider, mock data constants, UI lock |
| Event system | ✅ Complete | 5 Tauri event listeners for real-time updates |
| Custom window controls | ✅ Complete | Minimize/maximize/close in title bar |
| System tray (minimize) | ✅ Complete | Toggle in settings (minimize to tray) |
| 9-view navigation | ✅ Complete | Dashboard, Schedule, Focus History, Reports, Applications, Enforcement, Settings, AI Assignment, Onboarding |

### ⚠️ INCOMPLETE — Must Finish Before Packaging

| Issue | Impact | Location | What's Missing |
|-------|--------|----------|----------------|
| **No installer configuration** | **BLOCKER** | `tauri.conf.json` | The `bundle` section is incomplete. No NSIS/MSI/Wix configuration for `.exe` installer creation. Need to add: `"nsis": { "installMode": "currentUser", "installerIcon": ..., "installerSidebar": ... }` or MSI config. The current `tauri.conf.json` has `"bundle": { "active": true }` but no installer-specific settings. |
| **No browser extension** | **BLOCKER for web blocking** | External | The web enforcer server (`127.0.0.1:4721`) is fully functional, but there is **no companion browser extension** shipped with SDES. Without it, URL blocking is non-functional. You need to either build Chrome/Firefox extensions or document that this is a future feature. |
| **No notification permissions** | **HIGH** | `tauri.conf.json` / capabilities | `tauri-plugin-notification` is initialized, but the app may not request notification permissions properly on first run. Windows 10/11 require notification permission grants. If the watchdog triggers a notification and permissions haven't been granted, it silently fails. |
| **Minimize to tray is partial** | **MEDIUM** | `lib.rs` + `App.tsx` | The setting exists (`tray_enabled`) but there's no Tauri system tray implementation in the Rust backend for actual background execution. The frontend toggle writes to the DB but no background process behavior changes. Need to add `tauri::tray::TrayIconBuilder` in the setup hook. |
| **`export_analytics_report` fallback** | **LOW** | `ReportsView.tsx` | The Reports view calls `invoke("export_analytics_report")` which is **not registered** in the 34 commands. It falls back to `exportProductivityReport("pdf")` which does work. This dead invoke should either be implemented in Rust or removed from the frontend call. |

### 🔧 RECOMMENDED — Safe to Ship But Worth Addressing

| Issue | Priority | Details |
|-------|----------|---------|
| **Hardcoded Groq API key** | LOW | `commands.rs` line 18 contains a hardcoded fallback Groq API key (`gsk_9Sh7R...`). This will stop working once rate-limited or revoked. The key is only used when the user hasn't provided their own, but it's a **security and cost risk**. Consider removing the fallback and requiring users to bring their own key. |
| **Hardcoded blocked domains** | LOW | Both `guardian.rs` (12 domains) and the frontend `ApplicationsView` have separate block lists. They should draw from a single source (the database). |
| **No HTTPS for web enforcer** | LOW | The Axum server listens on HTTP. Browser extensions may refuse to POST to an HTTP endpoint. Consider adding a self-signed cert or documenting the requirement. |
| **Password hashing is custom SHA-256** | LOW | The SHA-256 implementation in `db.rs` is a manual implementation without HMAC or salting. For a shipped product, consider using `argon2` or `bcrypt` via a Rust crate. The current implementation is functional but not best practice. |
| **No data export in Tauri dialog** | LOW | The Settings "Export Data" button in the frontend creates a browser-download blob rather than using Tauri's dialog API to let the user choose the save location. This works but isn't ideal for a desktop app. |

### 📋 Pre-Flight Build Checklist

To produce a working `.exe` installer, the following steps are needed:

1. **Configure `tauri.conf.json`** with complete bundle settings for NSIS or MSI installer
2. **Add installer icon** (`.ico` file) referenced in the bundle config
3. **Generate capabilities** file if not present (for notification permissions)
4. **Test the full boot sequence** on a clean Windows VM (fresh install)
5. **Verify database migration** runs correctly on first launch (no foreign key constraint errors)
6. **Test enforcement loop** — open a non-whitelisted app during a focus session, verify it's killed after 15 seconds
7. **Test schedule auto-start** — create a schedule, wait for the start time, verify the session activates automatically
8. **Test restart resilience** — start a focus session, force-kill the app, restart, verify state recovery
9. **Audit the `ALLOWED_SYSTEM_SETTING_KEYS`** to ensure all keys used by the frontend are present in the backend allowlist
10. **Remove or replace the hardcoded Groq API key** for production

---

## Architecture Diagram (High-Level)

```
┌─────────────────────────────────────────────────────────────────────┐
│                        REACT FRONTEND                               │
│                                                                     │
│  App.tsx ──► BootGate ──► AppShell                                   │
│    │                    │                                            │
│    │                    ├── Sidebar (nav items + Demo toggle)        │
│    │                    ├── Title Bar (status pills, timer, controls)│
│    │                    ├── Main Content Area (view router)          │
│    │                    │    ├── DashboardView                       │
│    │                    │    ├── ScheduleView                        │
│    │                    │    ├── SettingsView                        │
│    │                    │    └── ... (6 more views)                  │
│    │                    └── Status Bar (clock, date, health)         │
│    │                                                                 │
│    ├── TelemetryProvider ─── useAppTelemetry hook                    │
│    │    ├── Polling: summary (5m), violations (1m), health (user)    │
│    │    └── Event listeners: 5 Tauri events                          │
│    └── DemoModeProvider ─── isDemoMode toggle + mock data             │
│                                                                     │
│  IPC Bridge: src/lib/tauriApi.ts + dashboard.ts                      │
│  34 invoke() commands + plugin calls                                  │
└───────────────────────┬─────────────────────────────────────────────┘
                        │ tauri::invoke
                        ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        TAURI / RUST BACKEND                         │
│                                                                     │
│  lib.rs ──► run()                                                    │
│   │                                                                  │
│   ├── db.init_pool() ──► SQLite (%APPDATA%/SDES_V3/sdes_v3.db)      │
│   │    └── run_migrations() ──► 8 tables                             │
│   │                                                                  │
│   ├── setup hook (on launch):                                        │
│   │    ├── startup::ensure_windows_startup_on_launch()               │
│   │    ├── analytics::spawn_health_monitor()                         │
│   │    ├── guardian::spawn_guardian_loop() ──► 5s tick               │
│   │    ├── guardian_watchdog::initialize() ──► 15s tick              │
│   │    └── web_enforcer::spawn_web_enforcer() ──► Axum :4721         │
│   │                                                                  │
│   ├── Tauri managed state: AppState { db: Pool, health: HealthMonitor}│
│   │                                                                  │
│   └── 34 IPC command handlers ──► commands.rs                        │
│        ├── Dashboard/Telemetry (6 commands)                          │
│        ├── Focus Sessions (3 commands)                               │
│        ├── Schedule (4 commands)                                     │
│        ├── Applications (3 commands)                                 │
│        ├── Workspace (2 commands)                                    │
│        ├── Settings/Security (4 commands)                            │
│        ├── Analytics/Reports (4 commands)                            │
│        └── System (3 commands)                                       │
│                                                                     │
└───────────────────────┬─────────────────────────────────────────────┘
                        │
                        ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     WINDOWS SYSTEM APIs                              │
│                                                                     │
│  winreg ──► HKCU Run key (auto-start)                                │
│  sysinfo ──► Process enumeration, CPU %, memory, disk                │
│  windows crate (Win32) ──► EnumWindows for workspace capture         │
│  rusqlite ──► SQLite file in %APPDATA%                               │
│  reqwest ──► Groq API (AI schedule generation)                       │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

*This document was generated from analysis of the complete SDES V3 codebase as of June 2026.*
