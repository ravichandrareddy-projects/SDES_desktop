use crate::db::{self, DbPool};
use crate::guardian;
use axum::{
    extract::{ConnectInfo, Request, State, ws::{Message, WebSocket, WebSocketUpgrade}},
    http::{HeaderMap, StatusCode},
    middleware::{self, Next},
    routing::{get, post},
    response::{IntoResponse, Response},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::net::SocketAddr;
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tower_http::cors::{AllowOrigin, Any, CorsLayer};

const WEB_ENFORCER_PORT: u16 = 4721;
const WEB_VIOLATION_DELTA: i32 = 0;

use std::sync::atomic::{AtomicU64, AtomicBool, AtomicUsize, Ordering};
use std::sync::{Mutex, OnceLock};
pub static LAST_EXTENSION_PING: AtomicU64 = AtomicU64::new(0);
pub static EXTENSION_ACTIVE: AtomicBool = AtomicBool::new(false);
/// True when the extension reports Chrome/Edge "Allow in Incognito" is ON.
/// Without it, an incognito window would browse with no URL checks at all.
pub static INCOGNITO_ALLOWED: AtomicBool = AtomicBool::new(false);

static ACTIVE_BROWSER_TABS: OnceLock<Mutex<Vec<String>>> = OnceLock::new();

fn active_tabs_store() -> &'static Mutex<Vec<String>> {
    ACTIVE_BROWSER_TABS.get_or_init(|| Mutex::new(Vec::new()))
}

pub fn update_active_browser_tabs(tabs: Vec<String>) {
    let mut cleaned = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for raw in tabs.into_iter().take(64) {
        if let Ok(valid) = crate::launcher::validate_http_url(&raw) {
            if seen.insert(valid.clone()) {
                cleaned.push(valid);
            }
        }
    }
    if let Ok(mut guard) = active_tabs_store().lock() {
        *guard = cleaned;
    }
}

pub fn get_active_browser_tabs() -> Vec<String> {
    active_tabs_store()
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default()
}

/// Only browser-extension pages may talk to the enforcement API.
/// Web pages (https://...) are refused, so a site can't fake the extension.
fn is_extension_origin(origin: &str) -> bool {
    let o = origin.trim().to_ascii_lowercase();
    o.starts_with("chrome-extension://")
        || o.starts_with("moz-extension://")
        || o.starts_with("safari-web-extension://")
}

fn origin_is_extension(headers: &HeaderMap) -> bool {
    headers
        .get("origin")
        .and_then(|v| v.to_str().ok())
        .map(is_extension_origin)
        .unwrap_or(false)
}

/// Access rules for the local server:
/// - `/health` and `/api/mobile-*` stay reachable on the Wi-Fi (phone pairing/sync;
///   every `/api/mobile-*` route enforces constant-time Bearer/query token auth).
/// - Everything else is for the browser extension only: same computer + extension origin.
async fn access_guard(
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    req: Request,
    next: Next,
) -> Response {
    let path = req.uri().path().to_string();
    let lan_allowed = path == "/health"
        || path == "/api/mobile-sync"
        || path == "/api/mobile-heartbeat"
        || path == "/api/mobile-import-schedule";
    if !lan_allowed {
        if !addr.ip().is_loopback() {
            return StatusCode::FORBIDDEN.into_response();
        }
        if path.starts_with("/api/") && !origin_is_extension(req.headers()) {
            return StatusCode::FORBIDDEN.into_response();
        }
    }
    next.run(req).await
}
pub static ACTIVE_WEBSOCKETS: AtomicUsize = AtomicUsize::new(0);
/// Unix-epoch milliseconds of the last successful mobile-sync/heartbeat ping.
pub static LAST_MOBILE_SYNC_MS: AtomicU64 = AtomicU64::new(0);
pub static MOBILE_BLOCKING_ACTIVE: AtomicBool = AtomicBool::new(false);
static MOBILE_DEVICE_NAME: OnceLock<Mutex<Option<String>>> = OnceLock::new();
static MOBILE_INSTALLED_APPS: OnceLock<Mutex<Vec<MobileInstalledApp>>> = OnceLock::new();

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileInstalledApp {
    pub name: String,
    pub package_name: String,
}

