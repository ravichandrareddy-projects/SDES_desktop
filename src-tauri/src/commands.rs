use crate::analytics;
use crate::db::{self, DbPool};
use crate::guardian;
use crate::launcher;
use crate::notifications;
use crate::reports;
use crate::scanner;
use crate::scheduler::{self, ScheduleBlock};
use crate::startup;
use crate::telemetry::{self, HealthMonitor, HealthSnapshot};
use crate::workspace;
use rusqlite::OptionalExtension;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::Path;
use std::sync::Arc;
use tauri::{Emitter, Manager, State};

pub struct AppState {
    pub db: DbPool,
    pub health: Arc<HealthMonitor>,
}

static PWD_ATTEMPT_STATE: std::sync::OnceLock<std::sync::Mutex<(u32, Option<std::time::Instant>)>> =
    std::sync::OnceLock::new();

fn pwd_state_mutex() -> &'static std::sync::Mutex<(u32, Option<std::time::Instant>)> {
    PWD_ATTEMPT_STATE.get_or_init(|| std::sync::Mutex::new((0, None)))
}

fn check_password_rate_limit() -> Result<(), String> {
    let mut guard = pwd_state_mutex()
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    if let Some(until) = guard.1 {
        let now = std::time::Instant::now();
        if now < until {
            let secs = (until - now).as_secs().max(1);
            return Err(format!("PASSWORD_LOCKED: Too many failed password attempts. Try again in {secs}s."));
        }
        guard.0 = 0;
        guard.1 = None;
    }
    Ok(())
}

fn record_password_attempt(success: bool) {
    let mut guard = pwd_state_mutex()
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    if success {
        guard.0 = 0;
        guard.1 = None;
    } else {
        guard.0 = guard.0.saturating_add(1);
        if guard.0 >= 5 {
            guard.1 = Some(std::time::Instant::now() + std::time::Duration::from_secs(30));
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InitStatus {
    pub database_ready: bool,
    pub database_path: String,
    pub init_complete: bool,
    /// Alias for frontend first-boot funnel (`initial_scan_complete == 0`).
    pub initial_scan_complete: bool,
    pub installed_app_count: i64,
    pub last_discovery_at: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct DiscoveryResult {
    pub apps_discovered: u32,
    pub message: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FocusSessionStatus {
    pub active: bool,
    pub schedule_id: Option<i64>,
    pub task_name: Option<String>,
    pub started_at: Option<String>,
    pub guardian_running: bool,
    pub message: String,
}

fn read_live_health_with(db: &DbPool, health: &HealthMonitor) -> Result<HealthSnapshot, String> {
    let snapshot = health.snapshot_fresh()?;
    telemetry::persist_health_to_db(db, &snapshot)?;
    Ok(snapshot)
}

fn session_to_status(session: db::FocusSessionState, message: &str) -> FocusSessionStatus {
    FocusSessionStatus {
        active: session.is_active,
        schedule_id: session.schedule_id,
        task_name: session.task_name,
        started_at: session.started_at,
        guardian_running: guardian::guardian_is_running(),
        message: message.to_string(),
    }
}

#[tauri::command]
pub fn check_init_status(state: State<AppState>) -> Result<InitStatus, String> {
    let db_path = db::database_path()?;
    let database_ready = db_path.exists();

    let init_complete = db::is_init_complete(&state.db)?;
    let installed_app_count = db::installed_app_count(&state.db)?;

    let conn = state.db.get().map_err(|e| e.to_string())?;
    let last_discovery_at: Option<String> = conn
        .query_row(
            "SELECT last_discovery_at FROM system_status WHERE id = 1",
            [],
            |row| row.get(0),
        )
        .unwrap_or(None);

    Ok(InitStatus {
        database_ready,
        database_path: db_path.to_string_lossy().into_owned(),
        init_complete,
        initial_scan_complete: init_complete,
        installed_app_count,
        last_discovery_at,
    })
}

#[tauri::command]
pub async fn trigger_system_discovery(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<DiscoveryResult, String> {
    let pool = state.db.clone();
    let count = tauri::async_runtime::spawn_blocking(move || scanner::scan_and_persist(&pool))
        .await
        .map_err(|e| format!("system discovery task failed: {e}"))??;
    notifications::send_os_notification(
        &app,
        Some(&state.db),
        "Application Discovery Complete",
        &format!("Indexed {count} installed desktop applications."),
    );
    Ok(DiscoveryResult {
        apps_discovered: count,
        message: format!("Discovery complete: {count} desktop applications indexed."),
    })
}

#[tauri::command]
pub async fn cmd_get_current_system_health(
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let db = state.db.clone();
    let health = Arc::clone(&state.health);
    let snapshot = tauri::async_runtime::spawn_blocking(move || read_live_health_with(&db, &health))
        .await
        .map_err(|e| format!("system health task failed: {e}"))??;
    serde_json::to_value(snapshot).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_health_poll_settings(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let secs = db::read_health_poll_interval_secs(&pool)?;
        Ok(serde_json::json!({
            "intervalSeconds": secs,
            "intervalMinutes": secs / 60,
            "minMinutes": db::HEALTH_POLL_MIN_SECS / 60,
            "maxMinutes": db::HEALTH_POLL_MAX_SECS / 60,
            "defaultMinutes": db::HEALTH_POLL_DEFAULT_SECS / 60,
        }))
    })
    .await
    .map_err(|e| format!("health poll settings task failed: {e}"))?
}

#[tauri::command]
pub async fn set_health_poll_interval(
    state: State<'_, AppState>,
    interval_minutes: u64,
) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let secs = db::write_health_poll_interval_secs(&pool, interval_minutes.saturating_mul(60))?;
        Ok(serde_json::json!({
            "intervalSeconds": secs,
            "intervalMinutes": secs / 60,
            "minMinutes": db::HEALTH_POLL_MIN_SECS / 60,
            "maxMinutes": db::HEALTH_POLL_MAX_SECS / 60,
        }))
    })
    .await
    .map_err(|e| format!("set health poll interval task failed: {e}"))?
}

#[tauri::command]
pub async fn get_dashboard_summary(
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || telemetry::build_dashboard_summary(&pool))
        .await
        .map_err(|e| format!("dashboard summary task failed: {e}"))?
}

#[tauri::command]
pub async fn get_recent_violations(
    state: State<'_, AppState>,
    limit: usize,
) -> Result<Vec<serde_json::Value>, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || telemetry::fetch_recent_violations(&pool, limit))
        .await
        .map_err(|e| format!("violations fetch task failed: {e}"))?
}

#[tauri::command]
pub async fn start_focus_session(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    schedule_id: Option<i64>,
) -> Result<FocusSessionStatus, String> {
    // ── Strict Mobile Enforcement (opt-in: Settings → "Require phone to start") ──
    // The phone companion is optional; only enforce when the user switched it on.
    let mobile_required = db::read_setting_flag(&state.db, "strict_mobile_required", false);
    if mobile_required && !crate::web_enforcer::is_mobile_connected() {
        return Err(
            "STRICT_MOBILE_REQUIRED: Mobile companion app is not connected. \
             Please open the SDOES app on your phone and pair it to your PC \
             before starting a focus session."
                .to_string(),
        );
    }

    let pool = state.db.clone();
    let session = tauri::async_runtime::spawn_blocking(move || {
        let conn = pool.get().map_err(|e| e.to_string())?;
        let target_id = match schedule_id {
            Some(id) => Some(id),
            None => match guardian::find_active_schedule_id(&conn) {
                Some(active) => Some(active),
                None => {
                    // Immediate manual session starting right at exact current time (25 min block)
                    let now = chrono::Local::now();
                    let date_stamp = now.format("%Y-%m-%d").to_string();
                    let start = now.format("%H:%M").to_string();
                    let end_dt = now + chrono::Duration::minutes(25);
                    let end = if end_dt.date_naive() == now.date_naive() {
                        end_dt.format("%H:%M").to_string()
                    } else {
                        "23:59".to_string()
                    };
                    let block = ScheduleBlock {
                        id: None,
                        task_name: "Quick Focus Session".to_string(),
                        start_time: start,
                        end_time: end,
                        date_stamp,
                        status: "scheduled".to_string(),
                        template_id: None,
                    };
                    let (new_id, _) = scheduler::persist_block(&conn, &block)?;
                    Some(new_id)
                }
            },
        };
        guardian::start_session(&conn, target_id)
    })
    .await
    .map_err(|e| format!("start focus session task failed: {e}"))??;

    let task_label = session
        .task_name
        .clone()
        .unwrap_or_else(|| "Focus Session".to_string());
    let launched = if let Some(sid) = session.schedule_id {
        guardian::maybe_auto_launch_schedule_resources(&app, &state.db, sid, &task_label)
    } else {
        0
    };
    let body = if launched > 0 {
        format!("{task_label} started — auto-launched {launched} resource(s).")
    } else {
        format!("{task_label} started — Guardian enforcement active.")
    };
    notifications::send_os_notification(&app, Some(&state.db), "Focus Session Started", &body);

    Ok(session_to_status(
        session,
        &body,
    ))
}

