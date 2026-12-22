use crate::db::DbPool;
use chrono::{Duration, Local};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Instant;
use tauri::{AppHandle, Emitter};

const FOCUS_SCORE_BASE: i32 = 0;
const LIVE_HEALTH_TICK_SECS: u64 = 30;
const LIVE_HEALTH_TICK_LOW_END_SECS: u64 = 60;

static LAST_HEALTH_MONITOR_HEARTBEAT: AtomicU64 = AtomicU64::new(0);

pub fn touch_health_monitor_heartbeat() {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    LAST_HEALTH_MONITOR_HEARTBEAT.store(now, Ordering::Relaxed);
}

pub fn health_monitor_heartbeat_age_secs() -> u64 {
    let last = LAST_HEALTH_MONITOR_HEARTBEAT.load(Ordering::Relaxed);
    if last == 0 {
        return u64::MAX;
    }
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    now.saturating_sub(last)
}

/// Spawns a background loop that emits live `pc-health-update` events every 30s
/// and persists snapshots to SQLite at the user-configured polling interval.
pub fn spawn_health_monitor(
    app: AppHandle,
    pool: DbPool,
    health: Arc<crate::telemetry::HealthMonitor>,
) {
    tauri::async_runtime::spawn(async move {
        touch_health_monitor_heartbeat();
        let mut last_db_persist: Option<Instant> = None;

        loop {
            let health_ref = Arc::clone(&health);
            let snap_res = tauri::async_runtime::spawn_blocking(move || health_ref.snapshot_fresh()).await;

            match snap_res {
                Ok(Ok(snapshot)) => {
                    if let Ok(payload) = serde_json::to_value(&snapshot) {
                        if let Err(err) = app.emit("pc-health-update", payload) {
                            eprintln!("pc-health-update emit failed: {err}");
                        }
                    }
                    touch_health_monitor_heartbeat();

                    let pool_for_interval = pool.clone();
                    let interval_secs = match tauri::async_runtime::spawn_blocking(move || {
                        crate::db::read_health_poll_interval_secs(&pool_for_interval)
                    })
                    .await
                    {
                        Ok(Ok(secs)) => secs,
                        _ => crate::db::HEALTH_POLL_DEFAULT_SECS,
                    };

                    let should_persist = last_db_persist
                        .map(|t| t.elapsed() >= std::time::Duration::from_secs(interval_secs))
                        .unwrap_or(true);
                    if should_persist {
                        let pool_persist = pool.clone();
                        let snap_persist = snapshot.clone();
                        let _ = tauri::async_runtime::spawn_blocking(move || {
                            if let Err(err) =
                                crate::telemetry::persist_health_to_db(&pool_persist, &snap_persist)
                            {
                                eprintln!("persist_health_to_db failed: {err}");
                            }
                        })
                        .await;
                        last_db_persist = Some(Instant::now());
                    }
                }
                Ok(Err(err)) => {
                    eprintln!("health snapshot failed: {err}");
                }
                Err(err) => {
                    eprintln!("health monitor worker panicked: {err}");
                }
            }

            let sleep_secs = if crate::telemetry::is_low_end_device() {
                LIVE_HEALTH_TICK_LOW_END_SECS
            } else {
                LIVE_HEALTH_TICK_SECS
            };
            tokio::time::sleep(tokio::time::Duration::from_secs(sleep_secs)).await;
        }
    });
}

/// Phase 13 — applies a clamped delta to the persisted focus score and logs the reason.
pub fn modify_focus_score(pool: &DbPool, delta: i32, reason: &str) -> Result<i32, String> {
    let trimmed = reason.trim();
    if trimmed.is_empty() {
        return Err("reason must not be empty".to_string());
    }

    let new_score = crate::db::apply_focus_score_delta(pool, delta)?;
    crate::db::log_focus_score_adjustment(pool, trimmed, delta, new_score)?;
    Ok(new_score)
}

