use crate::db::{self, DbPool, FocusSessionState};
use chrono::{Local, NaiveTime, Timelike};
use rusqlite::Connection;
use serde_json::json;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use sysinfo::{ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter, Manager};
use crate::process_policy;

#[cfg(windows)]
use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
#[cfg(windows)]
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible,
    GetClassNameW, EnumChildWindows,
};

// Linux / macOS: SDOES only acts on apps it discovered in the app scan (.desktop files,
// /Applications bundles) plus browsers and tamper tools. It never guesses from
// "has a window", which previously closed the desktop shell and display server.

const GUARDIAN_TICK_SECS: u64 = 5;
const SCHEDULE_SYNC_TICKS: u64 = 1; // Check every 5s tick so blocks start/end cleanly on time
static LAST_AUTO_LAUNCHED_SCHEDULE_ID: AtomicI64 = AtomicI64::new(0);
const DEFAULT_GRACE_PERIOD_SECS: u64 = 15;
const VIOLATION_SCORE_DELTA: i32 = 0;
const BLOCK_COMPLETION_BONUS: i32 = 5;

/* ── Live enforcement settings (re-read from DB every tick — real-time ON/OFF) ── */

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BlockLevel {
    Off,
    Light,   // warn only, never kill
    Moderate, // grace period then kill
    Strict,  // near-instant kill
}

