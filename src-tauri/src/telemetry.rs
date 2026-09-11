use crate::db::DbPool;
use chrono::{Duration, Local, NaiveTime, Timelike};
use serde::Serialize;
use std::sync::Mutex;
use std::time::Instant;
use sysinfo::{CpuRefreshKind, Disks, MemoryRefreshKind, RefreshKind, System};

const FOCUS_SCORE_BASE: i32 = 100;
const WARNING_PENALTY: i32 = 2;
const VIOLATION_PENALTY: i32 = 5;


pub struct HealthMonitor {
    system: Mutex<System>,
    last_cpu_refresh: Mutex<Instant>,
    app_start: Instant,
}

impl HealthMonitor {
    pub fn new() -> Self {
        let mut system = System::new_with_specifics(
            RefreshKind::nothing()
                .with_cpu(CpuRefreshKind::everything())
                .with_memory(MemoryRefreshKind::everything()),
        );
        system.refresh_cpu_usage();
        std::thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);
        system.refresh_cpu_usage();
        system.refresh_memory();

        Self {
            system: Mutex::new(system),
            last_cpu_refresh: Mutex::new(Instant::now()),
            app_start: Instant::now(),
        }
    }

    pub fn snapshot(&self) -> Result<HealthSnapshot, String> {
        let mut system = self.system.lock().map_err(|e| e.to_string())?;
        let mut last_refresh = self.last_cpu_refresh.lock().map_err(|e| e.to_string())?;

        if last_refresh.elapsed() >= sysinfo::MINIMUM_CPU_UPDATE_INTERVAL {
            system.refresh_cpu_usage();
            *last_refresh = Instant::now();
        }
        system.refresh_memory();

        let cpu_usage_percent = if system.cpus().is_empty() {
            0.0_f32
        } else {
            system.cpus().iter().map(|cpu| cpu.cpu_usage()).sum::<f32>()
                / system.cpus().len() as f32
        };

        let memory_total_bytes = system.total_memory();
        let memory_used_bytes = system.used_memory();
        let memory_used_percent = if memory_total_bytes == 0 {
            0.0_f32
        } else {
            (memory_used_bytes as f64 / memory_total_bytes as f64 * 100.0) as f32
        };

        let disks = Disks::new_with_refreshed_list();
        let (disk_total, disk_used) = disks.list().iter().fold((0_u64, 0_u64), |acc, disk| {
            let total = disk.total_space();
            let available = disk.available_space();
            let used = total.saturating_sub(available);
            (acc.0 + total, acc.1 + used)
        });
        let disk_usage_percent = if disk_total == 0 {
            0.0_f32
        } else {
            (disk_used as f64 / disk_total as f64 * 100.0) as f32
        };

        let uptime_seconds = self.app_start.elapsed().as_secs();

        Ok(HealthSnapshot {
            cpu_usage_percent,
            memory_used_percent,
            memory_total_bytes,
            memory_used_bytes,
            disk_usage_percent,
            uptime_seconds,
            uptime_label: format_uptime(uptime_seconds),
            last_checked_at: Local::now().format("%I:%M %p").to_string(),
        })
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
    let now = now_minutes();
    parse_hhmm(end)
        .map(|end_min| (end_min - now).max(0) * 60)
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
        25..=49 => "At Risk",
        _ => "Critical — Refocus",
    }
}

struct ScheduleRow {
    id: i64,
    task_name: String,
    start_time: String,
    end_time: String,
    status: String,
}

