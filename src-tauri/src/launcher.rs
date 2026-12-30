use crate::db::DbPool;
use std::collections::HashSet;
use std::path::{Component, Path};
use std::process::Command;
use sysinfo::{ProcessesToUpdate, System};
use url::Url;

/// Known safe system/productivity executable basenames that can be launched by short name.
const SAFE_SHORT_EXECUTABLES: &[&str] = &[
    "notepad.exe",
    "notepad",
    "notepad++.exe",
    "cmd.exe",
    "cmd",
    "wt.exe",
    "windowsterminal.exe",
    "powershell.exe",
    "pwsh.exe",
    "calc.exe",
    "explorer.exe",
    "code",
    "code.exe",
    "code.cmd",
    "python.exe",
    "python3",
    "python3.exe",
    "pythonw.exe",
    "idle.exe",
    "pycharm64.exe",
    "pycharm.exe",
    "pycharm",
    "idea",
    "chrome.exe",
    "google-chrome",
    "google-chrome-stable",
    "chromium",
    "chromium-browser",
    "msedge.exe",
    "msedge",
    "microsoft-edge",
    "firefox.exe",
    "firefox",
    "brave.exe",
    "brave-browser",
    "sumatrapdf.exe",
    "acrobat.exe",
    "gnome-terminal",
    "kgx",
    "konsole",
    "kitty",
    "alacritty",
    "xfce4-terminal",
    "gnome-text-editor",
    "gedit",
    "kate",
    "mousepad",
    "gnome-calculator",
    "libreoffice",
    "nautilus",
    "dolphin",
    "thunar",
    "nemo",
    "evince",
    "okular",
    "obsidian",
    "vlc",
];

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchLaunchReport {
    pub launched: usize,
    pub skipped_running: usize,
    pub launched_labels: Vec<String>,
    pub failures: Vec<String>,
}

/// Strictly validates that `raw` is a syntactically valid `http://` or `https://` URL
/// without control characters or whitespace injection.
pub fn validate_http_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("empty url".to_string());
    }
    if trimmed.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return Err("url contains invalid whitespace or control characters".to_string());
    }

    let candidate = if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        trimmed.to_string()
    } else if !trimmed.contains("://") && trimmed.contains('.') {
        format!("https://{trimmed}")
    } else {
        return Err(format!("unsupported url scheme: {trimmed}"));
    };

    let parsed = Url::parse(&candidate).map_err(|e| format!("invalid url: {e}"))?;
    match parsed.scheme() {
        "http" | "https" if parsed.host_str().is_some() => Ok(parsed.to_string()),
        scheme => Err(format!("unsupported url scheme: {scheme}")),
    }
}

fn reject_unsafe_path_tokens(trimmed: &str) -> Result<(), String> {
    if trimmed.is_empty() {
        return Err("empty resource path".to_string());
    }
    if trimmed.chars().any(|c| c.is_control()) {
        return Err("resource contains invalid control characters".to_string());
    }
    if trimmed.contains("..") {
        let p = Path::new(trimmed);
        if p.components().any(|c| matches!(c, Component::ParentDir)) {
            return Err("parent directory traversal ('..') is not allowed".to_string());
        }
    }
    Ok(())
}

/// Opens a validated `http`/`https` URL via OS shell API without invoking `cmd.exe`.
pub fn launch_url_safe(raw: &str) -> Result<(), String> {
    let clean = validate_http_url(raw)?;

    #[cfg(windows)]
    {
        shell_open_windows(&clean)?;
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&clean)
            .spawn()
            .map_err(|e| format!("failed to open url {clean}: {e}"))?;
    }

    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(&clean)
            .spawn()
            .map_err(|e| format!("failed to open url {clean}: {e}"))?;
    }

    Ok(())
}

