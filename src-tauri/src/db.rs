use chrono::Timelike;
use r2d2::Pool;
use r2d2_sqlite::SqliteConnectionManager;
use rusqlite::Connection;
use rusqlite::OptionalExtension;
use std::path::PathBuf;

pub type DbPool = Pool<SqliteConnectionManager>;

const DB_FILE_NAME: &str = "sdes_v3.db";
pub const APP_DIR_NAME: &str = "SDES_V3";

#[cfg(windows)]
fn app_data_dir_windows() -> Result<PathBuf, String> {
    let app_data = std::env::var("APPDATA").map_err(|e| format!("APPDATA not set: {e}"))?;
    Ok(PathBuf::from(app_data).join(APP_DIR_NAME))
}

#[cfg(target_os = "macos")]
fn app_data_dir_macos() -> Result<PathBuf, String> {
    dirs::home_dir()
        .ok_or_else(|| "home directory not found".to_string())
        .map(|home| home.join("Library/Application Support").join(APP_DIR_NAME))
}

#[cfg(target_os = "linux")]
fn app_data_dir_linux() -> Result<PathBuf, String> {
    dirs::home_dir()
        .ok_or_else(|| "home directory not found".to_string())
        .map(|home| home.join(".local/share").join(APP_DIR_NAME))
}

pub fn app_data_dir() -> Result<PathBuf, String> {
    #[cfg(windows)]
    {
        app_data_dir_windows()
    }
    #[cfg(target_os = "macos")]
    {
        app_data_dir_macos()
    }
    #[cfg(target_os = "linux")]
    {
        app_data_dir_linux()
    }
    #[cfg(not(any(windows, target_os = "macos", target_os = "linux")))]
    {
        dirs::home_dir()
            .map(|home| home.join(APP_DIR_NAME))
            .ok_or_else(|| "home directory not found".to_string())
    }
}

pub fn database_path() -> Result<PathBuf, String> {
    Ok(app_data_dir()?.join(DB_FILE_NAME))
}

pub fn init_pool() -> Result<DbPool, String> {
    let path = database_path()?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("create db directory: {e}"))?;
    }

    let manager = SqliteConnectionManager::file(&path).with_init(|conn| {
        conn.execute_batch(
            "PRAGMA foreign_keys = ON;
             PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA busy_timeout = 8000;",
        )?;
        Ok(())
    });
    let pool = Pool::builder()
        .max_size(8)
        .build(manager)
        .map_err(|e| format!("create connection pool: {e}"))?;

    let conn = pool
        .get()
        .map_err(|e| format!("acquire connection for migrations: {e}"))?;
    run_migrations(&conn)?;

    Ok(pool)
}

pub fn init_pool_lazy() -> Result<DbPool, String> {
    let path = database_path()?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("create db directory: {e}"))?;
    }

    let manager = SqliteConnectionManager::file(&path).with_init(|conn| {
        conn.execute_batch(
            "PRAGMA foreign_keys = ON;
             PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA busy_timeout = 8000;",
        )?;
        Ok(())
    });
    let pool = Pool::builder()
        .max_size(8)
        .build(manager)
        .map_err(|e| format!("create connection pool: {e}"))?;

    Ok(pool)
}

