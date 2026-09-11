use crate::db::{self, DbPool, FocusSessionState};
use chrono::{Local, NaiveTime, Timelike};
use rusqlite::Connection;
use serde_json::json;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use sysinfo::{ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter};

#[cfg(windows)]
use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
#[cfg(windows)]
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible,
    GetClassNameW, EnumChildWindows,
};

#[cfg(target_os = "macos")]
use std::ffi::c_void;

#[cfg(target_os = "macos")]
use std::os::raw::c_ulong;

#[cfg(target_os = "macos")]
extern "C" {
    fn CGWindowListCopyWindowInfo(
        options: u32,
        place: u64,
    ) -> *mut c_void;
}

#[cfg(target_os = "macos")]
extern "C" {
    fn CFDictionaryGetValue(
        dictionary: *const c_void,
        key: *const c_void,
    ) -> *const c_void;
}

#[cfg(target_os = "macos")]
extern "C" {
    fn CFStringGetCString(
        string: *const c_void,
        buffer: *mut u8,
        buffer_size: usize,
        encoding: u32,
    ) -> bool;
}

#[cfg(target_os = "macos")]
extern "C" {
    fn CFRelease(_: *const c_void);
}

#[cfg(target_os = "macos")]
const kCGWindowListOptionOnScreenOnly: u32 = 1 << 0;

#[cfg(target_os = "macos")]
const kCGWindowListOptionDefault: u32 = 0;

#[cfg(target_os = "macos")]
const kCGNullWindowID: u64 = 0;



#[cfg(target_os = "linux")]
fn proc_based_pids(pids: &mut HashSet<u32>) -> () {
    // Read /proc directory to find PIDs
    if let Ok(entries) = std::fs::read_dir("/proc") {
        for entry in entries.flatten() {
            let name = entry.file_name();
            let name_str = match name.to_str() {
                Some(s) => s,
                None => continue,
            };

            // Skip non-numeric directories
            if !name_str.parse::<u64>().is_ok() {
                continue;
            }

            let pid = name_str.parse::<u32>().unwrap_or(0);
            if pid == 0 || pid <= 4 {
                continue;
            }

            // Check /proc/[pid]/cmdline for the process name
            let cmdline_path = format!("/proc/{}/cmdline", name_str);
            if let Ok(cmdline) = std::fs::read_to_string(&cmdline_path) {
                // Check if process has an X11 display (indicator of visible window)
                let has_display = cmdline.contains("DISPLAY=") || 
                    std::env::var("DISPLAY").is_ok();
                
                if has_display {
                    pids.insert(pid);
                }
            }
        }
    }
}

const GUARDIAN_TICK_SECS: u64 = 5;
const SCHEDULE_SYNC_TICKS: u64 = 12; // 12 × 5s = 60s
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


pub fn friendly_process_name(process_name: &str) -> &str {
    match process_name {
        "chrome.exe" => "Google Chrome",
        "msedge.exe" => "Microsoft Edge",
        "brave.exe" => "Brave Browser",
        "firefox.exe" => "Mozilla Firefox",
        "opera.exe" => "Opera Browser",
        "vivaldi.exe" => "Vivaldi Browser",
        "code.exe" => "VS Code",
        "idea64.exe" => "IntelliJ IDEA",
        "devenv.exe" => "Visual Studio",
        _ => process_name,
    }
}

fn is_browser(process_name: &str) -> bool {
    let lower = process_name.to_lowercase();
    matches!(
        lower.as_str(),
        "chrome.exe"
            | "msedge.exe"
            | "brave.exe"
            | "firefox.exe"
            | "opera.exe"
            | "vivaldi.exe"
    )
}

fn check_browser_extension() -> bool {
    let last = crate::web_enforcer::LAST_EXTENSION_PING.load(Ordering::SeqCst);
    if last == 0 {
        return false;
    }
    if !crate::web_enforcer::EXTENSION_ACTIVE.load(Ordering::SeqCst) {
        return false;
    }
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    now.saturating_sub(last) < 8
}