impl BlockLevel {
    fn parse(raw: &str) -> Self {
        match raw.trim().to_ascii_lowercase().as_str() {
            "off" | "disabled" => BlockLevel::Off,
            "light" | "low" => BlockLevel::Light,
            "strict" | "hardcore" => BlockLevel::Strict,
            _ => BlockLevel::Moderate,
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct EnforcementSettings {
    pub block_level: BlockLevel,
    pub grace_secs: u64,
    pub distraction_alerts: bool,
}

impl EnforcementSettings {
    pub fn load(pool: &DbPool) -> Self {
        let level_raw = db::read_system_setting(pool, "distraction_block_level")
            .ok()
            .flatten()
            .unwrap_or_else(|| "moderate".to_string());
        let block_level = BlockLevel::parse(&level_raw);
        let grace_secs = db::read_setting_u64(pool, "grace_period", DEFAULT_GRACE_PERIOD_SECS, 3, 300);
        let distraction_alerts = db::read_setting_flag(pool, "distraction_alerts", true);
        EnforcementSettings { block_level, grace_secs, distraction_alerts }
    }

    pub fn effective_grace(&self) -> u64 {
        match self.block_level {
            BlockLevel::Off => self.grace_secs,
            BlockLevel::Light => self.grace_secs,
            BlockLevel::Moderate => self.grace_secs,
            BlockLevel::Strict => self.grace_secs.min(2),
        }
    }
}

/// Hardcoded, unbreakable system infrastructure — always permitted during enforcement.
/// Original Windows list, kept for reference. Live rules: `process_policy.rs`.
#[allow(dead_code)]
const SYSTEM_INFRASTRUCTURE_WHITELIST: &[&str] = &[
    "sdes.exe",
    "sdes_v3.exe",
    "tauri-app.exe",
    "taskmgr.exe",
    "explorer.exe",
    "systemsettings.exe",
    "applicationframehost.exe",
    "startmenuexperiencehost.exe",
    "searchhost.exe",
    "powershell.exe",
    "rustup.exe",
    "cargo.exe",
    "rustc.exe",
    "git.exe",
    "textinputhost.exe",
    "ctfmon.exe",
    "conhost.exe",
    "cmd.exe",
    "dwm.exe",
    "rundll32.exe",
    "dllhost.exe",
    "smartscreen.exe",
    "services.exe",
    "lsass.exe",
    "svchost.exe",
    "wininit.exe",
    "winlogon.exe",
    "csrss.exe",
    "smss.exe",
    "fontdrvhost.exe",
    "spoolsv.exe",
    "shellexperiencehost.exe",
    "securityhealthservice.exe",
    "searchindexer.exe",
    "wlanext.exe",
    "oneapp.igcc.winservice.exe",
    "igfxem.exe",
    "wsl.exe",
    "wslhost.exe",
];

#[allow(dead_code)]
struct PendingGrace {
    process_name: String,
    warned_at: Instant,
    schedule_id: i64,
    task_name: Option<String>,
}

static GUARDIAN_STARTED: OnceLock<()> = OnceLock::new();
static GUARDIAN_LOOP_ACTIVE: AtomicBool = AtomicBool::new(false);
static LAST_GUARDIAN_HEARTBEAT: AtomicU64 = AtomicU64::new(0);
static ENFORCEMENT_MUTEX: OnceLock<Mutex<()>> = OnceLock::new();
static PENDING_GRACE: OnceLock<Mutex<HashMap<u32, PendingGrace>>> = OnceLock::new();
static SCHEDULE_SYNC_COUNTER: AtomicU64 = AtomicU64::new(0);
static GUARDIAN_GENERATION: AtomicU64 = AtomicU64::new(0);
static SYSTEM_MONITOR: OnceLock<Mutex<System>> = OnceLock::new();


pub fn friendly_process_name(process_name: &str) -> String {
    let key = process_policy::process_key(process_name);
    let friendly = process_policy::display_name_for(&key);
    if friendly == key { process_name.to_string() } else { friendly.to_string() }
}

fn is_browser(process_name: &str) -> bool {
    process_policy::is_browser(&process_policy::process_key(process_name))
}

/// The extension counts only if it pinged in the last 8s, is switched on, AND has
/// "Allow in Incognito" enabled — otherwise an incognito window has no URL checks.
fn check_browser_extension() -> bool {
    let last = crate::web_enforcer::LAST_EXTENSION_PING.load(Ordering::SeqCst);
    if last == 0 {
        return false;
    }
    if !crate::web_enforcer::EXTENSION_ACTIVE.load(Ordering::SeqCst) {
        return false;
    }
    if !crate::web_enforcer::INCOGNITO_ALLOWED.load(Ordering::SeqCst) {
        return false;
    }
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    now.saturating_sub(last) < 8
}

fn guardian_process_refresh_kind() -> sysinfo::ProcessRefreshKind {
    sysinfo::ProcessRefreshKind::nothing()
        .with_exe(sysinfo::UpdateKind::OnlyIfNotSet)
        .with_cmd(sysinfo::UpdateKind::Never)
        .with_user(sysinfo::UpdateKind::Never)
}

fn get_system_monitor() -> &'static Mutex<System> {
    SYSTEM_MONITOR.get_or_init(|| {
        Mutex::new(System::new_with_specifics(
            sysinfo::RefreshKind::nothing()
                .with_processes(guardian_process_refresh_kind())
        ))
    })
}

fn enforcement_lock() -> &'static Mutex<()> {
    ENFORCEMENT_MUTEX.get_or_init(|| Mutex::new(()))
}

fn pending_grace_map() -> &'static Mutex<HashMap<u32, PendingGrace>> {
    PENDING_GRACE.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Spawns the background Guardian loop once per application lifetime.
pub fn spawn_guardian_loop(app: AppHandle, _db_path: PathBuf, pool: DbPool) {
    let _ = GUARDIAN_STARTED.set(());
    let next_gen = GUARDIAN_GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
    GUARDIAN_LOOP_ACTIVE.store(true, Ordering::SeqCst);

    tauri::async_runtime::spawn(async move {
        // Sleep for 2 seconds to allow the main window and React application to load/render first
        tokio::time::sleep(Duration::from_secs(2)).await;
        loop {
            if !GUARDIAN_LOOP_ACTIVE.load(Ordering::Relaxed) {
                // If explicitly told to stop entirely, break.
                break;
            }
            if GUARDIAN_GENERATION.load(Ordering::SeqCst) != next_gen {
                // If a new generation was spawned, this old loop should die.
                break;
            }
            touch_guardian_heartbeat();
            let app_handle = app.clone();
            let pool_clone = pool.clone();
            let tick = SCHEDULE_SYNC_COUNTER.fetch_add(1, Ordering::Relaxed);
            let run_schedule_sync = tick % SCHEDULE_SYNC_TICKS == 0;

            let _ = tauri::async_runtime::spawn_blocking(move || {
                if let Err(err) = schedule_tick_maintenance(&app_handle, &pool_clone) {
                    eprintln!("[SDOES Guardian] schedule tick maintenance error: {err}");
                }
                if let Err(err) = break_reminder_tick(&app_handle, &pool_clone) {
                    eprintln!("[SDOES Guardian] break reminder error: {err}");
                }
                if run_schedule_sync {
                    if let Err(err) = schedule_sync_tick(&app_handle, &pool_clone) {
                        eprintln!("[SDOES Guardian] schedule sync error: {err}");
                    }
                }
                if let Err(err) = enforcement_tick(&app_handle, &pool_clone) {
                    eprintln!("[SDOES Guardian] tick error: {err}");
                }
            })
            .await;

            tokio::time::sleep(Duration::from_secs(GUARDIAN_TICK_SECS)).await;
        }
    });
}

pub fn touch_guardian_heartbeat() {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    LAST_GUARDIAN_HEARTBEAT.store(now, Ordering::Relaxed);
}

pub fn guardian_heartbeat_age_secs() -> u64 {
    let last = LAST_GUARDIAN_HEARTBEAT.load(Ordering::Relaxed);
    if last == 0 {
        return u64::MAX;
    }
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    now.saturating_sub(last)
}

pub fn restart_guardian_if_stale(app: AppHandle, _db_path: PathBuf, pool: DbPool) -> bool {
    if guardian_heartbeat_age_secs() <= GUARDIAN_STALE_SECS {
        return false;
    }
    println!("[SDOES Guardian] Stale heartbeat detected. Restarting guardian loop...");
    // We do NOT set GUARDIAN_LOOP_ACTIVE to false here, because it would create a race
    // with the immediate call to spawn_guardian_loop which sets it to true.
    // The generation counter alone will kill the old thread.
    spawn_guardian_loop(app, _db_path, pool);
    true
}

const GUARDIAN_STALE_SECS: u64 = 30;

pub fn guardian_is_running() -> bool {
    GUARDIAN_STARTED.get().is_some()
}

pub fn find_active_schedule_id(conn: &Connection) -> Option<i64> {
    resolve_schedule_id(conn, None).ok()
}

pub fn resolve_schedule_id(conn: &Connection, schedule_id: Option<i64>) -> Result<i64, String> {
    if let Some(id) = schedule_id {
        let exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM schedules WHERE id = ?1",
                [id],
                |row| row.get(0),
            )
            .map_err(|e| format!("validate schedule: {e}"))?;
        if exists == 0 {
            return Err(format!("schedule block {id} not found"));
        }
        return Ok(id);
    }

    let now_minutes = (Local::now().hour() as i64) * 60 + (Local::now().minute() as i64);
    let today = Local::now().format("%Y-%m-%d").to_string();

    let mut stmt = conn
        .prepare(
            "SELECT id, start_time, end_time, task_name, status
             FROM schedules
             WHERE date_stamp = ?1
             ORDER BY start_time ASC",
        )
        .map_err(|e| format!("prepare schedule lookup: {e}"))?;