/// Stored emergency-password hash, if the user configured one.
fn stored_password_hash(conn: &rusqlite::Connection) -> Option<String> {
    use rusqlite::OptionalExtension;
    conn.query_row("SELECT password_hash FROM system_status WHERE id = 1", [], |row| row.get::<_, Option<String>>(0))
        .optional()
        .ok()
        .flatten()
        .flatten()
        .filter(|h| !h.trim().is_empty())
}

/// True while a scheduled (non-break) focus block is running right now.
fn in_scheduled_focus_block(conn: &rusqlite::Connection) -> bool {
    let session_active = guardian::read_session_public(conn).map(|s| s.is_active).unwrap_or(false);
    session_active && guardian::find_active_schedule_id(conn).is_some()
}

/// Pausing during a scheduled block needs the emergency password.
/// Error codes the UI understands: NO_EMERGENCY_PASSWORD, PASSWORD_REQUIRED, WRONG_PASSWORD.
fn check_emergency_password(conn: &rusqlite::Connection, password: Option<&str>) -> Result<(), String> {
    check_password_rate_limit()?;
    let Some(hash) = stored_password_hash(conn) else {
        return Err("NO_EMERGENCY_PASSWORD: Pausing or altering an active focus block needs an emergency password. Set one in Settings → Security.".to_string());
    };
    match password.map(str::trim).filter(|p| !p.is_empty()) {
        None => Err("PASSWORD_REQUIRED: Enter your emergency password to modify this focus block.".to_string()),
        Some(p) if db::verify_and_upgrade_password(conn, p, &hash) => {
            record_password_attempt(true);
            Ok(())
        }
        Some(_) => {
            record_password_attempt(false);
            Err("WRONG_PASSWORD: That password is not correct.".to_string())
        }
    }
}

fn require_unlocked_or_password(
    conn: &rusqlite::Connection,
    password: Option<&str>,
    action_desc: &str,
) -> Result<(), String> {
    if !in_scheduled_focus_block(conn) {
        return Ok(());
    }
    if password.map(str::trim).filter(|p| !p.is_empty()).is_some() {
        return check_emergency_password(conn, password);
    }
    Err(format!(
        "LOCKED_DURING_FOCUS: {action_desc} is locked during an active focus block."
    ))
}

#[tauri::command]
pub async fn stop_focus_session(
    state: State<'_, AppState>,
    password: Option<String>,
) -> Result<FocusSessionStatus, String> {
    let pool = state.db.clone();
    let session = tauri::async_runtime::spawn_blocking(move || {
        let conn = pool.get().map_err(|e| e.to_string())?;
        if in_scheduled_focus_block(&conn) {
            check_emergency_password(&conn, password.as_deref())?;
        }
        guardian::stop_session(&conn)
    })
    .await
    .map_err(|e| format!("stop focus session task failed: {e}"))??;

    Ok(session_to_status(
        session,
        "Guardian enforcement halted.",
    ))
}

/// Connection details for the browser extension (shown in the sidebar).
#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtensionStatus {
    pub connected: bool,
    pub active: bool,
    pub incognito_allowed: bool,
}

#[tauri::command]
pub fn get_extension_status() -> ExtensionStatus {
    use std::sync::atomic::Ordering;
    let last = crate::web_enforcer::LAST_EXTENSION_PING.load(Ordering::SeqCst);
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let connected = last != 0 && now.saturating_sub(last) < 8;
    ExtensionStatus {
        connected,
        active: connected && crate::web_enforcer::EXTENSION_ACTIVE.load(Ordering::SeqCst),
        incognito_allowed: connected && crate::web_enforcer::INCOGNITO_ALLOWED.load(Ordering::SeqCst),
    }
}

/// During a focus block, settings may only get stricter. Returns an error for changes
/// that would weaken enforcement (lower block level, longer grace, startup off, ...).
fn reject_weakening_during_focus(conn: &rusqlite::Connection, pool: &db::DbPool, key: &str, value: &str) -> Result<(), String> {
    if !in_scheduled_focus_block(conn) {
        return Ok(());
    }
    let k = key.trim().to_ascii_lowercase();
    let v = value.trim().to_ascii_lowercase();
    let is_off = matches!(v.as_str(), "0" | "false" | "off" | "no" | "");
    let rank = |lvl: &str| match lvl {
        "off" | "disabled" => 0,
        "light" | "low" => 1,
        "strict" | "hardcore" => 3,
        _ => 2,
    };
    let weakens = match k.as_str() {
        "desktop_block_action" => {
            return Err("Change the app blocking action between focus blocks.".into());
        }
        "distraction_block_level" => {
            let current = db::read_system_setting(pool, "distraction_block_level").ok().flatten().unwrap_or_else(|| "moderate".into());
            rank(&v) < rank(&current.to_ascii_lowercase())
        }
        "grace_period" => {
            let current = db::read_setting_u64(pool, "grace_period", 15, 3, 300);
            v.parse::<u64>().map(|n| n > current).unwrap_or(true)
        }
        "startup_enabled" | "enforcement_password" | "distraction_alerts" => is_off,
        "strict_mobile_required" => is_off,
        _ => false,
    };
    if weakens {
        Err("LOCKED_DURING_FOCUS: You can't loosen enforcement during a focus block. Change this during a break or after the block.".to_string())
    } else {
        Ok(())
    }
}

#[tauri::command]
pub async fn get_focus_session_status(
    state: State<'_, AppState>,
) -> Result<FocusSessionStatus, String> {
    let pool = state.db.clone();
    let session = tauri::async_runtime::spawn_blocking(move || db::read_focus_session(&pool))
        .await
        .map_err(|e| format!("read focus session task failed: {e}"))??;

    let message = if session.is_active {
        "Focus session is active — Guardian is enforcing."
    } else {
        "No active focus session."
    };

    Ok(session_to_status(session, message))
}

