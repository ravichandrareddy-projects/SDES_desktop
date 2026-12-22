use crate::db::DbPool;
use chrono::{Duration, Local, NaiveDate, NaiveTime, Timelike};
use serde::Serialize;
use std::collections::HashSet;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration as StdDuration, Instant};
use sysinfo::{CpuRefreshKind, Disks, MemoryRefreshKind, RefreshKind, System};

static IS_LOW_END_DEVICE: OnceLock<bool> = OnceLock::new();

/// Detects low-end hardware once at startup (<= 4 logical CPUs or <= 4 GiB RAM)
/// so background loops can scale down wakeup frequency automatically.
pub fn is_low_end_device() -> bool {
    *IS_LOW_END_DEVICE.get_or_init(|| {
        let mut sys = System::new_with_specifics(
            RefreshKind::nothing()
                .with_cpu(CpuRefreshKind::nothing())
                .with_memory(MemoryRefreshKind::nothing().with_ram()),
        );
        sys.refresh_memory();
        let cpus = sys.cpus().len();
        let total_ram_bytes = sys.total_memory();
        let four_gib: u64 = 4 * 1024 * 1024 * 1024;
        (cpus > 0 && cpus <= 4) || (total_ram_bytes > 0 && total_ram_bytes <= four_gib)
    })
}

const FOCUS_SCORE_BASE: i32 = 0;
const WARNING_PENALTY: i32 = 2;
const VIOLATION_PENALTY: i32 = 5;
const FRESH_CPU_MIN_WINDOW: StdDuration = StdDuration::from_millis(220);
const FRESH_CPU_MAX_WINDOW: StdDuration = StdDuration::from_secs(45);
const FRESH_CPU_SAMPLE_WAIT: StdDuration = StdDuration::from_millis(250);

/// Clamps a percentage to `[0.0, 100.0]`, converting `NaN`/infinities safely to `0.0`.
pub fn clamp_percent(value: f64) -> f32 {
    if !value.is_finite() {
        return 0.0;
    }
    value.clamp(0.0, 100.0) as f32
}

/// Computes CPU busy percentage from two `(idle, kernel, user)` cumulative counters.
/// On Windows `GetSystemTimes`, `kernel` time includes `idle` time, so busy = `(kernel + user) - idle`.
pub fn compute_cpu_percent_from_times(prev: (u64, u64, u64), cur: (u64, u64, u64)) -> f32 {
    let idle_delta = cur.0.saturating_sub(prev.0);
    let kernel_delta = cur.1.saturating_sub(prev.1);
    let user_delta = cur.2.saturating_sub(prev.2);
    let total = kernel_delta.saturating_add(user_delta);
    if total == 0 {
        return 0.0;
    }
    let busy = total.saturating_sub(idle_delta);
    clamp_percent((busy as f64 / total as f64) * 100.0)
}

/// Computes aggregate disk usage percentage from deduplicated `(total_bytes, available_bytes)` pairs.
pub fn compute_disk_usage_from_pairs(pairs: &[(u64, u64)]) -> f32 {
    let (disk_total, disk_used) = pairs.iter().fold((0_u64, 0_u64), |acc, &(total, available)| {
        let used = total.saturating_sub(available);
        (acc.0.saturating_add(total), acc.1.saturating_add(used))
    });
    if disk_total == 0 {
        return 0.0;
    }
    clamp_percent((disk_used as f64 / disk_total as f64) * 100.0)
}

/// Computes disk usage across mounted volumes, deduplicating mount points and preferring fixed disks.
pub fn compute_disk_usage_percent(disks: &Disks) -> f32 {
    let mut seen_mounts = HashSet::new();
    let mut fixed_pairs = Vec::new();
    let mut all_pairs = Vec::new();

    for disk in disks.list() {
        let total = disk.total_space();
        if total == 0 {
            continue;
        }
        let mount = disk.mount_point().to_string_lossy().to_ascii_lowercase();
        if !seen_mounts.insert(mount) {
            continue;
        }
        let pair = (total, disk.available_space());
        if !disk.is_removable() {
            fixed_pairs.push(pair);
        }
        all_pairs.push(pair);
    }

    if !fixed_pairs.is_empty() {
        compute_disk_usage_from_pairs(&fixed_pairs)
    } else {
        compute_disk_usage_from_pairs(&all_pairs)
    }
}

#[cfg(windows)]
fn filetime_to_u64(ft: windows::Win32::Foundation::FILETIME) -> u64 {
    ((ft.dwHighDateTime as u64) << 32) | (ft.dwLowDateTime as u64)
}

#[cfg(windows)]
fn read_windows_system_times() -> Result<(u64, u64, u64), String> {
    use windows::Win32::Foundation::FILETIME;
    use windows::Win32::System::Threading::GetSystemTimes;

    let mut idle = FILETIME::default();
    let mut kernel = FILETIME::default();
    let mut user = FILETIME::default();
    unsafe { GetSystemTimes(Some(&mut idle), Some(&mut kernel), Some(&mut user)) }
        .map_err(|e| format!("GetSystemTimes failed: {e}"))?;
    Ok((
        filetime_to_u64(idle),
        filetime_to_u64(kernel),
        filetime_to_u64(user),
    ))
}

