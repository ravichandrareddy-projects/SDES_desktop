use crate::db::DbPool;
use chrono::Local;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::thread;
use sysinfo::{ProcessesToUpdate, System};

#[cfg(windows)]
use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
#[cfg(windows)]
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible,
    GetClassNameW, EnumChildWindows,
};

/// Serializable workspace state captured from the live desktop environment.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceSnapshot {
    pub id: Option<i64>,
    pub captured_at: String,
    pub open_apps: Vec<String>,
    pub open_folders: Vec<String>,
    pub open_tabs: Vec<String>,
}

struct WindowEntry {
    title: String,
    pid: u32,
}

struct ProcessSnapshot {
    exe_path: Option<String>,
    cmd_args: Vec<String>,
}

/// Captures the current environment and persists it to `workspace_snapshots`.
pub fn capture_workspace(pool: &DbPool) -> Result<String, String> {
    let mut snapshot = build_snapshot_from_environment()?;
    let id = persist_snapshot(pool, &mut snapshot)?;
    Ok(id.to_string())
}

/// Loads a snapshot and restores apps, folders, and tabs in parallel.
/// Individual launch failures are logged but do not abort the cycle.
pub fn resume_workspace(pool: &DbPool, snapshot_id: &str) -> Result<(), String> {
    let id: i64 = snapshot_id
        .trim()
        .parse()
        .map_err(|_| format!("invalid snapshot id: {snapshot_id}"))?;

    let snapshot = load_snapshot(pool, id)?;
    restore_snapshot(snapshot);
    Ok(())
}

fn build_snapshot_from_environment() -> Result<WorkspaceSnapshot, String> {
    let windows = collect_visible_windows();
    let processes = collect_process_map();

    let mut open_apps = HashSet::new();
    let mut open_folders = HashSet::new();
    let mut open_tabs = HashSet::new();

    for window in &windows {
        for url in extract_urls(&window.title) {
            open_tabs.insert(url);
        }

        if let Some(folder) = folder_from_explorer_title(&window.title) {
            if let Some(resolved) = resolve_shell_folder(&folder) {
                open_folders.insert(resolved);
            }
        }

        if let Some(folder) = folder_from_ide_title(&window.title) {
            if looks_like_directory(&folder) {
                open_folders.insert(normalize_path(&folder));
            }
        }

        for path in extract_absolute_paths(&window.title) {
            if Path::new(&path).is_dir() {
                open_folders.insert(normalize_path(&path));
            }
        }

        if let Some(proc_info) = processes.get(&window.pid) {
            if let Some(exe) = proc_info.exe_path.as_ref() {
                if should_capture_app(exe) {
                    open_apps.insert(normalize_path(exe));
                }
            }

            for arg in &proc_info.cmd_args {
                if looks_like_directory(arg) {
                    open_folders.insert(normalize_path(arg));
                }
            }
        }
    }

    for (pid, proc_info) in &processes {
        if windows.iter().any(|w| w.pid == *pid) {
            continue;
        }
        if let Some(exe) = proc_info.exe_path.as_ref() {
            if should_capture_app(exe) && is_dev_executable(exe) {
                open_apps.insert(normalize_path(exe));
            }
        }
    }

    let captured_at = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();

    Ok(WorkspaceSnapshot {
        id: None,
        captured_at,
        open_apps: sorted_vec(open_apps),
        open_folders: sorted_vec(open_folders),
        open_tabs: sorted_vec(open_tabs),
    })
}

fn persist_snapshot(pool: &DbPool, snapshot: &mut WorkspaceSnapshot) -> Result<i64, String> {
    let payload =
        serde_json::to_string(snapshot).map_err(|e| format!("serialize snapshot: {e}"))?;

    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO workspace_snapshots (captured_at, payload_json)
         VALUES (?1, ?2)",
        params![snapshot.captured_at, payload],
    )
    .map_err(|e| format!("insert workspace snapshot: {e}"))?;

    let id = conn.last_insert_rowid();
    snapshot.id = Some(id);

    if let Ok(dir) = crate::db::app_data_dir() {
        let _ = std::fs::write(dir.join("workspace_snapshot.json"), &payload);
    }

    Ok(id)
}