#[tauri::command]
pub async fn generate_ai_schedule(
    state: State<'_, AppState>,
    goals: String,
    hours: u32,
    subjects: Option<String>,
    break_minutes: Option<u32>,
) -> Result<Vec<scheduler::ScheduleBlock>, String> {
    let pool = state.db.clone();
    {
        let pool_check = pool.clone();
        tauri::async_runtime::spawn_blocking(move || {
            let conn = pool_check.get().map_err(|e| e.to_string())?;
            require_unlocked_or_password(&conn, None, "Replacing today's schedule via AI")
        })
        .await
        .map_err(|e| format!("schedule lock check failed: {e}"))??;
    }

    let today_str = chrono::Local::now().format("%Y-%m-%d").to_string();

    let system_prompt = format!("You are an AI assistant for the Strict Discipline Obsessed EGO System (SDOES). Your task is to generate a highly efficient, disciplined study/work schedule for the user for a single day.
You MUST return a JSON object with a single key \"schedule\", containing an array of schedule blocks.
CRITICAL: You MUST include a \"date_stamp\" string field (Format: YYYY-MM-DD, value: \"{today_str}\") for EVERY block in the JSON array. Blocks without date_stamp will cause a system error.
Example format:
{{
  \"schedule\": [
    {{
      \"task_name\": \"Morning Routine & Goal Setting\",
      \"start_time\": \"09:00\",
      \"end_time\": \"09:30\",
      \"date_stamp\": \"{today_str}\",
      \"status\": \"scheduled\"
    }},
    {{
      \"task_name\": \"Python Focus Session\",
      \"start_time\": \"09:30\",
      \"end_time\": \"11:00\",
      \"date_stamp\": \"{today_str}\",
      \"status\": \"scheduled\"
    }},
    {{
      \"task_name\": \"Short Break\",
      \"start_time\": \"11:00\",
      \"end_time\": \"11:15\",
      \"date_stamp\": \"{today_str}\",
      \"status\": \"break\"
    }}
  ]
}}
Rules:
1. Ensure the tasks reflect the user's goals.
2. The total productive focus hours must be exactly equal to the requested focus hours (not including breaks).
3. Insert regular breaks (e.g. \"Short Break\" of 10-15 minutes every 90 minutes of focus, and a \"Lunch Break\" of 45 minutes near midday).
4. The start time of the first task must be 09:00.
5. All times must be sequential and contiguous, e.g. the end_time of one block is the start_time of the next block.
6. EVERY block MUST have the date_stamp field set to \"{today_str}\".
7. All returned text must be in valid JSON format. Return ONLY the JSON object.");

    let user_message = format!(
        "Goals: {}. Focus Hours: {}. Subjects: {}. Break duration: {} minutes.",
        goals,
        hours,
        subjects.as_deref().unwrap_or("none"),
        break_minutes.unwrap_or(15)
    );

    let text = crate::ai_client::complete_json(&pool, &system_prompt, &user_message).await?;

    // Fallback: inject date_stamp into each block if the AI omitted it
    let patched_text = {
        let mut raw: serde_json::Value = serde_json::from_str(&text)
            .map_err(|e| format!("failed to parse AI schedule JSON: {e}\nRaw output: {text}"))?;
        if let Some(arr) = raw.get_mut("schedule").and_then(|v| v.as_array_mut()) {
            for item in arr.iter_mut() {
                if let Some(obj) = item.as_object_mut() {
                    if !obj.contains_key("date_stamp") || obj["date_stamp"].as_str().unwrap_or("").is_empty() {
                        obj.insert("date_stamp".to_string(), serde_json::json!(today_str));
                    }
                }
            }
        }
        serde_json::to_string(&raw).unwrap_or_else(|_| text.clone())
    };

    #[derive(serde::Deserialize)]
    struct AiScheduleResponseWrapper {
        schedule: Vec<scheduler::ScheduleBlock>,
    }

    let parsed: AiScheduleResponseWrapper = serde_json::from_str(&patched_text)
        .map_err(|e| format!("failed to deserialize AI schedule response: {e}\nRaw output: {text}"))?;

    let blocks = parsed.schedule;
    let date_stamp = today_str;

    let pool_clone = pool.clone();
    let saved_blocks = tauri::async_runtime::spawn_blocking(move || {
        let mut conn = pool_clone.get().map_err(|e| e.to_string())?;
        let tx = conn.transaction().map_err(|e| format!("begin transaction: {e}"))?;

        tx.execute(
            "DELETE FROM assigned_resources",
            [],
        ).map_err(|e| format!("clear resources: {e}"))?;

        tx.execute(
            "DELETE FROM schedules",
            [],
        ).map_err(|e| format!("clear schedules: {e}"))?;

        let mut saved = Vec::new();
        for mut block in blocks {
            block.date_stamp = date_stamp.clone();
            let (id, _resources) = crate::scheduler::persist_block(&tx, &block)?;
            block.id = Some(id);
            saved.push(block);
        }
        tx.commit().map_err(|e| format!("commit transaction: {e}"))?;
        Ok::<Vec<scheduler::ScheduleBlock>, String>(saved)
    })
    .await
    .map_err(|e| format!("persist schedule task failed: {e}"))??;

    Ok(saved_blocks)
}

#[tauri::command]
pub async fn update_schedule_block(
    state: State<'_, AppState>,
    block: ScheduleBlock,
) -> Result<i64, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        {
            let conn = pool.get().map_err(|e| e.to_string())?;
            if let (Some(edit_id), Some(active_id)) = (block.id, guardian::find_active_schedule_id(&conn)) {
                if edit_id == active_id && guardian::read_session_public(&conn).map(|s| s.is_active).unwrap_or(false) {
                    return Err("LOCKED_DURING_FOCUS: Active focus block cannot be modified while running.".to_string());
                }
            }
        }
        scheduler::update_block(&pool, block)
    })
    .await
    .map_err(|e| format!("schedule update task failed: {e}"))?
}

#[tauri::command]
pub async fn get_current_day_schedule(
    state: State<'_, AppState>,
    date: Option<String>,
) -> Result<Vec<serde_json::Value>, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        scheduler::fetch_current_day_schedule(&pool, &date.unwrap_or_default())
    })
    .await
    .map_err(|e| format!("schedule fetch task failed: {e}"))?
}

#[tauri::command]
pub async fn get_installed_apps(
    state: State<'_, AppState>,
    search: Option<String>,
) -> Result<Vec<serde_json::Value>, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        analytics::fetch_installed_apps(&pool, search.as_deref())
    })
    .await
    .map_err(|e| format!("installed apps task failed: {e}"))?
}

#[tauri::command]
pub async fn get_analytics_summary(
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || analytics::build_analytics_summary(&pool))
        .await
        .map_err(|e| format!("analytics task failed: {e}"))?
}

#[tauri::command]
pub async fn get_focus_history_trends(
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || analytics::build_focus_history_trends(&pool))
        .await
        .map_err(|e| format!("focus history trends task failed: {e}"))?
}

#[tauri::command]
pub async fn modify_focus_score(
    state: State<'_, AppState>,
    delta: i32,
    reason: String,
) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    let reason_clone = reason.clone();
    let new_score = tauri::async_runtime::spawn_blocking(move || {
        analytics::modify_focus_score(&pool, delta, &reason_clone)
    })
    .await
    .map_err(|e| format!("modify focus score task failed: {e}"))??;

    Ok(serde_json::json!({
        "focusScore": new_score,
        "delta": delta,
        "reason": reason.trim(),
    }))
}

#[tauri::command]
pub async fn complete_schedule_block(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    duration_minutes: i32,
    task_type: String,
) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    let task_type_clone = task_type.clone();
    let new_score = tauri::async_runtime::spawn_blocking(move || {
        analytics::complete_schedule_block(&pool, duration_minutes, &task_type_clone)
    })
    .await
    .map_err(|e| format!("complete schedule block task failed: {e}"))??;

    notifications::send_os_notification(
        &app,
        Some(&state.db),
        "Focus Block Completed",
        &format!("'{task_type}' finished ({duration_minutes}m). Focus Score: {new_score}."),
    );

    Ok(serde_json::json!({
        "focusScore": new_score,
        "durationMinutes": duration_minutes,
        "taskType": task_type,
    }))
}

#[tauri::command]
pub async fn set_app_whitelist(
    state: State<'_, AppState>,
    app_id: i64,
    whitelisted: bool,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        if whitelisted {
            let conn = pool.get().map_err(|e| e.to_string())?;
            require_unlocked_or_password(&conn, None, "Whitelisting additional apps")?;
        }
        analytics::set_app_whitelist(&pool, app_id, whitelisted)
    })
    .await
    .map_err(|e| format!("whitelist task failed: {e}"))?
}

