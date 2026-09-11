use crate::db::{self, DbPool};
use crate::guardian;
use axum::{
    extract::{State, ws::{Message, WebSocket, WebSocketUpgrade}},
    http::StatusCode,
    routing::{get, post},
    response::IntoResponse,
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tower_http::cors::CorsLayer;

const WEB_ENFORCER_PORT: u16 = 4721;
const WEB_VIOLATION_DELTA: i32 = 0;

use std::sync::atomic::{AtomicU64, AtomicBool, AtomicUsize, Ordering};
pub static LAST_EXTENSION_PING: AtomicU64 = AtomicU64::new(0);
pub static EXTENSION_ACTIVE: AtomicBool = AtomicBool::new(false);
pub static ACTIVE_WEBSOCKETS: AtomicUsize = AtomicUsize::new(0);
/// Unix-epoch milliseconds of the last successful mobile-sync ping.
pub static LAST_MOBILE_SYNC_MS: AtomicU64 = AtomicU64::new(0);

/// Returns true if the Android companion app pinged within the last 15 seconds.
pub fn is_mobile_connected() -> bool {
    let last = LAST_MOBILE_SYNC_MS.load(Ordering::SeqCst);
    if last == 0 {
        return false;
    }
    let now_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64;
    now_ms.saturating_sub(last) < 15_000
}

#[derive(Clone)]
struct WebEnforcerState {
    app: AppHandle,
    pool: DbPool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CheckUrlRequest {
    url: String,
    #[serde(default)]
    title: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct CheckUrlResponse {
    allowed: bool,
    action: &'static str,
    score_delta: i32,
    focus_score: i32,
    reason: String,
}

const _BLOCKED_DOMAINS: &[&str] = &[
    "facebook.com",
    "instagram.com",
    "twitter.com",
    "x.com",
    "tiktok.com",
    "reddit.com",
    "youtube.com",
    "netflix.com",
    "twitch.tv",
    "discord.com",
    "snapchat.com",
    "pinterest.com",
];

/// Localhost web enforcement — browser extensions / hooks POST URLs here.
pub fn spawn_web_enforcer(app: AppHandle, pool: DbPool) {
    let state = Arc::new(WebEnforcerState { app, pool });
    let router = Router::new()
        .route("/health", get(health))
        .route("/api/check-url", post(check_url))
        .route("/api/extension-heartbeat", post(extension_heartbeat))
        .route("/api/mobile-sync", get(mobile_sync))
        .route("/api/ws", get(ws_handler))
        .layer(CorsLayer::permissive())
        .with_state(state);

    tauri::async_runtime::spawn(async move {
        let addr = format!("0.0.0.0:{WEB_ENFORCER_PORT}");
        let listener = match tokio::net::TcpListener::bind(&addr).await {
            Ok(l) => l,
            Err(err) => {
                eprintln!("[SDES Web Enforcer] failed to bind {addr}: {err}");
                return;
            }
        };

        eprintln!("[SDES Web Enforcer] listening on http://{addr}");
        if let Err(err) = axum::serve(listener, router).await {
            eprintln!("[SDES Web Enforcer] server error: {err}");
        }
    });
}

async fn health() -> &'static str {
    "ok"
}

#[derive(Debug, Deserialize)]
struct HeartbeatRequest {
    active: bool,
}

async fn extension_heartbeat(
    Json(body): Json<HeartbeatRequest>,
) -> &'static str {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    LAST_EXTENSION_PING.store(now, Ordering::SeqCst);
    EXTENSION_ACTIVE.store(body.active, Ordering::SeqCst);
    "ok"
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct MobileSyncResponse {
    is_active: bool,
    schedule_id: Option<i64>,
    task_name: Option<String>,
    started_at: Option<String>,
    today_schedule: Vec<serde_json::Value>,
    connected: bool,
}

async fn mobile_sync(
    State(state): State<Arc<WebEnforcerState>>,
) -> Result<Json<MobileSyncResponse>, StatusCode> {
    // ── Track mobile heartbeat ──────────────────────────────────────────────
    let now_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64;
    LAST_MOBILE_SYNC_MS.store(now_ms, Ordering::SeqCst);

    let result = tauri::async_runtime::spawn_blocking({
        let pool = state.pool.clone();
        move || {
            let conn = pool.get().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            let session = guardian::read_session_public(&conn).unwrap_or(db::FocusSessionState {
                is_active: false,
                schedule_id: None,
                task_name: None,
                started_at: None,
            });

            let today_schedule = crate::scheduler::fetch_current_day_schedule(&pool, "").unwrap_or_default();

            Ok::<_, StatusCode>(MobileSyncResponse {
                is_active: session.is_active,
                schedule_id: session.schedule_id,
                task_name: session.task_name,
                started_at: session.started_at,
                today_schedule,
                connected: true,
            })
        }
    })
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)??;

    Ok(Json(result))
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<WebEnforcerState>>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_socket(socket, state))
}