pub struct HealthMonitor {
    system: Mutex<System>,
    disks: Mutex<Disks>,
    last_cpu_refresh: Mutex<Instant>,
    #[allow(dead_code)]
    prev_win_times: Mutex<Option<(u64, u64, u64, Instant)>>,
    last_cpu_pct: Mutex<f32>,
    app_start: Instant,
}

impl HealthMonitor {
    pub fn new() -> Self {
        let mut system = System::new_with_specifics(
            RefreshKind::nothing()
                .with_cpu(CpuRefreshKind::everything())
                .with_memory(MemoryRefreshKind::nothing().with_ram()),
        );
        system.refresh_cpu_usage();
        system.refresh_memory();
        let disks = Disks::new_with_refreshed_list();

        #[cfg(windows)]
        let initial_win = read_windows_system_times()
            .ok()
            .map(|(i, k, u)| (i, k, u, Instant::now()));
        #[cfg(not(windows))]
        let initial_win: Option<(u64, u64, u64, Instant)> = None;

        Self {
            system: Mutex::new(system),
            disks: Mutex::new(disks),
            last_cpu_refresh: Mutex::new(Instant::now()),
            prev_win_times: Mutex::new(initial_win),
            last_cpu_pct: Mutex::new(0.0),
            app_start: Instant::now(),
        }
    }

    /// Reads CPU usage without sleeping unless `require_fresh_window` is true and no fresh delta exists.
    fn sample_cpu_percent(&self, require_fresh_window: bool) -> Result<f32, String> {
        #[cfg(windows)]
        {
            if let Ok(t1) = read_windows_system_times() {
                let mut guard = self.prev_win_times.lock().map_err(|e| e.to_string())?;
                if let Some((pi, pk, pu, at)) = *guard {
                    let elapsed = at.elapsed();
                    if elapsed >= FRESH_CPU_MIN_WINDOW
                        && (!require_fresh_window || elapsed <= FRESH_CPU_MAX_WINDOW)
                    {
                        let pct = compute_cpu_percent_from_times((pi, pk, pu), t1);
                        *guard = Some((t1.0, t1.1, t1.2, Instant::now()));
                        if let Ok(mut cached) = self.last_cpu_pct.lock() {
                            *cached = pct;
                        }
                        return Ok(pct);
                    }
                }
                if !require_fresh_window {
                    return Ok(self.last_cpu_pct.lock().map(|v| *v).unwrap_or(0.0));
                }
                // Baseline is missing, too recent, or stale (>45s): release lock, sample over 250ms.
                *guard = Some((t1.0, t1.1, t1.2, Instant::now()));
                drop(guard);

                std::thread::sleep(FRESH_CPU_SAMPLE_WAIT);
                let t2 = read_windows_system_times()?;
                let pct = compute_cpu_percent_from_times(t1, t2);
                if let Ok(mut g2) = self.prev_win_times.lock() {
                    *g2 = Some((t2.0, t2.1, t2.2, Instant::now()));
                }
                if let Ok(mut cached) = self.last_cpu_pct.lock() {
                    *cached = pct;
                }
                return Ok(pct);
            }
        }

        // Fallback (non-Windows or if GetSystemTimes ever fails)
        let mut system = self.system.lock().map_err(|e| e.to_string())?;
        let mut last_refresh = self.last_cpu_refresh.lock().map_err(|e| e.to_string())?;
        let elapsed = last_refresh.elapsed();
        if require_fresh_window && (elapsed < sysinfo::MINIMUM_CPU_UPDATE_INTERVAL || elapsed > FRESH_CPU_MAX_WINDOW) {
            system.refresh_cpu_usage();
            std::thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);
            system.refresh_cpu_usage();
            *last_refresh = Instant::now();
        } else if elapsed >= sysinfo::MINIMUM_CPU_UPDATE_INTERVAL {
            system.refresh_cpu_usage();
            *last_refresh = Instant::now();
        }