#[tauri::command]
pub async fn cmd_capture_workspace(state: State<'_, AppState>) -> Result<String, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || workspace::capture_workspace(&pool))
        .await
        .map_err(|e| format!("capture workspace task failed: {e}"))?
}

#[tauri::command]
pub async fn cmd_resume_workspace(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    snapshot_id: String,
) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    let report = tauri::async_runtime::spawn_blocking(move || {
        workspace::resume_workspace_detailed(&pool, &snapshot_id)
    })
    .await
    .map_err(|e| format!("resume workspace task failed: {e}"))??;

    notifications::send_os_notification(&app, Some(&state.db), "Workspace Restored", &report.message);
    serde_json::to_value(&report).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn export_productivity_report(
    state: State<'_, AppState>,
    format: String,
) -> Result<String, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || reports::export_productivity_report(&pool, &format))
        .await
        .map_err(|e| format!("export productivity report task failed: {e}"))?
}

/// Reports page "Export Report": writes the PDF report and returns its path.
#[tauri::command]
pub async fn export_analytics_report(state: State<'_, AppState>) -> Result<String, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || reports::export_productivity_report(&pool, "pdf"))
        .await
        .map_err(|e| format!("export analytics report task failed: {e}"))?
}

#[tauri::command]
pub async fn update_app_category(
    state: State<'_, AppState>,
    exe_name: String,
    category: String,
    is_whitelisted: bool,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        if is_whitelisted {
            let conn = pool.get().map_err(|e| e.to_string())?;
            require_unlocked_or_password(&conn, None, "Whitelisting applications")?;
        }
        db::update_app_category(&pool, &exe_name, &category, is_whitelisted)
    })
    .await
    .map_err(|e| format!("update app category task failed: {e}"))?
}

#[tauri::command]
pub async fn get_system_settings(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let map = db::read_all_system_settings(&pool)?;
        Ok(serde_json::json!(map))
    })
    .await
    .map_err(|e| format!("get system settings task failed: {e}"))?
}

#[tauri::command]
pub async fn get_latest_workspace_snapshot(
    state: State<'_, AppState>,
) -> Result<Option<serde_json::Value>, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || workspace::get_latest_workspace_snapshot(&pool))
        .await
        .map_err(|e| format!("latest workspace snapshot task failed: {e}"))?
}

#[tauri::command]
pub async fn update_system_setting(
    app_handle: tauri::AppHandle,
    state: State<'_, AppState>,
    key: String,
    value: String,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        {
            let conn = pool.get().map_err(|e| e.to_string())?;
            reject_weakening_during_focus(&conn, &pool, &key, &value)?;
        }
        db::update_system_setting(&pool, &key, &value)?;
        match key.trim().to_ascii_lowercase().as_str() {
            "startup_enabled" => {
                startup::sync_startup_registration(&pool)?;
            }
            "tray_enabled" => {
                // LIVE tray toggle (runs on main thread internally)
                crate::tray::apply_tray_setting(
                    &app_handle,
                    db::read_setting_flag(&pool, "tray_enabled", false),
                );
            }
            _ => {}
        }
        Ok(())
    })
    .await
    .map_err(|e| format!("update system setting task failed: {e}"))?
}

#[tauri::command]
pub async fn verify_password(
    state: State<'_, AppState>,
    password: String,
) -> Result<bool, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        check_password_rate_limit()?;
        let conn = pool.get().map_err(|e| e.to_string())?;
        let stored: Option<String> = conn
            .query_row(
                "SELECT password_hash FROM system_status WHERE id = 1",
                [],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| format!("read password hash: {e}"))?
            .flatten();
        // No password configured → lock is open
        let Some(stored) = stored else { return Ok(true) };
        if stored.is_empty() {
            return Ok(true);
        }
        let ok = db::verify_and_upgrade_password(&conn, &password, &stored);
        record_password_attempt(ok);
        Ok(ok)
    })
    .await
    .map_err(|e| format!("verify password task failed: {e}"))?
}

#[tauri::command]
pub async fn change_password(
    state: State<'_, AppState>,
    new_password: String,
    current_password: Option<String>,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let conn = pool.get().map_err(|e| e.to_string())?;
        if new_password.trim().len() < 4 {
            return Err("PASSWORD_TOO_SHORT: Use at least 4 characters.".to_string());
        }
        if let Some(existing) = stored_password_hash(&conn) {
            check_password_rate_limit()?;
            let given = current_password.as_deref().unwrap_or("").trim().to_string();
            if !db::verify_password_hash(&given, &existing) {
                record_password_attempt(false);
                return Err("WRONG_PASSWORD: Current password is not correct.".to_string());
            }
            record_password_attempt(true);
        }
        let hashed = db::hash_password_salted(new_password.trim());
        conn.execute(
            "UPDATE system_status SET password_hash = ?1 WHERE id = 1",
            [hashed],
        )
        .map_err(|e| format!("update password hash: {e}"))?;
        Ok(())
    })
    .await
    .map_err(|e| format!("change password task failed: {e}"))?
}

