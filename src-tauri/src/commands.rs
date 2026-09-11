use crate::analytics;
use crate::db::{self, DbPool};
use crate::guardian;
use crate::reports;
use crate::scanner;
use crate::scheduler::{self, ScheduleBlock};
use crate::startup;
use crate::telemetry::{self, HealthMonitor, HealthSnapshot};
use crate::workspace;
use rusqlite::OptionalExtension;
use serde::{Deserialize, Serialize};
use std::path::Path;
use tauri::{Emitter, State};

pub struct AppState {
    pub db: DbPool,
    pub health: HealthMonitor,
}

const DEFAULT_GROQ_API_KEY: &str = "YOUR_GROQ_API_KEY";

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
    // ── Strict Mobile Enforcement ──────────────────────────────────────────
    // A focus session cannot begin unless the Android companion app is live.
    if !crate::web_enforcer::is_mobile_connected() {
        return Err(
            "STRICT_MOBILE_REQUIRED: Mobile companion app is not connected. \
             Please open the SDES app on your phone and pair it to your PC \
             before starting a focus session."
                .to_string(),
        );
    }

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
) -> Result<Vec<scheduler::ScheduleBlock>, String> {
    let pool = state.db.clone();
    let api_key = {
        let pool_clone = pool.clone();
        tauri::async_runtime::spawn_blocking(move || {
            db::read_system_setting(&pool_clone, "groq_api_key")
        })
        .await
        .map_err(|e| format!("database read task failed: {e}"))??
    };

    let api_key = match api_key {
        Some(key) if !key.trim().is_empty() => key.trim().to_string(),
        _ => DEFAULT_GROQ_API_KEY.to_string(),
    };

    let today_str = chrono::Local::now().format("%Y-%m-%d").to_string();

    let system_prompt = format!("You are an AI assistant for the Strict Discipline Enforcement System (SDES). Your task is to generate a highly efficient, disciplined study/work schedule for the user for a single day.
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

    let client = reqwest::Client::new();
    let response = client
        .post("https://api.groq.com/openai/v1/chat/completions")
        .header("Authorization", format!("Bearer {api_key}"))
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "model": "llama-3.1-8b-instant",
            "messages": [
                { "role": "system", "content": system_prompt },
                { "role": "user", "content": user_message }
            ],
            "temperature": 0.2,
            "response_format": { "type": "json_object" }
        }))
        .send()
        .await
        .map_err(|e| format!("HTTP request failed: {e}"))?;

    if !response.status().is_success() {
        let err_text = response.text().await.unwrap_or_default();
        return Err(format!("Groq API returned error: {err_text}"));
    }

    let res_body: serde_json::Value = response
        .json()
        .await
        .map_err(|e| format!("failed to parse JSON response body: {e}"))?;

    let text = res_body["choices"][0]["message"]["content"]
        .as_str()
        .ok_or_else(|| "missing content in OpenAI response".to_string())?;

    // Fallback: inject date_stamp into each block if the AI omitted it
    let patched_text = {
        let mut raw: serde_json::Value = serde_json::from_str(text)
            .map_err(|e| format!("failed to parse Groq JSON: {e}\nRaw output: {text}"))?;
        if let Some(arr) = raw.get_mut("schedule").and_then(|v| v.as_array_mut()) {
            for item in arr.iter_mut() {
                if let Some(obj) = item.as_object_mut() {
                    if !obj.contains_key("date_stamp") || obj["date_stamp"].as_str().unwrap_or("").is_empty() {
                        obj.insert("date_stamp".to_string(), serde_json::json!(today_str));
                    }
                }
            }
        }
        serde_json::to_string(&raw).unwrap_or_else(|_| text.to_string())
    };

    #[derive(serde::Deserialize)]
    struct GroqResponseWrapper {
        schedule: Vec<scheduler::ScheduleBlock>,
    }

    let parsed: GroqResponseWrapper = serde_json::from_str(&patched_text)
        .map_err(|e| format!("failed to deserialize Groq response: {e}\nRaw output: {text}"))?;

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
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || scheduler::update_block(&pool, block))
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
    app_handle: tauri::AppHandle,
    state: State<'_, AppState>,
    key: String,
    value: String,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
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
        let hashed = db::sha256_hex(password.as_bytes());
        Ok(hashed == stored)
    })
    .await
    .map_err(|e| format!("verify password task failed: {e}"))?
}