fn run_migrations(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS installed_apps (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            exe_name TEXT NOT NULL,
            display_name TEXT NOT NULL,
            install_path TEXT,
            category TEXT NOT NULL DEFAULT 'unknown',
            is_whitelisted INTEGER NOT NULL DEFAULT 0,
            icon_base64 TEXT,
            UNIQUE(exe_name, display_name)
        );

        CREATE TABLE IF NOT EXISTS system_status (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            init_complete INTEGER NOT NULL DEFAULT 0,
            last_discovery_at TEXT,
            last_health_check_at TEXT,
            discovered_app_count INTEGER NOT NULL DEFAULT 0,
            cpu_usage_percent REAL,
            memory_usage_percent REAL,
            active_process_count INTEGER
        );

        INSERT OR IGNORE INTO system_status (id, init_complete, discovered_app_count)
        VALUES (1, 0, 0);

        CREATE TABLE IF NOT EXISTS schedules (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            task_name TEXT NOT NULL,
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            date_stamp TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'scheduled'
        );

        CREATE INDEX IF NOT EXISTS idx_schedules_date_stamp ON schedules(date_stamp);

        CREATE TABLE IF NOT EXISTS assigned_resources (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            schedule_id INTEGER NOT NULL,
            resource_type TEXT NOT NULL,
            resource_value TEXT NOT NULL,
            FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_assigned_resources_schedule_id
            ON assigned_resources(schedule_id);

        CREATE TABLE IF NOT EXISTS focus_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_type TEXT NOT NULL,
            violation_kind TEXT,
            label TEXT NOT NULL,
            target TEXT NOT NULL,
            score_delta INTEGER DEFAULT -5,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_focus_logs_event_type_created
            ON focus_logs(event_type, created_at DESC);

        CREATE TABLE IF NOT EXISTS focus_sessions (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            schedule_id INTEGER,
            is_active INTEGER NOT NULL DEFAULT 0,
            started_at TEXT,
            ended_at TEXT,
            FOREIGN KEY (schedule_id) REFERENCES schedules(id)
        );

        INSERT OR IGNORE INTO focus_sessions (id, is_active) VALUES (1, 0);

        CREATE TABLE IF NOT EXISTS workspace_snapshots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            captured_at TEXT NOT NULL DEFAULT (datetime('now')),
            payload_json TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_workspace_snapshots_captured_at
            ON workspace_snapshots(captured_at DESC);

        CREATE TABLE IF NOT EXISTS system_settings (
            key TEXT PRIMARY KEY NOT NULL,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS schedule_permitted_apps (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            schedule_id INTEGER NOT NULL,
            process_name TEXT NOT NULL,
            FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_schedule_permitted_apps_schedule_id
            ON schedule_permitted_apps(schedule_id);

        CREATE TABLE IF NOT EXISTS schedule_permitted_urls (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            schedule_id INTEGER NOT NULL,
            domain_pattern TEXT NOT NULL,
            FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_schedule_permitted_urls_schedule_id
            ON schedule_permitted_urls(schedule_id);

        CREATE TABLE IF NOT EXISTS file_scan_reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scanned_at TEXT NOT NULL DEFAULT (datetime('now')),
            roots_json TEXT NOT NULL,
            categories_json TEXT NOT NULL,
            largest_json TEXT NOT NULL,
            total_files INTEGER NOT NULL DEFAULT 0,
            total_bytes INTEGER NOT NULL DEFAULT 0,
            junk_json TEXT NOT NULL DEFAULT '[]',
            duration_ms INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS scanned_files (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            path TEXT NOT NULL,
            name TEXT NOT NULL,
            size_bytes INTEGER NOT NULL DEFAULT 0,
            category TEXT NOT NULL DEFAULT 'Other',
            modified_ts INTEGER NOT NULL DEFAULT 0
        );

        CREATE INDEX IF NOT EXISTS idx_scanned_files_name ON scanned_files(name);
        CREATE INDEX IF NOT EXISTS idx_scanned_files_category ON scanned_files(category);
        ",
    )
    .map_err(|e| format!("run migrations: {e}"))?;

    let _ = conn.execute(
        "ALTER TABLE focus_logs ADD COLUMN score_delta INTEGER DEFAULT -5",
        [],
    );
    let _ = conn.execute(
        "ALTER TABLE installed_apps ADD COLUMN icon_base64 TEXT",
        [],
    );
    let _ = conn.execute(
        "ALTER TABLE system_status ADD COLUMN focus_score INTEGER NOT NULL DEFAULT 0",
        [],
    );
    let _ = conn.execute(
        "ALTER TABLE system_status ADD COLUMN health_poll_interval_secs INTEGER NOT NULL DEFAULT 1200",
        [],
    );
    let _ = conn.execute(
        "ALTER TABLE system_status ADD COLUMN password_hash TEXT",
        [],
    );
    let _ = conn.execute(
        "ALTER TABLE system_status ADD COLUMN last_score_reset_date TEXT",
        [],
    );
    // Schedule tick tracking (system-managed done/missed marks)
    let _ = conn.execute(
        "ALTER TABLE schedules ADD COLUMN tick_status TEXT NOT NULL DEFAULT 'pending'",
        [],
    );
    let _ = conn.execute(
        "ALTER TABLE schedules ADD COLUMN focus_seconds INTEGER NOT NULL DEFAULT 0",
        [],
    );
    let _ = conn.execute(
        "ALTER TABLE schedules ADD COLUMN template_id TEXT",
        [],
    );
    let _ = conn.execute(
        "ALTER TABLE schedules ADD COLUMN device_mode TEXT NOT NULL DEFAULT 'both'",
        [],
    );
    let _ = conn.execute(
        "ALTER TABLE schedules ADD COLUMN mobile_allowed_apps_json TEXT NOT NULL DEFAULT '[]'",
        [],
    );

    Ok(())
}

pub const HEALTH_POLL_MIN_SECS: u64 = 5 * 60;
pub const HEALTH_POLL_MAX_SECS: u64 = 90 * 60;
pub const HEALTH_POLL_DEFAULT_SECS: u64 = 20 * 60;

pub fn read_health_poll_interval_secs(pool: &DbPool) -> Result<u64, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let secs: i64 = conn
        .query_row(
            "SELECT COALESCE(health_poll_interval_secs, ?1) FROM system_status WHERE id = 1",
            [HEALTH_POLL_DEFAULT_SECS as i64],
            |row| row.get(0),
        )
        .map_err(|e| format!("read health poll interval: {e}"))?;
    Ok(secs.clamp(HEALTH_POLL_MIN_SECS as i64, HEALTH_POLL_MAX_SECS as i64) as u64)
}

pub fn write_health_poll_interval_secs(pool: &DbPool, secs: u64) -> Result<u64, String> {
    let clamped = secs.clamp(HEALTH_POLL_MIN_SECS, HEALTH_POLL_MAX_SECS);
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE system_status SET health_poll_interval_secs = ?1 WHERE id = 1",
        [clamped as i64],
    )
    .map_err(|e| format!("update health poll interval: {e}"))?;
    Ok(clamped)
}

const ALLOWED_SYSTEM_SETTING_KEYS: &[&str] = &[
    "stealth_mode",
    "notification_profile",
    "theme",
    "enforcement_password",
    "sound_enabled",
    "startup_enabled",
    "tray_enabled",
    "auto_updates",
    "quiet_hours",
    "encryption_enabled",
    "health_poll_interval_minutes",
    "health_restart_limit_hours",
    "username",
    "email",
    "profile_username",
    "profile_pic",
    "profile_role",
    "profile_focus_target",
    "groq_api_key",
    "ai_provider",
    "ai_api_key",
    "ai_model",
    "ai_base_url",
    "font_family",
    "background_style",
    "default_focus_mode",
    "distraction_block_level",
    "desktop_block_action",
    "grace_period",
    "daily_focus_goal",
    "break_interval",
    "break_duration",
    "session_duration",
    "short_break_duration",
    "long_break_duration",
    "long_break_after",
    "weekend_schedule",
    "smart_breaks",
    "auto_lock_time",
    "language",
    "notification_profile",
    "quiet_hours_start",
    "quiet_hours_end",
    "strict_mobile_required",
    "distraction_alerts",
    "focus_music_track",
    "focus_music_volume",
    "focus_music_autoplay",
    "auto_launch_resources",
    "os_notifications_enabled",
];

pub fn update_app_category(
    pool: &DbPool,
    exe_name: &str,
    category: &str,
    is_whitelisted: bool,
) -> Result<(), String> {
    let exe = exe_name.trim();
    let cat = category.trim();
    if exe.is_empty() {
        return Err("exe_name must not be empty".to_string());
    }
    if cat.is_empty() {
        return Err("category must not be empty".to_string());
    }

    let conn = pool.get().map_err(|e| e.to_string())?;
    let rows = conn
        .execute(
            "UPDATE installed_apps
             SET category = ?1, is_whitelisted = ?2
             WHERE LOWER(exe_name) = LOWER(?3)",
            rusqlite::params![cat, if is_whitelisted { 1 } else { 0 }, exe],
        )
        .map_err(|e| format!("update app category: {e}"))?;
    if rows == 0 {
        return Err(format!("application '{exe}' not found"));
    }
    Ok(())
}

pub fn update_system_setting(pool: &DbPool, key: &str, value: &str) -> Result<(), String> {
    let normalized_key = key.trim().to_ascii_lowercase();
    if normalized_key == "desktop_block_action" && !matches!(value.trim(), "overlay" | "close") {
        return Err("Unknown desktop block action".into());
    }
    if normalized_key.is_empty() {
        return Err("setting key must not be empty".to_string());
    }
    if normalized_key == "groq_api_key" || normalized_key == "ai_api_key" {
        return store_ai_api_key(pool, value);
    }
    let is_allowed = ALLOWED_SYSTEM_SETTING_KEYS.contains(&normalized_key.as_str())
        || normalized_key.starts_with("theme_")
        || [
            "quiet_start",
            "quiet_end",
            "distraction_alerts",
            "compact_mode",
            "break_reminders",
            "animation_prefs",
            "app_theme",
            "accent_color",
            "app_theme_id",
            "app_font_id",
            "app_bg_id",
            "card_radius",
            "subtext_color",
            "glass_style",
            "glass_blur",
            "glass_opacity",
            "glass_tint",
            "title_color",
            "heading_color",
        ].contains(&normalized_key.as_str());
    if !is_allowed {
        return Err(format!("unsupported system setting key '{normalized_key}'"));
    }

    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO system_settings (key, value, updated_at)
         VALUES (?1, ?2, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = datetime('now')",
        rusqlite::params![normalized_key, value.trim()],
    )
    .map_err(|e| format!("upsert system setting: {e}"))?;

    if normalized_key == "health_poll_interval_minutes" {
        let minutes: u64 = value
            .trim()
            .parse()
            .map_err(|_| "health_poll_interval_minutes must be an integer".to_string())?;
        write_health_poll_interval_secs(pool, minutes.saturating_mul(60))?;
    }

    Ok(())
}

pub fn read_system_setting(pool: &DbPool, key: &str) -> Result<Option<String>, String> {
    let normalized_key = key.trim().to_ascii_lowercase();
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.query_row(
        "SELECT value FROM system_settings WHERE key = ?1",
        [normalized_key],
        |row| row.get(0),
    )
    .optional()
    .map_err(|e| format!("read system setting: {e}"))
}

/* ── Live settings helpers (tolerant parsing: "1"/"true"/"on" all count) ── */

pub fn parse_flag(raw: Option<&str>, default: bool) -> bool {
    match raw.map(|v| v.trim().to_ascii_lowercase()) {
        Some(v) if matches!(v.as_str(), "1" | "true" | "yes" | "on") => true,
        Some(v) if matches!(v.as_str(), "0" | "false" | "no" | "off") => false,
        _ => default,
    }
}

pub fn read_setting_flag(pool: &DbPool, key: &str, default: bool) -> bool {
    read_system_setting(pool, key)
        .ok()
        .flatten()
        .map(|v| parse_flag(Some(&v), default))
        .unwrap_or(default)
}

pub fn read_setting_u64(pool: &DbPool, key: &str, default: u64, min: u64, max: u64) -> u64 {
    read_system_setting(pool, key)
        .ok()
        .flatten()
        .and_then(|v| v.trim().parse::<u64>().ok())
        .map(|v| v.clamp(min, max))
        .unwrap_or(default)
}

/// Quiet hours check — true when the current local time is inside the configured window.
pub fn within_quiet_hours(pool: &DbPool) -> bool {
    let enabled = read_setting_flag(pool, "quiet_hours", false);
    if !enabled {
        return false;
    }
    let start = read_system_setting(pool, "quiet_start").ok().flatten();
    let end = read_system_setting(pool, "quiet_end").ok().flatten();
    let (Some(start), Some(end)) = (start, end) else { return false };

    let to_min = |s: String| -> Option<i64> {
        let parts: Vec<&str> = s.trim().split(':').collect();
        if parts.len() != 2 { return None; }
        let h: i64 = parts[0].trim().parse().ok()?;
        let m: i64 = parts[1].trim().parse().ok()?;
        Some(h * 60 + m)
    };
    let (Some(s), Some(e)) = (to_min(start), to_min(end)) else { return false };
    let now_local = chrono::Local::now();
    let now = now_local.hour() as i64 * 60 + now_local.minute() as i64;
    if s <= e {
        now >= s && now < e
    } else {
        now >= s || now < e // window crosses midnight
    }
}

pub fn ping_database(pool: &DbPool) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.query_row("SELECT 1", [], |row| row.get::<_, i64>(0))
        .map(|_| ())
        .map_err(|e| format!("database ping: {e}"))
}