#[tauri::command]
#[allow(unreachable_code)]
pub async fn factory_reset(
    state: State<'_, AppState>,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        {
            let conn = pool.get().map_err(|e| e.to_string())?;
            if in_scheduled_focus_block(&conn) {
                return Err("LOCKED_DURING_FOCUS: Data can't be deleted during a focus block.".to_string());
            }
        }
        db::perform_factory_reset(&pool)?;
        Ok::<(), String>(())
    })
    .await
    .map_err(|e| format!("factory reset task failed: {e}"))??;

    // Restart the application cleanly
    app_handle.restart();
    Ok(())
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppAssessment {
    pub app: String,
    pub reason: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceAssessment {
    pub productivity_score: i32,
    pub productive_resources: Vec<AppAssessment>,
    pub distractions: Vec<AppAssessment>,
    pub recommendation: String,
}

#[tauri::command]
pub async fn assess_workspace_with_ai(
    state: State<'_, AppState>,
    current_task: String,
    scanned_apps: Vec<String>,
) -> Result<WorkspaceAssessment, String> {
    let pool = state.db.clone();

    if scanned_apps.is_empty() {
        return Ok(WorkspaceAssessment {
            productivity_score: 100,
            productive_resources: Vec::new(),
            distractions: Vec::new(),
            recommendation: "No active apps detected in your workspace. Keep up the good work!".to_string(),
        });
    }

    let system_prompt = "You are an AI workspace auditor for the Strict Discipline Obsessed EGO System (SDOES).
Your task is to analyze the active applications/websites against the user's current focus task and classify them.
You MUST return a JSON object with this exact structure:
{
  \"productivity_score\": 0-100 score,
  \"productive_resources\": [
    { \"app\": \"App name\", \"reason\": \"Why this is productive for the task\" }
  ],
  \"distractions\": [
    { \"app\": \"App name\", \"reason\": \"Why this is a distraction for the task\" }
  ],
  \"recommendation\": \"A disciplined recommendation to improve focus\"
}
Be strict but fair. If an app or site is completely unrelated to the current focus task, classify it as a distraction.
Return ONLY valid JSON.";

    let user_message = format!(
        "Current Task: {}\nScanned active windows/apps/sites: {:?}",
        current_task,
        scanned_apps
    );

    let text = crate::ai_client::complete_json(&pool, system_prompt, &user_message).await?;

    let assessment: WorkspaceAssessment = serde_json::from_str(&text)
        .map_err(|e| format!("failed to deserialize AI workspace response: {e}\nRaw output: {text}"))?;

    Ok(assessment)
}

/// Force-refresh system health, clear stale temporary files (>10 min old), and emit pc-health-update event.
#[tauri::command]
pub async fn force_system_refresh(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let db = state.db.clone();
    let health = Arc::clone(&state.health);

    let payload = tauri::async_runtime::spawn_blocking(move || -> Result<serde_json::Value, String> {
        let mut seen_dirs = HashSet::new();
        let mut cleared_files: u64 = 0;
        let mut reclaimed_bytes: u64 = 0;
        let stale_cutoff = std::time::Duration::from_secs(600);

        for dir_str in get_temp_dirs() {
            let dir = Path::new(&dir_str);
            if !dir.exists() {
                continue;
            }
            let key = std::fs::canonicalize(dir)
                .unwrap_or_else(|_| dir.to_path_buf())
                .to_string_lossy()
                .to_ascii_lowercase();
            if !seen_dirs.insert(key) {
                continue;
            }
            if let Ok(entries) = std::fs::read_dir(dir) {
                for entry in entries.flatten().take(100) {
                    let path = entry.path();
                    if !path.is_file() {
                        continue;
                    }
                    let Ok(meta) = entry.metadata() else {
                        continue;
                    };
                    let is_stale = meta
                        .modified()
                        .ok()
                        .and_then(|m| m.elapsed().ok())
                        .map(|age| age >= stale_cutoff)
                        .unwrap_or(false);
                    if is_stale && std::fs::remove_file(&path).is_ok() {
                        cleared_files += 1;
                        reclaimed_bytes = reclaimed_bytes.saturating_add(meta.len());
                    }
                }
            }
        }

        let snapshot = read_live_health_with(&db, &health)?;
        let mut val = serde_json::to_value(&snapshot).map_err(|e| e.to_string())?;
        if let Some(obj) = val.as_object_mut() {
            obj.insert("clearedFiles".to_string(), serde_json::json!(cleared_files));
            obj.insert("reclaimedBytes".to_string(), serde_json::json!(reclaimed_bytes));
        }
        Ok(val)
    })
    .await
    .map_err(|e| format!("force system refresh task failed: {e}"))??;

    let _ = app.emit("pc-health-update", payload.clone());

    Ok(payload)
}

fn get_temp_dirs() -> Vec<String> {
    #[cfg(windows)]
    {
        vec![
            std::env::var("TEMP").unwrap_or_else(|_| r"C:\Windows\Temp".to_string()),
            std::env::var("TMP").unwrap_or_else(|_| r"C:\Windows\Temp".to_string()),
            r"C:\Windows\Temp".to_string(),
        ]
    }
    #[cfg(target_os = "macos")]
    {
        vec![
            std::env::var("TMPDIR").unwrap_or_else(|_| "/tmp".to_string()),
            "/tmp".to_string(),
        ]
    }
    #[cfg(target_os = "linux")]
    {
        let mut dirs_list = vec![
            std::env::var("TMPDIR").unwrap_or_else(|_| "/tmp".to_string()),
            "/tmp".to_string(),
        ];
        if let Some(cache) = dirs::cache_dir() {
            dirs_list.push(cache.to_string_lossy().into_owned());
        } else if let Ok(xdg_cache) = std::env::var("XDG_CACHE_HOME") {
            dirs_list.push(xdg_cache);
        }
        dirs_list
    }
}

/// Resume the most recently saved workspace & session: restores all saved apps, folders, and browser tabs.
#[tauri::command]
pub async fn resume_previous_task(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    let payload = tauri::async_runtime::spawn_blocking(move || -> Result<serde_json::Value, String> {
        let conn = pool.get().map_err(|e| e.to_string())?;

        let session_row: Option<(i64, String, Option<String>)> = conn
            .query_row(
                "SELECT fs.id, fs.started_at, s.task_name
                 FROM focus_sessions fs
                 LEFT JOIN schedules s ON s.id = fs.schedule_id
                 WHERE fs.is_active = 0 AND fs.ended_at IS NOT NULL
                 ORDER BY fs.ended_at DESC
                 LIMIT 1",
                [],
                |row| {
                    Ok((
                        row.get::<_, i64>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, Option<String>>(2)?,
                    ))
                },
            )
            .optional()
            .map_err(|e| format!("query last session: {e}"))?;

        let snap = workspace::get_latest_workspace_snapshot(&pool)?;
        if let Some(snapshot) = snap {
            let snap_id = snapshot["id"].as_str().unwrap_or("0");
            let report = workspace::resume_workspace_detailed(&pool, snap_id)?;
            let (session_id, started_at, task_name) = match session_row {
                Some((id, s, t)) => (Some(id), Some(s), t.unwrap_or_else(|| "Previous Session".to_string())),
                None => (None, None, "Saved Workspace".to_string()),
            };
            return Ok(serde_json::json!({
                "restored": true,
                "snapshotAvailable": true,
                "sessionId": session_id,
                "startedAt": started_at,
                "taskName": task_name,
                "appsLaunched": report.apps_launched,
                "foldersLaunched": report.folders_launched,
                "tabsLaunched": report.tabs_launched,
                "failures": report.failures,
                "message": report.message,
            }));
        }

        if let Some((session_id, started_at, task_name)) = session_row {
            return Ok(serde_json::json!({
                "restored": false,
                "snapshotAvailable": false,
                "sessionId": session_id,
                "startedAt": started_at,
                "taskName": task_name.unwrap_or_else(|| "Previous Session".to_string()),
                "message": "No captured workspace snapshot found yet.",
            }));
        }

        Ok(serde_json::json!({
            "restored": false,
            "snapshotAvailable": false,
            "message": "No previous workspace snapshot found.",
        }))
    })
    .await
    .map_err(|e| format!("resume previous task failed: {e}"))??;

    if payload["restored"].as_bool().unwrap_or(false) {
        let msg = payload["message"]
            .as_str()
            .unwrap_or("Previous workspace restored.");
        notifications::send_os_notification(&app, Some(&state.db), "Workspace Restored", msg);
    }

    Ok(payload)
}

/// Get details about the most recently ended focus session.
#[tauri::command]
pub async fn get_most_recent_session(
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let conn = pool.get().map_err(|e| e.to_string())?;

        let row = conn
            .query_row(
                "SELECT fs.id, fs.started_at, fs.ended_at, s.task_name, s.task_name
                 FROM focus_sessions fs
                 LEFT JOIN schedules s ON s.id = fs.schedule_id
                 WHERE fs.is_active = 0 AND fs.ended_at IS NOT NULL
                 ORDER BY fs.ended_at DESC
                 LIMIT 1",
                [],
                |row| {
                    Ok(serde_json::json!({
                        "id": row.get::<_, i64>(0)?,
                        "startedAt": row.get::<_, String>(1)?,
                        "endedAt": row.get::<_, String>(2)?,
                        "taskName": row.get::<_, Option<String>>(3)?,
                    }))
                },
            )
            .optional()
            .map_err(|e| format!("query most recent session: {e}"))?;

        Ok(row.unwrap_or_else(|| {
            serde_json::json!({
                "id": null,
                "startedAt": null,
                "endedAt": null,
                "taskName": null,
            })
        }))
    })
    .await
    .map_err(|e| format!("get most recent session failed: {e}"))?
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemScanStats {
    pub system_apps_protected: i64,
    pub user_apps_scanned: i64,
    pub websites_detected: i64,
}

#[tauri::command]
pub fn get_system_scan_stats(state: State<AppState>) -> Result<SystemScanStats, String> {
    let pool = &state.db;
    let conn = pool.get().map_err(|e| e.to_string())?;
    let system_apps_protected: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM installed_apps WHERE is_whitelisted = 1",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);
    let user_apps_scanned: i64 = conn
        .query_row("SELECT COUNT(*) FROM installed_apps", [], |row| row.get(0))
        .unwrap_or(0);
    let websites_detected: i64 = conn
        .query_row(
            "SELECT COUNT(DISTINCT target) FROM focus_logs WHERE event_type = 'VIOLATION'",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);
    Ok(SystemScanStats {
        system_apps_protected,
        user_apps_scanned,
        websites_detected,
    })
}