struct WebSocketGuard;
impl WebSocketGuard {
    fn new() -> Self {
        ACTIVE_WEBSOCKETS.fetch_add(1, Ordering::SeqCst);
        Self
    }
}
impl Drop for WebSocketGuard {
    fn drop(&mut self) {
        let prev = ACTIVE_WEBSOCKETS.fetch_sub(1, Ordering::SeqCst);
        if prev <= 1 {
            EXTENSION_ACTIVE.store(false, Ordering::SeqCst);
            LAST_EXTENSION_PING.store(0, Ordering::SeqCst);
        }
    }
}

async fn handle_socket(mut socket: WebSocket, _state: Arc<WebEnforcerState>) {
    let _guard = WebSocketGuard::new();
    eprintln!("[SDES Web Enforcer] Browser extension WebSocket connected.");
    
    // Initial ping
    let ping_msg = serde_json::json!({ "type": "ping" }).to_string();
    if socket.send(Message::Text(ping_msg.into())).await.is_err() {
        return;
    }
    
    let mut interval = tokio::time::interval(std::time::Duration::from_secs(5));
    // We tick once immediately, so skip the first tick
    interval.tick().await;

    loop {
        tokio::select! {
            _ = interval.tick() => {
                let msg = serde_json::json!({ "type": "ping" }).to_string();
                if socket.send(Message::Text(msg.into())).await.is_err() {
                    break;
                }
            }
            msg = socket.recv() => {
                match msg {
                    Some(Ok(Message::Text(text))) => {
                        if let Ok(val) = serde_json::from_str::<serde_json::Value>(&text) {
                            if val["type"] == "pong" {
                                let now = std::time::SystemTime::now()
                                    .duration_since(std::time::UNIX_EPOCH)
                                    .unwrap_or_default()
                                    .as_secs();
                                LAST_EXTENSION_PING.store(now, Ordering::SeqCst);
                                let active = val["active"].as_bool().unwrap_or(false);
                                EXTENSION_ACTIVE.store(active, Ordering::SeqCst);
                            }
                        }
                    }
                    Some(Ok(_)) => {}
                    _ => break,
                }
            }
        }
    }
    
    eprintln!("[SDES Web Enforcer] Browser extension WebSocket disconnected.");
}

async fn check_url(
    State(state): State<Arc<WebEnforcerState>>,
    Json(body): Json<CheckUrlRequest>,
) -> Result<Json<CheckUrlResponse>, StatusCode> {
    let url = body.url.trim();
    if url.is_empty() {
        return Err(StatusCode::BAD_REQUEST);
    }

    let result = tauri::async_runtime::spawn_blocking({
        let pool = state.pool.clone();
        let url = url.to_string();
        let title = body.title.clone();
        move || evaluate_url(&pool, &url, title.as_deref())
    })
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    if !result.allowed {
        let payload = serde_json::json!({
            "url": url,
            "score_delta": WEB_VIOLATION_DELTA,
            "focus_score": result.focus_score,
            "reason": result.reason,
        });
        let _ = state.app.emit("enforcement-violation", payload);
        // Respect the LIVE "Distraction Alerts" setting
        let alerts_on = crate::db::read_setting_flag(&state.pool, "distraction_alerts", true);
        if alerts_on {
            let _ = state.app.emit(
                "warning-animation",
                serde_json::json!({
                    "url": url,
                    "message": result.reason,
                    "grace_seconds": 0,
                }),
            );
        }
    }

    Ok(Json(result))
}

