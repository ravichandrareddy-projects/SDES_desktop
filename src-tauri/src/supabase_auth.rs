use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use axum::extract::Query;
use axum::response::Html;
use axum::routing::get;
use axum::Router;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::oneshot;

use crate::commands::AppState;
use crate::db;

const SESSION_DB_KEY: &str = "sdes_supabase_session";
const DEFAULT_LOGIN_SITE: &str = "https://sdes-website.vercel.app";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthSession {
    pub uid: String,
    pub email: String,
    pub display_name: String,
    pub provider: String,
    pub access_token: String,
    pub refresh_token: String,
    pub signed_in_at: String,
}

fn generate_state_hex() -> Result<String, String> {
    let mut buf = [0u8; 16];
    getrandom::getrandom(&mut buf).map_err(|e| format!("rng error: {e}"))?;
    Ok(buf.iter().map(|b| format!("{b:02x}")).collect())
}

fn success_html(email: &str) -> String {
    let safe_email = email
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;");
    format!(
        r#"<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>SDOES V3 — Connected</title>
  <style>
    body {{
      margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
      background: radial-gradient(circle at 30% 20%, #0e3a2c, #04090c 60%);
      color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }}
    .card {{
      width: min(420px, 90vw); padding: 36px 28px; border-radius: 20px; text-align: center;
      background: rgba(10, 20, 22, 0.85); border: 1px solid rgba(74, 222, 128, 0.4);
      box-shadow: 0 24px 64px rgba(0,0,0,0.6), 0 0 32px rgba(34,197,94,0.18);
    }}
    .badge {{
      width: 56px; height: 56px; border-radius: 16px; margin: 0 auto 16px;
      display: flex; align-items: center; justify-content: center;
      background: rgba(34, 197, 94, 0.16); border: 1px solid rgba(74, 222, 128, 0.55);
      color: #4ade80; font-size: 28px; font-weight: 800;
    }}
    h1 {{ margin: 0 0 8px; font-size: 22px; }}
    p {{ margin: 0; color: #94a3b8; font-size: 14px; line-height: 1.5; }}
    .email {{ color: #4ade80; font-weight: 700; margin-top: 8px; display: block; }}
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">&#10003;</div>
    <h1>SDOES V3 Connected</h1>
    <p>You are signed in as<span class="email">{safe_email}</span></p>
    <p style="margin-top:14px;">You can close this browser tab and return to the SDOES V3 app.</p>
  </div>
  <script>setTimeout(() => {{ try {{ window.close(); }} catch (e) {{}} }}, 1800);</script>
</body>
</html>"#
    )
}

fn error_html(msg: &str) -> String {
    let safe_msg = msg
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    format!(
        r#"<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>SDOES V3 — Sign-In Error</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#080c12;color:#f8fafc;font-family:sans-serif;">
  <div style="max-width:420px;padding:30px;border-radius:16px;border:1px solid rgba(239,68,68,0.45);background:#120d10;text-align:center;">
    <h1 style="margin:0 0 10px;color:#f87171;">Sign-In Failed</h1>
    <p style="color:#cbd5e1;">{safe_msg}</p>
    <p style="color:#94a3b8;font-size:13px;">Return to SDOES V3 and try again.</p>
  </div>
</body>
</html>"#
    )
}

#[tauri::command]
pub fn get_auth_session(state: State<'_, AppState>) -> Result<Option<AuthSession>, String> {
    let raw = db::read_system_setting(&state.db, SESSION_DB_KEY)?;
    match raw {
        Some(json) if !json.trim().is_empty() => {
            let parsed = serde_json::from_str::<AuthSession>(&json).ok();
            Ok(parsed)
        }
        _ => Ok(None),
    }
}

#[tauri::command]
pub fn clear_auth_session(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    db::update_system_setting(&state.db, SESSION_DB_KEY, "")?;
    let _ = app.emit("sdes-auth-updated", serde_json::Value::Null);
    Ok(())
}

/// Daz Studio-style browser login flow:
/// Starts a temporary loopback listener on 127.0.0.1:<port>/auth/callback,
/// opens `<site_url>/login?callback=...&state=...` in the system browser,
/// validates the CSRF `state` token on redirect back, saves the session locally,
/// emits `sdes-auth-updated`, and immediately shuts down the temporary port.
#[tauri::command]
pub async fn start_browser_login(
    app: AppHandle,
    site_url: Option<String>,
) -> Result<AuthSession, String> {
    let expected_state = generate_state_hex()?;
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|e| format!("failed to start local login callback: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("failed to read callback port: {e}"))?
        .port();

    let callback_url = format!("http://127.0.0.1:{port}/auth/callback");
    let base = site_url
        .unwrap_or_else(|| DEFAULT_LOGIN_SITE.to_string())
        .trim_end_matches('/')
        .to_string();

    let mut login_url = url::Url::parse(&format!("{base}/login"))
        .map_err(|e| format!("invalid login URL: {e}"))?;
    login_url
        .query_pairs_mut()
        .append_pair("callback", &callback_url)
        .append_pair("state", &expected_state)
        .append_pair("client", "desktop");

    let (result_tx, result_rx) = oneshot::channel::<Result<AuthSession, String>>();
    let result_tx = Arc::new(Mutex::new(Some(result_tx)));
    let (shutdown_tx, shutdown_rx) = oneshot::channel::<()>();
    let shutdown_tx = Arc::new(Mutex::new(Some(shutdown_tx)));

    let expected_state_cb = expected_state.clone();
    let router = Router::new().route(
        "/auth/callback",
        get(move |Query(params): Query<HashMap<String, String>>| {
            let result_tx = Arc::clone(&result_tx);
            let shutdown_tx = Arc::clone(&shutdown_tx);
            let expected = expected_state_cb.clone();
            async move {
                let got_state = params.get("state").cloned().unwrap_or_default();
                if got_state != expected {
                    if let Some(tx) = result_tx.lock().ok().and_then(|mut g| g.take()) {
                        let _ = tx.send(Err("Invalid state token — please try signing in again.".into()));
                    }
                    if let Some(stx) = shutdown_tx.lock().ok().and_then(|mut g| g.take()) {
                        let _ = stx.send(());
                    }
                    return Html(error_html("Security state mismatch."));
                }

                let access_token = params.get("access_token").cloned().unwrap_or_default();
                let refresh_token = params.get("refresh_token").cloned().unwrap_or_default();
                let uid = params.get("uid").cloned().unwrap_or_default();
                let email = params.get("email").cloned().unwrap_or_default();
                let display_name = params
                    .get("name")
                    .cloned()
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| {
                        email
                            .split('@')
                            .next()
                            .unwrap_or("SDOES User")
                            .to_string()
                    });
                let provider = params
                    .get("provider")
                    .cloned()
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| "email".into());

                if access_token.is_empty() || email.is_empty() {
                    if let Some(tx) = result_tx.lock().ok().and_then(|mut g| g.take()) {
                        let _ = tx.send(Err("Missing auth tokens in callback.".into()));
                    }
                    if let Some(stx) = shutdown_tx.lock().ok().and_then(|mut g| g.take()) {
                        let _ = stx.send(());
                    }
                    return Html(error_html("Missing login credentials from browser."));
                }

                let session = AuthSession {
                    uid,
                    email: email.clone(),
                    display_name,
                    provider,
                    access_token,
                    refresh_token,
                    signed_in_at: chrono::Utc::now().to_rfc3339(),
                };

                if let Some(tx) = result_tx.lock().ok().and_then(|mut g| g.take()) {
                    let _ = tx.send(Ok(session));
                }
                if let Some(stx) = shutdown_tx.lock().ok().and_then(|mut g| g.take()) {
                    let _ = stx.send(());
                }
                Html(success_html(&email))
            }
        }),
    );

    tauri::async_runtime::spawn(async move {
        let server = axum::serve(listener, router).with_graceful_shutdown(async move {
            let _ = shutdown_rx.await;
        });
        let _ = server.await;
    });

    app.opener()
        .open_url(login_url.as_str(), None::<&str>)
        .map_err(|e| format!("failed to open browser: {e}"))?;

    let outcome = tokio::time::timeout(std::time::Duration::from_secs(300), result_rx)
        .await
        .map_err(|_| "Browser sign-in timed out after 5 minutes.".to_string())?
        .map_err(|_| "Login callback closed before completing.".to_string())??;

    if let Some(app_state) = app.try_state::<AppState>() {
        let json = serde_json::to_string(&outcome)
            .map_err(|e| format!("serialize session error: {e}"))?;
        let _ = db::update_system_setting(&app_state.db, SESSION_DB_KEY, &json);
    }

    let _ = app.emit("sdes-auth-updated", &outcome);
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.set_focus();
    }

    Ok(outcome)
}
