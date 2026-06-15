use crate::db::DbPool;
use rusqlite::params;
use serde::Deserialize;

#[derive(Debug, Clone, Deserialize)]
pub struct DiscoveredApp {
    #[serde(rename = "exeName")]
    pub exe_name: String,
    #[serde(rename = "displayName")]
    pub display_name: String,
    #[serde(rename = "installPath")]
    pub install_path: Option<String>,
    pub category: String,
    #[serde(rename = "iconBase64")]
    pub icon_base64: Option<String>,
    #[serde(default)]
    pub is_whitelisted: bool,
}

const WHITELISTED_EXE: &[&str] = &[
    "explorer.exe",
    "dwm.exe",
    "csrss.exe",
    "winlogon.exe",
    "services.exe",
    "lsass.exe",
    "smss.exe",
    "sihost.exe",
    "taskhostw.exe",
    "runtimebroker.exe",
    "searchhost.exe",
    "startmenuexperiencehost.exe",
    "shellexperiencehost.exe",
    "systemsettings.exe",
    "securityhealthsystray.exe",
];

fn is_whitelisted_exe(exe_name: &str) -> bool {
    WHITELISTED_EXE
        .iter()
        .any(|safe| exe_name.eq_ignore_ascii_case(safe))
}

#[cfg(windows)]
fn scan_system_apps() -> Result<Vec<DiscoveredApp>, String> {
    use std::process::Command;

    let script_content = include_str!("scan_all.ps1");
    let temp_dir = std::env::temp_dir();
    let temp_file_path = temp_dir.join("sdes_scanner_temp.ps1");

    std::fs::write(&temp_file_path, script_content)
        .map_err(|e| format!("failed to write temp scanner script: {e}"))?;

    let output = Command::new("powershell")
        .arg("-NoProfile")
        .arg("-ExecutionPolicy")
        .arg("Bypass")
        .arg("-File")
        .arg(temp_file_path.to_str().ok_or("invalid temp file path")?)
        .output();

    let _ = std::fs::remove_file(temp_file_path);

    let output = output.map_err(|e| format!("failed to run powershell: {e}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("powershell scanner failed with code {:?}: {}", output.status.code(), stderr));
    }

    let stdout_str = String::from_utf8(output.stdout)
        .map_err(|e| format!("failed to parse powershell stdout as utf8: {e}"))?;

    let mut apps: Vec<DiscoveredApp> = serde_json::from_str(&stdout_str)
        .map_err(|e| format!("failed to parse powershell json: {e}"))?;

    for app in &mut apps {
        app.is_whitelisted = is_whitelisted_exe(&app.exe_name);
    }

    apps.sort_by(|a, b| a.display_name.to_ascii_lowercase().cmp(&b.display_name.to_ascii_lowercase()));
    apps.dedup_by(|a, b| {
        a.exe_name.eq_ignore_ascii_case(&b.exe_name)
            && a.display_name.eq_ignore_ascii_case(&b.display_name)
    });

    Ok(apps)
}

#[cfg(not(windows))]
fn scan_system_apps() -> Result<Vec<DiscoveredApp>, String> {
    Err("system discovery is only supported on Windows".to_string())
}

pub fn scan_and_persist(pool: &DbPool) -> Result<u32, String> {
    let discovered = scan_system_apps()?;
    write_inventory_files(&discovered)?;
    let count = discovered.len() as u32;

    let mut conn = pool.get().map_err(|e| e.to_string())?;
    let tx = conn
        .transaction()
        .map_err(|e| format!("begin discovery transaction: {e}"))?;

    tx.execute("DELETE FROM installed_apps", [])
        .map_err(|e| format!("clear installed_apps: {e}"))?;

    for app in discovered {
        let whitelisted = if app.is_whitelisted || is_whitelisted_exe(&app.exe_name) {
            1
        } else {
            0
        };

        tx.execute(
            "INSERT INTO installed_apps (exe_name, display_name, install_path, category, is_whitelisted, icon_base64)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(exe_name, display_name) DO UPDATE SET
                install_path = excluded.install_path,
                category = excluded.category,
                is_whitelisted = excluded.is_whitelisted,
                icon_base64 = excluded.icon_base64",
            params![
                app.exe_name,
                app.display_name,
                app.install_path,
                app.category,
                whitelisted,
                app.icon_base64,
            ],
        )
        .map_err(|e| format!("insert app '{}': {e}", app.display_name))?;
    }

    tx.commit()
        .map_err(|e| format!("commit discovery transaction: {e}"))?;

    crate::db::mark_discovery_complete(pool, count as i64)?;

    Ok(count)
}

const BROWSER_NAMES: &[&str] = &[
    "Google Chrome",
    "Microsoft Edge",
    "Mozilla Firefox",
    "Brave",
    "Opera",
    "Vivaldi",
];

fn write_inventory_files(apps: &[DiscoveredApp]) -> Result<(), String> {
    let dir = crate::db::app_data_dir()?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("create app data dir: {e}"))?;

    let safe_lines: Vec<String> = WHITELISTED_EXE
        .iter()
        .map(|e| e.to_string())
        .collect();
    std::fs::write(
        dir.join("safe_system_apps.txt"),
        safe_lines.join("\n"),
    )
    .map_err(|e| format!("write safe_system_apps.txt: {e}"))?;

    let installed_lines: Vec<String> = apps
        .iter()
        .map(|a| {
            format!(
                "{} | {} | {} | whitelisted={}",
                a.exe_name,
                a.display_name,
                a.category,
                if a.is_whitelisted || is_whitelisted_exe(&a.exe_name) {
                    1
                } else {
                    0
                }
            )
        })
        .collect();
    std::fs::write(
        dir.join("installed_apps.txt"),
        installed_lines.join("\n"),
    )
    .map_err(|e| format!("write installed_apps.txt: {e}"))?;

    let browser_lines: Vec<String> = apps
        .iter()
        .filter(|a| {
            BROWSER_NAMES.iter().any(|name| {
                a.display_name
                    .eq_ignore_ascii_case(name)
                    || a.display_name.to_ascii_lowercase().contains(&name.to_ascii_lowercase())
            }) || a.exe_name.eq_ignore_ascii_case("chrome.exe")
                || a.exe_name.eq_ignore_ascii_case("msedge.exe")
                || a.exe_name.eq_ignore_ascii_case("firefox.exe")
                || a.exe_name.eq_ignore_ascii_case("brave.exe")
        })
        .map(|a| format!("{} | {} | {:?}", a.exe_name, a.display_name, a.install_path))
        .collect();

    std::fs::write(
        dir.join("browser_inventory.txt"),
        if browser_lines.is_empty() {
            "No browsers detected in registry scan.\n".to_string()
        } else {
            browser_lines.join("\n")
        },
    )
    .map_err(|e| format!("write browser_inventory.txt: {e}"))?;

    Ok(())
}