/// Returns the most recently captured workspace snapshot id and metadata.
pub fn get_latest_workspace_snapshot(pool: &DbPool) -> Result<Option<serde_json::Value>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let row = conn
        .query_row(
            "SELECT id, captured_at, payload_json FROM workspace_snapshots
             ORDER BY datetime(captured_at) DESC LIMIT 1",
            [],
            |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                ))
            },
        )
        .optional()
        .map_err(|e| format!("query latest snapshot: {e}"))?;

    Ok(row.map(|(id, captured_at, payload_json)| {
        serde_json::json!({
            "id": id.to_string(),
            "capturedAt": captured_at,
            "payload": serde_json::from_str::<serde_json::Value>(&payload_json).unwrap_or(serde_json::json!({})),
        })
    }))
}

fn load_snapshot(pool: &DbPool, id: i64) -> Result<WorkspaceSnapshot, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.query_row(
        "SELECT payload_json FROM workspace_snapshots WHERE id = ?1",
        [id],
        |row| {
            let payload: String = row.get(0)?;
            Ok(payload)
        },
    )
    .map_err(|e| format!("load workspace snapshot {id}: {e}"))
    .and_then(|payload| {
        serde_json::from_str(&payload).map_err(|e| format!("parse snapshot json: {e}"))
    })
}

fn restore_snapshot(snapshot: WorkspaceSnapshot) {
    let errors: Arc<Mutex<Vec<String>>> = Arc::new(Mutex::new(Vec::new()));
    let mut handles = Vec::new();

    for app in snapshot.open_apps {
        let errors = Arc::clone(&errors);
        handles.push(thread::spawn(move || {
            if let Err(err) = launch_app(&app) {
                log_restore_error(&errors, err);
            }
        }));
    }

    for folder in snapshot.open_folders {
        let errors = Arc::clone(&errors);
        handles.push(thread::spawn(move || {
            if let Err(err) = launch_folder(&folder) {
                log_restore_error(&errors, err);
            }
        }));
    }

    for url in snapshot.open_tabs {
        let errors = Arc::clone(&errors);
        handles.push(thread::spawn(move || {
            if let Err(err) = launch_url(&url) {
                log_restore_error(&errors, err);
            }
        }));
    }

    for handle in handles {
        if let Err(err) = handle.join() {
            eprintln!("[SDES Workspace] restore thread panicked: {err:?}");
        }
    }

    let failures = errors
        .lock()
        .map(|v| v.clone())
        .unwrap_or_default();
    if !failures.is_empty() {
        eprintln!(
            "[SDES Workspace] restore completed with {} failure(s):",
            failures.len()
        );
        for failure in failures {
            eprintln!("  - {failure}");
        }
    }
}

fn log_restore_error(errors: &Arc<Mutex<Vec<String>>>, message: String) {
    eprintln!("[SDES Workspace] {message}");
    if let Ok(mut list) = errors.lock() {
        list.push(message);
    }
}

fn launch_app(path: &str) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("empty application path".to_string());
    }

    let file = Path::new(trimmed);
    if !file.exists() {
        return Err(format!("application not found: {trimmed}"));
    }

    #[cfg(windows)]
    {
        Command::new(trimmed)
            .spawn()
            .map_err(|e| format!("failed to launch app {trimmed}: {e}"))?;
    }

    #[cfg(target_os = "macos")]
    {
        // On macOS, use open command
        let _ = std::process::Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("failed to open app {trimmed}: {e}"))?;
    }

    #[cfg(target_os = "linux")]
    {
        // On Linux, try to launch with xdg-open or directly
        let _ = std::process::Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("failed to open app {trimmed}: {e}"))?;
    }

    Ok(())
}