/// Opens an existing directory, auto-creating SDOES's managed subfolder under Documents when appropriate.
pub fn launch_folder_safe(raw: &str) -> Result<(), String> {
    let trimmed = raw.trim().trim_matches('"');
    reject_unsafe_path_tokens(trimmed)?;

    let path = Path::new(trimmed);
    if !path.exists() && is_sdes_managed_docs_dir(path) {
        let _ = std::fs::create_dir_all(path);
    }
    if !path.is_dir() {
        return Err(format!("folder not found: {trimmed}"));
    }

    #[cfg(windows)]
    {
        Command::new("explorer.exe")
            .arg(path)
            .spawn()
            .map_err(|e| format!("failed to open folder {trimmed}: {e}"))?;
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(path)
            .spawn()
            .map_err(|e| format!("failed to open folder {trimmed}: {e}"))?;
    }

    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(path)
            .spawn()
            .map_err(|e| format!("failed to open folder {trimmed}: {e}"))?;
    }

    Ok(())
}

fn is_sdes_managed_docs_dir(path: &Path) -> bool {
    let Some(docs) = dirs::document_dir() else {
        return false;
    };
    path.starts_with(docs.join("SDOES"))
}

fn lookup_installed_app_path(pool: Option<&DbPool>, query: &str) -> Option<String> {
    let pool = pool?;
    let conn = pool.get().ok()?;
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return None;
    }

    let exact: Option<String> = conn
        .query_row(
            "SELECT install_path
             FROM installed_apps
             WHERE (LOWER(exe_name) = LOWER(?1) OR LOWER(display_name) = LOWER(?1))
               AND install_path IS NOT NULL
             LIMIT 1",
            [trimmed],
            |row| row.get(0),
        )
        .ok();

    exact.filter(|p| Path::new(p.trim()).exists())
}

fn is_allowed_short_executable(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    if SAFE_SHORT_EXECUTABLES.iter().any(|s| *s == lower) {
        return true;
    }
    false
}

/// Safely launches an application path, known safe binary name, or document.
pub fn launch_app_safe(pool: Option<&DbPool>, raw: &str) -> Result<(), String> {
    let trimmed = raw.trim().trim_matches('"');
    reject_unsafe_path_tokens(trimmed)?;

    // Reject shell chaining metacharacters in executable targets
    if trimmed.chars().any(|c| matches!(c, '&' | '|' | ';' | '>' | '<' | '`' | '\n' | '\r')) {
        return Err("application target contains disallowed shell characters".to_string());
    }

    let resolved = lookup_installed_app_path(pool, trimmed).unwrap_or_else(|| trimmed.to_string());

    #[cfg(target_os = "linux")]
    if let Some(flatpak_id) = resolved.strip_prefix("flatpak:") {
        let id = flatpak_id.trim();
        let valid_id = !id.is_empty()
            && id.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'));
        if !valid_id {
            return Err(format!("invalid flatpak app id: {id}"));
        }
        Command::new("flatpak")
            .args(["run", id])
            .spawn()
            .map_err(|e| format!("failed to launch flatpak '{id}': {e}"))?;
        return Ok(());
    }

    let path = Path::new(&resolved);

    if path.is_dir() {
        return launch_folder_safe(&resolved);
    }

    if path.is_file() {
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();

        #[cfg(windows)]
        {
            // Executables spawn directly without cmd; documents open via ShellExecuteW
            if ext == "exe" {
                Command::new(path)
                    .spawn()
                    .map_err(|e| format!("failed to launch '{resolved}': {e}"))?;
            } else if matches!(ext.as_str(), "lnk" | "pdf" | "txt" | "md" | "html" | "py" | "ipynb") {
                shell_open_windows(&resolved)?;
            } else {
                return Err(format!("unsupported file extension '.{ext}' for direct launch"));
            }
        }

        #[cfg(target_os = "macos")]
        {
            let _ = ext;
            Command::new("open")
                .arg(path)
                .spawn()
                .map_err(|e| format!("failed to launch '{resolved}': {e}"))?;
        }

        #[cfg(target_os = "linux")]
        {
            if ext == "desktop" {
                if let Some(desktop_id) = path.file_name().and_then(|n| n.to_str()) {
                    if Command::new("gtk-launch").arg(desktop_id).spawn().is_ok() {
                        return Ok(());
                    }
                }
            }
            use std::os::unix::fs::PermissionsExt;
            let is_exec = std::fs::metadata(path)
                .map(|m| m.permissions().mode() & 0o111 != 0)
                .unwrap_or(false);
            if is_exec && !matches!(ext.as_str(), "pdf" | "txt" | "md" | "html" | "htm") {
                Command::new(path)
                    .spawn()
                    .map_err(|e| format!("failed to launch '{resolved}': {e}"))?;
            } else {
                Command::new("xdg-open")
                    .arg(path)
                    .spawn()
                    .map_err(|e| format!("failed to open '{resolved}': {e}"))?;
            }
        }

        return Ok(());
    }

    // Bare short name on PATH (no directory separators)
    if !resolved.contains('\\') && !resolved.contains('/') && is_allowed_short_executable(&resolved) {
        Command::new(&resolved)
            .spawn()
            .map_err(|e| format!("failed to launch '{resolved}': {e}"))?;
        return Ok(());
    }

    Err(format!("application target not found or not permitted: {trimmed}"))
}