    let rows = stmt
        .query_map([&today], |row| {
            Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
            ))
        })
        .map_err(|e| format!("query schedules: {e}"))?;

    for row in rows {
        let (id, start, end, task, status) =
            row.map_err(|e| format!("read schedule row: {e}"))?;
        if is_break_block(&task, &status) {
            continue;
        }
        let start_min = parse_hhmm(&start).unwrap_or(0);
        let end_min = parse_hhmm(&end).unwrap_or(0);
        if now_minutes >= start_min && now_minutes < end_min {
            return Ok(id);
        }
    }

    Err("no active schedule block found for the current time".to_string())
}

/// Every guardian tick (5s):
/// 1. Accumulate focus time on the active schedule block.
/// 2. Sweep today's ended blocks and set system ticks (done/missed).
fn schedule_tick_maintenance(app: &AppHandle, pool: &DbPool) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let session = read_session(&conn)?;

    // 1) Accumulate focus seconds while a session is bound to a block
    if session.is_active {
        if let Some(schedule_id) = session.schedule_id {
            let _ = conn.execute(
                "UPDATE schedules SET focus_seconds = focus_seconds + ?1 WHERE id = ?2",
                rusqlite::params![GUARDIAN_TICK_SECS as i64, schedule_id],
            );
        }
    }

    // 2) Auto-tick blocks whose end time has passed
    let today = Local::now().format("%Y-%m-%d").to_string();
    let now_minutes = (Local::now().hour() as i64) * 60 + (Local::now().minute() as i64);

    let mut stmt = conn
        .prepare(
            "SELECT id, task_name, status, start_time, end_time, COALESCE(focus_seconds,0), COALESCE(tick_status,'pending')
             FROM schedules
             WHERE date_stamp = ?1",
        )
        .map_err(|e| format!("prepare tick sweep: {e}"))?;
    let rows = stmt
        .query_map([&today], |row| {
            Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, i64>(5)?,
                row.get::<_, String>(6)?,
            ))
        })
        .map_err(|e| format!("query tick sweep: {e}"))?;

    for row in rows.flatten() {
        let (id, task, status, start, end, focus_secs, tick_status) = row;
        if tick_status != "pending" || status == "deleted" {
            continue;
        }
        let Some(end_min) = parse_hhmm(&end) else { continue };
        if now_minutes < end_min {
            continue; // still running or in the future
        }

        // System decides the tick — the user never marks these by hand.
        let new_tick = if is_break_block(&task, &status) {
            "done"
        } else {
            let start_min = parse_hhmm(&start).unwrap_or(end_min.saturating_sub(60));
            let duration_secs = (end_min - start_min).max(1) * 60;
            if focus_secs * 10 >= duration_secs * 8 {
                "done"
            } else {
                "missed"
            }
        };

        crate::scheduler::set_block_tick(&conn, id, new_tick)?;
        let _ = app.emit(
            "schedule-tick-updated",
            json!({
                "id": id,
                "tick_status": new_tick,
                "focus_seconds": focus_secs,
            }),
        );
    }

    Ok(())
}

pub fn maybe_auto_launch_schedule_resources(
    app: &AppHandle,
    pool: &DbPool,
    schedule_id: i64,
    task_name: &str,
) -> usize {
    if !db::read_setting_flag(pool, "auto_launch_resources", true) {
        return 0;
    }
    let prev = LAST_AUTO_LAUNCHED_SCHEDULE_ID.swap(schedule_id, Ordering::SeqCst);
    if prev == schedule_id {
        return 0;
    }

    let targets = match pool
        .get()
        .map_err(|e| e.to_string())
        .and_then(|conn| crate::scheduler::collect_block_launch_targets(&conn, schedule_id))
    {
        Ok(list) => list,
        Err(err) => {
            eprintln!("[SDOES Guardian] collect auto-launch targets failed: {err}");
            return 0;
        }
    };

    if targets.is_empty() {
        return 0;
    }

    let report = crate::launcher::launch_resources_batch(Some(pool), targets, true);
    if report.launched > 0 {
        let _ = app.emit(
            "resources-auto-launched",
            json!({
                "scheduleId": schedule_id,
                "taskName": task_name,
                "launched": report.launched,
                "labels": report.launched_labels,
            }),
        );
    }
    report.launched
}

/// Find the next actual task across dates, skipping breaks just like the scheduler.
pub(crate) fn next_focus_ms(conn: &Connection) -> Option<i64> {
    use chrono::{NaiveDate, TimeZone};
    let now = Local::now();
    let mut stmt = conn.prepare(
        "SELECT date_stamp, start_time, end_time, task_name, status FROM schedules
         WHERE date_stamp >= ?1 ORDER BY date_stamp, start_time"
    ).ok()?;
    let mut rows = stmt.query([now.format("%Y-%m-%d").to_string()]).ok()?;
    while let Some(row) = rows.next().ok()? {
        let (day, start, end, name, status): (String, String, String, String, String) =
            (row.get(0).ok()?, row.get(1).ok()?, row.get(2).ok()?, row.get(3).ok()?, row.get(4).ok()?);
        if is_break_block(&name, &status) || parse_hhmm(&end) <= parse_hhmm(&start) { continue; }
        let Ok(day) = NaiveDate::parse_from_str(&day, "%Y-%m-%d") else { continue; };
        let Ok(start) = NaiveTime::parse_from_str(&start, "%H:%M") else { continue; };
        if let Some(date) = Local.from_local_datetime(&day.and_time(start)).single() {
            if date > now { return Some(date.timestamp_millis()); }
        }
    }
    None
}