fn launch_folder(path: &str) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("empty folder path".to_string());
    }

    if !Path::new(trimmed).is_dir() {
        return Err(format!("folder not found: {trimmed}"));
    }

    #[cfg(windows)]
    {
        Command::new("explorer")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("failed to open folder {trimmed}: {e}"))?;
    }

    #[cfg(target_os = "macos")]
    {
        // On macOS, use open command
        let _ = std::process::Command::new("open")
            .arg("-R")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("failed to open folder {trimmed}: {e}"))?;
    }

    #[cfg(target_os = "linux")]
    {
        // On Linux, use xdg-open
        let _ = std::process::Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("failed to open folder {trimmed}: {e}"))?;
    }

    Ok(())
}

fn launch_url(url: &str) -> Result<(), String> {
    let trimmed = url.trim();
    if trimmed.is_empty() {
        return Err("empty url".to_string());
    }

    if !trimmed.starts_with("http://") && !trimmed.starts_with("https://") {
        return Err(format!("unsupported url scheme: {trimmed}"));
    }

    #[cfg(windows)]
    {
        Command::new("cmd")
            .args(["/C", "start", "", trimmed])
            .spawn()
            .map_err(|e| format!("failed to open url {trimmed}: {e}"))?;
    }

    #[cfg(target_os = "macos")]
    {
        // On macOS, use open command
        let _ = std::process::Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("failed to open url {trimmed}: {e}"))?;
    }

    #[cfg(target_os = "linux")]
    {
        // On Linux, use xdg-open
        let _ = std::process::Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("failed to open url {trimmed}: {e}"))?;
    }

    Ok(())
}