fn mobile_device_store() -> &'static Mutex<Option<String>> {
    MOBILE_DEVICE_NAME.get_or_init(|| Mutex::new(None))
}

fn mobile_apps_store() -> &'static Mutex<Vec<MobileInstalledApp>> {
    MOBILE_INSTALLED_APPS.get_or_init(|| Mutex::new(Vec::new()))
}

pub fn get_mobile_installed_apps() -> Vec<MobileInstalledApp> {
    mobile_apps_store()
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default()
}

pub fn desktop_device_name() -> String {
    std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "SDOES Desktop".to_string())
}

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

pub fn mobile_connection_status() -> serde_json::Value {
    let last = LAST_MOBILE_SYNC_MS.load(Ordering::SeqCst);
    let now_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64;
    let ago_secs = if last == 0 {
        None
    } else {
        Some(now_ms.saturating_sub(last) / 1000)
    };
    let connected = last > 0 && now_ms.saturating_sub(last) < 15_000;
    let device_name = mobile_device_store()
        .lock()
        .ok()
        .and_then(|g| g.clone());
    let mobile_app_count = mobile_apps_store()
        .lock()
        .map(|g| g.len())
        .unwrap_or(0);
    serde_json::json!({
        "connected": connected,
        "deviceName": device_name,
        "lastSyncAgoSecs": ago_secs,
        "blockingActive": MOBILE_BLOCKING_ACTIVE.load(Ordering::SeqCst),
        "mobileApps": get_mobile_installed_apps(),
        "mobileAppCount": mobile_app_count,
    })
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
    /// Epoch ms when the current focus block ends. The extension remembers it and
    /// keeps blocking if the desktop app is closed or killed before that time.
    #[serde(skip_serializing_if = "Option::is_none")]
    focus_until_ms: Option<i64>,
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
        .route("/api/focus-clock", post(focus_clock))
        .route("/api/extension-heartbeat", post(extension_heartbeat))
        .route("/api/mobile-sync", get(mobile_sync))
        .route("/api/mobile-heartbeat", post(mobile_heartbeat))
        .route("/api/mobile-import-schedule", post(mobile_import_schedule))
        .route("/api/ws", get(ws_handler))
        .layer(
            CorsLayer::new()
                .allow_origin(AllowOrigin::predicate(|origin, _| {
                    origin.to_str().map(is_extension_origin).unwrap_or(false)
                }))
                .allow_methods(Any)
                .allow_headers(Any),
        )
        .layer(middleware::from_fn(access_guard))
        .with_state(state);

    tauri::async_runtime::spawn(async move {
        // Bound on all interfaces only so the phone can reach /api/mobile-sync;
        // `access_guard` keeps every other route local-only.
        let addr = format!("0.0.0.0:{WEB_ENFORCER_PORT}");
        let listener = match tokio::net::TcpListener::bind(&addr).await {
            Ok(l) => l,
            Err(err) => {
                eprintln!("[SDOES Web Enforcer] failed to bind {addr}: {err}");
                return;
            }
        };

        eprintln!("[SDOES Web Enforcer] listening on http://{addr}");
        if let Err(err) = axum::serve(
            listener,
            router.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .await
        {
            eprintln!("[SDOES Web Enforcer] server error: {err}");
        }
    });
}

async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "status": "ok",
        "service": "sdes-enforcer",
        "port": WEB_ENFORCER_PORT,
        "deviceName": desktop_device_name(),
    }))
}

