# SDES V3 Execution Tasks

## Phase 1: QA Bug Fixes (Backend)
- `[x]` Fix `telemetry.rs` compilation blocker (Define `WARNING_PENALTY` and `VIOLATION_PENALTY`)
- `[x]` Fix IPC parameter mismatches in `commands.rs` (Use `#[serde(rename_all = "camelCase")]` for frontend compatibility)
- `[x]` Fix thread leaking & race condition in `guardian.rs` (`GUARDIAN_LOOP_ACTIVE` logic)
- `[x]` Fix `sysinfo::System` instantiation inside `enforcement_tick` to prevent CPU spikes
- `[x]` Optimize database connection usage in `guardian.rs` (Use `DbPool` instead of reopening the file)
- `[x]` Fix startup panic in `lib.rs` (Replace `.expect()` with graceful error handling for SQLite DB initialization)

## Phase 1: QA Bug Fixes (Frontend)
- `[x]` Fix `setTimeout` memory leak and timer races in `src/hooks/useAppTelemetry.ts`
- `[x]` Fix Cumulative Layout Shift (CLS) when warning banners appear in `src/views/DashboardView.tsx`
- `[x]` Ensure `get_current_day_schedule` returns resources matching the frontend interface.

## Phase 2: PC Backend Updates (Mobile Connection)
- `[x]` Change Axum server binding to `0.0.0.0:4721` in `src-tauri/src/web_enforcer.rs`
- `[x]` Add mobile pairing generation UI to `src/App.tsx` or Main Dashboard.

## Phase 3: Android Companion App
- `[ ]` Scaffold Kotlin Android App structure (TBD in another workspace)