pub fn verify_database_integrity(pool: &DbPool) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let result: String = conn
        .query_row("PRAGMA quick_check(1)", [], |row| row.get(0))
        .map_err(|e| format!("quick_check query: {e}"))?;
    if result.eq_ignore_ascii_case("ok") {
        Ok(())
    } else {
        Err(format!("integrity check failed: {result}"))
    }
}

pub fn attempt_database_self_heal(pool: &DbPool) -> Result<bool, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute_batch("VACUUM;")
        .map_err(|e| format!("database vacuum during self-heal: {e}"))?;
    drop(conn);
    let conn2 = pool.get().map_err(|e| e.to_string())?;
    run_migrations(&conn2)?;
    match verify_database_integrity(pool) {
        Ok(()) => Ok(true),
        Err(_) => Ok(false),
    }
}

pub fn read_focus_score(pool: &DbPool) -> Result<i32, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    read_focus_score_from_conn(&conn)
}

pub fn read_focus_score_from_conn(conn: &Connection) -> Result<i32, String> {
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();
    
    let last_reset: Option<String> = conn.query_row(
        "SELECT last_score_reset_date FROM system_status WHERE id = 1",
        [],
        |row| row.get(0)
    ).unwrap_or(None);

    if last_reset.is_none() || last_reset.unwrap() != today {
        let _ = conn.execute(
            "UPDATE system_status SET focus_score = 0, last_score_reset_date = ?1 WHERE id = 1",
            [today],
        );
    }

    conn.query_row(
        "SELECT COALESCE(focus_score, 0) FROM system_status WHERE id = 1",
        [],
        |row| row.get(0),
    )
    .map_err(|e| format!("read focus score: {e}"))
}