/// Every guardian tick: auto start/stop focus sessions based on the live schedule.
fn schedule_sync_tick(app: &AppHandle, pool: &DbPool) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let session = read_session(&conn)?;
    let active_block = find_active_schedule_id(&conn);

    match active_block {
        Some(schedule_id) if !session.is_active => {
            let updated = start_session(&conn, Some(schedule_id))?;
            drop(conn);
            let title_name = updated
                .task_name
                .clone()
                .unwrap_or_else(|| "Focus Session".to_string());
            let launched = maybe_auto_launch_schedule_resources(app, pool, schedule_id, &title_name);
            let msg = if launched > 0 {
                format!("{title_name} started — launched {launched} resource(s).")
            } else {
                format!("{title_name} started — enforcement active.")
            };
            let _ = app.emit(
                "focus-session-started",
                json!({
                    "schedule_id": schedule_id,
                    "task_name": title_name,
                    "message": msg,
                }),
            );
            crate::notifications::send_os_notification(
                app,
                Some(pool),
                "Focus Block Started",
                &msg,
            );
        }
        Some(schedule_id) if session.schedule_id != Some(schedule_id) => {
            let updated = start_session(&conn, Some(schedule_id))?;
            #[cfg(windows)]
            crate::ego_overlay::completed(app, &conn, &session, updated.task_name.as_deref());
            drop(conn);
            let title_name = updated
                .task_name
                .clone()
                .unwrap_or_else(|| "Focus Session".to_string());
            let launched = maybe_auto_launch_schedule_resources(app, pool, schedule_id, &title_name);
            let msg = if launched > 0 {
                format!("Switched to {title_name} — launched {launched} resource(s).")
            } else {
                format!("Switched to {title_name} — enforcement active.")
            };
            let _ = app.emit(
                "focus-session-started",
                json!({
                    "schedule_id": schedule_id,
                    "task_name": title_name,
                    "message": msg,
                }),
            );
            crate::notifications::send_os_notification(
                app,
                Some(pool),
                "Focus Block Switched",
                &msg,
            );
        }
        None if session.is_active => {
            let ended_name = session
                .task_name
                .clone()
                .unwrap_or_else(|| "Focus Block".to_string());
            let new_score = award_block_completion_if_clean(&conn, &session)?;
            stop_session(&conn)?;
            #[cfg(windows)]
            crate::ego_overlay::completed(app, &conn, &session, None);
            LAST_AUTO_LAUNCHED_SCHEDULE_ID.store(0, Ordering::SeqCst);
            clear_pending_grace();
            let _ = app.emit(
                "focus-session-stopped",
                json!({ "message": "No active schedule — SDOES sleeping, enforcement paused." }),
            );
            crate::notifications::send_os_notification(
                app,
                Some(pool),
                "Focus Block Completed",
                &format!("'{ended_name}' finished cleanly. Focus Score: {new_score}."),
            );
        }
        _ => {}
    }

    Ok(())
}

fn award_block_completion_if_clean(conn: &Connection, session: &FocusSessionState) -> Result<i32, String> {
    let schedule_id = session.schedule_id.unwrap_or(0);
    let task_name = session.task_name.as_deref().unwrap_or("Focus Block");
    if schedule_id > 0 {
        let new_score = db::log_block_completion_bonus(conn, schedule_id, task_name, BLOCK_COMPLETION_BONUS)?;
        let _ = conn.execute(
            "UPDATE schedules SET status = 'completed' WHERE id = ?1",
            [schedule_id],
        );
        eprintln!(
            "[SDOES Guardian] Block '{task_name}' completed cleanly — +{BLOCK_COMPLETION_BONUS} (score: {new_score})"
        );
        return Ok(new_score);
    }
    db::read_focus_score_from_conn(conn)
}

pub fn start_session(conn: &Connection, schedule_id: Option<i64>) -> Result<FocusSessionState, String> {
    let id = resolve_schedule_id(conn, schedule_id)?;
    conn.execute(
        "UPDATE focus_sessions
         SET is_active = 1,
             schedule_id = ?1,
             started_at = datetime('now'),
             ended_at = NULL
         WHERE id = 1",
        [id],
    )
    .map_err(|e| format!("activate focus session: {e}"))?;

    read_session(conn)
}

pub fn stop_session(conn: &Connection) -> Result<FocusSessionState, String> {
    conn.execute(
        "UPDATE focus_sessions
         SET is_active = 0,
             ended_at = datetime('now')
         WHERE id = 1",
        [],
    )
    .map_err(|e| format!("deactivate focus session: {e}"))?;

    read_session(conn)
}

fn read_session(conn: &Connection) -> Result<FocusSessionState, String> {
    read_session_public(conn)
}

pub fn read_session_public(conn: &Connection) -> Result<FocusSessionState, String> {
    conn.query_row(
        "SELECT fs.is_active, fs.schedule_id, s.task_name, fs.started_at
         FROM focus_sessions fs
         LEFT JOIN schedules s ON s.id = fs.schedule_id
         WHERE fs.id = 1",
        [],
        |row| {
            let is_active: i64 = row.get(0)?;
            Ok(FocusSessionState {
                is_active: is_active != 0,
                schedule_id: row.get(1)?,
                task_name: row.get(2)?,
                started_at: row.get(3)?,
            })
        },
    )
    .map_err(|e| format!("read focus session: {e}"))
}

