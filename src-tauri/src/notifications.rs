use crate::db::{self, DbPool};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::AppHandle;
use tauri_plugin_notification::NotificationExt;

const APP_AUMID: &str = "com.sdes.focus";
const APP_DISPLAY_NAME: &str = "SDOES V3 Focus Engine";
const NOTIFY_DEDUP_WINDOW: Duration = Duration::from_secs(8);

static RECENT_NOTICES: OnceLock<Mutex<HashMap<String, Instant>>> = OnceLock::new();

fn recent_map() -> &'static Mutex<HashMap<String, Instant>> {
    RECENT_NOTICES.get_or_init(|| Mutex::new(HashMap::new()))
}

fn should_emit_deduped(title: &str, body: &str) -> bool {
    let key = format!("{title}\n{body}");
    let now = Instant::now();
    let Ok(mut map) = recent_map().lock() else {
        return true;
    };
    map.retain(|_, ts| now.duration_since(*ts) < NOTIFY_DEDUP_WINDOW);
    if map.contains_key(&key) {
        return false;
    }
    map.insert(key, now);
    true
}

/// Ensures Windows Action Center recognises `com.sdes.focus` for toast notifications even when running unbundled.
#[cfg(windows)]
pub fn ensure_windows_aumid() {
    use winreg::enums::*;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let subkey = format!(r"Software\Classes\AppUserModelId\{APP_AUMID}");
    if let Ok((key, _)) = hkcu.create_subkey(&subkey) {
        let _ = key.set_value("DisplayName", &APP_DISPLAY_NAME);
        let _ = key.set_value("ShowInSettings", &1u32);
    }
}

#[cfg(not(windows))]
pub fn ensure_windows_aumid() {}

#[cfg(windows)]
fn windows_powershell_toast(title: &str, body: &str) -> Result<(), String> {
    // Pass text exclusively through environment variables to avoid any PowerShell quoting/injection vector.
    let ps_script = r#"
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
$xml = New-Object Windows.Data.Xml.Dom.XmlDocument
$xml.LoadXml('<toast><visual><binding template="ToastGeneric"><text/><text/></binding></visual></toast>')
$nodes = $xml.GetElementsByTagName('text')
$nodes.Item(0).AppendChild($xml.CreateTextNode($env:SDES_TOAST_TITLE)) | Out-Null
$nodes.Item(1).AppendChild($xml.CreateTextNode($env:SDES_TOAST_BODY)) | Out-Null
$toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
$aumid = $env:SDES_TOAST_AUMID
try {
  [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($aumid).Show($toast)
} catch {
  [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe').Show($toast)
}
"#;

    let output = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", ps_script])
        .env("SDES_TOAST_TITLE", title)
        .env("SDES_TOAST_BODY", body)
        .env("SDES_TOAST_AUMID", APP_AUMID)
        .output()
        .map_err(|e| format!("powershell toast spawn: {e}"))?;

    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr);
        return Err(format!("powershell toast failed: {err}"));
    }
    Ok(())
}

#[cfg(target_os = "linux")]
fn linux_notify_send_fallback(title: &str, body: &str) -> Result<(), String> {
    let output = std::process::Command::new("notify-send")
        .args(["-a", APP_DISPLAY_NAME, "--", title, body])
        .output()
        .map_err(|e| format!("notify-send spawn: {e}"))?;

    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr);
        return Err(format!("notify-send failed: {err}"));
    }
    Ok(())
}

fn dispatch_os_notification(app: &AppHandle, title: &str, body: &str) {
    let plugin_result = app.notification().builder().title(title).body(body).show();
    if let Err(err) = plugin_result {
        eprintln!("[SDOES Notify] plugin notification returned error ({err}); trying native OS fallback");
        #[cfg(windows)]
        if let Err(ps_err) = windows_powershell_toast(title, body) {
            eprintln!("[SDOES Notify] Windows PowerShell toast fallback failed: {ps_err}");
        }
        #[cfg(target_os = "linux")]
        if let Err(lnx_err) = linux_notify_send_fallback(title, body) {
            eprintln!("[SDOES Notify] Linux notify-send fallback failed: {lnx_err}");
        }
    }
}

/// Sends an OS-level notification asynchronously (Windows Action Center / macOS Notification Center / Linux notify-send)
/// when OS notifications are enabled and not inside configured quiet hours.
pub fn send_os_notification(app: &AppHandle, pool: Option<&DbPool>, title: &str, body: &str) {
    if let Some(p) = pool {
        if !db::read_setting_flag(p, "os_notifications_enabled", true) {
            return;
        }
        if db::within_quiet_hours(p) {
            return;
        }
    }

    if !should_emit_deduped(title, body) {
        return;
    }

    let handle = app.clone();
    let title = title.to_string();
    let body = body.to_string();
    std::thread::spawn(move || {
        dispatch_os_notification(&handle, &title, &body);
    });
}

/// Sends an immediate OS notification bypassing quiet-hours/dedup guards (used by explicit user Test action).
pub fn send_os_notification_now(app: &AppHandle, title: &str, body: &str) -> Result<(), String> {
    let mut plugin_err: Option<String> = None;
    if let Err(err) = app.notification().builder().title(title).body(body).show() {
        plugin_err = Some(err.to_string());
    }

    #[cfg(windows)]
    if plugin_err.is_some() {
        windows_powershell_toast(title, body)?;
        return Ok(());
    }
    #[cfg(target_os = "linux")]
    if plugin_err.is_some() {
        linux_notify_send_fallback(title, body)?;
        return Ok(());
    }

    if let Some(err) = plugin_err {
        return Err(err);
    }
    Ok(())
}