pub fn write_focus_score(pool: &DbPool, score: i32) -> Result<i32, String> {
    let clamped = score.clamp(0, 100);
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE system_status SET focus_score = ?1 WHERE id = 1",
        [clamped],
    )
    .map_err(|e| format!("update focus score: {e}"))?;
    Ok(clamped)
}

pub fn apply_focus_score_delta(pool: &DbPool, delta: i32) -> Result<i32, String> {
    let current = read_focus_score(pool)?;
    write_focus_score(pool, current + delta)
}

pub fn log_focus_score_adjustment(
    pool: &DbPool,
    reason: &str,
    score_delta: i32,
    new_score: i32,
) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO focus_logs (event_type, violation_kind, label, target, score_delta)
         VALUES ('SCORE_ADJUST', 'adjustment', ?1, ?2, ?3)",
        rusqlite::params![reason, format!("score:{new_score}"), score_delta],
    )
    .map_err(|e| format!("insert focus score log: {e}"))?;
    Ok(())
}

#[derive(Debug, Clone)]
pub struct FocusSessionState {
    pub is_active: bool,
    pub schedule_id: Option<i64>,
    pub task_name: Option<String>,
    pub started_at: Option<String>,
}

pub fn read_focus_session(pool: &DbPool) -> Result<FocusSessionState, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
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