#[cfg(windows)]
fn shell_open_windows(target: &str) -> Result<(), String> {
    use windows::core::{w, PCWSTR};
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    let wide: Vec<u16> = target.encode_utf16().chain(std::iter::once(0)).collect();
    let result = unsafe {
        ShellExecuteW(
            None,
            w!("open"),
            PCWSTR(wide.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            SW_SHOWNORMAL,
        )
    };
    if (result.0 as isize) <= 32 {
        return Err(format!("ShellExecuteW failed with code {}", result.0 as isize));
    }
    Ok(())
}

/// Converts legacy topic slugs (`learning_domain`) or domain shortcuts into clean launchable URLs.
pub fn resolve_resource_url(resource_type: &str, resource_value: &str) -> Option<String> {
    let rtype = resource_type.trim().to_ascii_lowercase();
    let val = resource_value.trim();
    if val.starts_with("http://") || val.starts_with("https://") {
        return validate_http_url(val).ok();
    }

    if rtype == "learning_domain" {
        let lower = val.to_ascii_lowercase();
        let url = match lower.as_str() {
            "python-standard-library" => "https://docs.python.org/3/library/".to_string(),
            "engineering-management" => "https://www.google.com/search?q=engineering+management+best+practices".to_string(),
            "data-structures-algorithms" => "https://leetcode.com/problemset/".to_string(),
            "machine-learning" => "https://scikit-learn.org/stable/user_guide.html".to_string(),
            "web-development" => "https://developer.mozilla.org/en-US/docs/Learn".to_string(),
            other => format!("https://www.google.com/search?q={}", other.replace('-', "+")),
        };
        return Some(url);
    }

    if matches!(
        rtype.as_str(),
        "website" | "url" | "documentation" | "youtube" | "video" | "github" | "stackoverflow"
    ) {
        let lower = val.to_ascii_lowercase();
        let url = match lower.as_str() {
            "yt" | "youtube" => "https://www.youtube.com/".to_string(),
            "google" => "https://www.google.com/".to_string(),
            "github" => "https://github.com/".to_string(),
            "stackoverflow" => "https://stackoverflow.com/".to_string(),
            "jupyter" => "https://jupyter.org/try".to_string(),
            _ => val.to_string(),
        };
        return validate_http_url(&url).ok();
    }

    None
}

pub fn launch_resource_item(
    pool: Option<&DbPool>,
    resource_type: &str,
    resource_value: &str,
) -> Result<(), String> {
    let rtype = resource_type.trim().to_ascii_lowercase();
    let val = resource_value.trim();
    if val.is_empty() {
        return Err("resource_value is empty".to_string());
    }

    if let Some(url) = resolve_resource_url(&rtype, val) {
        return launch_url_safe(&url);
    }

    if matches!(rtype.as_str(), "book_folder" | "documentation_folder" | "folder") {
        return launch_folder_safe(val);
    }

    launch_app_safe(pool, val)
}

fn running_process_names_lower() -> HashSet<String> {
    let mut sys = System::new();
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        sysinfo::ProcessRefreshKind::nothing(),
    );
    sys.processes()
        .values()
        .filter_map(|p| p.name().to_str().map(|s| s.to_ascii_lowercase()))
        .collect()
}

