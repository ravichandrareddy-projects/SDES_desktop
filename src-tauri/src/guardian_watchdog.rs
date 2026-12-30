use crate::analytics;
use crate::db::{self, DbPool};
use crate::guardian;
use std::path::PathBuf;
use std::sync::OnceLock;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tauri_plugin_notification::NotificationExt;

const WATCHDOG_TICK_SECS: u64 = 15;
const GUARDIAN_STALE_SECS: u64 = 30;
const HEALTH_MONITOR_STALE_SECS: u64 = 7200; // up to 90 min user interval + buffer

static WATCHDOG_STARTED: OnceLock<()> = OnceLock::new();
static WATCHDOG_TICK_COUNT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// Phase 19 — persistent watchdog that self-heals core SDOES security monitors.
pub fn initialize_guardian_watchdog(app: AppHandle, pool: DbPool, db_path: PathBuf) {
    if WATCHDOG_STARTED.set(()).is_err() {
        return;
    }

    tauri::async_runtime::spawn(async move {
        // Sleep for 15 seconds before the very first watchdog check
        // to avoid database connection lock contention during app startup.
        tokio::time::sleep(Duration::from_secs(15)).await;
        loop {
            let app_handle = app.clone();
            let pool_clone = pool.clone();
            let path = db_path.clone();

            let _ = tauri::async_runtime::spawn_blocking(move || {
                if let Err(err) = watchdog_tick(&app_handle, &pool_clone, &path) {
                    eprintln!("[SDOES Watchdog] tick error: {err}");
                }
            })
            .await;

            let sleep_secs = if crate::telemetry::is_low_end_device() {
                WATCHDOG_TICK_SECS * 2
            } else {
                WATCHDOG_TICK_SECS
            };
            tokio::time::sleep(Duration::from_secs(sleep_secs)).await;
        }
    });
}

fn watchdog_tick(app: &AppHandle, pool: &DbPool, db_path: &PathBuf) -> Result<(), String> {
    let mut issues = Vec::new();
    let tick_num = WATCHDOG_TICK_COUNT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let run_deep_check = tick_num % 20 == 0;

    let db_check = if run_deep_check {
        db::verify_database_integrity(pool)
    } else {
        db::ping_database(pool)
    };
    if let Err(err) = db_check {
        issues.push(format!("database integrity: {err}"));
        if db::attempt_database_self_heal(pool).unwrap_or(false) {
            issues.push("database self-heal completed (VACUUM + migration re-check)".to_string());
        } else {
            issues.push("database self-heal failed — manual intervention may be required".to_string());
        }
    }

    if !guardian::guardian_is_running() {
        issues.push("guardian loop was not running".to_string());
        guardian::spawn_guardian_loop(app.clone(), db_path.clone(), pool.clone());
    } else if guardian::guardian_heartbeat_age_secs() > GUARDIAN_STALE_SECS {
        issues.push(format!(
            "guardian heartbeat stale ({}s)",
            guardian::guardian_heartbeat_age_secs()
        ));
        if guardian::restart_guardian_if_stale(app.clone(), db_path.clone(), pool.clone()) {
            issues.push("guardian loop restarted".to_string());
        }
    }

    if analytics::health_monitor_heartbeat_age_secs() > HEALTH_MONITOR_STALE_SECS {
        issues.push(format!(
            "health monitor heartbeat stale ({}s)",
            analytics::health_monitor_heartbeat_age_secs()
        ));
    }

    let conn = pool.get().map_err(|e| e.to_string())?;
    let session = guardian::read_session_public(&conn)?;
    if session.is_active && session.schedule_id.is_none() {
        issues.push("active focus session missing schedule binding".to_string());
        conn.execute(
            "UPDATE focus_sessions SET is_active = 0, ended_at = datetime('now') WHERE id = 1",
            [],
        )
        .map_err(|e| format!("heal orphaned focus session: {e}"))?;
    }

    if issues.is_empty() {
        return Ok(());
    }

    let summary = issues.join("; ");

    let sound_on = db::read_system_setting(pool, "sound_enabled")
        .ok()
        .flatten()
        .map(|v| v == "1")
        .unwrap_or(true);

    if sound_on {
        push_critical_notice(
            app,
            "SDOES Guardian Alert",
            &format!("Security monitor self-healed: {summary}"),
        );
    }

    let _ = app.emit(
        "guardian-watchdog-alert",
        serde_json::json!({
            "issues": issues,
            "healedAt": chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        }),
    );

    Ok(())
}

fn push_critical_notice(app: &AppHandle, title: &str, body: &str) {
    if let Err(err) = app
        .notification()
        .builder()
        .title(title)
        .body(body)
        .show()
    {
        eprintln!("[SDOES Watchdog] notification failed: {err}");
    }
}