#[cfg(windows)]
fn get_visible_windows() -> HashMap<isize, (u32, u32)> {
    {
        // Existing Windows implementation (unchanged from previous)
        struct WindowCollector {
            windows: HashMap<isize, (u32, u32)>,
        }

        unsafe fn get_class_name(hwnd: HWND) -> String {
            let mut class_name = [0u16; 256];
            let len = GetClassNameW(hwnd, &mut class_name);
            if len > 0 {
                String::from_utf16_lossy(&class_name[..len as usize])
            } else {
                String::new()
            }
        }

        unsafe fn get_uwp_real_pid(hwnd: HWND, parent_pid: u32) -> u32 {
            struct ChildCollector {
                parent_pid: u32,
                child_pid: u32,
            }

            unsafe extern "system" fn enum_child_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
                unsafe {
                    let collector = &mut *(lparam.0 as *mut ChildCollector);
                    let mut pid = 0u32;
                    GetWindowThreadProcessId(hwnd, Some(&mut pid));
                    if pid != 0 && pid != collector.parent_pid {
                        collector.child_pid = pid;
                        return BOOL(0); // Stop enumerating
                    }
                    BOOL(1)
                }
            }

            let mut collector = ChildCollector {
                parent_pid,
                child_pid: parent_pid,
            };

            let _ = EnumChildWindows(
                hwnd,
                Some(enum_child_proc),
                LPARAM(&mut collector as *mut _ as isize),
            );

            collector.child_pid
        }

        unsafe extern "system" fn enum_windows_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
            unsafe {
                let collector = &mut *(lparam.0 as *mut WindowCollector);
                if !IsWindowVisible(hwnd).as_bool() {
                    return BOOL(1);
                }

                let mut buffer = [0u16; 1024];
                let len = GetWindowTextW(hwnd, &mut buffer);
                if len <= 0 {
                    return BOOL(1);
                }

                let title = String::from_utf16_lossy(&buffer[..len as usize]);
                if title.trim().is_empty() {
                    return BOOL(1);
                }

                let mut pid = 0u32;
                GetWindowThreadProcessId(hwnd, Some(&mut pid));
                if pid != 0 {
                    let owner = pid;
                    let class_name = get_class_name(hwnd);
                    if class_name == "ApplicationFrameWindow" {
                        pid = get_uwp_real_pid(hwnd, pid);
                    }
                    collector.windows.insert(hwnd.0 as isize, (owner, pid));
                }
                BOOL(1)
            }
        }

        let mut collector = WindowCollector {
            windows: HashMap::new(),
        };
        unsafe {
            let _ = EnumWindows(
                Some(enum_windows_proc),
                LPARAM(&mut collector as *mut _ as isize),
            );
        }
        collector.windows
    }

}

/// Linux / macOS: process keys of apps found by the app scanner.
#[cfg(not(windows))]
fn known_app_keys(conn: &Connection) -> HashSet<String> {
    let mut keys = HashSet::new();
    if let Ok(mut stmt) = conn.prepare("SELECT exe_name FROM installed_apps") {
        if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(0)) {
            for exe in rows.flatten() {
                keys.insert(process_policy::process_key(&exe));
            }
        }
    }
    keys
}

/// SDOES's own helper processes (WebView2 / WebKit renderers) must never be closed.
fn own_descendants(system: &System, own_pid: u32) -> HashSet<u32> {
    let mut out = HashSet::new();
    for (pid, proc_) in system.processes() {
        let mut cur = proc_.parent();
        let mut hops = 0;
        while let Some(parent) = cur {
            if parent.as_u32() == own_pid {
                out.insert(pid.as_u32());
                break;
            }
            hops += 1;
            if hops > 16 { break; }
            cur = system.process(parent).and_then(|p| p.parent());
        }
    }
    out
}

/// Best name for a process: full executable name when available (Linux truncates
/// `name()` to 15 characters), otherwise the reported name.
fn process_display_raw(process: &sysinfo::Process) -> String {
    #[cfg(not(windows))]
    {
        if let Some(exe) = process.exe() {
            if let Some(name) = exe.file_name().and_then(|n| n.to_str()) {
                if !name.is_empty() {
                    return name.to_string();
                }
            }
        }
    }
    process.name().to_string_lossy().to_string()
}

fn get_app_display_info(conn: &Connection, exe_name: &str) -> (String, Option<String>) {
    let result = conn.query_row(
        "SELECT display_name, icon_base64 FROM installed_apps WHERE LOWER(exe_name) = LOWER(?1) LIMIT 1",
        [exe_name],
        |row| Ok((row.get::<_, String>(0)?, row.get::<_, Option<String>>(1)?))
    );
    match result {
        Ok((display_name, icon_base64)) => (display_name, icon_base64),
        Err(_) => {
            (friendly_process_name(exe_name).to_string(), None)
        }
    }
}