fn target_exe_name_lower(val: &str) -> String {
    Path::new(val.trim().trim_matches('"'))
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(val.trim())
        .to_ascii_lowercase()
}

/// Launches all given `(resource_type, resource_value)` resources in parallel threads.
pub fn launch_resources_batch(
    pool: Option<&DbPool>,
    items: Vec<(String, String)>,
    skip_running_apps: bool,
) -> BatchLaunchReport {
    let running = if skip_running_apps {
        running_process_names_lower()
    } else {
        HashSet::new()
    };

    let mut deduped: Vec<(String, String)> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    let mut skipped_running = 0usize;

    for (rtype, val) in items {
        let key = resolve_resource_url(&rtype, &val)
            .unwrap_or_else(|| val.trim().to_ascii_lowercase());
        if key.is_empty() || !seen.insert(key) {
            continue;
        }
        let is_url = resolve_resource_url(&rtype, &val).is_some();
        let is_folder = matches!(
            rtype.to_ascii_lowercase().as_str(),
            "book_folder" | "documentation_folder" | "folder"
        ) || Path::new(val.trim()).is_dir();

        if skip_running_apps && !is_url && !is_folder {
            let exe = target_exe_name_lower(&val);
            let bare = exe.strip_suffix(".exe").unwrap_or(&exe);
            if running.contains(&exe) || running.contains(&format!("{bare}.exe")) {
                skipped_running += 1;
                continue;
            }
        }
        deduped.push((rtype, val));
    }

    let pool_ref = pool.cloned();
    let results: Vec<(String, Result<(), String>)> = std::thread::scope(|s| {
        let handles: Vec<_> = deduped
            .into_iter()
            .map(|(rtype, val)| {
                let pool_clone = pool_ref.clone();
                s.spawn(move || {
                    let res = launch_resource_item(pool_clone.as_ref(), &rtype, &val);
                    (val, res)
                })
            })
            .collect();
        handles
            .into_iter()
            .map(|h| match h.join() {
                Ok(pair) => pair,
                Err(_) => ("unknown".to_string(), Err("launch thread panicked".to_string())),
            })
            .collect()
    });

    let mut launched_labels = Vec::new();
    let mut failures = Vec::new();
    for (val, res) in results {
        match res {
            Ok(()) => launched_labels.push(val),
            Err(err) => failures.push(format!("{val}: {err}")),
        }
    }

    BatchLaunchReport {
        launched: launched_labels.len(),
        skipped_running,
        launched_labels,
        failures,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_dangerous_url_schemes_and_injections() {
        assert!(validate_http_url("javascript:alert(1)").is_err());
        assert!(validate_http_url("file:///C:/Windows/System32/cmd.exe").is_err());
        assert!(validate_http_url("https://example.com\n&calc.exe").is_err());
        assert!(validate_http_url("https://www.youtube.com/watch?v=abc&t=10s").is_ok());
    }

    #[test]
    fn rejects_parent_traversal_and_shell_metacharacters() {
        assert!(launch_app_safe(None, r"..\..\Windows\System32\cmd.exe").is_err());
        assert!(launch_app_safe(None, "notepad.exe & calc.exe").is_err());
    }

    #[test]
    fn resolves_learning_domain_to_https_url() {
        let url = resolve_resource_url("learning_domain", "python-standard-library").unwrap();
        assert!(url.starts_with("https://docs.python.org/"));
    }
}