        let pct = clamp_percent(system.global_cpu_usage() as f64);
        if let Ok(mut cached) = self.last_cpu_pct.lock() {
            *cached = pct;
        }
        Ok(pct)
    }

    fn collect_snapshot(&self, require_fresh_window: bool) -> Result<HealthSnapshot, String> {
        let cpu_usage_percent = self.sample_cpu_percent(require_fresh_window)?;

        let (memory_total_bytes, memory_used_bytes) = {
            let mut system = self.system.lock().map_err(|e| e.to_string())?;
            system.refresh_memory();
            (system.total_memory(), system.used_memory())
        };
        let memory_used_percent = if memory_total_bytes == 0 {
            0.0_f32
        } else {
            clamp_percent((memory_used_bytes as f64 / memory_total_bytes as f64) * 100.0)
        };

        let disk_usage_percent = {
            let mut disks = self.disks.lock().map_err(|e| e.to_string())?;
            disks.refresh(false);
            compute_disk_usage_percent(&disks)
        };

        let uptime_seconds = self.app_start.elapsed().as_secs();
        let os_uptime_seconds = System::uptime();

        Ok(HealthSnapshot {
            cpu_usage_percent,
            memory_used_percent,
            memory_total_bytes,
            memory_used_bytes,
            disk_usage_percent,
            uptime_seconds,
            uptime_label: format_uptime(uptime_seconds),
            os_uptime_seconds,
            os_uptime_label: format_uptime(os_uptime_seconds),
            last_checked_at: Local::now().to_rfc3339(),
        })
    }

    #[allow(dead_code)]
    pub fn snapshot(&self) -> Result<HealthSnapshot, String> {
        self.collect_snapshot(false)
    }

    /// Samples an instantaneous live CPU window (~250ms if stale/cold) plus live memory & disks.
    pub fn snapshot_fresh(&self) -> Result<HealthSnapshot, String> {
        self.collect_snapshot(true)
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthSnapshot {
    pub cpu_usage_percent: f32,
    pub memory_used_percent: f32,
    pub memory_total_bytes: u64,
    pub memory_used_bytes: u64,
    pub disk_usage_percent: f32,
    pub uptime_seconds: u64,
    pub uptime_label: String,
    pub os_uptime_seconds: u64,
    pub os_uptime_label: String,
    pub last_checked_at: String,
}

pub fn format_uptime(seconds: u64) -> String {
    let hours = seconds / 3600;
    let minutes = (seconds % 3600) / 60;
    if hours > 0 {
        format!("{hours}h{minutes:02}m")
    } else {
        format!("{minutes}m")
    }
}

fn today_stamp() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

fn now_seconds_since_midnight() -> i64 {
    let now = Local::now();
    (now.hour() as i64) * 3600 + (now.minute() as i64) * 60 + (now.second() as i64)
}

fn now_minutes() -> i64 {
    let now = Local::now();
    (now.hour() as i64) * 60 + (now.minute() as i64)
}

fn parse_hhmm(value: &str) -> Option<i64> {
    NaiveTime::parse_from_str(value, "%H:%M")
        .ok()
        .map(|t| t.hour() as i64 * 60 + t.minute() as i64)
}

fn format_hhmm_12h(value: &str) -> String {
    NaiveTime::parse_from_str(value, "%H:%M")
        .map(|t| t.format("%I:%M %p").to_string())
        .unwrap_or_else(|_| value.to_string())
}

fn format_time_range(start: &str, end: &str) -> String {
    format!(
        "{} – {}",
        format_hhmm_12h(start),
        format_hhmm_12h(end)
    )
}

fn is_break_block(task_name: &str, status: &str) -> bool {
    status.eq_ignore_ascii_case("break")
        || task_name.to_ascii_lowercase().contains("break")
        || task_name.to_ascii_lowercase().contains("lunch")
}

fn block_duration_minutes(start: &str, end: &str) -> i64 {
    match (parse_hhmm(start), parse_hhmm(end)) {
        (Some(s), Some(e)) if e > s => e - s,
        _ => 0,
    }
}

fn remaining_seconds(end: &str) -> i64 {
    let now_secs = now_seconds_since_midnight();
    parse_hhmm(end)
        .map(|end_min| (end_min * 60 - now_secs).max(0))
        .unwrap_or(0)
}

fn compute_focus_score(pool: &DbPool) -> Result<i32, String> {
    crate::db::read_focus_score(pool)
}

fn focus_score_label(score: i32) -> &'static str {
    match score {
        90..=100 => "Optimal Focus",
        75..=89 => "Strong Focus",
        50..=74 => "Moderate Focus",
        25..=49 => "Building Momentum",
        1..=24 => "Warming Up",
        _ => "Ready to Focus",
    }
}

#[derive(Clone)]
struct ScheduleRow {
    id: i64,
    task_name: String,
    start_time: String,
    end_time: String,
    date_stamp: String,
    status: String,
}

fn load_today_schedule(pool: &DbPool) -> Result<Vec<ScheduleRow>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let today = today_stamp();

    let mut stmt = conn
        .prepare(
            "SELECT id, task_name, start_time, end_time, date_stamp, status
             FROM schedules
             WHERE date_stamp = ?1 AND status != 'deleted'
             ORDER BY start_time ASC",
        )
        .map_err(|e| format!("prepare today schedule query: {e}"))?;

    let rows = stmt
        .query_map([&today], |row| {
            Ok(ScheduleRow {
                id: row.get(0)?,
                task_name: row.get(1)?,
                start_time: row.get(2)?,
                end_time: row.get(3)?,
                date_stamp: row.get(4)?,
                status: row.get(5)?,
            })
        })
        .map_err(|e| format!("query today schedule: {e}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("collect schedule rows: {e}"))
}

fn load_future_next_block(pool: &DbPool, after_date: &str) -> Result<Option<ScheduleRow>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, task_name, start_time, end_time, date_stamp, status
             FROM schedules
             WHERE date_stamp > ?1 AND status != 'deleted'
             ORDER BY date_stamp ASC, start_time ASC
             LIMIT 20",
        )
        .map_err(|e| format!("prepare future schedule query: {e}"))?;

    let rows = stmt
        .query_map([after_date], |row| {
            Ok(ScheduleRow {
                id: row.get(0)?,
                task_name: row.get(1)?,
                start_time: row.get(2)?,
                end_time: row.get(3)?,
                date_stamp: row.get(4)?,
                status: row.get(5)?,
            })
        })
        .map_err(|e| format!("query future schedule: {e}"))?;

    for row in rows.flatten() {
        if !is_break_block(&row.task_name, &row.status) && parse_hhmm(&row.start_time).is_some() {
            return Ok(Some(row));
        }
    }
    Ok(None)
}