#[tauri::command]
pub async fn save_schedule_bulk(
    state: State<'_, AppState>,
    blocks: Vec<scheduler::ScheduleBlock>,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let conn = pool.get().map_err(|e| e.to_string())?;
        require_unlocked_or_password(&conn, None, "Replacing today's schedule")?;
        let today = chrono::Local::now().format("%Y-%m-%d").to_string();
        conn.execute("BEGIN TRANSACTION", [])
            .map_err(|e| format!("begin transaction: {e}"))?;
        // Only replace TODAY's plan — past days are immutable history
        conn.execute(
            "DELETE FROM schedules WHERE date_stamp = ?1 AND status != 'in_progress'",
            [&today],
        )
        .map_err(|e| format!("delete schedule blocks: {e}"))?;
        for block in &blocks {
            let block_today = if block.date_stamp.trim().is_empty() {
                &today
            } else {
                &block.date_stamp
            };
            conn.execute(
                "INSERT INTO schedules (task_name, start_time, end_time, date_stamp, status, template_id)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                rusqlite::params![
                    block.task_name,
                    block.start_time,
                    block.end_time,
                    block_today,
                    block.status,
                    block.template_id,
                ],
            )
            .map_err(|e| format!("insert schedule block: {e}"))?;
        }
        conn.execute("COMMIT", [])
            .map_err(|e| format!("commit transaction: {e}"))?;
        Ok(())
    })
    .await
    .map_err(|e| format!("save schedule bulk task failed: {e}"))?
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManualAssessmentData {
    pub apps: Vec<String>,
    pub urls: Vec<String>,
}

#[tauri::command]
pub async fn save_manual_assessment(
    state: State<'_, AppState>,
    schedule_id: i64,
    apps: Vec<String>,
    urls: Vec<String>,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        {
            let conn = pool.get().map_err(|e| e.to_string())?;
            if in_scheduled_focus_block(&conn) && guardian::find_active_schedule_id(&conn) == Some(schedule_id) {
                return Err("LOCKED_DURING_FOCUS: Active focus block allowlist cannot be expanded while running.".to_string());
            }
        }
        db::save_schedule_permitted_apps(&pool, schedule_id, &apps)?;
        db::save_schedule_permitted_urls(&pool, schedule_id, &urls)?;

        // ── Sync whitelist into assigned_resources so Dashboard "Recommended Resources" card populates ──
        let conn = pool.get().map_err(|e| e.to_string())?;
        scheduler::sync_assigned_resources_from_allowlist(&conn, schedule_id, &apps, &urls)?;

        Ok(())
    })
    .await
    .map_err(|e| format!("save manual assessment task failed: {e}"))?
}

#[tauri::command]
pub async fn load_manual_assessment(
    state: State<'_, AppState>,
    schedule_id: i64,
) -> Result<ManualAssessmentData, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let conn = pool.get().map_err(|e| e.to_string())?;
        let apps = db::load_schedule_permitted_apps(&conn, schedule_id)?;
        let urls = db::load_schedule_permitted_urls(&conn, schedule_id)?;
        Ok(ManualAssessmentData { apps, urls })
    })
    .await
    .map_err(|e| format!("load manual assessment task failed: {e}"))?
}

/// Spawn notepad.exe, create an active focus session that does NOT permit it,
/// and let the guardian loop detect, warn, and kill it as a live enforcement test.
#[tauri::command]
pub async fn trigger_enforcement_test(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let conn = pool.get().map_err(|e| e.to_string())?;
        require_unlocked_or_password(&conn, None, "Starting enforcement test override")?;

        // 1. Create a temporary "Enforcement Test" schedule block for RIGHT NOW
        let now = chrono::Local::now();
        let date_stamp = now.format("%Y-%m-%d").to_string();
        let start = now.format("%H:%M").to_string();
        let end = (now + chrono::Duration::minutes(5)).format("%H:%M").to_string();

        conn.execute(
            "INSERT INTO schedules (task_name, start_time, end_time, date_stamp, status)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params!["Enforcement Test — Live Kill Verification", start, end, date_stamp, "scheduled"],
        )
        .map_err(|e| format!("insert test schedule: {e}"))?;
        let schedule_id = conn.last_insert_rowid();

        // 2. Ensure no assigned resources for this schedule (so notepad is NOT permitted)
        conn.execute(
            "DELETE FROM assigned_resources WHERE schedule_id = ?1",
            [schedule_id],
        )
        .map_err(|e| format!("clear test schedule resources: {e}"))?;

        // 3. Start a focus session bound to this test schedule
        guardian::start_session(&conn, Some(schedule_id))?;

        // 4. Force-emit a guardian heartbeat so the watchdog stays happy
        guardian::touch_guardian_heartbeat();

        // 5. Spawn a safe platform test "distraction"
        #[cfg(windows)]
        let (launched_name, child) = (
            "notepad.exe",
            std::process::Command::new("notepad.exe")
                .spawn()
                .map_err(|e| format!("failed to spawn notepad.exe: {e}"))?,
        );
        #[cfg(not(windows))]
        let (launched_name, child) = {
            let candidates = [
                "gnome-text-editor",
                "gedit",
                "kwrite",
                "kate",
                "mousepad",
                "xclock",
            ];
            let mut spawned = None;
            for bin in candidates {
                if let Ok(c) = std::process::Command::new(bin).spawn() {
                    spawned = Some((bin, c));
                    break;
                }
            }
            spawned.ok_or_else(|| {
                "No safe Linux test editor found (tried gnome-text-editor, gedit, kwrite, kate, mousepad, xclock). Launch any distraction app manually to verify Guardian termination.".to_string()
            })?
        };
        let pid = child.id();

        // 6. Emit a confirmation event
        let _ = app.emit(
            "enforcement-test-started",
            serde_json::json!({
                "schedule_id": schedule_id,
                "test_pid": pid,
                "message": format!(
                    "Enforcement test live — {launched_name} (PID {pid}) will be detected within ~5s, warned for 15s, then terminated."
                ),
            }),
        );

        Ok(serde_json::json!({
            "success": true,
            "scheduleId": schedule_id,
            "testPid": pid,
            "message": format!("Enforcement test triggered. {launched_name} spawned (PID {pid}). Guardian will detect it within ~5s, show a 15s warning overlay, then terminate the process. Focus score will be docked accordingly."),
        }))
    })
    .await
    .map_err(|e| format!("trigger enforcement test failed: {e}"))?
}

/// Return a deduplicated list of running process names (excluding system infrastructure).
#[tauri::command]
pub async fn get_active_processes() -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut system = sysinfo::System::new_all();
        system.refresh_all();
        let mut processes = std::collections::HashSet::new();
        for process in system.processes().values() {
            let name = process.name().to_string_lossy().into_owned();
            let key = crate::process_policy::process_key(&name);
            if !name.trim().is_empty() && !crate::process_policy::is_os_protected(&key) {
                processes.insert(name);
            }
        }
        let mut list: Vec<String> = processes.into_iter().collect();
        list.sort_by(|a, b| a.to_ascii_lowercase().cmp(&b.to_ascii_lowercase()));
        Ok(list)
    })
    .await
    .map_err(|e| format!("get active processes task failed: {e}"))?
}