fn collect_visible_windows() -> Vec<WindowEntry> {
    #[cfg(windows)]
    {
        let collector = WindowCollector {
            entries: Vec::new(),
        };
        let mut collector = collector;
        unsafe {
            let _ = EnumWindows(
                Some(enum_windows_proc),
                LPARAM(&mut collector as *mut _ as isize),
            );
        }
        return collector.entries;
    }

    #[cfg(target_os = "macos")]
    {
        // macOS: use CGWindowListCopyWindowInfo to get on-screen windows
        let mut entries = Vec::new();
        
        let options = kCGWindowListOptionOnScreenOnly;
        let windows: *mut c_void = unsafe {
            CGWindowListCopyWindowInfo(options, kCGNullWindowID)
        };
        
        if !windows.is_null() {
            let count = unsafe { objc_msg_send::<id>(windows, "count") };
            
            for i in 0..count {
                let window_dict: *mut c_void = unsafe {
                    objc_msg_send::<id>(windows, "objectAtIndex:", i)
                };
                
                if window_dict.is_null() {
                    continue;
                }
                
                // Get the title
                let title: String = unsafe {
                    let key = "kCGWindowOwnerName\0" as *const u8 as *const c_void;
                    let value: *mut c_void = objc_msg_send(window_dict, "objectForKey:", key);
                    if !value.is_null() {
                        let string: id = unsafe { *(value as *const id) };
                        let mut buffer = [0u8; 256];
                        if CFStringGetCString(string, &mut buffer, buffer.len(), 4 /* NSUTF8StringEncoding */) {
                            String::from_utf8_lossy(&buffer).trim().to_string()
                        } else {
                            String::new()
                        }
                    } else {
                        String::new()
                    }
                };
                
                // Get the PID
                let pid: u32 = unsafe {
                    let key = "kCGWindowOwnerPID\0" as *const u8 as *const c_void;
                    let value: *mut c_void = objc_msg_send(window_dict, "objectForKey:", key);
                    if !value.is_null() {
                        let number: id = unsafe { *(value as *const id) };
                        let pid_val: i64 = unsafe { objc_msg_send(number, "integerValue") };
                        pid_val as u32
                    } else {
                        0
                    }
                };
                
                if !title.is_empty() && pid > 0 {
                    entries.push(WindowEntry {
                        title,
                        pid,
                    });
                }
            }
        }
        
        // Release
        unsafe { CFRelease(windows) };
        
        entries
    }

    #[cfg(target_os = "linux")]
    {
        // Linux: try xlsclients first
        let mut entries = Vec::new();
        
        let output = std::process::Command::new("xlsclients")
            .args(["-tree"])
            .output();
        
        if let Ok(output) = &output {
            let stdout = String::from_utf8_lossy(&output.stdout);
            for line in stdout.lines() {
                let parts: Vec<&str> = line.split_whitespace().collect();
                if parts.len() >= 2 {
                    if let Some(pid_str) = parts.get(1) {
                        if let Ok(pid) = pid_str.parse::<u32>() {
                            if pid > 4 {
                                // Try to get the window title from /proc
                                let cmdline_path = format!("/proc/{}/cmdline", pid_str);
                                if let Ok(cmdline) = std::fs::read_to_string(&cmdline_path) {
                                    let title = cmdline
                                        .splitn(2, '\0')
                                        .next()
                                        .unwrap_or("")
                                        .to_string();
                                    if !title.is_empty() {
                                        entries.push(WindowEntry {
                                            title,
                                            pid,
                                        });
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } else {
            // xlsclients not available, try /proc-based approach
            if let Ok(entries_dir) = std::fs::read_dir("/proc") {
                for entry in entries_dir.flatten() {
                    let name = entry.file_name();
                    let name_str = match name.to_str() {
                        Some(s) => s,
                        None => continue,
                    };
                    
                    if !name_str.parse::<u64>().is_ok() {
                        continue;
                    }
                    
                    let pid = name_str.parse::<u32>().unwrap_or(0);
                    if pid == 0 || pid <= 4 {
                        continue;
                    }
                    
                    let cmdline_path = format!("/proc/{}/cmdline", name_str);
                    if let Ok(cmdline) = std::fs::read_to_string(&cmdline_path) {
                        let title = cmdline
                            .splitn(2, '\0')
                            .next()
                            .unwrap_or("")
                            .to_string();
                        if !title.is_empty() {
                            entries.push(WindowEntry {
                                title,
                                pid,
                            });
                        }
                    }
                }
            }
        }
        
        entries
    }
}

#[cfg(windows)]
struct WindowCollector {
    entries: Vec<WindowEntry>,
}

#[cfg(windows)]
unsafe fn get_class_name(hwnd: HWND) -> String {
    let mut class_name = [0u16; 256];
    let len = GetClassNameW(hwnd, &mut class_name);
    if len > 0 {
        String::from_utf16_lossy(&class_name[..len as usize])
    } else {
        String::new()
    }
}

#[cfg(windows)]
unsafe fn get_uwp_real_pid(hwnd: HWND, parent_pid: u32) -> u32 {
    struct ChildCollector {
        parent_pid: u32,
        child_pid: u32,
    }

    unsafe extern "system" fn enum_child_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        unsafe {
            let collector = &mut *(lparam.0 as *mut ChildCollector);
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid != 0 && pid != collector.parent_pid {
                collector.child_pid = pid;
                return BOOL(0); // Stop enumerating
            }
            BOOL(1)
        }
    }

    let mut collector = ChildCollector {
        parent_pid,
        child_pid: parent_pid,
    };

    let _ = EnumChildWindows(
        hwnd,
        Some(enum_child_proc),
        LPARAM(&mut collector as *mut _ as isize),
    );

    collector.child_pid
}

#[cfg(windows)]
unsafe extern "system" fn enum_windows_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
    unsafe {
        let collector = &mut *(lparam.0 as *mut WindowCollector);
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }

        let mut buffer = [0u16; 1024];
        let len = GetWindowTextW(hwnd, &mut buffer);
        if len <= 0 {
            return BOOL(1);
        }

        let title = String::from_utf16_lossy(&buffer[..len as usize]);
        if title.trim().is_empty() {
            return BOOL(1);
        }

        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid != 0 {
            let class_name = get_class_name(hwnd);
            if class_name == "ApplicationFrameWindow" {
                pid = get_uwp_real_pid(hwnd, pid);
            }
        }

        collector.entries.push(WindowEntry { title, pid });
        BOOL(1)
    }
}

fn collect_process_map() -> std::collections::HashMap<u32, ProcessSnapshot> {
    let mut system = System::new();
    system.refresh_processes(ProcessesToUpdate::All, true);

    let own_pid = sysinfo::get_current_pid()
        .map(|p| p.as_u32())
        .unwrap_or(0);

    let mut map = std::collections::HashMap::new();
    for (pid, process) in system.processes() {
        let pid_u32 = pid.as_u32();
        if pid_u32 == own_pid || pid_u32 <= 4 {
            continue;
        }

        let exe_path = process.exe().map(|p| p.to_string_lossy().into_owned());
        let cmd_args = process
            .cmd()
            .iter()
            .filter_map(|arg| arg.to_str().map(str::to_string))
            .collect::<Vec<_>>();

        map.insert(
            pid_u32,
            ProcessSnapshot { exe_path, cmd_args },
        );
    }

    map
}

fn should_capture_app(exe_path: &str) -> bool {
    let name = Path::new(exe_path)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(exe_path)
        .to_ascii_lowercase();

    if is_system_process(&name) {
        return false;
    }

    !name.is_empty()
}

fn is_system_process(name: &str) -> bool {
    matches!(
        name,
        "dwm.exe"
            | "csrss.exe"
            | "winlogon.exe"
            | "services.exe"
            | "lsass.exe"
            | "smss.exe"
            | "sihost.exe"
            | "taskhostw.exe"
            | "runtimebroker.exe"
            | "searchhost.exe"
            | "startmenuexperiencehost.exe"
            | "shellexperiencehost.exe"
            | "systemsettings.exe"
            | "securityhealthsystray.exe"
            | "conhost.exe"
            | "fontdrvhost.exe"
            | "audiodg.exe"
            | "wininit.exe"
            | "spoolsv.exe"
            | "svchost.exe"
            | "dllhost.exe"
            | "ctfmon.exe"
            | "searchindexer.exe"
            | "securityhealthservice.exe"
            | "msmpeng.exe"
            | "nissrv.exe"
            | "tauri-app.exe"
            | "sdes_v3.exe"
            | "system"
            | "registry"
            | "idle"
    )
}

fn is_dev_executable(exe_path: &str) -> bool {
    let name = Path::new(exe_path)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    matches!(
        name.as_str(),
        "code.exe"
            | "devenv.exe"
            | "idea64.exe"
            | "webstorm64.exe"
            | "pycharm64.exe"
            | "pycharm.exe"
            | "rider64.exe"
            | "goland64.exe"
            | "clion64.exe"
            | "notepad++.exe"
            | "windowsterminal.exe"
            | "wt.exe"
            | "powershell.exe"
            | "pwsh.exe"
            | "cmd.exe"
            | "msedge.exe"
            | "chrome.exe"
            | "firefox.exe"
    )
}

fn folder_from_explorer_title(title: &str) -> Option<String> {
    title
        .strip_suffix(" - File Explorer")
        .or_else(|| title.strip_suffix(" - Windows Explorer"))
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

fn folder_from_ide_title(title: &str) -> Option<String> {
    for suffix in [
        " - Visual Studio Code",
        " - Visual Studio",
        " - Cursor",
        " - Windsurf",
    ] {
        if let Some(prefix) = title.strip_suffix(suffix) {
            let candidate = prefix
                .rsplit(" - ")
                .next()
                .unwrap_or(prefix)
                .trim();
            if looks_like_directory(candidate) {
                return Some(candidate.to_string());
            }
        }
    }
    None
}

fn resolve_shell_folder(label: &str) -> Option<String> {
    let trimmed = label.trim();
    if trimmed.is_empty() {
        return None;
    }

    let direct = PathBuf::from(trimmed);
    if direct.is_dir() {
        return Some(normalize_path(trimmed));
    }

    let userprofile = std::env::var("USERPROFILE").ok()?;
    let known = [
        ("Desktop", format!(r"{userprofile}\Desktop")),
        ("Documents", format!(r"{userprofile}\Documents")),
        ("Downloads", format!(r"{userprofile}\Downloads")),
        ("Pictures", format!(r"{userprofile}\Pictures")),
        ("Music", format!(r"{userprofile}\Music")),
        ("Videos", format!(r"{userprofile}\Videos")),
        (
            "This PC",
            userprofile.clone(),
        ),
        ("Home", userprofile.clone()),
    ];

    for (name, path) in known {
        if trimmed.eq_ignore_ascii_case(name) {
            return Some(path);
        }
    }

    None
}

fn extract_absolute_paths(text: &str) -> Vec<String> {
    let mut paths = Vec::new();
    let bytes = text.as_bytes();
    let mut idx = 0;

    while idx + 2 < bytes.len() {
        if bytes[idx].is_ascii_alphabetic() && bytes[idx + 1] == b':' && bytes[idx + 2] == b'\\' {
            let start = idx;
            idx += 3;
            while idx < bytes.len() {
                let ch = bytes[idx];
                if ch.is_ascii_alphanumeric() || matches!(ch, b'\\' | b'/' | b' ' | b'.' | b'_' | b'-' | b'(' | b')')
                {
                    idx += 1;
                } else {
                    break;
                }
            }
            let slice = &text[start..idx];
            let cleaned = slice.trim().trim_end_matches([' ', '-', '–', '|']);
            if !cleaned.is_empty() {
                paths.push(cleaned.to_string());
            }
        } else {
            idx += 1;
        }
    }

    paths
}

fn extract_urls(text: &str) -> Vec<String> {
    let mut urls = Vec::new();
    for scheme in ["https://", "http://"] {
        let mut search = text;
        while let Some(idx) = search.find(scheme) {
            let rest = &search[idx..];
            let end = rest
                .find(|c: char| c.is_whitespace())
                .unwrap_or(rest.len());
            urls.push(rest[..end].to_string());
            search = &rest[end..];
        }
    }
    urls
}

fn looks_like_directory(value: &str) -> bool {
    let trimmed = value.trim().trim_matches('"');
    if trimmed.len() < 3 {
        return false;
    }

    let path = Path::new(trimmed);
    if path.is_dir() {
        return true;
    }

    let bytes = trimmed.as_bytes();
    bytes.len() >= 3
        && bytes[0].is_ascii_alphabetic()
        && bytes[1] == b':'
        && bytes[2] == b'\\'
}

fn normalize_path(value: &str) -> String {
    value.trim().trim_matches('"').replace('/', "\\")
}

fn sorted_vec(set: HashSet<String>) -> Vec<String> {
    let mut items: Vec<String> = set.into_iter().collect();
    items.sort_by(|a, b| a.to_ascii_lowercase().cmp(&b.to_ascii_lowercase()));
    items
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_urls_from_title() {
        let urls = extract_urls("MDN https://developer.mozilla.org/en-US/docs/Web");
        assert_eq!(urls, vec!["https://developer.mozilla.org/en-US/docs/Web"]);
    }

    #[test]
    fn parses_explorer_title() {
        assert_eq!(
            folder_from_explorer_title("Downloads - File Explorer"),
            Some("Downloads".to_string())
        );
    }

    #[test]
    fn extracts_drive_paths() {
        let paths = extract_absolute_paths(r"Editing C:\Projects\SDES\src\main.rs - App");
        assert!(paths.iter().any(|p| p.contains(r"C:\Projects\SDES")));
    }
}