pub fn complete_schedule_block(pool: &DbPool, duration_minutes: i32, task_type: &str) -> Result<i32, String> {
    let delta = if task_type.to_lowercase().contains("break") {
        5
    } else if duration_minutes >= 60 {
        25
    } else if duration_minutes >= 30 {
        15
    } else {
        10
    };
    let new_score = crate::db::apply_focus_score_delta(pool, delta)?;
    let reason = format!("Completed {} ({} min)", task_type, duration_minutes);
    crate::db::log_focus_score_adjustment(pool, &reason, delta, new_score)?;
    Ok(new_score)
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

fn total_focus_minutes(conn: &rusqlite::Connection) -> Result<i64, String> {
    conn.query_row(
        "SELECT COALESCE(SUM(
            (CAST(substr(end_time, 1, 2) AS INTEGER) * 60 + CAST(substr(end_time, 4, 2) AS INTEGER))
          - (CAST(substr(start_time, 1, 2) AS INTEGER) * 60 + CAST(substr(start_time, 4, 2) AS INTEGER))
         ), 0)
         FROM schedules
         WHERE status != 'break'",
        [],
        |row| row.get(0),
    )
    .map_err(|e| format!("aggregate focus minutes: {e}"))
}

fn total_session_count(conn: &rusqlite::Connection) -> Result<i64, String> {
    conn.query_row(
        "SELECT COUNT(*) FROM schedules WHERE status != 'break'",
        [],
        |row| row.get(0),
    )
    .map_err(|e| format!("count sessions: {e}"))
}

fn daily_score_from_logs(conn: &rusqlite::Connection, date_stamp: &str) -> Result<i32, String> {
    let delta_sum: i64 = conn
        .query_row(
            "SELECT COALESCE(SUM(score_delta), 0)
             FROM focus_logs
             WHERE date(created_at) = date(?1)",
            [date_stamp],
            |row| row.get(0),
        )
        .map_err(|e| format!("sum score deltas for {date_stamp}: {e}"))?;

    Ok((FOCUS_SCORE_BASE + delta_sum as i32).clamp(0, 100))
}

fn average_focus_score(conn: &rusqlite::Connection) -> Result<i32, String> {
    let today = Local::now().date_naive();
    let mut scores = Vec::with_capacity(7);

    for offset in (0..7).rev() {
        let day = today - Duration::days(offset);
        let stamp = day.format("%Y-%m-%d").to_string();
        scores.push(daily_score_from_logs(conn, &stamp)?);
    }

    let sum: i32 = scores.iter().sum();
    Ok(sum / scores.len().max(1) as i32)
}

/// Phase 14 — productivity aggregates for analytics cards.
pub fn build_productivity_analytics_summary(pool: &DbPool) -> Result<serde_json::Value, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let total_minutes = total_focus_minutes(&conn)?;
    let total_sessions = total_session_count(&conn)?;
    let average_focus_score = average_focus_score(&conn)?;
    let current_focus_score = crate::db::read_focus_score(pool)?;

    Ok(serde_json::json!({
        "totalFocusTime": format_focus_minutes(total_minutes),
        "totalFocusTimeMinutes": total_minutes,
        "totalSessions": total_sessions,
        "averageFocusScore": average_focus_score,
        "currentFocusScore": current_focus_score,
    }))
}

