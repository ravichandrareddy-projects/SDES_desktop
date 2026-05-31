use r2d2::Pool;
use r2d2_sqlite::SqliteConnectionManager;
use rusqlite::Connection;
use rusqlite::OptionalExtension;
use std::path::PathBuf;

pub type DbPool = Pool<SqliteConnectionManager>;

const DB_FILE_NAME: &str = "sdes_v3.db";
pub const APP_DIR_NAME: &str = "SDES_V3";

/// `%APPDATA%/SDES_V3/sdes_v3.db` (APPDATA already resolves to Roaming on Windows).
pub fn app_data_dir() -> Result<PathBuf, String> {
    let app_data = std::env::var("APPDATA").map_err(|e| format!("APPDATA not set: {e}"))?;
    Ok(PathBuf::from(app_data).join(APP_DIR_NAME))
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
        conn.execute_batch("PRAGMA foreign_keys = ON;")?;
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
        ",
    )
    .map_err(|e| format!("run migrations: {e}"))?;

    let _ = conn.execute(
        "ALTER TABLE focus_logs ADD COLUMN score_delta INTEGER DEFAULT -5",
        [],
    );
    let _ = conn.execute(
        "ALTER TABLE system_status ADD COLUMN focus_score INTEGER NOT NULL DEFAULT 100",
        [],
    );
    let _ = conn.execute(
        "ALTER TABLE system_status ADD COLUMN health_poll_interval_secs INTEGER NOT NULL DEFAULT 1200",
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
    if normalized_key.is_empty() {
        return Err("setting key must not be empty".to_string());
    }
    if !ALLOWED_SYSTEM_SETTING_KEYS.contains(&normalized_key.as_str()) {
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

pub fn verify_database_integrity(pool: &DbPool) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let result: String = conn
        .query_row("PRAGMA integrity_check", [], |row| row.get(0))
        .map_err(|e| format!("integrity_check query: {e}"))?;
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
    run_migrations(&pool.get().map_err(|e| e.to_string())?)?;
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
    conn.query_row(
        "SELECT COALESCE(focus_score, 100) FROM system_status WHERE id = 1",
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

pub fn activate_focus_session(pool: &DbPool, schedule_id: i64) -> Result<FocusSessionState, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM schedules WHERE id = ?1",
            [schedule_id],
            |row| row.get(0),
        )
        .map_err(|e| format!("validate schedule id: {e}"))?;
    if exists == 0 {
        return Err(format!("schedule block {schedule_id} not found"));
    }

    conn.execute(
        "UPDATE focus_sessions
         SET is_active = 1,
             schedule_id = ?1,
             started_at = datetime('now'),
             ended_at = NULL
         WHERE id = 1",
        [schedule_id],
    )
    .map_err(|e| format!("activate focus session: {e}"))?;

    read_focus_session(pool)
}

pub fn deactivate_focus_session(pool: &DbPool) -> Result<FocusSessionState, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE focus_sessions
         SET is_active = 0,
             ended_at = datetime('now')
         WHERE id = 1",
        [],
    )
    .map_err(|e| format!("deactivate focus session: {e}"))?;

    read_focus_session(pool)
}

pub fn apply_focus_score_delta_conn(conn: &Connection, delta: i32) -> Result<i32, String> {
    let current: i32 = conn
        .query_row(
            "SELECT COALESCE(focus_score, 100) FROM system_status WHERE id = 1",
            [],
            |row| row.get(0),
        )
        .map_err(|e| format!("read focus score: {e}"))?;
    let clamped = (current + delta).clamp(0, 100);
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
    log_enforcement_violation_kind(conn, process_name, score_delta, "terminated", "Terminated")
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

pub fn log_block_completion_bonus(conn: &Connection, schedule_id: i64, task_name: &str) -> Result<i32, String> {
    conn.execute(
        "INSERT INTO focus_logs (event_type, violation_kind, label, target, score_delta)
         VALUES ('COMPLETION', 'block_complete', ?1, ?2, ?3)",
        rusqlite::params![
            format!("Completed: {task_name}"),
            schedule_id.to_string(),
            5_i32,
        ],
    )
    .map_err(|e| format!("insert block completion log: {e}"))?;
    apply_focus_score_delta_conn(conn, 5)
}

pub fn count_violations_since(conn: &Connection, since: &str) -> Result<i64, String> {
    conn.query_row(
        "SELECT COUNT(*) FROM focus_logs
         WHERE event_type = 'VIOLATION'
           AND datetime(created_at) >= datetime(?1)",
        [since],
        |row| row.get(0),
    )
    .map_err(|e| format!("count violations since: {e}"))
}

pub fn read_all_system_settings(pool: &DbPool) -> Result<std::collections::HashMap<String, String>, String> {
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
        map.insert(k, v);
    }
    Ok(map)
}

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
pub fn log_violation(
    pool: &DbPool,
    violation_kind: &str,
    label: &str,
    target: &str,
) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO focus_logs (event_type, violation_kind, label, target)
         VALUES ('VIOLATION', ?1, ?2, ?3)",
        rusqlite::params![violation_kind, label, target],
    )
    .map_err(|e| format!("insert focus log: {e}"))?;
    Ok(())
}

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
        [cpu as f64, memory as f64, process_count as i64],
    )
    .map_err(|e| format!("update health snapshot: {e}"))?;
    Ok(())
}
