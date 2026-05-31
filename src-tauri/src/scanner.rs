use crate::db::DbPool;
use rusqlite::params;
use std::path::Path;

#[derive(Debug, Clone)]
pub struct DiscoveredApp {
    pub exe_name: String,
    pub display_name: String,
    pub install_path: Option<String>,
    pub category: String,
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

fn file_name_from_path(path: &str) -> Option<String> {
    let trimmed = path.trim().trim_matches('"');
    let without_index = trimmed.split(',').next().unwrap_or(trimmed);
    Path::new(without_index)
        .file_name()
        .and_then(|n| n.to_str())
        .map(|s| s.to_string())
}

fn extract_exe_name(display_icon: Option<&str>, uninstall_string: Option<&str>) -> Option<String> {
    if let Some(icon) = display_icon {
        if let Some(name) = file_name_from_path(icon) {
            if name.to_ascii_lowercase().ends_with(".exe") {
                return Some(name);
            }
        }
    }
    if let Some(uninstall) = uninstall_string {
        if let Some(name) = file_name_from_path(uninstall) {
            if name.to_ascii_lowercase().ends_with(".exe") {
                return Some(name);
            }
        }
    }
    None
}

fn infer_category(display_name: &str, publisher: Option<&str>) -> String {
    let publisher_lower = publisher.unwrap_or("").to_ascii_lowercase();
    let name_lower = display_name.to_ascii_lowercase();

    if publisher_lower.contains("microsoft")
        || name_lower.contains("windows")
        || name_lower.contains("update")
    {
        "system".to_string()
    } else if name_lower.contains("game") || publisher_lower.contains("steam") {
        "game".to_string()
    } else if name_lower.contains("driver") || name_lower.contains("redistributable") {
        "utility".to_string()
    } else {
        "application".to_string()
    }
}

#[cfg(windows)]
fn scan_registry() -> Result<Vec<DiscoveredApp>, String> {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    use winreg::RegKey;

    let roots = [
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
        ),
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
        ),
        (
            HKEY_CURRENT_USER,
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
        ),
    ];

    let mut apps = Vec::new();

    for (hive, path) in roots {
        let root = RegKey::predef(hive);
        let uninstall = match root.open_subkey(path) {
            Ok(key) => key,
            Err(_) => continue,
        };

        for subkey_name in uninstall.enum_keys().filter_map(Result::ok) {
            let subkey = match uninstall.open_subkey(&subkey_name) {
                Ok(key) => key,
                Err(_) => continue,
            };

            let display_name: String = match subkey.get_value("DisplayName") {
                Ok(v) => v,
                Err(_) => continue,
            };

            if display_name.trim().is_empty() {
                continue;
            }

            let system_component: u32 = subkey.get_value("SystemComponent").unwrap_or(0);
            if system_component == 1 {
                continue;
            }

            let install_path: Option<String> = subkey.get_value("InstallLocation").ok();
            let display_icon: Option<String> = subkey.get_value("DisplayIcon").ok();
            let uninstall_string: Option<String> = subkey.get_value("UninstallString").ok();
            let publisher: Option<String> = subkey.get_value("Publisher").ok();

            let exe_name = match extract_exe_name(
                display_icon.as_deref(),
                uninstall_string.as_deref(),
            ) {
                Some(name) => name,
                None => {
                    let slug = display_name
                        .chars()
                        .filter(|c| c.is_ascii_alphanumeric())
                        .take(32)
                        .collect::<String>()
                        .to_ascii_lowercase();
                    if slug.is_empty() {
                        continue;
                    }
                    format!("{slug}.exe")
                }
            };

            let category = infer_category(&display_name, publisher.as_deref());
            let is_whitelisted = is_whitelisted_exe(&exe_name);

            apps.push(DiscoveredApp {
                exe_name,
                display_name,
                install_path,
                category,
                is_whitelisted,
            });
        }
    }

    apps.sort_by(|a, b| a.display_name.to_ascii_lowercase().cmp(&b.display_name.to_ascii_lowercase()));
    apps.dedup_by(|a, b| {
        a.exe_name.eq_ignore_ascii_case(&b.exe_name)
            && a.display_name.eq_ignore_ascii_case(&b.display_name)
    });

    Ok(apps)
}

#[cfg(not(windows))]
fn scan_registry() -> Result<Vec<DiscoveredApp>, String> {
    Err("system discovery is only supported on Windows".to_string())
}

pub fn scan_and_persist(pool: &DbPool) -> Result<u32, String> {
    let discovered = scan_registry()?;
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
            "INSERT INTO installed_apps (exe_name, display_name, install_path, category, is_whitelisted)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(exe_name, display_name) DO UPDATE SET
                install_path = excluded.install_path,
                category = excluded.category,
                is_whitelisted = excluded.is_whitelisted",
            params![
                app.exe_name,
                app.display_name,
                app.install_path,
                app.category,
                whitelisted,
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