#[derive(Debug, Deserialize)]
struct HeartbeatRequest {
    active: bool,
    #[serde(default, rename = "incognitoAllowed")]
    incognito_allowed: bool,
    #[serde(default, rename = "openTabs")]
    open_tabs: Option<Vec<String>>,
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
    INCOGNITO_ALLOWED.store(body.incognito_allowed, Ordering::SeqCst);
    if let Some(tabs) = body.open_tabs {
        update_active_browser_tabs(tabs);
    }
    "ok"
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct MobileSyncResponse {
    is_active: bool,
    schedule_id: Option<i64>,
    task_name: Option<String>,
    started_at: Option<String>,
    end_time_ms: Option<i64>,
    device_mode: String,
    mobile_allowed_apps: Vec<String>,
    today_schedule: Vec<serde_json::Value>,
    connected: bool,
    focus_score: i32,
    streak: i64,
    violations: i64,
    desktop_name: String,
    desktop_installed_apps: Vec<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MobileHeartbeatRequest {
    #[serde(default)]
    device_name: Option<String>,
    #[serde(default)]
    blocking_active: bool,
    #[serde(default)]
    new_violations: u32,
    #[serde(default)]
    blocked_app_target: Option<String>,
    #[serde(default)]
    installed_apps: Option<Vec<MobileInstalledApp>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MobileImportScheduleRequest {
    blocks: Vec<crate::scheduler::AiBridgeScheduleBlock>,
    #[serde(default = "default_true")]
    replace_today: bool,
}

fn default_true() -> bool {
    true
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    a.len() == b.len()
        && a.as_bytes()
            .iter()
            .zip(b.as_bytes())
            .fold(0u8, |acc, (&x, &y)| acc | (x ^ y))
            == 0
}

fn extract_bearer_or_query_token(headers: &HeaderMap, query: Option<&str>) -> Option<String> {
    if let Some(auth) = headers.get("authorization").and_then(|v| v.to_str().ok()) {
        if let Some(tok) = auth.trim().strip_prefix("Bearer ") {
            let clean = tok.trim();
            if !clean.is_empty() {
                return Some(clean.to_string());
            }
        }
    }
    if let Some(q) = query {
        for pair in q.split('&') {
            if let Some(val) = pair.strip_prefix("token=") {
                let clean = val.trim();
                if !clean.is_empty() {
                    return Some(clean.to_string());
                }
            }
        }
    }
    None
}

async fn verify_mobile_token(
    pool: &DbPool,
    headers: &HeaderMap,
    query: Option<&str>,
) -> Result<(), StatusCode> {
    let provided = extract_bearer_or_query_token(headers, query);
    let expected = tauri::async_runtime::spawn_blocking({
        let pool = pool.clone();
        move || db::get_or_create_mobile_sync_token(&pool)
    })
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let authorized = provided
        .as_deref()
        .map(|p| constant_time_eq(p, &expected))
        .unwrap_or(false);
    if !authorized {
        return Err(StatusCode::UNAUTHORIZED);
    }
    Ok(())
}

fn record_mobile_ping(device_name: Option<String>, blocking_active: Option<bool>) {
    let now_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64;
    LAST_MOBILE_SYNC_MS.store(now_ms, Ordering::SeqCst);
    if let Some(active) = blocking_active {
        MOBILE_BLOCKING_ACTIVE.store(active, Ordering::SeqCst);
    }
    if let Some(name) = device_name {
        let clean = name.trim();
        if !clean.is_empty() {
            if let Ok(mut g) = mobile_device_store().lock() {
                *g = Some(clean.chars().take(64).collect());
            }
        }
    }
}

fn build_mobile_sync_snapshot(pool: &DbPool) -> Result<MobileSyncResponse, StatusCode> {
    let conn = pool.get().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let session = guardian::read_session_public(&conn).unwrap_or(db::FocusSessionState {
        is_active: false,
        schedule_id: None,
        task_name: None,
        started_at: None,
    });

    let (end_time_ms, device_mode, mobile_allowed_apps) = if let Some(sid) = session.schedule_id {
        let end_ms = block_end_epoch_ms(&conn, sid);
        let (dm, ma_json): (String, String) = conn
            .query_row(
                "SELECT COALESCE(device_mode, 'both'), COALESCE(mobile_allowed_apps_json, '[]')
                 FROM schedules WHERE id = ?1",
                [sid],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap_or_else(|_| ("both".to_string(), "[]".to_string()));
        let ma: Vec<String> = serde_json::from_str(&ma_json).unwrap_or_default();
        (end_ms, dm, ma)
    } else {
        (None, "both".to_string(), Vec::new())
    };

    let focus_score = db::read_focus_score_from_conn(&conn).unwrap_or(0);
    let today_stamp = chrono::Local::now().format("%Y-%m-%d").to_string();
    let violations: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM focus_logs
             WHERE event_type = 'VIOLATION' AND date(created_at) = date(?1)",
            [&today_stamp],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let streak: i64 = conn
        .query_row(
            "SELECT COUNT(DISTINCT date_stamp) FROM schedules
             WHERE tick_status = 'done' OR status = 'completed'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let today_schedule =
        crate::scheduler::fetch_current_day_schedule(pool, "").unwrap_or_default();

    let desktop_installed_apps: Vec<String> = {
        let mut out = Vec::new();
        if let Ok(mut stmt) = conn.prepare(
            "SELECT DISTINCT display_name, exe_name FROM installed_apps ORDER BY display_name ASC LIMIT 120",
        ) {
            if let Ok(rows) = stmt.query_map([], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
            }) {
                for (name, exe) in rows.flatten() {
                    let clean_name = name.trim();
                    let clean_exe = exe.trim();
                    if !clean_name.is_empty() && !clean_exe.is_empty() {
                        out.push(format!("{clean_name} ({clean_exe})"));
                    } else if !clean_exe.is_empty() {
                        out.push(clean_exe.to_string());
                    }
                }
            }
        }
        out
    };

    Ok(MobileSyncResponse {
        is_active: session.is_active,
        schedule_id: session.schedule_id,
        task_name: session.task_name,
        started_at: session.started_at,
        end_time_ms,
        device_mode,
        mobile_allowed_apps,
        today_schedule,
        connected: true,
        focus_score,
        streak,
        violations,
        desktop_name: desktop_device_name(),
        desktop_installed_apps,
    })
}

async fn mobile_sync(
    State(state): State<Arc<WebEnforcerState>>,
    headers: HeaderMap,
    req: Request,
) -> Result<Json<MobileSyncResponse>, StatusCode> {
    verify_mobile_token(&state.pool, &headers, req.uri().query()).await?;
    record_mobile_ping(None, None);

    let result = tauri::async_runtime::spawn_blocking({
        let pool = state.pool.clone();
        move || build_mobile_sync_snapshot(&pool)
    })
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)??;

    Ok(Json(result))
}

async fn mobile_heartbeat(
    State(state): State<Arc<WebEnforcerState>>,
    headers: HeaderMap,
    axum::extract::Query(params): axum::extract::Query<std::collections::HashMap<String, String>>,
    Json(body): Json<MobileHeartbeatRequest>,
) -> Result<Json<MobileSyncResponse>, StatusCode> {
    let query_str = params.get("token").map(|t| format!("token={t}"));
    verify_mobile_token(&state.pool, &headers, query_str.as_deref()).await?;
    record_mobile_ping(body.device_name.clone(), Some(body.blocking_active));
    if let Some(apps) = body.installed_apps {
        let cleaned: Vec<MobileInstalledApp> = apps
            .into_iter()
            .filter(|a| !a.package_name.trim().is_empty())
            .take(200)
            .collect();
        if let Ok(mut g) = mobile_apps_store().lock() {
            *g = cleaned;
        }
    }

    let result = tauri::async_runtime::spawn_blocking({
        let pool = state.pool.clone();
        let new_violations = body.new_violations.min(10);
        let target = body
            .blocked_app_target
            .unwrap_or_else(|| "Mobile Distraction".to_string());
        move || {
            if new_violations > 0 {
                if let Ok(conn) = pool.get() {
                    for _ in 0..new_violations {
                        let _ = db::log_enforcement_violation_kind(
                            &conn,
                            &target,
                            -2,
                            "mobile_blocked_app",
                            "Mobile App Blocked",
                        );
                    }
                }
            }
            build_mobile_sync_snapshot(&pool)
        }
    })
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)??;

    Ok(Json(result))
}

async fn mobile_import_schedule(
    State(state): State<Arc<WebEnforcerState>>,
    headers: HeaderMap,
    axum::extract::Query(params): axum::extract::Query<std::collections::HashMap<String, String>>,
    Json(body): Json<MobileImportScheduleRequest>,
) -> Result<Json<MobileSyncResponse>, StatusCode> {
    let query_str = params.get("token").map(|t| format!("token={t}"));
    verify_mobile_token(&state.pool, &headers, query_str.as_deref()).await?;
    record_mobile_ping(None, None);

    let result = tauri::async_runtime::spawn_blocking({
        let pool = state.pool.clone();
        let blocks = body.blocks;
        let replace_today = body.replace_today;
        move || {
            crate::scheduler::import_ai_schedule_plan(&pool, blocks, replace_today)
                .map_err(|_| StatusCode::BAD_REQUEST)?;
            build_mobile_sync_snapshot(&pool)
        }
    })
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)??;

    let _ = state.app.emit("schedule-updated", serde_json::json!({ "source": "mobile" }));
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
        // Keep LAST_EXTENSION_PING intact across brief MV3 service worker WS reconnects;
        // genuine browser shutdown / pause expires within 8s via LAST_EXTENSION_PING or active=false.
        ACTIVE_WEBSOCKETS.fetch_sub(1, Ordering::SeqCst);
    }
}