fn enforcement_tick(app: &AppHandle, pool: &DbPool) -> Result<(), String> {
    let _guard = enforcement_lock()
        .lock()
        .map_err(|e| format!("guardian mutex poisoned: {e}"))?;

    let conn = pool.get().map_err(|e| e.to_string())?;
    let session = read_session(&conn)?;

    if !session.is_active {
        #[cfg(windows)]
        crate::ego_overlay::publish(HashMap::new());
        let was_empty = {
            if let Ok(map) = pending_grace_map().lock() {
                map.is_empty()
            } else {
                true
            }
        };
        clear_pending_grace();
        if !was_empty {
            let _ = app.emit("warning-clear", json!({}));
        }
        return Ok(());
    }

    // LIVE settings — flipped OFF in Settings takes effect on this very tick
    let settings = EnforcementSettings::load(pool);
    if settings.block_level == BlockLevel::Off {
        #[cfg(windows)]
        crate::ego_overlay::publish(HashMap::new());
        let had_pending = !pending_grace_map().lock().map(|m| m.is_empty()).unwrap_or(true);
        clear_pending_grace();
        if had_pending {
            let _ = app.emit("warning-clear", json!({}));
        }
        return Ok(());
    }

    let grace_secs = settings.effective_grace();

    let schedule_id = session
        .schedule_id
        .ok_or_else(|| "active session missing schedule_id".to_string())?;

    let db_permitted = build_database_permitted_set(&conn, schedule_id)?;
    let own_pid = sysinfo::get_current_pid().map_err(|e| e.to_string())?.as_u32();
    #[cfg(windows)]
    let windows = get_visible_windows();
    #[cfg(windows)]
    let visible_pids: HashSet<u32> = windows.values().map(|(_,pid)| *pid).collect();
    let until = crate::web_enforcer::block_end_epoch_ms(&conn, schedule_id);
    #[cfg(windows)]
    let overlay = settings.block_level != BlockLevel::Light &&
        db::read_system_setting(pool, "desktop_block_action")?.as_deref() == Some("overlay");
    #[cfg(windows)]
    let mut covered = HashMap::new();
    #[cfg(not(windows))]
    let known_apps = known_app_keys(&conn);

    let was_empty = {
        if let Ok(map) = pending_grace_map().lock() {
            map.is_empty()
        } else {
            true
        }
    };

    let mut system_guard = get_system_monitor().lock().map_err(|e| format!("lock system monitor: {e}"))?;
    system_guard.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        guardian_process_refresh_kind(),
    );
    let own_children = own_descendants(&system_guard, own_pid);

    let mut seen_pids = HashSet::new();

    for (pid, process) in system_guard.processes() {
        let pid_u32 = pid.as_u32();
        if pid_u32 == own_pid || pid_u32 <= 4 || own_children.contains(&pid_u32) {
            continue;
        }

        let process_name = normalize_exe_name(&process_display_raw(process));
        if process_name.is_empty() {
            continue;
        }
        let key = process_policy::process_key(&process_name);

        seen_pids.insert(pid_u32);

        let explicitly_permitted = db_permitted.contains(&key);
        if process_policy::is_os_protected_with_path(&key, process.exe()) || explicitly_permitted {
            remove_pending_grace(pid_u32);
            continue;
        }

        // Overlay mode never enters the process-closing or grace-period paths.
        #[cfg(windows)]
        if overlay {
            if visible_pids.contains(&pid_u32) && !process_policy::is_tamper_tool(&key)
                && !(is_browser(&process_name) && check_browser_extension()) {
                let (name, icon) = get_app_display_info(&conn, &process_name);
                for (&hwnd, &(owner, pid)) in &windows {
                    if pid == pid_u32 {
                        covered.insert(hwnd, (owner, crate::ego_overlay::Notice {
                            name: name.clone(), icon: icon.clone(), task: session.task_name.clone(),
                            until, schedule: schedule_id, demo: None,
                        }));
                    }
                }
            }
            continue;
        }

        // Task Manager & friends: closed at once (they could end SDOES during the grace period).
        if process_policy::is_tamper_tool(&key) {
            if settings.block_level != BlockLevel::Light && process.kill() {
                let _ = db::log_enforcement_violation(&conn, &process_name, VIOLATION_SCORE_DELTA);
                remove_pending_grace(pid_u32);
                let _ = app.emit(
                    "enforcement-violation",
                    json!({
                        "process_name": friendly_process_name(&process_name),
                        "score_delta": VIOLATION_SCORE_DELTA,
                        "schedule_id": schedule_id,
                        "task_name": session.task_name,
                        "reason": "Process tools are locked during a focus block.",
                    }),
                );
                continue;
            }
        }

        if is_browser(&process_name) && check_browser_extension() {
            // Browser is supervised by the connected extension (incognito included).
            remove_pending_grace(pid_u32);
            continue;
        }

        // Only act on real user-facing apps:
        // Windows → owns a visible titled window; Linux/macOS → app found by the
        // app scanner, a browser, or a tamper tool. Background tools are never touched.
        #[cfg(windows)]
        let is_candidate = visible_pids.contains(&pid_u32) || process_policy::is_tamper_tool(&key);
        #[cfg(not(windows))]
        let is_candidate = known_apps.contains(&key)
            || process_policy::is_browser(&key)
            || process_policy::is_tamper_tool(&key);
        if !is_candidate {
            continue;
        }

        handle_violating_process(
            app,
            &conn,
            process,
            pid_u32,
            &process_name,
            schedule_id,
            &session.task_name,
            settings.block_level,
            grace_secs,
        )?;
    }

    #[cfg(windows)]
    {
        crate::ego_overlay::publish(covered);
        if overlay {
            clear_pending_grace();
            if !was_empty { let _ = app.emit("warning-clear", json!({})); }
            return Ok(());
        }
    }
    prune_stale_grace(&seen_pids);

    let is_empty = {
        if let Ok(map) = pending_grace_map().lock() {
            map.is_empty()
        } else {
            true
        }
    };

    if !is_empty {
        let mut violating_by_key: HashMap<String, (String, String, Option<String>, u64)> = HashMap::new();
        let now = Instant::now();

        if let Ok(pending) = pending_grace_map().lock() {
            for entry in pending.values() {
                let app_key = process_policy::process_key(&entry.process_name);
                let elapsed = now.duration_since(entry.warned_at).as_secs();
                let seconds_remaining = grace_secs.saturating_sub(elapsed);
                if let Some(existing) = violating_by_key.get_mut(&app_key) {
                    if seconds_remaining < existing.3 {
                        existing.3 = seconds_remaining;
                    }
                } else {
                    let (display_name, icon_base64) = get_app_display_info(&conn, &entry.process_name);
                    violating_by_key.insert(
                        app_key,
                        (display_name, entry.process_name.clone(), icon_base64, seconds_remaining),
                    );
                }
            }
        }

        let mut violating_apps: Vec<serde_json::Value> = violating_by_key
            .into_values()
            .map(|(display_name, exe_name, icon_base64, seconds_remaining)| {
                json!({
                    "name": display_name,
                    "exe_name": exe_name,
                    "icon_base64": icon_base64,
                    "seconds_remaining": seconds_remaining,
                })
            })
            .collect();
        violating_apps.sort_by(|a, b| {
            let sa = a["seconds_remaining"].as_u64().unwrap_or(u64::MAX);
            let sb = b["seconds_remaining"].as_u64().unwrap_or(u64::MAX);
            sa.cmp(&sb).then_with(|| {
                a["name"]
                    .as_str()
                    .unwrap_or("")
                    .cmp(b["name"].as_str().unwrap_or(""))
            })
        });

        if settings.distraction_alerts {
            let message = match settings.block_level {
                BlockLevel::Light => format!(
                    "Distraction detected — SDOES is watching. Close these to stay focused: {}.",
                    violating_apps.iter().filter_map(|v| v["name"].as_str()).collect::<Vec<_>>().join(", ")
                ),
                _ => format!(
                    "We are killing these applications in {} seconds. Please focus on your allowed applications and softwares. Please be focused.",
                    grace_secs
                ),
            };
            let payload = json!({
                "violating_apps": violating_apps,
                "focus_until_ms": until,
                "focus_task": session.task_name,
                "warn_only": settings.block_level == BlockLevel::Light,
                "grace_seconds": grace_secs,
                "message": message,
            });
            let _ = app.emit("warning-animation", payload);
        }
    } else {
        if !was_empty {
            let _ = app.emit("warning-clear", json!({}));
        }
    }

    Ok(())
}