fn format_relative_wait(starts_in_seconds: i64) -> String {
    let secs = starts_in_seconds.max(0);
    if secs < 60 {
        return "in <1m".to_string();
    }
    let total_mins = secs / 60;
    let hours = total_mins / 60;
    let mins = total_mins % 60;
    if hours > 0 {
        if mins > 0 {
            format!("in {hours}h {mins:02}m")
        } else {
            format!("in {hours}h")
        }
    } else {
        format!("in {mins}m")
    }
}

fn format_next_session_labels(
    day_offset: i64,
    starts_in_seconds: i64,
    start_time: &str,
    target_date: Option<NaiveDate>,
) -> (String, String) {
    let clock_12 = format_hhmm_12h(start_time);
    match day_offset {
        0 => {
            let rel = format_relative_wait(starts_in_seconds);
            (format!("{rel} · {clock_12}"), rel)
        }
        1 => (
            format!("Tomorrow · {clock_12}"),
            format!("TMRW · {clock_12}"),
        ),
        d if d >= 2 => {
            let day_name = target_date
                .map(|dt| dt.format("%a, %b %-d").to_string())
                .unwrap_or_else(|| format!("In {d} days"));
            (
                format!("{day_name} · {clock_12}"),
                format!("IN {d}D · {clock_12}"),
            )
        }
        _ => ("No Upcoming Task".to_string(), "NONE".to_string()),
    }
}

fn block_total_seconds(start: &str, end: &str) -> i64 {
    match (parse_hhmm(start), parse_hhmm(end)) {
        (Some(s), Some(e)) if e > s => (e - s) * 60,
        _ => 0,
    }
}

fn build_current_task(block: Option<&ScheduleRow>) -> serde_json::Value {
    match block {
        Some(row) if !is_break_block(&row.task_name, &row.status) => {
            let total_seconds = block_total_seconds(&row.start_time, &row.end_time);
            let remaining_seconds = remaining_seconds(&row.end_time);
            let elapsed_seconds = (total_seconds - remaining_seconds).max(0);
            let progress_percent = if total_seconds > 0 {
                ((elapsed_seconds as f64 / total_seconds as f64) * 100.0).round() as u32
            } else {
                0
            };
            serde_json::json!({
                "title": row.task_name,
                "timeRange": format_time_range(&row.start_time, &row.end_time),
                "startTime": format_hhmm_12h(&row.start_time),
                "endTime": format_hhmm_12h(&row.end_time),
                "status": "current",
                "mode": "deepWork",
                "modeLabel": "DEEP WORK MODE",
                "isActive": true,
                "remainingSeconds": remaining_seconds,
                "totalSeconds": total_seconds,
                "progressPercent": progress_percent,
                "scheduleId": row.id,
            })
        }
        Some(row) => serde_json::json!({
            "title": row.task_name,
            "timeRange": format_time_range(&row.start_time, &row.end_time),
            "status": "break",
            "mode": "break",
            "isActive": true,
            "remainingSeconds": remaining_seconds(&row.end_time),
            "scheduleId": row.id,
        }),
        None => serde_json::json!({
            "title": "No Active Session",
            "timeRange": null,
            "status": "idle",
            "mode": "idle",
            "isActive": false,
            "remainingSeconds": 0,
            "scheduleId": null,
        }),
    }
}

fn build_next_task(
    block: Option<&ScheduleRow>,
    today_date: NaiveDate,
    now_secs: i64,
) -> serde_json::Value {
    match block {
        Some(row) => {
            let target_date = NaiveDate::parse_from_str(&row.date_stamp, "%Y-%m-%d").ok();
            let day_offset = target_date
                .map(|d| (d - today_date).num_days().max(0))
                .unwrap_or(0);
            let start_min = parse_hhmm(&row.start_time).unwrap_or(0);
            let starts_in_seconds = (day_offset * 86_400 + start_min * 60 - now_secs).max(0);
            let (smart_label, short_when) = format_next_session_labels(
                day_offset,
                starts_in_seconds,
                &row.start_time,
                target_date,
            );

            serde_json::json!({
                "title": row.task_name,
                "startTime": format_hhmm_12h(&row.start_time),
                "endTime": format_hhmm_12h(&row.end_time),
                "timeRange": format_time_range(&row.start_time, &row.end_time),
                "status": "next",
                "scheduleId": row.id,
                "dateStamp": row.date_stamp,
                "dayOffset": day_offset,
                "startsInSeconds": starts_in_seconds,
                "smartLabel": smart_label,
                "shortWhen": short_when,
            })
        }
        None => serde_json::json!({
            "title": "No Upcoming Task",
            "startTime": null,
            "endTime": null,
            "timeRange": null,
            "status": "none",
            "scheduleId": null,
            "dateStamp": null,
            "dayOffset": -1,
            "startsInSeconds": 0,
            "smartLabel": "No upcoming session",
            "shortWhen": null,
        }),
    }
}

