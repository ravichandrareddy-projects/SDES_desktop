use crate::db::{self, DbPool};
use crate::guardian;
use axum::{
    extract::State,
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tower_http::cors::CorsLayer;

const WEB_ENFORCER_PORT: u16 = 4721;
const WEB_VIOLATION_DELTA: i32 = -2;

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
    tauri::async_runtime::spawn(async move {
        let state = Arc::new(WebEnforcerState { app, pool });
        let router = Router::new()
            .route("/health", get(health))
            .route("/api/check-url", post(check_url))
            .layer(CorsLayer::permissive())
            .with_state(state);

        let addr = format!("127.0.0.1:{WEB_ENFORCER_PORT}");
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
        let _ = state.app.emit(
            "warning-animation",
            serde_json::json!({
                "url": url,
                "message": result.reason,
                "grace_seconds": 0,
            }),
        );
    }

    Ok(Json(result))
}

fn evaluate_url(pool: &DbPool, url: &str, title: Option<&str>) -> Result<CheckUrlResponse, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let session = guardian::read_session_public(&conn)?;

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

    if lower.starts_with("http://localhost")
        || lower.starts_with("https://localhost")
        || lower.contains("127.0.0.1")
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

    // If database check encounters an error or is empty, fallback gracefully to true
    if patterns.is_empty() {
        return Ok(true);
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