/// Phase 15 — 7-day focus score trend payload for Recharts.
pub fn build_focus_history_trends(pool: &DbPool) -> Result<serde_json::Value, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let today = Local::now().date_naive();

    let mut dates = Vec::new();
    let mut labels = Vec::new();
    let mut scores = Vec::new();
    let mut data = Vec::new();

    for offset in (0..7).rev() {
        let day = today - Duration::days(offset);
        let stamp = day.format("%Y-%m-%d").to_string();
        let label = day.format("%d %b").to_string();
        let score = daily_score_from_logs(&conn, &stamp)?;

        let focus_minutes: i64 = conn
            .query_row(
                "SELECT COALESCE(SUM(
                    (CAST(substr(end_time, 1, 2) AS INTEGER) * 60 + CAST(substr(end_time, 4, 2) AS INTEGER))
                  - (CAST(substr(start_time, 1, 2) AS INTEGER) * 60 + CAST(substr(start_time, 4, 2) AS INTEGER))
                 ), 0)
                 FROM schedules
                 WHERE date_stamp = ?1 AND status != 'break'",
                [&stamp],
                |row| row.get(0),
            )
            .unwrap_or(0);

        dates.push(stamp.clone());
        labels.push(label.clone());
        scores.push(score);
        data.push(serde_json::json!({
            "date": stamp,
            "label": label,
            "score": score,
            "focusMinutes": focus_minutes,
        }));
    }

    Ok(serde_json::json!({
        "dates": dates,
        "labels": labels,
        "scores": scores,
        "data": data,
    }))
}

pub fn fetch_installed_apps(pool: &DbPool, search: Option<&str>) -> Result<Vec<serde_json::Value>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let pattern = search
        .filter(|s| !s.trim().is_empty())
        .map(|s| format!("%{}%", s.trim()));

    let mut query = String::from(
        "SELECT id, exe_name, display_name, install_path, category, is_whitelisted, icon_base64
         FROM installed_apps",
    );
    if pattern.is_some() {
        query.push_str(
            " WHERE LOWER(display_name) LIKE LOWER(?1) OR LOWER(exe_name) LIKE LOWER(?1)",
        );
    }
    query.push_str(" ORDER BY display_name ASC LIMIT 500");

    let mut stmt = conn
        .prepare(&query)
        .map_err(|e| format!("prepare installed apps: {e}"))?;

    let map_row = |row: &rusqlite::Row<'_>| {
        let is_whitelisted: i64 = row.get(5)?;
        let category: String = row.get(4)?;
        Ok(serde_json::json!({
            "id": row.get::<_, i64>(0)?,
            "exeName": row.get::<_, String>(1)?,
            "displayName": row.get::<_, String>(2)?,
            "installPath": row.get::<_, Option<String>>(3)?,
            "category": category,
            "isWhitelisted": is_whitelisted != 0,
            "status": if is_whitelisted != 0 { "Allowed" } else { "Indexed" },
            "productivity": category_productivity(&category),
            "iconBase64": row.get::<_, Option<String>>(6)?,
        }))
    };

    let rows = if let Some(ref like) = pattern {
        stmt.query_map([like], map_row)
    } else {
        stmt.query_map([], map_row)
    }
    .map_err(|e| format!("query installed apps: {e}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("collect installed apps: {e}"))
}

fn category_productivity(category: &str) -> &'static str {
    match category.to_ascii_lowercase().as_str() {
        "system" | "utility" => "Medium",
        "game" => "Low",
        _ => "High",
    }
}

pub fn set_app_whitelist(pool: &DbPool, app_id: i64, whitelisted: bool) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let rows = conn
        .execute(
            "UPDATE installed_apps SET is_whitelisted = ?1 WHERE id = ?2",
            [if whitelisted { 1 } else { 0 }, app_id],
        )
        .map_err(|e| format!("update whitelist: {e}"))?;
    if rows == 0 {
        return Err(format!("application {app_id} not found"));
    }
    Ok(())
}