fn compute_mission_status(schedule: &[ScheduleRow]) -> (u32, serde_json::Value) {
    let now = now_minutes();
    let mut planned_focus = 0_i64;
    let mut completed_focus = 0_i64;
    let mut missions = Vec::new();

    for row in schedule {
        if is_break_block(&row.task_name, &row.status) {
            continue;
        }

        let duration = block_duration_minutes(&row.start_time, &row.end_time);
        planned_focus += duration;

        let end_min = parse_hhmm(&row.end_time).unwrap_or(0);
        let done = end_min > 0 && now >= end_min;
        if done {
            completed_focus += duration;
        }

        missions.push(serde_json::json!({
            "label": row.task_name,
            "done": done,
            "scheduleId": row.id,
        }));
    }

    let percent = if planned_focus == 0 {
        0_u32
    } else {
        ((completed_focus as f64 / planned_focus as f64) * 100.0).round() as u32
    };

    let detail = serde_json::json!({
        "percentComplete": percent,
        "plannedFocusMinutes": planned_focus,
        "completedFocusMinutes": completed_focus,
        "missions": missions,
    });

    (percent, detail)
}

fn format_focus_minutes(minutes: i64) -> String {
    let hours = minutes / 60;
    let mins = minutes % 60;
    if hours > 0 {
        format!("{hours}h {mins}m")
    } else {
        format!("{mins}m")
    }
}

fn resource_label(resource_type: &str, resource_value: &str) -> String {
    if let Some(url) = crate::launcher::resolve_resource_url(resource_type, resource_value) {
        if let Ok(parsed) = url::Url::parse(&url) {
            if let Some(host) = parsed.host_str() {
                let clean_host = host.strip_prefix("www.").unwrap_or(host);
                if clean_host.contains("youtube.com") || clean_host == "youtu.be" {
                    return "YouTube".to_string();
                }
                if clean_host.contains("google.com") {
                    return "Google Search".to_string();
                }
                if clean_host == "docs.python.org" {
                    return "Python Docs".to_string();
                }
                return clean_host.to_string();
            }
        }
    }

    let path_label = std::path::Path::new(resource_value)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(resource_value);

    match resource_type {
        "ide" | "pdf_viewer" | "toolchain" | "app" => {
            path_label.strip_suffix(".exe").unwrap_or(path_label).to_string()
        }
        "documentation" => "Documentation".to_string(),
        "learning_domain" => resource_value.replace('-', " "),
        "book_folder" | "documentation_folder" | "folder" => {
            std::path::Path::new(resource_value)
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("Study Materials")
                .to_string()
        }
        _ => path_label.to_string(),
    }
}

fn format_resource_item(resource_type: &str, resource_value: &str) -> serde_json::Value {
    let effective_value = crate::launcher::resolve_resource_url(resource_type, resource_value)
        .unwrap_or_else(|| resource_value.to_string());
    let effective_type = if resource_type == "learning_domain" {
        "website"
    } else {
        resource_type
    };
    serde_json::json!({
        "resourceType": effective_type,
        "resourceValue": effective_value,
        "label": resource_label(effective_type, &effective_value),
        "sub": effective_value,
    })
}

fn load_resources_for_schedule(
    conn: &rusqlite::Connection,
    schedule_id: i64,
) -> Result<Vec<serde_json::Value>, String> {
    let targets = crate::scheduler::collect_block_launch_targets(conn, schedule_id)?;
    Ok(targets
        .into_iter()
        .map(|(rtype, val)| format_resource_item(&rtype, &val))
        .collect())
}

fn build_resume_items_from_snapshot(
    snapshot: &crate::workspace::WorkspaceSnapshot,
) -> Vec<serde_json::Value> {
    let mut items = Vec::new();
    for tab in &snapshot.open_tabs {
        let lower = tab.to_ascii_lowercase();
        let rtype = if lower.contains("youtube.com") || lower.contains("youtu.be") {
            "youtube"
        } else {
            "website"
        };
        items.push(format_resource_item(rtype, tab));
    }
    for app in &snapshot.open_apps {
        items.push(format_resource_item("app", app));
    }
    for folder in &snapshot.open_folders {
        items.push(format_resource_item("folder", folder));
    }
    items
}

fn count_violations_today(pool: &DbPool) -> Result<i64, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let date_stamp = today_stamp();
    conn.query_row(
        "SELECT COUNT(*) FROM focus_logs
         WHERE event_type = 'VIOLATION' AND date(created_at) = date(?1)",
        [date_stamp],
        |row| row.get(0),
    )
    .map_err(|e| format!("count violations today: {e}"))
}