#[tauri::command]
pub async fn cmd_cache_and_restart(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    cache: bool,
    password: Option<String>,
) -> Result<(), String> {
    {
        let pool_check = state.db.clone();
        let pwd = password.clone();
        tauri::async_runtime::spawn_blocking(move || {
            let conn = pool_check.get().map_err(|e| e.to_string())?;
            require_unlocked_or_password(&conn, pwd.as_deref(), "Restarting computer")
        })
        .await
        .map_err(|e| format!("restart lock check failed: {e}"))??;
    }
    if cache {
        let pool = state.db.clone();
        tauri::async_runtime::spawn_blocking(move || {
            let _ = crate::workspace::capture_workspace_if_meaningful(&pool)?;
            Ok::<(), String>(())
        })
        .await
        .map_err(|e| format!("capture workspace task failed: {e}"))??;
        notifications::send_os_notification(
            &app,
            Some(&state.db),
            "Workspace Saved Before Restart",
            "Your running apps and browser tabs were saved for automatic resume.",
        );
    }

    // Reboot the PC
    #[cfg(windows)]
    {
        std::process::Command::new("shutdown")
            .args(["/r", "/t", "0"])
            .spawn()
            .map_err(|e| format!("failed to execute shutdown command: {e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        let status = std::process::Command::new("systemctl")
            .arg("reboot")
            .spawn()
            .or_else(|_| std::process::Command::new("loginctl").arg("reboot").spawn());
        status.map_err(|e| format!("failed to trigger Linux system reboot (systemctl/loginctl): {e}"))?;
    }

    Ok(())
}

/// Launch a single resource securely: opens validated http/https URLs or approved applications/folders.
#[tauri::command]
pub async fn launch_resource(
    state: State<'_, AppState>,
    resource_type: String,
    resource_value: String,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        launcher::launch_resource_item(Some(&pool), &resource_type, &resource_value)
    })
    .await
    .map_err(|e| format!("launch resource task failed: {e}"))?
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResourceLaunchInput {
    pub resource_type: String,
    pub resource_value: String,
}

/// Batch-launch all recommended / scheduled resources (apps, folders, URLs, videos) in parallel.
#[tauri::command]
pub async fn launch_resources_batch(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    items: Option<Vec<ResourceLaunchInput>>,
    schedule_id: Option<i64>,
) -> Result<launcher::BatchLaunchReport, String> {
    let pool = state.db.clone();
    let report = tauri::async_runtime::spawn_blocking(move || -> Result<launcher::BatchLaunchReport, String> {
        let targets = if let Some(list) = items {
            if !list.is_empty() {
                list.into_iter()
                    .map(|i| (i.resource_type, i.resource_value))
                    .collect()
            } else {
                Vec::new()
            }
        } else {
            Vec::new()
        };

        let resolved_targets = if !targets.is_empty() {
            targets
        } else {
            let conn = pool.get().map_err(|e| e.to_string())?;
            let sid = match schedule_id {
                Some(id) => Some(id),
                None => guardian::find_active_schedule_id(&conn).or_else(|| {
                    let today = chrono::Local::now().format("%Y-%m-%d").to_string();
                    let now_hhmm = chrono::Local::now().format("%H:%M").to_string();
                    conn.query_row(
                        "SELECT id FROM schedules WHERE date_stamp = ?1 AND status != 'break' AND start_time >= ?2 ORDER BY start_time ASC LIMIT 1",
                        rusqlite::params![today, now_hhmm],
                        |row| row.get::<_, i64>(0),
                    )
                    .ok()
                }),
            };
            match sid {
                Some(id) => scheduler::collect_block_launch_targets(&conn, id)?,
                None => Vec::new(),
            }
        };

        if resolved_targets.is_empty() {
            return Err("No scheduled or recommended resources available to launch.".to_string());
        }

        Ok(launcher::launch_resources_batch(Some(&pool), resolved_targets, true))
    })
    .await
    .map_err(|e| format!("batch launch task failed: {e}"))??;

    if report.launched > 0 {
        notifications::send_os_notification(
            &app,
            Some(&state.db),
            "Resources Launched",
            &format!("Launched {} scheduled resource(s).", report.launched),
        );
    }

    Ok(report)
}

/// Immediately sends an external OS notification to test the laptop's Notification Panel.
#[tauri::command]
pub async fn send_test_os_notification(
    app: tauri::AppHandle,
    title: Option<String>,
    body: Option<String>,
) -> Result<(), String> {
    let t = title
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "SDOES Notification Active".to_string());
    let b = body
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "External Windows Notification Panel alerts are working cleanly.".to_string());

    tauri::async_runtime::spawn_blocking(move || notifications::send_os_notification_now(&app, &t, &b))
        .await
        .map_err(|e| format!("test notification failed: {e}"))?
}

#[tauri::command]
pub fn check_extension_active() -> bool {
    let last = crate::web_enforcer::LAST_EXTENSION_PING.load(std::sync::atomic::Ordering::SeqCst);
    if last == 0 {
        return false;
    }
    if !crate::web_enforcer::EXTENSION_ACTIVE.load(std::sync::atomic::Ordering::SeqCst) {
        return false;
    }
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    now.saturating_sub(last) < 8
}

fn is_virtual_interface_name(name: &str) -> bool {
    let n = name.to_ascii_lowercase();
    n.contains("vethernet")
        || n.contains("wsl")
        || n.contains("hyper-v")
        || n.contains("docker")
        || n.contains("vbox")
        || n.contains("virtual")
        || n.contains("vmware")
        || n.starts_with("virbr")
        || n.starts_with("br-")
        || n.starts_with("veth")
        || n.starts_with("tun")
        || n.starts_with("tap")
        || n.contains("tailscale")
        || n.contains("zerotier")
        || n.contains("loopback")
        || n == "lo"
}

fn score_lan_ipv4(iface: &str, ip: std::net::Ipv4Addr) -> i32 {
    if ip.is_loopback() || ip.is_link_local() || ip.is_unspecified() {
        return -100;
    }
    let oct = ip.octets();
    let mut score = if oct[0] == 192 && oct[1] == 168 {
        100
    } else if oct[0] == 10 {
        80
    } else if oct[0] == 172 && (16..=31).contains(&oct[1]) {
        40
    } else {
        10
    };
    let lower = iface.to_ascii_lowercase();
    if lower.contains("wi-fi") || lower.contains("wifi") || lower.contains("wlan") || lower.starts_with("wl") {
        score += 30;
    } else if lower.contains("ethernet") || lower.starts_with("eth") || lower.starts_with("enp") || lower.starts_with("eno") {
        score += 20;
    }
    if is_virtual_interface_name(&lower) {
        score -= 90;
    }
    score
}

/// Discovers the best LAN IPv4 address (preferring Wi-Fi/Ethernet over WSL/Hyper-V/Docker)
/// along with all reachable candidate LAN IPv4 addresses on Windows and Linux.
pub fn discover_lan_ips() -> (String, Vec<String>) {
    let mut scored: Vec<(i32, String)> = Vec::new();
    if let Ok(ifaces) = local_ip_address::list_afinet_netifas() {
        for (name, ip) in ifaces {
            if let std::net::IpAddr::V4(v4) = ip {
                let s = score_lan_ipv4(&name, v4);
                if s > -50 {
                    let ip_str = v4.to_string();
                    if !scored.iter().any(|(_, existing)| existing == &ip_str) {
                        scored.push((s, ip_str));
                    }
                }
            }
        }
    }
    scored.sort_by(|a, b| b.0.cmp(&a.0));
    let mut candidates: Vec<String> = scored.into_iter().map(|(_, ip)| ip).collect();

    if let Ok(primary) = local_ip_address::local_ip() {
        if let std::net::IpAddr::V4(v4) = primary {
            let s = v4.to_string();
            if !v4.is_loopback() && !candidates.contains(&s) {
                candidates.push(s);
            }
        }
    }

    let best = candidates
        .first()
        .cloned()
        .unwrap_or_else(|| "127.0.0.1".to_string());
    (best, candidates)
}

#[tauri::command]
pub fn is_mobile_connected() -> bool {
    crate::web_enforcer::is_mobile_connected()
}

#[tauri::command]
pub fn get_mobile_connection_status() -> serde_json::Value {
    crate::web_enforcer::mobile_connection_status()
}

#[tauri::command]
pub fn get_local_ip() -> Result<String, String> {
    let (best, _) = discover_lan_ips();
    Ok(best)
}