pub fn build_analytics_summary(pool: &DbPool) -> Result<serde_json::Value, String> {
    let productivity = build_productivity_analytics_summary(pool)?;
    let trends = build_focus_history_trends(pool)?;
    let summary = crate::telemetry::build_dashboard_summary(pool)?;
    let conn = pool.get().map_err(|e| e.to_string())?;
    let today = Local::now().format("%Y-%m-%d").to_string();

    let total_apps: i64 = conn
        .query_row("SELECT COUNT(*) FROM installed_apps", [], |row| row.get(0))
        .unwrap_or(0);
    let whitelisted: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM installed_apps WHERE is_whitelisted = 1",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);
    let violations_today: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM focus_logs WHERE event_type = 'VIOLATION' AND date(created_at) = date(?1)",
            [&today],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let mut sessions = Vec::new();
    let mut stmt = conn
        .prepare(
            "SELECT id, task_name, start_time, end_time, date_stamp, status
             FROM schedules
             WHERE status != 'break'
             ORDER BY date_stamp DESC, start_time DESC
             LIMIT 500",
        )
        .map_err(|e| format!("prepare sessions: {e}"))?;
    let session_rows = stmt
        .query_map([], |row| {
            Ok(serde_json::json!({
                "id": row.get::<_, i64>(0)?,
                "task": row.get::<_, String>(1)?,
                "startTime": row.get::<_, String>(2)?,
                "endTime": row.get::<_, String>(3)?,
                "dateStamp": row.get::<_, String>(4)?,
                "status": row.get::<_, String>(5)?,
            }))
        })
        .map_err(|e| format!("query sessions: {e}"))?;
    for row in session_rows {
        sessions.push(row.map_err(|e| format!("read session: {e}"))?);
    }

    let mut distraction_sites = Vec::new();
    let mut site_stmt = conn
        .prepare(
            "SELECT target, COUNT(*) as cnt
             FROM focus_logs
             WHERE event_type = 'VIOLATION'
             GROUP BY target
             ORDER BY cnt DESC
             LIMIT 8",
        )
        .map_err(|e| format!("prepare distractions: {e}"))?;
    let site_rows = site_stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, i64>(1)?,
            ))
        })
        .map_err(|e| format!("query distractions: {e}"))?;
    let mut total_distractions = 0_i64;
    for row in site_rows {
        let (target, cnt) = row.map_err(|e| format!("read distraction: {e}"))?;
        total_distractions += cnt;
        distraction_sites.push(serde_json::json!({ "site": target, "count": cnt }));
    }

    let mut category_counts = Vec::new();
    let mut cat_stmt = conn
        .prepare(
            "SELECT category, COUNT(*) FROM installed_apps GROUP BY category ORDER BY COUNT(*) DESC",
        )
        .map_err(|e| format!("prepare categories: {e}"))?;
    let cat_rows = cat_stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, i64>(1)?,
            ))
        })
        .map_err(|e| format!("query categories: {e}"))?;
    for row in cat_rows {
        let (category, count) = row.map_err(|e| format!("read category: {e}"))?;
        category_counts.push(serde_json::json!({ "label": category, "count": count }));
    }

    let trend_data = trends
        .get("data")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let daily_focus: Vec<serde_json::Value> = trend_data
        .into_iter()
        .map(|entry| {
            let minutes = entry
                .get("focusMinutes")
                .and_then(|v| v.as_i64())
                .unwrap_or(0);
            serde_json::json!({
                "label": entry.get("label").cloned().unwrap_or(serde_json::Value::Null),
                "minutes": minutes,
                "hours": (minutes as f64 / 60.0 * 10.0).round() / 10.0,
            })
        })
        .collect();

    Ok(serde_json::json!({
        "totalFocusTime": productivity.get("totalFocusTime").cloned().unwrap_or(serde_json::Value::Null),
        "totalFocusTimeMinutes": productivity.get("totalFocusTimeMinutes").cloned().unwrap_or(serde_json::Value::Null),
        "totalSessions": productivity.get("totalSessions").cloned().unwrap_or(serde_json::Value::Null),
        "averageFocusScore": productivity.get("averageFocusScore").cloned().unwrap_or(serde_json::Value::Null),
        "currentFocusScore": productivity.get("currentFocusScore").cloned().unwrap_or(serde_json::Value::Null),
        "focusHistoryTrends": trends,
        "dashboard": summary,
        "totalApplications": total_apps,
        "whitelistedApplications": whitelisted,
        "violationsToday": violations_today,
        "sessions": sessions,
        "distractionSites": distraction_sites,
        "totalDistractions": total_distractions,
        "categoryBreakdown": category_counts,
        "dailyFocus": daily_focus,
    }))
}