fn evaluate_url(pool: &DbPool, url: &str, title: Option<&str>) -> Result<CheckUrlResponse, String> {
    // Update heartbeat since the extension is active checking a URL!
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    LAST_EXTENSION_PING.store(now, Ordering::SeqCst);

    let conn = pool.get().map_err(|e| e.to_string())?;
    let session = guardian::read_session_public(&conn)?;

    // LIVE setting: distraction_block_level = "off" disables web blocking instantly
    let level_raw = db::read_system_setting(pool, "distraction_block_level")
        .ok()
        .flatten()
        .unwrap_or_else(|| "moderate".to_string());
    if matches!(level_raw.trim().to_ascii_lowercase().as_str(), "off" | "disabled") {
        let score = db::read_focus_score_from_conn(&conn)?;
        return Ok(CheckUrlResponse {
            allowed: true,
            action: "allow",
            score_delta: 0,
            focus_score: score,
            reason: "Distraction Block Level is OFF — browsing unrestricted.".to_string(),
        });
    }

    if !session.is_active {
        let score = db::read_focus_score_from_conn(&conn)?;
        return Ok(CheckUrlResponse {
            allowed: true,
            action: "allow",
            score_delta: 0,
            focus_score: score,
            reason: "No active focus session — browsing unrestricted.".to_string(),
        });
    }

    let schedule_id = session
        .schedule_id
        .ok_or_else(|| "active session missing schedule_id".to_string())?;

    if is_url_permitted(&conn, schedule_id, url, title)? {
        let score = db::read_focus_score_from_conn(&conn)?;
        return Ok(CheckUrlResponse {
            allowed: true,
            action: "allow",
            score_delta: 0,
            focus_score: score,
            reason: "URL permitted for current focus block.".to_string(),
        });
    }

    if recently_logged_url(&conn, url)? {
        let score = db::read_focus_score_from_conn(&conn)?;
        return Ok(CheckUrlResponse {
            allowed: false,
            action: "block",
            score_delta: WEB_VIOLATION_DELTA,
            focus_score: score,
            reason: "Blocked website — already logged.".to_string(),
        });
    }

    let new_score = db::log_enforcement_violation_kind(
        &conn,
        url,
        WEB_VIOLATION_DELTA,
        "blocked_website",
        "Blocked Website",
    )?;

    Ok(CheckUrlResponse {
        allowed: false,
        action: "block",
        score_delta: WEB_VIOLATION_DELTA,
        focus_score: new_score,
        reason: "Blocked website during focus session.".to_string(),
    })
}

fn is_url_permitted(
    conn: &rusqlite::Connection,
    schedule_id: i64,
    url: &str,
    _title: Option<&str>,
) -> Result<bool, String> {
    let lower = url.to_ascii_lowercase();

    // System-level hardwhitelists (localhost, extensions, standard search homepages / new tabs)
    if lower.starts_with("http://localhost")
        || lower.starts_with("https://localhost")
        || lower.contains("127.0.0.1")
        || lower.contains("localhost:")
        || lower.contains("tauri.localhost")
        || lower.ends_with(".localhost")
        || lower == "about:blank"
        || lower.starts_with("chrome://")
        || lower.starts_with("edge://")
        || lower.starts_with("chrome-search://")
        || lower.starts_with("chrome-extension://")
        || lower == "https://www.google.com/"
        || lower == "http://www.google.com/"
        || lower == "https://google.com/"
        || lower == "http://google.com/"
        || lower == "https://www.bing.com/"
        || lower == "http://www.bing.com/"
        || lower == "https://bing.com/"
        || lower == "http://bing.com/"
        || lower.starts_with("https://ntp.msn.com/")
        || lower.starts_with("https://www.bing.com/spartan/ntp")
    {
        return Ok(true);
    }

    // Prepare statement to query schedule_permitted_urls
    let mut stmt = match conn.prepare(
        "SELECT domain_pattern FROM schedule_permitted_urls WHERE schedule_id = ?1",
    ) {
        Ok(s) => s,
        Err(e) => {
            eprintln!("[SDES Web Enforcer] Prepare permitted URLs query failed: {e}. Fallback to allow.");
            return Ok(true);
        }
    };

    let rows = match stmt.query_map([schedule_id], |row| row.get::<_, String>(0)) {
        Ok(r) => r,
        Err(e) => {
            eprintln!("[SDES Web Enforcer] Execute permitted URLs query failed: {e}. Fallback to allow.");
            return Ok(true);
        }
    };

    let mut patterns = Vec::new();
    for row in rows {
        if let Ok(pat) = row {
            let pat = pat.trim().to_ascii_lowercase();
            if !pat.is_empty() {
                patterns.push(pat);
            }
        }
    }

    // If database check is empty, block everything else (strict discipline mode)
    if patterns.is_empty() {
        return Ok(false);
    }

    let host = extract_host(&lower);

    for pat in patterns {
        // Exact match
        if lower == pat || host == pat {
            return Ok(true);
        }
        // Substring match
        if lower.contains(&pat) {
            return Ok(true);
        }
        // Regex match
        if let Ok(re) = regex::Regex::new(&pat) {
            if re.is_match(&lower) || re.is_match(&host) {
                return Ok(true);
            }
        }
    }

    // If no match succeeds, block the navigation
    Ok(false)
}

fn extract_host(url: &str) -> String {
    url.trim_start_matches("https://")
        .trim_start_matches("http://")
        .split('/')
        .next()
        .unwrap_or(url)
        .split(':')
        .next()
        .unwrap_or(url)
        .to_string()
}

fn recently_logged_url(conn: &rusqlite::Connection, url: &str) -> Result<bool, String> {
    let count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM focus_logs
             WHERE event_type = 'VIOLATION'
               AND target = ?1
               AND datetime(created_at) >= datetime('now', '-60 seconds')",
            [url],
            |row| row.get(0),
        )
        .map_err(|e| format!("check recent url violation: {e}"))?;
    Ok(count > 0)
}