#[tauri::command]
pub async fn get_mobile_pairing_info(state: State<'_, AppState>) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    let (local_ip, candidate_ips) = discover_lan_ips();
    let token = tauri::async_runtime::spawn_blocking(move || db::get_or_create_mobile_sync_token(&pool))
        .await
        .map_err(|e| format!("pairing token task failed: {e}"))??;
    let desktop_name = crate::web_enforcer::desktop_device_name();
    let pairing_uri = format!("sdes://pair?host={local_ip}&port=4721&token={token}");
    Ok(serde_json::json!({
        "localIp": local_ip,
        "candidateIps": candidate_ips,
        "port": 4721,
        "token": token,
        "desktopName": desktop_name,
        "pairingUri": pairing_uri,
    }))
}

#[tauri::command]
pub async fn import_ai_schedule_plan(
    state: State<'_, AppState>,
    blocks: Vec<scheduler::AiBridgeScheduleBlock>,
    replace_today: Option<bool>,
) -> Result<Vec<serde_json::Value>, String> {
    let pool = state.db.clone();
    let replace = replace_today.unwrap_or(true);
    tauri::async_runtime::spawn_blocking(move || {
        scheduler::import_ai_schedule_plan(&pool, blocks, replace)
    })
    .await
    .map_err(|e| format!("import AI schedule task failed: {e}"))?
}

/* ═══════════ SCHEDULE: HISTORY / TEMPLATES / ALLOWLISTS ═══════════ */

#[tauri::command]
pub async fn get_schedule_history(
    state: State<'_, AppState>,
    from_date: String,
    to_date: String,
) -> Result<Vec<serde_json::Value>, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        scheduler::get_schedule_history(&pool, &from_date, &to_date)
    })
    .await
    .map_err(|e| format!("schedule history task failed: {e}"))?
}

#[tauri::command]
pub async fn list_focus_templates() -> Result<Vec<crate::templates::FocusTemplate>, String> {
    crate::templates::list_templates()
}

#[tauri::command]
pub async fn set_block_allowlist(
    state: State<'_, AppState>,
    schedule_id: i64,
    apps: Vec<String>,
    urls: Vec<String>,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        {
            let conn = pool.get().map_err(|e| e.to_string())?;
            if in_scheduled_focus_block(&conn) && guardian::find_active_schedule_id(&conn) == Some(schedule_id) {
                return Err("LOCKED_DURING_FOCUS: Active focus block allowlist cannot be modified while running.".to_string());
            }
        }
        db::save_schedule_permitted_apps(&pool, schedule_id, &apps)?;
        db::save_schedule_permitted_urls(&pool, schedule_id, &urls)?;
        let conn = pool.get().map_err(|e| e.to_string())?;
        scheduler::sync_assigned_resources_from_allowlist(&conn, schedule_id, &apps, &urls)?;
        Ok(())
    })
    .await
    .map_err(|e| format!("set block allowlist task failed: {e}"))?
}

#[tauri::command]
pub async fn apply_template_to_block(
    state: State<'_, AppState>,
    schedule_id: i64,
    template_id: String,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        {
            let conn = pool.get().map_err(|e| e.to_string())?;
            if in_scheduled_focus_block(&conn) && guardian::find_active_schedule_id(&conn) == Some(schedule_id) {
                return Err("LOCKED_DURING_FOCUS: Active focus block template cannot be changed while running.".to_string());
            }
        }
        let tpl = crate::templates::get_template(&template_id)?;
        // Record the template on the block + seed its allowlists (enforcement & Recommended Resources read these LIVE)
        let conn = pool.get().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE schedules SET template_id = ?1 WHERE id = ?2",
            rusqlite::params![template_id, schedule_id],
        )
        .map_err(|e| format!("tag block with template: {e}"))?;
        scheduler::sync_assigned_resources_from_allowlist(&conn, schedule_id, &tpl.apps, &tpl.websites)?;
        drop(conn);
        db::save_schedule_permitted_apps(&pool, schedule_id, &tpl.apps)?;
        db::save_schedule_permitted_urls(&pool, schedule_id, &tpl.websites)?;
        Ok(())
    })
    .await
    .map_err(|e| format!("apply template task failed: {e}"))?
}

/* ═══════════ FILE SCANNER & ONBOARDING HELPERS ═══════════ */

#[tauri::command]
pub async fn list_scan_roots() -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(crate::file_scanner::list_scan_roots)
        .await
        .map_err(|e| format!("list scan roots failed: {e}"))
}

#[tauri::command]
pub async fn start_file_scan(
    app_handle: tauri::AppHandle,
    state: State<'_, AppState>,
    roots: Option<Vec<String>>,
    all_drives: Option<bool>,
    include_dev: Option<bool>,
) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    let app_for_scan = app_handle.clone();
    let report = tauri::async_runtime::spawn_blocking(move || {
        crate::file_scanner::run_scan(
            &pool,
            app_for_scan,
            roots.unwrap_or_default(),
            all_drives.unwrap_or(true),
            include_dev.unwrap_or(true),
        )
    })
    .await
    .map_err(|e| format!("file scan task failed: {e}"))??;

    let total_files = report["totalFiles"].as_u64().unwrap_or(0);
    notifications::send_os_notification(
        &app_handle,
        Some(&state.db),
        "Laptop File Scan Complete",
        &format!("Indexed {total_files} file(s) across selected drives."),
    );

    Ok(report)
}

#[tauri::command]
pub async fn search_scanned_files(
    state: State<'_, AppState>,
    query: String,
    category: Option<String>,
    limit: Option<usize>,
) -> Result<Vec<crate::file_scanner::FileEntryLite>, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        crate::file_scanner::search_scanned_files(&pool, &query, category.as_deref(), limit.unwrap_or(80))
    })
    .await
    .map_err(|e| format!("search scanned files task failed: {e}"))?
}

#[tauri::command]
pub async fn get_latest_file_scan_report(
    state: State<'_, AppState>,
) -> Result<Option<serde_json::Value>, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || crate::file_scanner::latest_report(&pool))
        .await
        .map_err(|e| format!("file scan report task failed: {e}"))?
}

#[tauri::command]
pub async fn cancel_file_scan() -> Result<(), String> {
    crate::file_scanner::cancel_file_scan();
    Ok(())
}

/// Reveals/opens the bundled `sdes-browser-extension` folder in the OS file manager for unpacked install.
#[tauri::command]
pub async fn open_extension_folder(app: tauri::AppHandle) -> Result<String, String> {
    let resource_dir = app.path().resource_dir().ok();
    tauri::async_runtime::spawn_blocking(move || {
        let mut candidates = Vec::new();
        if let Some(res) = resource_dir {
            candidates.push(res.join("sdes-browser-extension"));
            candidates.push(res.join("_up_").join("sdes-browser-extension"));
        }
        if let Ok(cwd) = std::env::current_dir() {
            candidates.push(cwd.join("sdes-browser-extension"));
            candidates.push(cwd.join("..").join("sdes-browser-extension"));
        }
        if let Ok(exe) = std::env::current_exe() {
            for anc in exe.ancestors().take(6) {
                candidates.push(anc.join("sdes-browser-extension"));
            }
        }
        for path in candidates {
            if path.is_dir() && path.join("manifest.json").is_file() {
                let s = path.to_string_lossy().to_string();
                launcher::launch_folder_safe(&s)?;
                return Ok(s);
            }
        }
        Err("sdes-browser-extension folder was not found next to the application executable.".to_string())
    })
    .await
    .map_err(|e| format!("open extension folder task failed: {e}"))?
}

#[tauri::command]
pub async fn write_tester_changes_file(json: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = dirs::download_dir()
            .or_else(dirs::home_dir)
            .ok_or_else(|| "Could not resolve Downloads directory".to_string())?;
        std::fs::create_dir_all(&dir).map_err(|e| format!("create dir failed: {e}"))?;
        let path = dir.join("SDOES_tester_changes.json");
        std::fs::write(&path, json).map_err(|e| format!("write failed: {e}"))?;
        Ok(path.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| format!("tester log task failed: {e}"))?
}