fn handle_violating_process(
    app: &AppHandle,
    conn: &Connection,
    process: &sysinfo::Process,
    pid_u32: u32,
    process_name: &str,
    schedule_id: i64,
    task_name: &Option<String>,
    block_level: BlockLevel,
    grace_secs: u64,
) -> Result<(), String> {
    let now = Instant::now();
    let mut pending = pending_grace_map()
        .lock()
        .map_err(|e| format!("grace map lock: {e}"))?;

    if let Some(entry) = pending.get(&pid_u32) {
        if now.duration_since(entry.warned_at) >= Duration::from_secs(grace_secs.max(1)) {
            drop(pending);
            // LIGHT mode: warn forever, never kill.
            if block_level == BlockLevel::Light {
                let mut pending = pending_grace_map()
                    .lock()
                    .map_err(|e| format!("grace map lock: {e}"))?;
                if let Some(entry) = pending.get_mut(&pid_u32) {
                    entry.warned_at = now; // re-arm the warning window
                }
                return Ok(());
            }
            if !process.kill() {
                return Ok(());
            }
            #[cfg(windows)]
            crate::ego_overlay::remember(schedule_id, get_app_display_info(conn, process_name).0);
            remove_pending_grace(pid_u32);
            // Multi-process apps (e.g. Electron/browsers) share one log + notification per 60s window,
            // while still terminating every expired PID cleanly.
            if recently_logged(conn, process_name)? {
                return Ok(());
            }
            let new_score =
                db::log_enforcement_violation(conn, process_name, VIOLATION_SCORE_DELTA)?;

            let friendly = friendly_process_name(process_name);
            let payload = json!({
                "process_name": friendly,
                "score_delta": VIOLATION_SCORE_DELTA,
                "focus_score": new_score,
                "schedule_id": schedule_id,
                "task_name": task_name,
            });
            app.emit("enforcement-violation", payload)
                .map_err(|e| format!("emit enforcement-violation: {e}"))?;
            let state_ref = app.try_state::<crate::commands::AppState>();
            crate::notifications::send_os_notification(
                app,
                state_ref.as_ref().map(|s| &s.db),
                "Distraction Closed",
                &format!("Closed {friendly} during your focus block."),
            );
        }
        return Ok(());
    }

    pending.insert(
        pid_u32,
        PendingGrace {
            process_name: process_name.to_string(),
            warned_at: now,
            schedule_id,
            task_name: task_name.clone(),
        },
    );
    drop(pending);

    Ok(())
}

fn remove_pending_grace(pid: u32) {
    if let Ok(mut map) = pending_grace_map().lock() {
      map.remove(&pid);
    }
}

fn clear_pending_grace() {
    if let Ok(mut map) = pending_grace_map().lock() {
      map.clear();
    }
}

fn prune_stale_grace(seen_pids: &HashSet<u32>) {
    if let Ok(mut map) = pending_grace_map().lock() {
      map.retain(|pid, _| seen_pids.contains(pid));
    }
}

#[allow(dead_code)]
fn is_system_infrastructure_process(process_name: &str) -> bool {
    process_policy::is_os_protected(&process_policy::process_key(process_name))
}