#[tauri::command]
pub async fn change_password(
    state: State<'_, AppState>,
    new_password: String,
) -> Result<(), String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let conn = pool.get().map_err(|e| e.to_string())?;
        let hashed = db::sha256_hex(new_password.as_bytes());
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
    let api_key = {
        let pool_clone = pool.clone();
        tauri::async_runtime::spawn_blocking(move || {
            db::read_system_setting(&pool_clone, "groq_api_key")
        })
        .await
        .map_err(|e| format!("database read task failed: {e}"))??
    };

    let api_key = match api_key {
        Some(key) if !key.trim().is_empty() => key.trim().to_string(),
        _ => DEFAULT_GROQ_API_KEY.to_string(),
    };

    if scanned_apps.is_empty() {
        return Ok(WorkspaceAssessment {
            productivity_score: 100,
            productive_resources: Vec::new(),
            distractions: Vec::new(),
            recommendation: "No active apps detected in your workspace. Keep up the good work!".to_string(),
        });
    }

    let system_prompt = "You are an AI workspace auditor for the Strict Discipline Enforcement System (SDES).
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

    let client = reqwest::Client::new();
    let response = client
        .post("https://api.groq.com/openai/v1/chat/completions")
        .header("Authorization", format!("Bearer {api_key}"))
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "model": "llama-3.1-8b-instant",
            "messages": [
                { "role": "system", "content": system_prompt },
                { "role": "user", "content": user_message }
            ],
            "temperature": 0.2,
            "response_format": { "type": "json_object" }
        }))
        .send()
        .await
        .map_err(|e| format!("HTTP request failed: {e}"))?;

    if !response.status().is_success() {
        let err_text = response.text().await.unwrap_or_default();
        return Err(format!("Groq API returned error: {err_text}"));
    }

    let res_body: serde_json::Value = response
        .json()
        .await
        .map_err(|e| format!("failed to parse JSON response body: {e}"))?;

    let text = res_body["choices"][0]["message"]["content"]
        .as_str()
        .ok_or_else(|| "missing content in OpenAI response".to_string())?;

    let assessment: WorkspaceAssessment = serde_json::from_str(text)
        .map_err(|e| format!("failed to deserialize Groq response: {e}\nRaw output: {text}"))?;

    Ok(assessment)
}

/// Force-refresh system health, attempt to clear temp cache, emit pc-health-update event.
#[tauri::command]
pub async fn force_system_refresh(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let snapshot = read_live_health(&state)?;

    // Attempt to clear temporary system cache / memory
    let temp_dirs = get_temp_dirs();
    for dir_str in &temp_dirs {
        let dir = Path::new(dir_str);
        if dir.exists() {
            if let Ok(entries) = std::fs::read_dir(dir) {
                for entry in entries.flatten().take(50) {
                    let path = entry.path();
                    if path.is_file() {
                        let _ = std::fs::remove_file(&path);
                    }
                }
            }
        }
    }

    // Emit event to frontend
    let payload = serde_json::json!({
        "cpuUsagePercent": snapshot.cpu_usage_percent,
        "memoryUsedPercent": snapshot.memory_used_percent,
        "memoryTotalBytes": snapshot.memory_total_bytes,
        "memoryUsedBytes": snapshot.memory_used_bytes,
        "diskUsagePercent": snapshot.disk_usage_percent,
        "uptimeSeconds": snapshot.uptime_seconds,
        "uptimeLabel": snapshot.uptime_label,
        "lastCheckedAt": snapshot.last_checked_at,
    });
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
        vec![
            std::env::var("TMPDIR").unwrap_or_else(|_| "/tmp".to_string()),
            "/tmp".to_string(),
            std::env::var("XDG_CACHE_HOME").unwrap_or_else(|_| "$HOME/.cache".to_string()),
        ]
    }
}