fn focus_score_for_date(conn: &rusqlite::Connection, date_stamp: &str) -> Result<i32, String> {
    let delta_sum: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(COALESCE(score_delta, 0)), 0)
             FROM focus_logs
             WHERE date(created_at) = date(?1)",
            [date_stamp],
            |row| row.get(0),
        )
        .map_err(|e| format!("sum daily score deltas: {e}"))?;

    if delta_sum != 0 {
        return Ok((FOCUS_SCORE_BASE + delta_sum as i32).clamp(0, 100));
    }

    let mut stmt = conn
        .prepare(
            "SELECT violation_kind
             FROM focus_logs
             WHERE event_type = 'VIOLATION' AND date(created_at) = date(?1)",
        )
        .map_err(|e| format!("prepare daily violations: {e}"))?;

    let kinds = stmt
        .query_map([date_stamp], |row| row.get::<_, Option<String>>(0))
        .map_err(|e| format!("query daily violations: {e}"))?;

    let mut penalty = 0_i32;
    for kind in kinds.flatten() {
        let lower = kind.unwrap_or_default().to_ascii_lowercase();
        penalty += if lower.contains("warning") {
            WARNING_PENALTY
        } else {
            VIOLATION_PENALTY
        };
    }

    Ok((FOCUS_SCORE_BASE - penalty).clamp(0, 100))
}

fn compute_productivity_trend(pool: &DbPool) -> Result<serde_json::Value, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let today = Local::now().date_naive();
    let mut scores = Vec::new();
    let mut labels = Vec::new();

    for offset in (0..7).rev() {
        let day = today - Duration::days(offset);
        let stamp = day.format("%Y-%m-%d").to_string();
        let score = if offset == 0 {
            crate::db::read_focus_score_from_conn(&conn).unwrap_or(0)
        } else {
            focus_score_for_date(&conn, &stamp)?
        };
        scores.push(score);
        labels.push(day.format("%d %b").to_string());
    }

    Ok(serde_json::json!({
        "scores": scores,
        "labels": labels,
    }))
}

fn compute_productivity_stats(
    pool: &DbPool,
    focus_score: i32,
    today_mission: &serde_json::Value,
) -> Result<serde_json::Value, String> {
    let violations_today = count_violations_today(pool)?;
    let completed_minutes = today_mission
        .get("completedFocusMinutes")
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    let missions = today_mission
        .get("missions")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let tasks_completed = missions
        .iter()
        .filter(|m| m.get("done").and_then(|d| d.as_bool()).unwrap_or(false))
        .count();

    let trend = compute_productivity_trend(pool)?;
    let trend_scores = trend
        .get("scores")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let avg_focus_score = if trend_scores.is_empty() {
        focus_score
    } else {
        let sum: i32 = trend_scores
            .iter()
            .filter_map(|v| v.as_i64().map(|n| n as i32))
            .sum();
        sum / trend_scores.len().max(1) as i32
    };

    Ok(serde_json::json!({
        "avgFocusScore": avg_focus_score,
        "totalFocusTime": format_focus_minutes(completed_minutes),
        "tasksCompleted": tasks_completed,
        "violationsToday": violations_today,
        "trend": trend,
    }))
}

fn mission_encouragement(percent: u32) -> &'static str {
    match percent {
        0..=24 => "Let's begin today's mission.",
        25..=49 => "Solid start — keep building momentum.",
        50..=74 => "Great progress! Keep it up.",
        75..=99 => "Almost there — finish strong.",
        _ => "Mission complete. Outstanding discipline.",
    }
}