fn get_system_monitor() -> &'static Mutex<System> {
    SYSTEM_MONITOR.get_or_init(|| {
        Mutex::new(System::new_with_specifics(
            sysinfo::RefreshKind::nothing()
                .with_processes(sysinfo::ProcessRefreshKind::everything())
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
                    eprintln!("[SDES Guardian] schedule tick maintenance error: {err}");
                }
                if let Err(err) = break_reminder_tick(&app_handle, &pool_clone) {
                    eprintln!("[SDES Guardian] break reminder error: {err}");
                }
                if run_schedule_sync {
                    if let Err(err) = schedule_sync_tick(&app_handle, &pool_clone) {
                        eprintln!("[SDES Guardian] schedule sync error: {err}");
                    }
                }
                if let Err(err) = enforcement_tick(&app_handle, &pool_clone) {
                    eprintln!("[SDES Guardian] tick error: {err}");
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
    println!("[SDES Guardian] Stale heartbeat detected. Restarting guardian loop...");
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

/// Every minute: auto start/stop focus sessions based on the live schedule.
fn schedule_sync_tick(app: &AppHandle, pool: &DbPool) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let session = read_session(&conn)?;
    let active_block = find_active_schedule_id(&conn);

    match active_block {
        Some(schedule_id) if !session.is_active => {
            let updated = start_session(&conn, Some(schedule_id))?;
            let _ = app.emit(
                "focus-session-started",
                json!({
                    "schedule_id": schedule_id,
                    "task_name": updated.task_name,
                    "message": "Focus block started — enforcement active.",
                }),
            );
        }
        Some(schedule_id) if session.schedule_id != Some(schedule_id) => {
            let updated = start_session(&conn, Some(schedule_id))?;
            let _ = app.emit(
                "focus-session-started",
                json!({
                    "schedule_id": schedule_id,
                    "task_name": updated.task_name,
                    "message": "Switched to current focus block.",
                }),
            );
        }
        None if session.is_active => {
            award_block_completion_if_clean(&conn, &session)?;
            stop_session(&conn)?;
            clear_pending_grace();
            let _ = app.emit(
                "focus-session-stopped",
                json!({ "message": "No active schedule — SDES sleeping, enforcement paused." }),
            );
        }
        _ => {}
    }

    Ok(())
}

fn award_block_completion_if_clean(conn: &Connection, session: &FocusSessionState) -> Result<(), String> {
    let schedule_id = session.schedule_id.unwrap_or(0);
    let task_name = session.task_name.as_deref().unwrap_or("Focus Block");
    if schedule_id > 0 {
        let new_score = db::log_block_completion_bonus(conn, schedule_id, task_name, BLOCK_COMPLETION_BONUS)?;
        let _ = conn.execute(
            "UPDATE schedules SET status = 'completed' WHERE id = ?1",
            [schedule_id],
        );
        eprintln!(
            "[SDES Guardian] Block '{task_name}' completed cleanly — +{BLOCK_COMPLETION_BONUS} (score: {new_score})"
        );
    }
    Ok(())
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

fn get_visible_window_pids() -> HashSet<u32> {
    #[cfg(windows)]
    {
        // Existing Windows implementation (unchanged from previous)
        struct WindowCollector {
            pids: HashSet<u32>,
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
                    let class_name = get_class_name(hwnd);
                    if class_name == "ApplicationFrameWindow" {
                        pid = get_uwp_real_pid(hwnd, pid);
                    }
                    collector.pids.insert(pid);
                }
                BOOL(1)
            }
        }

        let mut collector = WindowCollector {
            pids: HashSet::new(),
        };
        unsafe {
            let _ = EnumWindows(
                Some(enum_windows_proc),
                LPARAM(&mut collector as *mut _ as isize),
            );
        }
        collector.pids
    }

    #[cfg(target_os = "macos")]
    {
        let mut pids = HashSet::new();
        
        // Call CGWindowListCopyWindowInfo to get all on-screen windows
        let options = kCGWindowListOptionOnScreenOnly;
        let windows: *mut c_void = unsafe {
            CGWindowListCopyWindowInfo(options, kCGNullWindowID)
        };
        
        if !windows.is_null() {
            // The result is a CFArray of CFDictionary entries
            let count = unsafe { objc_msg_send::<id>(windows, "count") };
            
            for i in 0..count {
                let window_dict: *mut c_void = unsafe {
                    objc_msg_send::<id>(windows, "objectAtIndex:", i)
                };
                
                if window_dict.is_null() {
                    continue;
                }
                
                // Get the owner PID from the dictionary
                let pid: u32 = unsafe {
                    let key = "kCGWindowOwnerPID\0" as *const u8 as *const c_void;
                    let value: *mut c_void = objc_msg_send(window_dict, "objectForKey:", key);
                    if !value.is_null() {
                        // The value is an NSNumber, extract the integer value
                        let number: id = unsafe { *(value as *const id) };
                        let pid_val: i64 = unsafe { objc_msg_send(number, "integerValue") };
                        pid_val as u32
                    } else {
                        0
                    }
                };
                
                if pid > 0 && pid < 65536 {
                    pids.insert(pid);
                }
            }
        }
        
        // Release the CGWindowList copy
        unsafe { CFRelease(windows) };
        
        pids
    }

    #[cfg(target_os = "linux")]
    {
        // Linux: try xlsclients first, fall back to /proc scanning
        let mut pids = HashSet::new();
        
        let output = std::process::Command::new("xlsclients")
            .args(["-tree"])
            .output();
        
        match &output {
            Ok(output) => {
                let stdout = String::from_utf8_lossy(&output.stdout);
                if stdout.trim().is_empty() {
                    eprintln!("[SDES Guardian] xlsclients returned empty (likely Wayland). Falling back to /proc.");
                    proc_based_pids(&mut pids);
                } else {
                    for line in stdout.lines() {
                    let parts: Vec<&str> = line.split_whitespace().collect();
                    if parts.len() >= 2 {
                        if let Some(pid_str) = parts.get(1) {
                            if let Ok(pid) = pid_str.parse::<u32>() {
                                if pid > 4 {
                                    pids.insert(pid);
                                }
                            }
                        }
                    }
                }
            }
            }
            Err(e) => {
                eprintln!("[SDES Guardian] xlsclients failed: {}. Falling back to /proc.", e);
                // xlsclients not available, use /proc-based approach
                if let Ok(entries) = std::fs::read_dir("/proc") {
                    for entry in entries.flatten() {
                        let name = entry.file_name();
                        let name_str = match name.to_str() {
                            Some(s) => s,
                            None => continue,
                        };
                        
                        if !name_str.parse::<u64>().is_ok() {
                            continue;
                        }
                        
                        let pid = name_str.parse::<u32>().unwrap_or(0);
                        if pid == 0 || pid <= 4 {
                            continue;
                        }
                        
                        // Check /proc/[pid]/cmdline for DISPLAY env var indicator
                        let cmdline_path = format!("/proc/{}/cmdline", name_str);
                        if let Ok(cmdline) = std::fs::read_to_string(&cmdline_path) {
                            // A process with DISPLAY set likely has a visible window
                            if cmdline.contains("DISPLAY") || std::env::var("DISPLAY").is_ok() {
                                pids.insert(pid);
                            }
                        }
                    }
                }
            }
        }
        pids
    }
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
    let visible_pids = get_visible_window_pids();

    let was_empty = {
        if let Ok(map) = pending_grace_map().lock() {
            map.is_empty()
        } else {
            true
        }
    };

    let mut system_guard = get_system_monitor().lock().map_err(|e| format!("lock system monitor: {e}"))?;
    system_guard.refresh_processes(ProcessesToUpdate::All, true);

    let mut seen_pids = HashSet::new();

    for (pid, process) in system_guard.processes() {
        let pid_u32 = pid.as_u32();
        if pid_u32 == own_pid || pid_u32 <= 4 {
            continue;
        }

        let process_name = normalize_exe_name(&process.name().to_string_lossy());
        if process_name.is_empty() {
            continue;
        }

        seen_pids.insert(pid_u32);

        let mut is_permitted = is_system_infrastructure_process(&process_name)
            || is_database_permitted_process(&process_name, &db_permitted);

        if is_browser(&process_name) {
            // If the browser is explicitly in the permitted DB set, always allow it
            if is_database_permitted_process(&process_name, &db_permitted) {
                is_permitted = true;
            } else if check_browser_extension() {
                // Browser not explicitly permitted but extension is active and controlling it
                is_permitted = true;
            } else {
                is_permitted = false;
            }
        }

        if is_permitted {
            remove_pending_grace(pid_u32);
            continue;
        }

        // Only target processes with visible interactive windows.
        // Ignore background processes like compiler toolchains.
        let has_visible_window = visible_pids.contains(&pid_u32);
        if !has_visible_window {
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

    prune_stale_grace(&seen_pids);

    let is_empty = {
        if let Ok(map) = pending_grace_map().lock() {
            map.is_empty()
        } else {
            true
        }
    };

    if !is_empty {
        let mut violating_apps = Vec::new();
        let now = Instant::now();

        if let Ok(pending) = pending_grace_map().lock() {
            for entry in pending.values() {
                let (display_name, icon_base64) = get_app_display_info(&conn, &entry.process_name);
                let elapsed = now.duration_since(entry.warned_at).as_secs();
                let seconds_remaining = grace_secs.saturating_sub(elapsed);
                violating_apps.push(json!({
                    "name": display_name,
                    "exe_name": entry.process_name,
                    "icon_base64": icon_base64,
                    "seconds_remaining": seconds_remaining,
                }));
            }
        }

        if settings.distraction_alerts {
            let message = match settings.block_level {
                BlockLevel::Light => format!(
                    "Distraction detected — SDES is watching. Close these to stay focused: {}.",
                    violating_apps.iter().filter_map(|v| v["name"].as_str()).collect::<Vec<_>>().join(", ")
                ),
                _ => format!(
                    "We are killing these applications in {} seconds. Please focus on your allowed applications and softwares. Please be focused.",
                    grace_secs
                ),
            };
            let payload = json!({
                "violating_apps": violating_apps,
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
            if recently_logged(conn, process_name)? {
                return Ok(());
            }
            if !process.kill() {
                return Ok(());
            }
            let new_score =
                db::log_enforcement_violation(conn, process_name, VIOLATION_SCORE_DELTA)?;
            remove_pending_grace(pid_u32);

            let payload = json!({
                "process_name": friendly_process_name(process_name),
                "score_delta": VIOLATION_SCORE_DELTA,
                "focus_score": new_score,
                "schedule_id": schedule_id,
                "task_name": task_name,
            });
            app.emit("enforcement-violation", payload)
                .map_err(|e| format!("emit enforcement-violation: {e}"))?;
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

fn is_system_infrastructure_process(process_name: &str) -> bool {
    let process_name_lower = process_name.to_lowercase();
    SYSTEM_INFRASTRUCTURE_WHITELIST
        .iter()
        .any(|&allowed| process_name_lower == normalize_exe_name(allowed).to_lowercase())
}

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
        permitted.insert(normalize_exe_name(&exe));
    }

    // 2. Schedule-specific whitelisted apps
    let mut sched_app_stmt = conn
        .prepare("SELECT process_name FROM schedule_permitted_apps WHERE schedule_id = ?1")
        .map_err(|e| format!("prepare schedule permitted apps: {e}"))?;
    let sched_app_rows = sched_app_stmt
        .query_map([schedule_id], |row| row.get::<_, String>(0))
        .map_err(|e| format!("query schedule permitted apps: {e}"))?;
    for exe in sched_app_rows.flatten() {
        permitted.insert(normalize_exe_name(&exe));
    }

    // 3. App/process resources assigned to this schedule block
    let mut resource_stmt = conn
        .prepare("SELECT resource_value FROM assigned_resources WHERE schedule_id = ?1")
        .map_err(|e| format!("prepare assigned resources: {e}"))?;
    let resources = resource_stmt
        .query_map([schedule_id], |row| row.get::<_, String>(0))
        .map_err(|e| format!("query assigned resources: {e}"))?;

    for value in resources.flatten() {
        if let Some(exe) = exe_from_resource_path(&value) {
            permitted.insert(normalize_exe_name(&exe));
        }
        permitted.insert(normalize_exe_name(&value));
    }

    Ok(permitted)
}

fn is_database_permitted_process(process_name: &str, permitted: &HashSet<String>) -> bool {
    permitted.contains(process_name)
}

fn normalize_exe_name(raw: &str) -> String {
    let trimmed = raw.trim().trim_matches('"');
    let file = Path::new(trimmed)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(trimmed);
    let lower = file.to_ascii_lowercase();
    if lower.ends_with(".exe") {
        lower
    } else if lower.contains('.') {
        lower
    } else {
        format!("{lower}.exe")
    }
}

fn exe_from_resource_path(value: &str) -> Option<String> {
    let trimmed = value.trim().trim_matches('"');
    let path = Path::new(trimmed);
    path.file_name()
        .and_then(|n| n.to_str())
        .filter(|n| n.to_ascii_lowercase().ends_with(".exe"))
        .map(|s| s.to_string())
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
    use chrono::Timelike;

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

    if db::read_setting_flag(pool, "sound_enabled", true) {
        use tauri_plugin_notification::NotificationExt;
        let _ = app
            .notification()
            .builder()
            .title("Time for a break")
            .body(format!(
                "{} minutes of focus done — stretch your legs for {} minutes.",
                elapsed_min, duration_min
            ))
            .show();
    }

    Ok(())
}

#[cfg(target_os = "linux")]
pub fn get_running_apps_linux() -> Vec<String> {
    use sysinfo::{System, ProcessesToUpdate};
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    sys.processes()
        .values()
        .filter_map(|p| {
            let name = p.name().to_string_lossy().to_string();
            if crate::scanner::is_linux_system_process(&name) { return None; }
            Some(name)
        })
        .collect()
}