pub fn apply_focus_score_delta_conn(conn: &Connection, delta: i32) -> Result<i32, String> {
    let score = read_focus_score_from_conn(conn)?;
    let clamped = (score + delta).clamp(0, 100);
    conn.execute(
        "UPDATE system_status SET focus_score = ?1 WHERE id = 1",
        [clamped],
    )
    .map_err(|e| format!("update focus score: {e}"))?;
    Ok(clamped)
}

pub fn log_enforcement_violation(
    conn: &Connection,
    process_name: &str,
    score_delta: i32,
) -> Result<(), String> {
    log_enforcement_violation_kind(conn, process_name, score_delta, "terminated", "Terminated").map(|_| ())
}

pub fn log_enforcement_violation_kind(
    conn: &Connection,
    target: &str,
    score_delta: i32,
    violation_kind: &str,
    label: &str,
) -> Result<i32, String> {
    conn.execute(
        "INSERT INTO focus_logs (event_type, violation_kind, label, target, score_delta)
         VALUES ('VIOLATION', ?1, ?2, ?3, ?4)",
        rusqlite::params![violation_kind, label, target, score_delta],
    )
    .map_err(|e| format!("insert enforcement violation: {e}"))?;
    apply_focus_score_delta_conn(conn, score_delta)
}

pub fn log_block_completion_bonus(conn: &Connection, schedule_id: i64, task_name: &str, bonus: i32) -> Result<i32, String> {
    conn.execute(
        "INSERT INTO focus_logs (event_type, violation_kind, label, target, score_delta)
         VALUES ('COMPLETION', 'block_complete', ?1, ?2, ?3)",
        rusqlite::params![
            format!("Completed: {task_name}"),
            schedule_id.to_string(),
            bonus,
        ],
    )
    .map_err(|e| format!("insert block completion log: {e}"))?;
    apply_focus_score_delta_conn(conn, bonus)
}

pub fn read_all_system_settings(pool: &DbPool) -> Result<std::collections::HashMap<String, String>, String> {
    migrate_legacy_ai_key_if_present(pool);
    let conn = pool.get().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT key, value FROM system_settings ORDER BY key ASC")
        .map_err(|e| format!("prepare settings query: {e}"))?;
    let rows = stmt
        .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
        .map_err(|e| format!("query settings: {e}"))?;
    let mut map = std::collections::HashMap::new();
    for row in rows {
        let (k, v) = row.map_err(|e| format!("read setting row: {e}"))?;
        // Never leak secrets over generic settings IPC; surface configured hint flags instead.
        if matches!(k.as_str(), "groq_api_key" | "ai_api_key" | "mobile_sync_token") {
            continue;
        }
        map.insert(k, v);
    }
    if let Some(hint) = read_ai_api_key(pool).map(|s| mask_secret_hint(&s)) {
        map.insert("ai_key_configured".to_string(), "1".to_string());
        map.insert("ai_key_hint".to_string(), hint);
    } else {
        map.insert("ai_key_configured".to_string(), "0".to_string());
        map.remove("ai_key_hint");
    }
    Ok(map)
}

#[allow(dead_code)]
pub fn open_connection(path: &std::path::Path) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(|e| format!("open sqlite: {e}"))?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")
        .map_err(|e| format!("pragma foreign_keys: {e}"))?;
    Ok(conn)
}

