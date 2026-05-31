use crate::analytics;
use crate::db::{self, DbPool};
use crate::guardian;
use crate::reports;
use crate::scanner;
use crate::scheduler::{self, ScheduleBlock};
use crate::startup;
use crate::telemetry::{self, HealthMonitor, HealthSnapshot};
use crate::workspace;
use serde::Serialize;
use tauri::State;

pub struct AppState {
    pub db: DbPool,
    pub health: HealthMonitor,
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

fn read_live_health(state: &AppState) -> Result<HealthSnapshot, String> {
    let snapshot = state.health.snapshot()?;
    telemetry::persist_health_to_db(&state.db, &snapshot)?;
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
pub fn trigger_system_discovery(state: State<AppState>) -> Result<DiscoveryResult, String> {
    let count = scanner::scan_and_persist(&state.db)?;
    Ok(DiscoveryResult {
        apps_discovered: count,
        message: format!("Discovery complete: {count} applications indexed."),
    })
}

#[tauri::command]
pub async fn cmd_get_current_system_health(
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let snapshot = read_live_health(&state)?;
    Ok(serde_json::to_value(snapshot).map_err(|e| e.to_string())?)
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
    state: State<'_, AppState>,
    schedule_id: Option<i64>,
) -> Result<FocusSessionStatus, String> {
    let pool = state.db.clone();
    let session = tauri::async_runtime::spawn_blocking(move || {
        let conn = pool.get().map_err(|e| e.to_string())?;
        guardian::start_session(&conn, schedule_id)
    })
    .await
    .map_err(|e| format!("start focus session task failed: {e}"))??;

    Ok(session_to_status(
        session,
        "Guardian enforcement is now active for this focus session.",
    ))
}

#[tauri::command]
pub async fn stop_focus_session(state: State<'_, AppState>) -> Result<FocusSessionStatus, String> {
    let pool = state.db.clone();
    let session = tauri::async_runtime::spawn_blocking(move || {
        let conn = pool.get().map_err(|e| e.to_string())?;
        guardian::stop_session(&conn)
    })
    .await
    .map_err(|e| format!("stop focus session task failed: {e}"))??;

    Ok(session_to_status(
        session,
        "Guardian enforcement halted.",
    ))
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
) -> Result<Vec<ScheduleBlock>, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        scheduler::generate_and_persist(
            &pool,
            &goals,
            hours,
            subjects.as_deref(),
            break_minutes,
        )
    })
    .await
    .map_err(|e| format!("schedule generation task failed: {e}"))?
}

#[tauri::command]
pub async fn update_schedule_block(
    state: State<'_, AppState>,
    block: ScheduleBlock,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || scheduler::update_block(&pool, block))
        .await
        .map_err(|e| format!("schedule update task failed: {e}"))?
}

#[tauri::command]
pub async fn get_current_day_schedule(
    state: State<'_, AppState>,
) -> Result<Vec<serde_json::Value>, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || scheduler::fetch_current_day_schedule(&pool))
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
    let new_score = tauri::async_runtime::spawn_blocking(move || {
        analytics::modify_focus_score(&pool, delta, &reason)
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
pub async fn set_app_whitelist(
    state: State<'_, AppState>,
    app_id: i64,
    whitelisted: bool,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || analytics::set_app_whitelist(&pool, app_id, whitelisted))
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
    state: State<'_, AppState>,
    snapshot_id: String,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || workspace::resume_workspace(&pool, &snapshot_id))
        .await
        .map_err(|e| format!("resume workspace task failed: {e}"))?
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

#[tauri::command]
pub async fn update_app_category(
    state: State<'_, AppState>,
    exe_name: String,
    category: String,
    is_whitelisted: bool,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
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
    state: State<'_, AppState>,
    key: String,
    value: String,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        db::update_system_setting(&pool, &key, &value)?;
        if key.trim().eq_ignore_ascii_case("startup_enabled") {
            startup::sync_startup_registration(&pool)?;
        }
        Ok(())
    })
    .await
    .map_err(|e| format!("update system setting task failed: {e}"))?
}