fn load_today_schedule(pool: &DbPool) -> Result<Vec<ScheduleRow>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare(
            "SELECT id, task_name, start_time, end_time, status
             FROM schedules
             ORDER BY start_time ASC",
        )
        .map_err(|e| format!("prepare today schedule query: {e}"))?;

    let rows = stmt
        .query_map([], |row| {
            Ok(ScheduleRow {
                id: row.get(0)?,
                task_name: row.get(1)?,
                start_time: row.get(2)?,
                end_time: row.get(3)?,
                status: row.get(4)?,
            })
        })
        .map_err(|e| format!("query today schedule: {e}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("collect schedule rows: {e}"))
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

fn build_next_task(block: Option<&ScheduleRow>) -> serde_json::Value {
    match block {
        Some(row) => serde_json::json!({
            "title": row.task_name,
            "startTime": format_hhmm_12h(&row.start_time),
            "endTime": format_hhmm_12h(&row.end_time),
            "timeRange": format_time_range(&row.start_time, &row.end_time),
            "status": "next",
            "scheduleId": row.id,
        }),
        None => serde_json::json!({
            "title": "No Upcoming Task",
            "startTime": null,
            "endTime": null,
            "timeRange": null,
            "status": "none",
            "scheduleId": null,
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
    let path_label = std::path::Path::new(resource_value)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(resource_value);

    match resource_type {
        "ide" => path_label.to_string(),
        "pdf_viewer" => path_label.to_string(),
        "toolchain" => path_label.to_string(),
        "documentation" => "Documentation".to_string(),
        "learning_domain" => resource_value.replace('-', " "),
        "book_folder" | "documentation_folder" => {
            std::path::Path::new(resource_value)
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("Study Materials")
                .to_string()
        }
        _ => path_label.to_string(),
    }
}

fn load_resources_for_schedule(
    conn: &rusqlite::Connection,
    schedule_id: i64,
) -> Result<Vec<serde_json::Value>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT resource_type, resource_value
             FROM assigned_resources
             WHERE schedule_id = ?1
             ORDER BY id ASC",
        )
        .map_err(|e| format!("prepare resources query: {e}"))?;

    let rows = stmt
        .query_map([schedule_id], |row| {
            let resource_type: String = row.get(0)?;
            let resource_value: String = row.get(1)?;
            Ok(serde_json::json!({
                "resourceType": resource_type,
                "resourceValue": resource_value,
                "label": resource_label(&resource_type, &resource_value),
                "sub": resource_value,
            }))
        })
        .map_err(|e| format!("query resources: {e}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("collect resources: {e}"))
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
            crate::db::read_focus_score_from_conn(&conn).unwrap_or(100)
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
    let now = now_minutes();

    let mut current: Option<&ScheduleRow> = None;
    let mut next: Option<&ScheduleRow> = None;

    for row in &schedule {
        let start = parse_hhmm(&row.start_time).unwrap_or(0);
        let end = parse_hhmm(&row.end_time).unwrap_or(0);

        if now >= start && now < end {
            current = Some(row);
        } else if start > now
            && next.is_none()
            && !is_break_block(&row.task_name, &row.status)
        {
            next = Some(row);
        }
    }

    if next.is_none() {
        next = schedule.iter().find(|row| {
            let start = parse_hhmm(&row.start_time).unwrap_or(0);
            start > now && !is_break_block(&row.task_name, &row.status)
        });
    }

    let focus_score = compute_focus_score(pool)?;
    let (today_mission_status, today_mission) = compute_mission_status(&schedule);
    let productivity_stats = compute_productivity_stats(pool, focus_score, &today_mission)?;

    let conn = pool.get().map_err(|e| e.to_string())?;
    let (session_items, recommended_resources) = if let Some(row) = current {
        let resources = load_resources_for_schedule(&conn, row.id)?;
        (resources.clone(), resources)
    } else {
        (Vec::new(), Vec::new())
    };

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
        "focusScore": focus_score,
        "focusLabel": focus_score_label(focus_score),
        "focusMessage": if focus_score >= 90 {
            "Keep going! You are doing awesome."
        } else if focus_score >= 70 {
            "Stay disciplined — minor distractions detected."
        } else {
            "Refocus now — violations are impacting your score."
        },
        "currentTask": build_current_task(current),
        "nextTask": build_next_task(next),
        "todayMissionStatus": today_mission_status,
        "todayMission": today_mission,
        "missionEncouragement": mission_encouragement(today_mission_status),
        "productivityStats": productivity_stats,
        "sessionItems": session_items,
        "recommendedResources": recommended_resources,
        "upcomingSchedule": schedule.iter().map(|row| {
            let start = parse_hhmm(&row.start_time).unwrap_or(0);
            let end = parse_hhmm(&row.end_time).unwrap_or(0);
            let status = if Some(row.id) == current.map(|c| c.id) {
                "current"
            } else if Some(row.id) == next.map(|n| n.id) {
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
        snapshot.cpu_usage_percent,
        snapshot.memory_used_percent,
        0,
    )
}