pub fn installed_app_count(pool: &DbPool) -> Result<i64, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.query_row(
        "SELECT COUNT(*) FROM installed_apps",
        [],
        |row| row.get(0),
    )
    .map_err(|e| format!("count installed_apps: {e}"))
}

pub fn save_schedule_permitted_apps(
    pool: &DbPool,
    schedule_id: i64,
    apps: &[String],
) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "DELETE FROM schedule_permitted_apps WHERE schedule_id = ?1",
        [schedule_id],
    )
    .map_err(|e| format!("clear schedule permitted apps: {e}"))?;
    for app in apps {
        let trimmed = app.trim();
        if !trimmed.is_empty() {
            conn.execute(
                "INSERT INTO schedule_permitted_apps (schedule_id, process_name) VALUES (?1, ?2)",
                rusqlite::params![schedule_id, trimmed],
            )
            .map_err(|e| format!("insert schedule permitted app: {e}"))?;
        }
    }
    Ok(())
}

pub fn save_schedule_permitted_urls(
    pool: &DbPool,
    schedule_id: i64,
    urls: &[String],
) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "DELETE FROM schedule_permitted_urls WHERE schedule_id = ?1",
        [schedule_id],
    )
    .map_err(|e| format!("clear schedule permitted urls: {e}"))?;
    for url in urls {
        let trimmed = url.trim();
        if !trimmed.is_empty() {
            conn.execute(
                "INSERT INTO schedule_permitted_urls (schedule_id, domain_pattern) VALUES (?1, ?2)",
                rusqlite::params![schedule_id, trimmed],
            )
            .map_err(|e| format!("insert schedule permitted url: {e}"))?;
        }
    }
    Ok(())
}

pub fn load_schedule_permitted_apps(
    conn: &Connection,
    schedule_id: i64,
) -> Result<Vec<String>, String> {
    let mut stmt = conn
        .prepare("SELECT process_name FROM schedule_permitted_apps WHERE schedule_id = ?1")
        .map_err(|e| format!("prepare load permitted apps: {e}"))?;
    let rows = stmt
        .query_map([schedule_id], |row| row.get::<_, String>(0))
        .map_err(|e| format!("query permitted apps: {e}"))?;
    let mut result = Vec::new();
    for row in rows.flatten() {
        result.push(row);
    }
    Ok(result)
}

pub fn load_schedule_permitted_urls(
    conn: &Connection,
    schedule_id: i64,
) -> Result<Vec<String>, String> {
    let mut stmt = conn
        .prepare("SELECT domain_pattern FROM schedule_permitted_urls WHERE schedule_id = ?1")
        .map_err(|e| format!("prepare load permitted urls: {e}"))?;
    let rows = stmt
        .query_map([schedule_id], |row| row.get::<_, String>(0))
        .map_err(|e| format!("query permitted urls: {e}"))?;
    let mut result = Vec::new();
    for row in rows.flatten() {
        result.push(row);
    }
    Ok(result)
}

pub fn is_init_complete(pool: &DbPool) -> Result<bool, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let flag: i64 = conn
        .query_row(
            "SELECT init_complete FROM system_status WHERE id = 1",
            [],
            |row| row.get(0),
        )
        .map_err(|e| format!("read init_complete: {e}"))?;
    Ok(flag != 0)
}

pub fn mark_discovery_complete(pool: &DbPool, app_count: i64) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE system_status
         SET init_complete = 1,
             last_discovery_at = datetime('now'),
             discovered_app_count = ?1
         WHERE id = 1",
        [app_count],
    )
    .map_err(|e| format!("update system_status after discovery: {e}"))?;
    Ok(())
}

/// Records an enforcement violation for dashboard telemetry and focus score decay.


pub fn update_health_snapshot(
    pool: &DbPool,
    cpu: f32,
    memory: f32,
    process_count: usize,
) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE system_status
         SET last_health_check_at = datetime('now'),
             cpu_usage_percent = ?1,
             memory_usage_percent = ?2,
             active_process_count = ?3
         WHERE id = 1",
        rusqlite::params![cpu as f64, memory as f64, process_count as i64],
    )
    .map_err(|e| format!("update health snapshot: {e}"))?;
    Ok(())
}