/// Process keys allowed for this block (global whitelist + block apps + block resources).
fn build_database_permitted_set(conn: &Connection, schedule_id: i64) -> Result<HashSet<String>, String> {
    let mut permitted = HashSet::new();

    // 1. Global whitelisted apps
    let mut stmt = conn
        .prepare("SELECT exe_name FROM installed_apps WHERE is_whitelisted = 1")
        .map_err(|e| format!("prepare whitelisted apps: {e}"))?;
    let rows = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| format!("query whitelisted apps: {e}"))?;
    for exe in rows.flatten() {
        permitted.insert(process_policy::process_key(&exe));
    }

    // 2. Schedule-specific whitelisted apps
    let mut sched_app_stmt = conn
        .prepare("SELECT process_name FROM schedule_permitted_apps WHERE schedule_id = ?1")
        .map_err(|e| format!("prepare schedule permitted apps: {e}"))?;
    let sched_app_rows = sched_app_stmt
        .query_map([schedule_id], |row| row.get::<_, String>(0))
        .map_err(|e| format!("query schedule permitted apps: {e}"))?;
    for exe in sched_app_rows.flatten() {
        permitted.insert(process_policy::process_key(&exe));
    }

    // 3. App/process resources assigned to this schedule block (paths or names)
    let mut resource_stmt = conn
        .prepare("SELECT resource_value FROM assigned_resources WHERE schedule_id = ?1")
        .map_err(|e| format!("prepare assigned resources: {e}"))?;
    let resources = resource_stmt
        .query_map([schedule_id], |row| row.get::<_, String>(0))
        .map_err(|e| format!("query assigned resources: {e}"))?;
    for value in resources.flatten() {
        let v = value.trim();
        if v.starts_with("http://") || v.starts_with("https://") {
            continue;
        }
        permitted.insert(process_policy::process_key(v));
    }

    Ok(permitted)
}

#[allow(dead_code)]
fn is_database_permitted_process(process_name: &str, permitted: &HashSet<String>) -> bool {
    permitted.contains(&process_policy::process_key(process_name))
}

/// Name used in logs/UI. Windows keeps the familiar `chrome.exe` form;
/// Linux/macOS keep the real executable name (no fake `.exe` suffix).
fn normalize_exe_name(raw: &str) -> String {
    let trimmed = raw.trim().trim_matches('"');
    let file = Path::new(trimmed)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(trimmed);
    let lower = file.to_lowercase();
    if cfg!(windows) && !lower.contains('.') {
        format!("{lower}.exe")
    } else {
        lower
    }
}

fn recently_logged(conn: &Connection, process_name: &str) -> Result<bool, String> {
    let count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM focus_logs
             WHERE event_type = 'VIOLATION'
               AND target = ?1
               AND datetime(created_at) >= datetime('now', '-60 seconds')",
            [process_name],
            |row| row.get(0),
        )
        .map_err(|e| format!("check recent violation: {e}"))?;
    Ok(count > 0)
}

fn parse_hhmm(value: &str) -> Option<i64> {
    NaiveTime::parse_from_str(value, "%H:%M")
        .ok()
        .map(|t| t.hour() as i64 * 60 + t.minute() as i64)
}

fn is_break_block(task_name: &str, status: &str) -> bool {
    status.eq_ignore_ascii_case("break")
        || task_name.to_ascii_lowercase().contains("break")
        || task_name.to_ascii_lowercase().contains("lunch")
}

/* ── Break reminder engine (live settings: break_reminders / break_interval /
      break_duration / quiet_hours — all honored in real time) ── */

static LAST_BREAK_NOTIFIED_MIN: AtomicU64 = AtomicU64::new(0);

pub fn break_reminder_tick(app: &AppHandle, pool: &DbPool) -> Result<(), String> {
    // Throttle to once per minute
    let now_epoch_min = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
        / 60;
    let last = LAST_BREAK_NOTIFIED_MIN.load(Ordering::Relaxed);
    if now_epoch_min <= last {
        return Ok(());
    }

    // Only remind during an active focus session
    let conn = pool.get().map_err(|e| e.to_string())?;
    let session = read_session(&conn)?;
    if !session.is_active {
        return Ok(());
    }

    // Setting OFF → engine fully off (real-time)
    if !db::read_setting_flag(pool, "break_reminders", true) {
        return Ok(());
    }
    if db::within_quiet_hours(pool) {
        return Ok(());
    }

    let interval_min = db::read_setting_u64(pool, "break_interval", 60, 10, 240) as u64;
    let duration_min = db::read_setting_u64(pool, "break_duration", 15, 5, 60) as u64;

    // When did this session start?
    let started_at: Option<String> = conn
        .query_row("SELECT started_at FROM focus_sessions WHERE id = 1", [], |r| r.get(0))
        .map_err(|e| format!("read session start: {e}"))?;
    let elapsed_min = started_at
        .and_then(|s| chrono::NaiveDateTime::parse_from_str(&s, "%Y-%m-%d %H:%M:%S").ok())
        .map(|t| {
            let now = chrono::Local::now().naive_local();
            (now - t).num_minutes().max(0) as u64
        })
        .unwrap_or(0);

    if elapsed_min < interval_min || elapsed_min % interval_min >= 2 {
        // Not yet due, or we're more than 2 min past a due mark (already fired)
        return Ok(());
    }

    LAST_BREAK_NOTIFIED_MIN.store(now_epoch_min, Ordering::Relaxed);

    let _ = app.emit(
        "break-reminder",
        json!({
            "message": format!("You've been focusing for {} minutes. Take a {}-minute break!", elapsed_min, duration_min),
            "duration_minutes": duration_min,
        }),
    );

    crate::notifications::send_os_notification(
        app,
        Some(pool),
        "Time for a break",
        &format!(
            "{} minutes of focus done — stretch your legs for {} minutes.",
            elapsed_min, duration_min
        ),
    );

    Ok(())
}

#[cfg(target_os = "linux")]
#[allow(dead_code)]
pub fn get_running_apps_linux() -> Vec<String> {
    use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System};
    let mut sys = System::new();
    sys.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());
    sys.processes()
        .values()
        .filter_map(|p| {
            let name = p.name().to_string_lossy().to_string();
            if crate::scanner::is_linux_system_process(&name) { return None; }
            Some(name)
        })
        .collect()
}