pub fn build_dashboard_summary(pool: &DbPool) -> Result<serde_json::Value, String> {
    let schedule = load_today_schedule(pool)?;
    let local_now = Local::now();
    let today_date = local_now.date_naive();
    let today_str = today_date.format("%Y-%m-%d").to_string();
    let now = (local_now.hour() as i64) * 60 + (local_now.minute() as i64);
    let now_secs = (local_now.hour() as i64) * 3600
        + (local_now.minute() as i64) * 60
        + (local_now.second() as i64);

    let mut current: Option<&ScheduleRow> = None;
    let mut next_today: Option<&ScheduleRow> = None;

    for row in &schedule {
        let start = parse_hhmm(&row.start_time).unwrap_or(0);
        let end = parse_hhmm(&row.end_time).unwrap_or(0);

        if now >= start && now < end {
            current = Some(row);
        } else if start * 60 > now_secs
            && next_today.is_none()
            && !is_break_block(&row.task_name, &row.status)
        {
            next_today = Some(row);
        }
    }

    let next_future: Option<ScheduleRow> = if next_today.is_none() {
        load_future_next_block(pool, &today_str).unwrap_or(None)
    } else {
        None
    };
    let next: Option<&ScheduleRow> = next_today.or(next_future.as_ref());

    let focus_score = compute_focus_score(pool)?;
    let (today_mission_status, today_mission) = compute_mission_status(&schedule);
    let productivity_stats = compute_productivity_stats(pool, focus_score, &today_mission)?;

    let conn = pool.get().map_err(|e| e.to_string())?;
    let (session_items, recommended_resources) = if let Some(row) = current {
        let resources = load_resources_for_schedule(&conn, row.id)?;
        (resources.clone(), resources)
    } else if let Some(next_row) = next {
        let resources = load_resources_for_schedule(&conn, next_row.id)?;
        (Vec::new(), resources)
    } else {
        (Vec::new(), Vec::new())
    };

    let parsed_snapshot = crate::workspace::load_latest_workspace_snapshot(pool).ok().flatten();
    let resume_items = parsed_snapshot
        .as_ref()
        .map(build_resume_items_from_snapshot)
        .unwrap_or_default();
    let latest_snapshot_json = parsed_snapshot.map(|snap| {
        serde_json::json!({
            "id": snap.id.unwrap_or(0).to_string(),
            "capturedAt": snap.captured_at,
            "openApps": snap.open_apps,
            "openFolders": snap.open_folders,
            "openTabs": snap.open_tabs,
        })
    });

    let violations_today = productivity_stats
        .get("violationsToday")
        .and_then(|v| v.as_i64())
        .unwrap_or(0);

    let health_restart_limit_hours: u64 = crate::db::read_system_setting(pool, "health_restart_limit_hours")
        .unwrap_or_default()
        .and_then(|v| v.parse().ok())
        .unwrap_or(4); // Default 4 hours

    // LIVE daily focus goal (minutes) from Settings → drives the dashboard ring
    let daily_goal_minutes: u64 = crate::db::read_setting_u64(pool, "daily_focus_goal", 480, 60, 1440);

    let extension_active = {
        let last = crate::web_enforcer::LAST_EXTENSION_PING.load(std::sync::atomic::Ordering::SeqCst);
        if last == 0 {
            false
        } else {
            let now = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs();
            now.saturating_sub(last) < 8
        }
    };

    Ok(serde_json::json!({
        "healthRestartLimitHours": health_restart_limit_hours,
        "dailyGoalMinutes": daily_goal_minutes,
        "extensionActive": extension_active,
        "isLowEndDevice": is_low_end_device(),
        "focusScore": focus_score,
        "focusLabel": focus_score_label(focus_score),
        "focusMessage": if focus_score >= 90 {
            "Keep going! You are doing awesome."
        } else if focus_score >= 50 {
            "Solid progress — stay disciplined to grow your score."
        } else if focus_score > 0 {
            "Building momentum — finish focus blocks to earn points."
        } else if violations_today > 0 {
            "Refocus now — distractions detected."
        } else {
            "Start and complete a focus session to earn focus points."
        },
        "currentTask": build_current_task(current),
        "nextTask": build_next_task(next, today_date, now_secs),
        "todayMissionStatus": today_mission_status,
        "todayMission": today_mission,
        "missionEncouragement": mission_encouragement(today_mission_status),
        "productivityStats": productivity_stats,
        "sessionItems": session_items,
        "recommendedResources": recommended_resources,
        "resumeItems": resume_items,
        "latestSnapshot": latest_snapshot_json,
        "upcomingSchedule": schedule.iter().map(|row| {
            let start = parse_hhmm(&row.start_time).unwrap_or(0);
            let end = parse_hhmm(&row.end_time).unwrap_or(0);
            let status = if Some(row.id) == current.map(|c| c.id) {
                "current"
            } else if Some(row.id) == next_today.map(|n| n.id) {
                "next"
            } else if now >= end {
                "completed"
            } else if start > now {
                "upcoming"
            } else {
                "scheduled"
            };

            serde_json::json!({
                "task": row.task_name,
                "time": format_time_range(&row.start_time, &row.end_time),
                "status": status,
                "remaining": if status == "current" {
                    serde_json::json!(format_remaining_hms(remaining_seconds(&row.end_time)))
                } else {
                    serde_json::Value::Null
                },
                "scheduleId": row.id,
                // Seconds until this block starts (0 once it has started). Drives "BREAK IN".
                "startsInSeconds": (start * 60 - now_secs).max(0),
            })
        }).collect::<Vec<_>>(),
    }))
}

fn format_remaining_hms(total_seconds: i64) -> String {
    let hours = total_seconds / 3600;
    let minutes = (total_seconds % 3600) / 60;
    let seconds = total_seconds % 60;
    format!("{hours:02}:{minutes:02}:{seconds:02}")
}

fn map_violation_ui_type(violation_kind: Option<&str>) -> &'static str {
    let kind = violation_kind.unwrap_or("").to_ascii_lowercase();
    if kind.contains("terminat") {
        "terminated"
    } else if kind.contains("warning") {
        "warning"
    } else {
        "blocked"
    }
}