pub fn sha256(data: &[u8]) -> [u8; 32] {
    let mut h = [
        0x6a09e667u32, 0xbb67ae85u32, 0x3c6ef372u32, 0xa54ff53au32,
        0x510e527fu32, 0x9b05688cu32, 0x1f83d9abu32, 0x5be0cd19u32,
    ];

    let bits = (data.len() as u64) * 8;
    let mut padding = Vec::new();
    padding.extend_from_slice(data);
    padding.push(0x80);
    while (padding.len() + 8) % 64 != 0 {
        padding.push(0x00);
    }
    padding.extend_from_slice(&bits.to_be_bytes());

    for chunk in padding.chunks_exact(64) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([chunk[i*4], chunk[i*4+1], chunk[i*4+2], chunk[i*4+3]]);
        }
        for i in 16..64 {
            let s0 = w[i-15].rotate_right(7) ^ w[i-15].rotate_right(18) ^ (w[i-15] >> 3);
            let s1 = w[i-2].rotate_right(17) ^ w[i-2].rotate_right(19) ^ (w[i-2] >> 10);
            w[i] = w[i-16].wrapping_add(s0).wrapping_add(w[i-7]).wrapping_add(s1);
        }

        let mut a = h[0];
        let mut b = h[1];
        let mut c = h[2];
        let mut d = h[3];
        let mut e = h[4];
        let mut f = h[5];
        let mut g = h[6];
        let mut h_val = h[7];

        const K: [u32; 64] = [
            0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
            0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
            0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
            0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
            0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
            0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
            0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
            0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
        ];

        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ (!e & g);
            let temp1 = h_val.wrapping_add(s1).wrapping_add(ch).wrapping_add(K[i]).wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);

            h_val = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }

        h[0] = h[0].wrapping_add(a);
        h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e);
        h[5] = h[5].wrapping_add(f);
        h[6] = h[6].wrapping_add(g);
        h[7] = h[7].wrapping_add(h_val);
    }

    let mut result = [0u8; 32];
    for i in 0..8 {
        let bytes = h[i].to_be_bytes();
        result[i*4..(i+1)*4].copy_from_slice(&bytes);
    }
    result
}

const KEYRING_SERVICE: &str = "com.sdes.focus";
const KEYRING_AI_KEY_USER: &str = "ai_api_key";

pub fn mask_secret_hint(secret: &str) -> String {
    let trimmed = secret.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let chars: Vec<char> = trimmed.chars().collect();
    if chars.len() <= 8 {
        return "••••".to_string();
    }
    let prefix: String = chars.iter().take(4).collect();
    let suffix: String = chars[chars.len().saturating_sub(4)..].iter().collect();
    format!("{prefix}••••{suffix}")
}

fn keyring_set(entry_name: &str, value: &str) -> Result<(), String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, entry_name)
        .map_err(|e| format!("open keyring entry: {e}"))?;
    if value.trim().is_empty() {
        match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(format!("delete keyring credential: {e}")),
        }
    } else {
        entry.set_password(value.trim()).map_err(|e| {
            #[cfg(target_os = "linux")]
            {
                format!(
                    "store credential in Linux Secret Service keyring ({e}). Ensure GNOME Keyring / org.freedesktop.secrets is running and unlocked in your desktop session."
                )
            }
            #[cfg(not(target_os = "linux"))]
            {
                format!("store credential in OS keyring: {e}")
            }
        })
    }
}

fn keyring_get(entry_name: &str) -> Option<String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, entry_name).ok()?;
    entry
        .get_password()
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn migrate_legacy_ai_key_if_present(pool: &DbPool) {
    let Ok(conn) = pool.get() else { return };
    for legacy_key in ["groq_api_key", "ai_api_key"] {
        let val: Option<String> = conn
            .query_row(
                "SELECT value FROM system_settings WHERE key = ?1",
                [legacy_key],
                |row| row.get(0),
            )
            .optional()
            .ok()
            .flatten();
        if let Some(secret) = val.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
            if keyring_set(KEYRING_AI_KEY_USER, &secret).is_ok() {
                let _ = conn.execute("DELETE FROM system_settings WHERE key = ?1", [legacy_key]);
            }
        }
    }
}

pub fn store_ai_api_key(pool: &DbPool, value: &str) -> Result<(), String> {
    let trimmed = value.trim();
    keyring_set(KEYRING_AI_KEY_USER, trimmed)?;
    let conn = pool.get().map_err(|e| e.to_string())?;
    let _ = conn.execute(
        "DELETE FROM system_settings WHERE key IN ('groq_api_key', 'ai_api_key')",
        [],
    );
    Ok(())
}

pub fn read_ai_api_key(pool: &DbPool) -> Option<String> {
    migrate_legacy_ai_key_if_present(pool);
    keyring_get(KEYRING_AI_KEY_USER)
}

pub fn get_or_create_mobile_sync_token(pool: &DbPool) -> Result<String, String> {
    if let Ok(Some(existing)) = read_system_setting(pool, "mobile_sync_token") {
        let t = existing.trim().to_string();
        if !t.is_empty() {
            return Ok(t);
        }
    }
    let mut raw = [0u8; 16];
    getrandom::getrandom(&mut raw).map_err(|e| format!("generate random token: {e}"))?;
    let token: String = raw.iter().map(|b| format!("{b:02x}")).collect();
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO system_settings (key, value, updated_at)
         VALUES ('mobile_sync_token', ?1, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
        [&token],
    )
    .map_err(|e| format!("persist mobile sync token: {e}"))?;
    Ok(token)
}