/// Resume the most recently ended focus session: restore workspace & re-open resources.
#[tauri::command]
pub async fn resume_previous_task(
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let conn = pool.get().map_err(|e| e.to_string())?;

        // Find the most recently ended session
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

        let (session_id, started_at, task_name) = match session_row {
            Some(s) => s,
            None => {
                // Fallback: try the latest workspace snapshot
                let snap = workspace::get_latest_workspace_snapshot(&pool)?;
                return Ok(serde_json::json!({
                    "restored": false,
                    "message": "No previous ended session found. Try Resume Workspace below.",
                    "snapshotAvailable": snap.is_some(),
                }));
            }
        };

        // Try to restore workspace from latest snapshot
        let snap = workspace::get_latest_workspace_snapshot(&pool)?;
        if let Some(snapshot) = snap {
            let snap_id = snapshot["id"].as_str().unwrap_or("0");
            let _ = workspace::resume_workspace(&pool, snap_id);
        }

        Ok(serde_json::json!({
            "restored": true,
            "sessionId": session_id,
            "startedAt": started_at,
            "taskName": task_name.unwrap_or_else(|| "Previous Session".to_string()),
            "message": "Previous task resources restored. Timer reset for a fresh session.",
        }))
    })
    .await
    .map_err(|e| format!("resume previous task failed: {e}"))?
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
        db::save_schedule_permitted_apps(&pool, schedule_id, &apps)?;
        db::save_schedule_permitted_urls(&pool, schedule_id, &urls)?;

        // ── Sync whitelist into assigned_resources so Dashboard "Recommended Resources" card populates ──
        let conn = pool.get().map_err(|e| e.to_string())?;
        conn.execute(
            "DELETE FROM assigned_resources WHERE schedule_id = ?1",
            [schedule_id],
        )
        .map_err(|e| format!("clear assigned resources: {e}"))?;

        for app_exe in &apps {
            let trimmed = app_exe.trim();
            if trimmed.is_empty() { continue; }
            // Try to get the install path from installed_apps for nicer labels
            let resource_val: String = conn
                .query_row(
                    "SELECT COALESCE(install_path, exe_name) FROM installed_apps WHERE LOWER(exe_name) = LOWER(?1) LIMIT 1",
                    [trimmed],
                    |row| row.get(0),
                )
                .unwrap_or_else(|_| trimmed.to_string());
            conn.execute(
                "INSERT INTO assigned_resources (schedule_id, resource_type, resource_value) VALUES (?1, 'app', ?2)",
                rusqlite::params![schedule_id, resource_val],
            )
            .map_err(|e| format!("insert assigned app resource: {e}"))?;
        }

        for url in &urls {
            let trimmed = url.trim();
            if trimmed.is_empty() { continue; }
            conn.execute(
                "INSERT INTO assigned_resources (schedule_id, resource_type, resource_value) VALUES (?1, 'website', ?2)",
                rusqlite::params![schedule_id, trimmed],
            )
            .map_err(|e| format!("insert assigned url resource: {e}"))?;
        }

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

        // 5. Spawn notepad.exe as the test "distraction"
        let child = std::process::Command::new("notepad.exe")
            .spawn()
            .map_err(|e| format!("failed to spawn notepad.exe: {e}"))?;
        let pid = child.id();

        // 6. Emit a confirmation event
        let _ = app.emit(
            "enforcement-test-started",
            serde_json::json!({
                "schedule_id": schedule_id,
                "test_pid": pid,
                "message": format!(
                    "Enforcement test live — notepad.exe (PID {pid}) will be detected within ~5s, warned for 15s, then terminated."
                ),
            }),
        );

        Ok(serde_json::json!({
            "success": true,
            "scheduleId": schedule_id,
            "testPid": pid,
            "message": format!("Enforcement test triggered. Notepad.exe spawned (PID {pid}). Guardian will detect it within ~5s, show a 15s warning overlay, then terminate the process. Focus score will be docked accordingly."),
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
            if !name.trim().is_empty() 
                && !name.eq_ignore_ascii_case("svchost.exe") 
                && !name.eq_ignore_ascii_case("conhost.exe")
                && !name.eq_ignore_ascii_case("sdes.exe")
                && !name.eq_ignore_ascii_case("sdes_v3.exe")
                && !name.eq_ignore_ascii_case("tauri-app.exe")
                && !name.eq_ignore_ascii_case("explorer.exe")
                && !name.eq_ignore_ascii_case("runtimebroker.exe")
            {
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
    state: tauri::State<'_, AppState>,
    cache: bool,
) -> Result<(), String> {
    if cache {
        let pool = state.db.clone();
        tauri::async_runtime::spawn_blocking(move || crate::workspace::capture_workspace(&pool))
            .await
            .map_err(|e| format!("capture workspace task failed: {e}"))??;
    }
    
    // Reboot the PC
    #[cfg(windows)]
    {
        std::process::Command::new("shutdown")
            .args(["/r", "/t", "0"])
            .spawn()
            .map_err(|e| format!("failed to execute shutdown command: {e}"))?;
    }
    
    Ok(())
}
/// Launch a resource: open a URL in the default browser or spawn an application executable.
#[tauri::command]
pub async fn launch_resource(
    resource_type: String,
    resource_value: String,
) -> Result<(), String> {
    let rtype = resource_type.to_lowercase();
    let val = resource_value.trim().to_string();
    if val.is_empty() {
        return Err("resource_value is empty".to_string());
    }

    tauri::async_runtime::spawn_blocking(move || {
        if rtype == "website" || val.starts_with("http://") || val.starts_with("https://") {
            // Ensure the value is a proper URL
            let url = if val.starts_with("http") {
                val.clone()
            } else {
                format!("https://{}", val)
            };
            #[cfg(windows)]
            {
                std::process::Command::new("cmd")
                    .args(["/c", "start", "", &url])
                    .spawn()
                    .map_err(|e| format!("failed to open URL: {e}"))?;
            }
            #[cfg(not(windows))]
            {
                std::process::Command::new("xdg-open")
                    .arg(&url)
                    .spawn()
                    .map_err(|e| format!("failed to open URL: {e}"))?;
            }
        } else {
            // Treat as an executable path or name
            std::process::Command::new(&val)
                .spawn()
                .map_err(|e| format!("failed to launch '{}': {e}", val))?;
        }
        Ok(())
    })
    .await
    .map_err(|e| format!("launch resource task failed: {e}"))?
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

#[tauri::command]
pub fn is_mobile_connected() -> bool {
    crate::web_enforcer::is_mobile_connected()
}

#[tauri::command]
pub fn get_local_ip() -> Result<String, String> {
    local_ip_address::local_ip()
        .map(|ip| ip.to_string())
        .map_err(|e| e.to_string())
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
        db::save_schedule_permitted_apps(&pool, schedule_id, &apps)?;
        db::save_schedule_permitted_urls(&pool, schedule_id, &urls)?;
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
        let tpl = crate::templates::get_template(&template_id)?;
        // Record the template on the block + seed its allowlists (enforcement reads these LIVE)
        let conn = pool.get().map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE schedules SET template_id = ?1 WHERE id = ?2",
            rusqlite::params![template_id, schedule_id],
        )
        .map_err(|e| format!("tag block with template: {e}"))?;
        drop(conn);
        db::save_schedule_permitted_apps(&pool, schedule_id, &tpl.apps)?;
        db::save_schedule_permitted_urls(&pool, schedule_id, &tpl.websites)?;
        Ok(())
    })
    .await
    .map_err(|e| format!("apply template task failed: {e}"))?
}

/* ═══════════ FILE SCANNER ═══════════ */

#[tauri::command]
pub async fn start_file_scan(
    app_handle: tauri::AppHandle,
    state: State<'_, AppState>,
    roots: Option<Vec<String>>,
) -> Result<serde_json::Value, String> {
    let pool = state.db.clone();
    tauri::async_runtime::spawn_blocking(move || {
        crate::file_scanner::run_scan(&pool, app_handle, roots.unwrap_or_default())
    })
    .await
    .map_err(|e| format!("file scan task failed: {e}"))?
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