pub fn fetch_recent_violations(pool: &DbPool, limit: usize) -> Result<Vec<serde_json::Value>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let cap = limit.clamp(1, 100) as i64;

    let mut stmt = conn
        .prepare(
            "SELECT id, violation_kind, label, target, score_delta, created_at
             FROM focus_logs
             WHERE event_type = 'VIOLATION'
             ORDER BY datetime(created_at) DESC
             LIMIT ?1",
        )
        .map_err(|e| format!("prepare violations query: {e}"))?;

    let rows = stmt
        .query_map([cap], |row| {
            let id: i64 = row.get(0)?;
            let violation_kind: Option<String> = row.get(1)?;
            let label: String = row.get(2)?;
            let target: String = row.get(3)?;
            let score_delta: Option<i32> = row.get(4)?;
            let created_at: String = row.get(5)?;
            let ui_type = map_violation_ui_type(violation_kind.as_deref());

            let display_time = chrono::NaiveDateTime::parse_from_str(&created_at, "%Y-%m-%d %H:%M:%S")
                .ok()
                .map(|dt| dt.format("%I:%M %p").to_string())
                .unwrap_or_else(|| created_at.clone());

            Ok(serde_json::json!({
                "id": id,
                "type": ui_type,
                "label": label,
                "site": target,
                "time": display_time,
                "scoreDelta": score_delta.unwrap_or(-5),
                "eventType": "VIOLATION",
                "violationKind": violation_kind,
                "createdAt": created_at,
            }))
        })
        .map_err(|e| format!("query violations: {e}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("collect violations: {e}"))
}

pub fn persist_health_to_db(pool: &DbPool, snapshot: &HealthSnapshot) -> Result<(), String> {
    crate::db::update_health_snapshot(
        pool,
        clamp_percent(snapshot.cpu_usage_percent as f64),
        clamp_percent(snapshot.memory_used_percent as f64),
        0,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clamp_percent_handles_bounds_and_non_finite() {
        assert_eq!(clamp_percent(f64::NAN), 0.0);
        assert_eq!(clamp_percent(f64::INFINITY), 0.0);
        assert_eq!(clamp_percent(-12.5), 0.0);
        assert_eq!(clamp_percent(104.2), 100.0);
        assert!((clamp_percent(48.5) - 48.5).abs() < 0.01);
    }

    #[test]
    fn cpu_times_delta_calculates_expected_busy_percent() {
        // kernel includes idle: 300 idle delta, 700 kernel delta, 300 user delta -> total = 1000, busy = 700 (70%)
        let pct = compute_cpu_percent_from_times((1000, 5000, 2000), (1300, 5700, 2300));
        assert!((pct - 70.0).abs() < 0.01);

        // zero delta never divides by zero or yields 100%
        assert_eq!(compute_cpu_percent_from_times((500, 500, 500), (500, 500, 500)), 0.0);
    }

    #[test]
    fn disk_pairs_aggregates_cleanly() {
        let pct = compute_disk_usage_from_pairs(&[(1000, 250), (1000, 750)]);
        assert!((pct - 50.0).abs() < 0.01);
        assert_eq!(compute_disk_usage_from_pairs(&[]), 0.0);
    }

    #[test]
    fn format_uptime_formats_minutes_and_hours() {
        assert_eq!(format_uptime(0), "0m");
        assert_eq!(format_uptime(125), "2m");
        assert_eq!(format_uptime(3665), "1h01m");
    }

    #[test]
    fn snapshot_fresh_returns_finite_ranges_and_valid_timestamp() {
        let monitor = HealthMonitor::new();
        let snap = monitor.snapshot_fresh().expect("fresh snapshot should succeed");
        assert!(snap.cpu_usage_percent.is_finite() && snap.cpu_usage_percent >= 0.0 && snap.cpu_usage_percent <= 100.0);
        assert!(snap.memory_used_percent.is_finite() && snap.memory_used_percent >= 0.0 && snap.memory_used_percent <= 100.0);
        assert!(snap.disk_usage_percent.is_finite() && snap.disk_usage_percent >= 0.0 && snap.disk_usage_percent <= 100.0);
        assert!(chrono::DateTime::parse_from_rfc3339(&snap.last_checked_at).is_ok());
    }

    #[test]
    fn smart_next_session_labels_cover_today_tomorrow_and_future() {
        let (today_full, today_short) = format_next_session_labels(0, 3600, "16:05", None);
        assert_eq!(today_short, "in 1h");
        assert!(today_full.contains("in 1h") && today_full.contains("04:05 PM"));

        let (soon_full, soon_short) = format_next_session_labels(0, 25 * 60, "15:30", None);
        assert_eq!(soon_short, "in 25m");
        assert!(soon_full.contains("in 25m"));

        let (tmrw_full, tmrw_short) = format_next_session_labels(1, 50_000, "09:00", None);
        assert_eq!(tmrw_full, "Tomorrow · 09:00 AM");
        assert_eq!(tmrw_short, "TMRW · 09:00 AM");

        let d = NaiveDate::from_ymd_opt(2026, 12, 21);
        let (future_full, future_short) = format_next_session_labels(4, 300_000, "09:00", d);
        assert_eq!(future_full, "Mon, Dec 21 · 09:00 AM");
        assert_eq!(future_short, "IN 4D · 09:00 AM");
    }
}