pub fn sha256_hex(data: &[u8]) -> String {
    let hash = sha256(data);
    hash.iter().map(|b| format!("{:02x}", b)).collect()
}

/// Generates an Argon2id password hash with a CSPRNG 16-byte salt.
pub fn hash_password_salted(password: &str) -> String {
    use argon2::password_hash::{PasswordHasher, SaltString};
    use argon2::Argon2;

    let mut salt_bytes = [0u8; 16];
    if let Err(e) = getrandom::getrandom(&mut salt_bytes) {
        // Unreachable on supported OS targets; keep deterministic entropy fallback rather than panicking.
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let fallback = sha256(format!("{nanos}:{}:{e}", std::process::id()).as_bytes());
        salt_bytes.copy_from_slice(&fallback[..16]);
    }
    let salt = SaltString::encode_b64(&salt_bytes)
        .unwrap_or_else(|_| SaltString::from_b64("c2Rlc19zYWx0X3Yx").expect("valid static salt"));
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .unwrap_or_else(|_| format!("v2$fallback${}", sha256_hex(password.as_bytes())))
}

pub fn is_argon2_hash(stored: &str) -> bool {
    stored.trim().starts_with("$argon2")
}

/// Constant-time / Argon2id verification supporting legacy `v2$` & unsalted SHA-256 hashes for migration.
pub fn verify_password_hash(password: &str, stored: &str) -> bool {
    use argon2::password_hash::{PasswordHash, PasswordVerifier};
    use argon2::Argon2;

    let trimmed = stored.trim();
    if trimmed.starts_with("$argon2") {
        let Ok(parsed) = PasswordHash::new(trimmed) else {
            return false;
        };
        return Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok();
    }
    if let Some(rest) = trimmed.strip_prefix("v2$") {
        let mut parts = rest.splitn(2, '$');
        let Some(salt) = parts.next() else { return false; };
        let Some(expected) = parts.next() else { return false; };
        let actual = sha256_hex(format!("{salt}:{password}").as_bytes());
        return constant_time_eq(actual.as_bytes(), expected.as_bytes());
    }
    let legacy = sha256_hex(password.as_bytes());
    constant_time_eq(legacy.as_bytes(), trimmed.as_bytes())
}

/// Verifies the password and transparently upgrades legacy/SHA-256 hashes to Argon2id.
pub fn verify_and_upgrade_password(conn: &Connection, password: &str, stored: &str) -> bool {
    if !verify_password_hash(password, stored) {
        return false;
    }
    if !is_argon2_hash(stored) {
        let upgraded = hash_password_salted(password);
        let _ = conn.execute(
            "UPDATE system_status SET password_hash = ?1 WHERE id = 1",
            [upgraded],
        );
    }
    true
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

pub fn perform_factory_reset(pool: &DbPool) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let tables = vec![
        "installed_apps",
        "system_status",
        "schedules",
        "assigned_resources",
        "focus_logs",
        "focus_sessions",
        "workspace_snapshots",
        "system_settings",
        "schedule_permitted_apps",
        "schedule_permitted_urls",
        "scanned_files",
        "file_scan_reports",
    ];
    for table in tables {
        let _ = conn.execute(&format!("DROP TABLE IF EXISTS {table}"), []);
    }
    let _ = keyring_set(KEYRING_AI_KEY_USER, "");
    run_migrations(&conn)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn argon2id_password_hashing_and_legacy_verification() {
        let h1 = hash_password_salted("SdesFocus!99");
        let h2 = hash_password_salted("SdesFocus!99");
        assert!(h1.starts_with("$argon2id$"));
        assert_ne!(h1, h2);
        assert!(verify_password_hash("SdesFocus!99", &h1));
        assert!(!verify_password_hash("wrong-pass", &h1));

        let digest = sha256_hex(b"abc123:pass1234");
        let v2 = format!("v2$abc123${digest}");
        assert!(verify_password_hash("pass1234", &v2));
        let legacy = sha256_hex(b"pass1234");
        assert!(verify_password_hash("pass1234", &legacy));
    }

    #[test]
    fn masks_secret_hints_without_leaking_middle() {
        let masked = mask_secret_hint("sk-1234567890abcdef9876");
        assert!(masked.starts_with("sk-1"));
        assert!(masked.ends_with("9876"));
        assert!(!masked.contains("abcdef"));
        assert_eq!(mask_secret_hint("short"), "••••");
    }
}