async fn handle_socket(mut socket: WebSocket, _state: Arc<WebEnforcerState>) {
    let _guard = WebSocketGuard::new();
    eprintln!("[SDOES Web Enforcer] Browser extension WebSocket connected.");
    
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
                                let incog = val["incognitoAllowed"].as_bool().unwrap_or(false);
                                INCOGNITO_ALLOWED.store(incog, Ordering::SeqCst);
                                if let Some(arr) = val["openTabs"].as_array() {
                                    let tabs = arr
                                        .iter()
                                        .filter_map(|v| v.as_str().map(str::to_string))
                                        .collect::<Vec<_>>();
                                    update_active_browser_tabs(tabs);
                                }
                            }
                        }
                    }
                    Some(Ok(_)) => {}
                    _ => break,
                }
            }
        }
    }
    
    eprintln!("[SDOES Web Enforcer] Browser extension WebSocket disconnected.");
}

// Read-only clock for the block page. Polling here never logs a second violation.
async fn focus_clock(State(state): State<Arc<WebEnforcerState>>) -> Result<Json<serde_json::Value>, StatusCode> {
    tauri::async_runtime::spawn_blocking(move || {
        let conn = state.pool.get().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        let session = guardian::read_session_public(&conn).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        let until = session.schedule_id.filter(|_| session.is_active)
            .and_then(|id| block_end_epoch_ms(&conn, id));
        Ok(Json(serde_json::json!({
            "active": session.is_active, "focusUntilMs": until,
            "task": if session.is_active { session.task_name } else { None },
            "nextMs": guardian::next_focus_ms(&conn)
        })))
    }).await.map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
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
            crate::notifications::send_os_notification(
                &state.app,
                Some(&state.pool),
                "Distraction Website Blocked",
                &format!("Blocked access to {url} during active focus session."),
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

    let allow = |reason: &str, score: i32, until: Option<i64>| CheckUrlResponse {
        allowed: true,
        action: "allow",
        score_delta: 0,
        focus_score: score,
        reason: reason.to_string(),
        focus_until_ms: until,
    };

    // LIVE setting: distraction_block_level = "off" disables web blocking instantly
    let level_raw = db::read_system_setting(pool, "distraction_block_level")
        .ok()
        .flatten()
        .unwrap_or_else(|| "moderate".to_string());
    if matches!(level_raw.trim().to_ascii_lowercase().as_str(), "off" | "disabled") {
        let score = db::read_focus_score_from_conn(&conn)?;
        return Ok(allow("Distraction Block Level is OFF — browsing unrestricted.", score, None));
    }

    if !session.is_active {
        let score = db::read_focus_score_from_conn(&conn)?;
        return Ok(allow("No active focus session — browsing unrestricted.", score, None));
    }

    let schedule_id = session
        .schedule_id
        .ok_or_else(|| "active session missing schedule_id".to_string())?;
    let focus_until_ms = block_end_epoch_ms(&conn, schedule_id);

    if is_url_permitted(&conn, schedule_id, url, title)? {
        let score = db::read_focus_score_from_conn(&conn)?;
        return Ok(allow("URL permitted for current focus block.", score, focus_until_ms));
    }

    let blocked = |score: i32, reason: &str| CheckUrlResponse {
        allowed: false,
        action: "block",
        score_delta: WEB_VIOLATION_DELTA,
        focus_score: score,
        reason: reason.to_string(),
        focus_until_ms,
    };

    if recently_logged_url(&conn, url)? {
        let score = db::read_focus_score_from_conn(&conn)?;
        return Ok(blocked(score, "Blocked website — already logged."));
    }

    let new_score = db::log_enforcement_violation_kind(
        &conn,
        url,
        WEB_VIOLATION_DELTA,
        "blocked_website",
        "Blocked Website",
    )?;

    Ok(blocked(new_score, "Blocked website during focus session."))
}

/// End of the given schedule block today, as Unix epoch milliseconds.
pub(crate) fn block_end_epoch_ms(conn: &rusqlite::Connection, schedule_id: i64) -> Option<i64> {
    use chrono::{Local, NaiveDate, NaiveTime, TimeZone};
    let (date, end): (String, String) = conn
        .query_row(
            "SELECT date_stamp, end_time FROM schedules WHERE id = ?1",
            [schedule_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .ok()?;
    let d = NaiveDate::parse_from_str(date.trim(), "%Y-%m-%d").ok()?;
    let t = NaiveTime::parse_from_str(end.trim(), "%H:%M").ok()?;
    Local
        .from_local_datetime(&d.and_time(t))
        .single()
        .map(|dt| dt.timestamp_millis())
}

/// Parsed pieces of a URL used for matching. Only the real host is trusted —
/// text in the path or query (e.g. `instagram.com/?python.org`) never counts.
pub(crate) struct UrlParts {
    pub scheme: String,
    pub host: String,
    pub path: String,
}

pub(crate) fn parse_url_parts(url: &str) -> Option<UrlParts> {
    let parsed = url::Url::parse(url.trim()).ok()?;
    let host = parsed
        .host_str()
        .unwrap_or("")
        .trim_end_matches('.')
        .to_ascii_lowercase();
    Some(UrlParts {
        scheme: parsed.scheme().to_ascii_lowercase(),
        host,
        path: parsed.path().to_ascii_lowercase(),
    })
}

fn strip_www(host: &str) -> &str {
    host.strip_prefix("www.").unwrap_or(host)
}

/// Does one allow-list entry cover this URL?
///
/// Entry formats:
/// - `python.org`               → python.org and any subdomain (docs.python.org)
/// - `youtube.com/@coreyms`     → that host + any path starting with `/@coreyms`
/// - `*.python.org`             → same as `python.org`
/// - `re:<regex>`               → advanced: regex against the full URL (opt-in only)
pub(crate) fn pattern_allows(parts: &UrlParts, full_url_lower: &str, pattern: &str) -> bool {
    let pat = pattern.trim().to_ascii_lowercase();
    if pat.is_empty() {
        return false;
    }
    if let Some(re_src) = pat.strip_prefix("re:") {
        return regex::RegexBuilder::new(re_src)
            .size_limit(65_536)
            .build()
            .map(|re| re.is_match(full_url_lower))
            .unwrap_or(false);
    }

    let pat = pat
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .trim_start_matches("*.");
    let (pat_host, pat_path) = match pat.find('/') {
        Some(i) => (&pat[..i], pat[i..].trim_end_matches('/')),
        None => (pat, ""),
    };
    let pat_host = strip_www(pat_host.split(':').next().unwrap_or(pat_host));
    if pat_host.is_empty() {
        return false;
    }

    let host = strip_www(&parts.host);
    let host_ok = host == pat_host || host.ends_with(&format!(".{pat_host}"));
    if !host_ok {
        return false;
    }
    pat_path.is_empty() || parts.path == pat_path || parts.path.starts_with(&format!("{pat_path}/"))
        || (pat_path.ends_with('*') && parts.path.starts_with(pat_path.trim_end_matches('*')))
}

/// Pages that are always reachable: the local machine, browser internals,
/// and plain search-engine home/result pages (not their image/video tabs).
pub(crate) fn is_always_allowed(url_lower: &str, parts: Option<&UrlParts>) -> bool {
    if url_lower == "about:blank" {
        return true;
    }
    let Some(p) = parts else { return false };
    if matches!(
        p.scheme.as_str(),
        "chrome" | "edge" | "brave" | "chrome-search" | "chrome-extension" | "moz-extension" | "about"
    ) {
        return true;
    }
    let host = strip_www(&p.host);
    if host == "localhost" || host.ends_with(".localhost") || host == "127.0.0.1" || host == "[::1]" {
        return true;
    }
    let search_host = matches!(
        host,
        "google.com"
            | "google.co.in"
            | "google.co.uk"
            | "google.ca"
            | "google.de"
            | "google.fr"
            | "google.co.jp"
            | "google.com.au"
            | "bing.com"
            | "duckduckgo.com"
            | "search.brave.com"
            | "ntp.msn.com"
    );
    if search_host {
        let media_tab = ["tbm=vid", "tbm=isch", "udm=2", "udm=7", "/images", "/videos", "ia=videos", "ia=images"]
            .iter()
            .any(|m| url_lower.contains(m));
        let page_ok = p.path == "/" || p.path.is_empty() || p.path.starts_with("/search")
            || p.path.starts_with("/webhp") || p.path.contains("newtab") || p.path.starts_with("/spartan/ntp");
        return page_ok && !media_tab;
    }
    false
}

fn is_url_permitted(
    conn: &rusqlite::Connection,
    schedule_id: i64,
    url: &str,
    _title: Option<&str>,
) -> Result<bool, String> {
    let lower = url.trim().to_ascii_lowercase();
    let parts = parse_url_parts(url);

    if is_always_allowed(&lower, parts.as_ref()) {
        return Ok(true);
    }
    let Some(parts) = parts else {
        return Ok(false); // unparseable URL during a focus block → block
    };

    let mut stmt = conn
        .prepare("SELECT domain_pattern FROM schedule_permitted_urls WHERE schedule_id = ?1")
        .map_err(|e| format!("prepare permitted URLs query: {e}"))?;
    let patterns: Vec<String> = stmt
        .query_map([schedule_id], |row| row.get::<_, String>(0))
        .map_err(|e| format!("query permitted URLs: {e}"))?
        .flatten()
        .collect();

    // No allow-list for this block → strict mode: block everything else.
    Ok(patterns.iter().any(|pat| pattern_allows(&parts, &lower, pat)))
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

#[cfg(test)]
mod url_rule_tests {
    use super::*;

    fn allowed(url: &str, pattern: &str) -> bool {
        let lower = url.to_ascii_lowercase();
        let parts = parse_url_parts(url).expect("valid url");
        is_always_allowed(&lower, Some(&parts)) || pattern_allows(&parts, &lower, pattern)
    }

    #[test]
    fn real_domain_and_subdomains_are_allowed() {
        assert!(allowed("https://python.org/", "python.org"));
        assert!(allowed("https://docs.python.org/3/tutorial/", "python.org"));
        assert!(allowed("https://www.python.org/downloads", "www.python.org"));
        assert!(allowed("https://docs.python.org/3/", "https://python.org/"));
        assert!(allowed("https://docs.python.org/3/", "*.python.org"));
    }

    #[test]
    fn text_tricks_in_path_or_query_are_blocked() {
        assert!(!allowed("https://www.instagram.com/?python.org", "python.org"));
        assert!(!allowed("https://www.youtube.com/watch?v=abc&q=pythonXorg", "python.org"));
        assert!(!allowed("https://python.org.evil.com/", "python.org"));
        assert!(!allowed("https://google.evil.com/", "python.org"));
        assert!(!allowed("https://notpython.org/", "python.org"));
        assert!(!allowed("https://python.org@instagram.com/", "python.org"));
        assert!(!allowed("https://instagram.com/#python.org", "python.org"));
        assert!(!allowed("https://instagram.com/?x=localhost:3000", "python.org"));
    }

    #[test]
    fn path_scoped_entries() {
        assert!(allowed("https://www.youtube.com/@coreyms/videos", "youtube.com/@coreyms"));
        assert!(!allowed("https://www.youtube.com/shorts/xyz", "youtube.com/@coreyms"));
        assert!(!allowed("https://www.youtube.com/@coreymsfake", "youtube.com/@coreyms"));
    }

    #[test]
    fn search_pages_allowed_but_not_image_or_video_tabs() {
        assert!(allowed("https://www.google.com/search?q=python+lists", "python.org"));
        assert!(!allowed("https://www.google.com/search?q=reels&tbm=vid", "python.org"));
        assert!(!allowed("https://www.google.com/search?q=memes&udm=2", "python.org"));
        assert!(!allowed("https://www.google.com/maps", "python.org"));
        assert!(!allowed("https://www.bing.com/videos/search?q=x", "python.org"));
    }

    #[test]
    fn local_pages_and_regex_opt_in() {
        assert!(allowed("http://localhost:8888/notebooks", "python.org"));
        assert!(allowed("http://127.0.0.1:5000/", "python.org"));
        assert!(allowed("https://leetcode.com/problems/two-sum/", r"re:^https://leetcode\.com/problems/"));
        assert!(!allowed("https://leetcode.com/discuss/", r"re:^https://leetcode\.com/problems/"));
    }

    #[test]
    fn only_extension_origins_accepted() {
        assert!(is_extension_origin("chrome-extension://abcdef"));
        assert!(is_extension_origin("moz-extension://1234"));
        assert!(!is_extension_origin("https://evil.example"));
        assert!(!is_extension_origin("null"));
    }

    #[test]
    fn extracts_mobile_sync_bearer_or_query_token() {
        let mut h = HeaderMap::new();
        h.insert("authorization", "Bearer tok_123".parse().unwrap());
        assert_eq!(extract_bearer_or_query_token(&h, None).as_deref(), Some("tok_123"));
        let empty = HeaderMap::new();
        assert_eq!(extract_bearer_or_query_token(&empty, Some("a=1&token=qtok_456")).as_deref(), Some("qtok_456"));
        assert_eq!(extract_bearer_or_query_token(&empty, Some("token=")), None);
    }
}
