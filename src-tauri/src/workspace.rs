use crate::db::DbPool;
use crate::launcher;
use chrono::Local;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread;
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceResumeReport {
    pub apps_launched: usize,
    pub folders_launched: usize,
    pub tabs_launched: usize,
    pub failures: Vec<String>,
    pub message: String,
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

/// Captures live state only when non-empty and changed relative to the latest saved snapshot.
pub fn capture_workspace_if_meaningful(pool: &DbPool) -> Result<Option<String>, String> {
    let mut snapshot = build_snapshot_from_environment()?;
    if snapshot.open_apps.is_empty()
        && snapshot.open_folders.is_empty()
        && snapshot.open_tabs.is_empty()
    {
        return Ok(None);
    }

    if let Ok(Some(prev)) = load_latest_workspace_snapshot(pool) {
        if prev.open_apps == snapshot.open_apps
            && prev.open_folders == snapshot.open_folders
            && prev.open_tabs == snapshot.open_tabs
        {
            return Ok(None);
        }
    }

    let id = persist_snapshot(pool, &mut snapshot)?;
    Ok(Some(id.to_string()))
}

/// Spawns a periodic background snapshotter so pre-restart state survives sudden OS reboots.
pub fn spawn_workspace_autosave(pool: DbPool) {
    tauri::async_runtime::spawn(async move {
        // Wait at boot so the user has time to inspect / click "Resume Workspace" before any overwrite.
        tokio::time::sleep(std::time::Duration::from_secs(90)).await;
        let interval_secs = if crate::telemetry::is_low_end_device() { 120 } else { 60 };
        loop {
            let p = pool.clone();
            let _ = tauri::async_runtime::spawn_blocking(move || {
                if let Err(err) = capture_workspace_if_meaningful(&p) {
                    eprintln!("[SDOES Workspace] autosave failed: {err}");
                }
            })
            .await;
            tokio::time::sleep(std::time::Duration::from_secs(interval_secs)).await;
        }
    });
}

/// Loads a snapshot and restores apps, folders, and tabs in parallel, returning counts.
pub fn resume_workspace_detailed(
    pool: &DbPool,
    snapshot_id: &str,
) -> Result<WorkspaceResumeReport, String> {
    let id: i64 = snapshot_id
        .trim()
        .parse()
        .map_err(|_| format!("invalid snapshot id: {snapshot_id}"))?;

    let snapshot = load_snapshot(pool, id)?;
    Ok(restore_snapshot(pool, snapshot))
}

fn insert_unique_app(open_apps_by_key: &mut std::collections::HashMap<String, String>, exe: &str) {
    if !should_capture_app(exe) {
        return;
    }
    let key = crate::process_policy::process_key(exe);
    if key.is_empty() {
        return;
    }
    open_apps_by_key
        .entry(key)
        .or_insert_with(|| normalize_path(exe));
}

fn sanitize_snapshot(mut snap: WorkspaceSnapshot) -> WorkspaceSnapshot {
    let mut apps_by_key = std::collections::HashMap::new();
    for app in &snap.open_apps {
        let restored = restore_native_path(app);
        insert_unique_app(&mut apps_by_key, &restored);
    }
    snap.open_apps = sorted_vec(apps_by_key.into_values().collect());

    let mut clean_folders = HashSet::new();
    for folder in &snap.open_folders {
        let restored = restore_native_path(folder);
        if should_capture_folder(&restored) {
            clean_folders.insert(restored);
        }
    }
    snap.open_folders = sorted_vec(clean_folders);
    snap
}

fn build_snapshot_from_environment() -> Result<WorkspaceSnapshot, String> {
    let windows = collect_visible_windows();
    let processes = collect_process_map();

    let mut open_apps_by_key: std::collections::HashMap<String, String> =
        std::collections::HashMap::new();
    let mut open_folders = HashSet::new();
    let mut open_tabs = HashSet::new();

    for window in &windows {
        for url in extract_urls(&window.title) {
            open_tabs.insert(url);
        }

        if let Some(folder) = folder_from_explorer_title(&window.title) {
            if let Some(resolved) = resolve_shell_folder(&folder) {
                if should_capture_folder(&resolved) {
                    open_folders.insert(resolved);
                }
            }
        }

        if let Some(folder) = folder_from_ide_title(&window.title) {
            if looks_like_directory(&folder) && should_capture_folder(&folder) {
                open_folders.insert(normalize_path(&folder));
            }
        }

        for path in extract_absolute_paths(&window.title) {
            if Path::new(&path).is_dir() && should_capture_folder(&path) {
                open_folders.insert(normalize_path(&path));
            }
        }

        if let Some(proc_info) = processes.get(&window.pid) {
            if let Some(exe) = proc_info.exe_path.as_ref() {
                insert_unique_app(&mut open_apps_by_key, exe);
            }

            for arg in &proc_info.cmd_args {
                if looks_like_directory(arg) && should_capture_folder(arg) {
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
            if is_dev_executable(exe) {
                insert_unique_app(&mut open_apps_by_key, exe);
            }
        }
    }

    // Include live open browser tab URLs reported by the companion browser extension.
    for url in crate::web_enforcer::get_active_browser_tabs() {
        open_tabs.insert(url);
    }

    let captured_at = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();

    Ok(WorkspaceSnapshot {
        id: None,
        captured_at,
        open_apps: sorted_vec(open_apps_by_key.into_values().collect()),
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

    let _ = conn.execute(
        "DELETE FROM workspace_snapshots
         WHERE id NOT IN (
             SELECT id FROM workspace_snapshots
             ORDER BY datetime(captured_at) DESC, id DESC
             LIMIT 25
         )",
        [],
    );

    if let Ok(dir) = crate::db::app_data_dir() {
        let _ = std::fs::write(dir.join("workspace_snapshot.json"), &payload);
    }

    Ok(id)
}

/// Returns the most recently captured parsed workspace snapshot, if any.
pub fn load_latest_workspace_snapshot(pool: &DbPool) -> Result<Option<WorkspaceSnapshot>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let row = conn
        .query_row(
            "SELECT id, captured_at, payload_json FROM workspace_snapshots
             ORDER BY datetime(captured_at) DESC, id DESC LIMIT 1",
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
        .map_err(|e| format!("query latest parsed snapshot: {e}"))?;

    Ok(row.and_then(|(id, captured_at, payload_json)| {
        serde_json::from_str::<WorkspaceSnapshot>(&payload_json)
            .ok()
            .map(|mut s| {
                s.id = Some(id);
                s.captured_at = captured_at;
                sanitize_snapshot(s)
            })
    }))
}

/// Returns the most recently captured workspace snapshot id and metadata.
pub fn get_latest_workspace_snapshot(pool: &DbPool) -> Result<Option<serde_json::Value>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let row = conn
        .query_row(
            "SELECT id, captured_at, payload_json FROM workspace_snapshots
             ORDER BY datetime(captured_at) DESC, id DESC LIMIT 1",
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

fn is_browser_exe_path(path: &str) -> bool {
    let name = Path::new(path)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    matches!(
        name.as_str(),
        "chrome.exe" | "msedge.exe" | "firefox.exe" | "brave.exe" | "opera.exe" | "vivaldi.exe"
    )
}

fn restore_snapshot(pool: &DbPool, snapshot: WorkspaceSnapshot) -> WorkspaceResumeReport {
    let errors: Arc<Mutex<Vec<String>>> = Arc::new(Mutex::new(Vec::new()));
    let apps_ok = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let folders_ok = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let tabs_ok = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let mut handles = Vec::new();
    let has_saved_tabs = !snapshot.open_tabs.is_empty();

    for app in snapshot.open_apps {
        // Avoid launching a duplicate blank browser if explicit saved tab URLs will already open in the browser.
        if has_saved_tabs && is_browser_exe_path(&app) {
            continue;
        }
        let errors = Arc::clone(&errors);
        let pool_clone = pool.clone();
        let apps_ok = Arc::clone(&apps_ok);
        handles.push(thread::spawn(move || {
            match launcher::launch_app_safe(Some(&pool_clone), &app) {
                Ok(()) => {
                    apps_ok.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                }
                Err(err) => log_restore_error(&errors, err),
            }
        }));
    }

    for folder in snapshot.open_folders {
        let errors = Arc::clone(&errors);
        let folders_ok = Arc::clone(&folders_ok);
        handles.push(thread::spawn(move || {
            match launcher::launch_folder_safe(&folder) {
                Ok(()) => {
                    folders_ok.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                }
                Err(err) => log_restore_error(&errors, err),
            }
        }));
    }

    for url in snapshot.open_tabs {
        let errors = Arc::clone(&errors);
        let tabs_ok = Arc::clone(&tabs_ok);
        handles.push(thread::spawn(move || {
            match launcher::launch_url_safe(&url) {
                Ok(()) => {
                    tabs_ok.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                }
                Err(err) => log_restore_error(&errors, err),
            }
        }));
    }

    for handle in handles {
        if let Err(err) = handle.join() {
            eprintln!("[SDOES Workspace] restore thread panicked: {err:?}");
        }
    }

    let failures = errors
        .lock()
        .map(|v| v.clone())
        .unwrap_or_default();
    if !failures.is_empty() {
        eprintln!(
            "[SDOES Workspace] restore completed with {} failure(s):",
            failures.len()
        );
        for failure in &failures {
            eprintln!("  - {failure}");
        }
    }

    let a = apps_ok.load(std::sync::atomic::Ordering::Relaxed);
    let f = folders_ok.load(std::sync::atomic::Ordering::Relaxed);
    let t = tabs_ok.load(std::sync::atomic::Ordering::Relaxed);
    let message = format!("Restored {a} app(s), {f} folder(s), and {t} browser tab(s).");

    WorkspaceResumeReport {
        apps_launched: a,
        folders_launched: f,
        tabs_launched: t,
        failures,
        message,
    }
}

fn log_restore_error(errors: &Arc<Mutex<Vec<String>>>, message: String) {
    eprintln!("[SDOES Workspace] {message}");
    if let Ok(mut list) = errors.lock() {
        list.push(message);
    }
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
        // macOS: every running app bundle (…/Name.app/Contents/MacOS/…) counts as an open window.
        // Uses sysinfo only — no private CoreGraphics/Objective-C calls, no extra permissions.
        let mut entries = Vec::new();
        let mut sys = System::new();
        sys.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing().with_exe(UpdateKind::OnlyIfNotSet),
        );
        for (pid, proc_) in sys.processes() {
            let Some(exe) = proc_.exe().and_then(|p| p.to_str()) else { continue };
            let Some(idx) = exe.find(".app/Contents/MacOS/") else { continue };
            let bundle = &exe[..idx];
            let name = bundle.rsplit('/').next().unwrap_or(bundle).to_string();
            if name.is_empty() || bundle.starts_with("/System/") {
                continue;
            }
            entries.push(WindowEntry { title: name, pid: pid.as_u32() });
        }
        return entries;
    }

    #[cfg(target_os = "linux")]
    {
        // Try X11 `wmctrl -lp` first (works cleanly on X11/Xwayland sessions when installed)
        let mut entries = Vec::new();
        if let Ok(output) = std::process::Command::new("wmctrl").args(["-lp"]).output() {
            if output.status.success() {
                let stdout = String::from_utf8_lossy(&output.stdout);
                for line in stdout.lines() {
                    let parts: Vec<&str> = line.split_whitespace().collect();
                    if parts.len() >= 5 {
                        if let Ok(pid) = parts[2].parse::<u32>() {
                            if pid > 4 {
                                let title = parts[4..].join(" ");
                                if !title.trim().is_empty() {
                                    entries.push(WindowEntry { title, pid });
                                }
                            }
                        }
                    }
                }
            }
        }
        if !entries.is_empty() {
            return entries;
        }

        // Wayland/RHEL fallback: inspect user GUI/session processes instead of non-PID `xlsclients`
        let mut sys = System::new();
        sys.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing()
                .with_exe(UpdateKind::OnlyIfNotSet)
                .with_user(UpdateKind::OnlyIfNotSet)
                .with_environ(UpdateKind::OnlyIfNotSet),
        );
        let uid_self = sysinfo::get_current_pid()
            .ok()
            .and_then(|p| sys.process(p))
            .and_then(|p| p.user_id().cloned());

        for (pid, process) in sys.processes() {
            let pid_u32 = pid.as_u32();
            if pid_u32 <= 4 {
                continue;
            }
            if let Some(ref me) = uid_self {
                if process.user_id() != Some(me) {
                    continue;
                }
            }
            let Some(exe) = process.exe().and_then(|p| p.to_str()) else {
                continue;
            };
            let key = crate::process_policy::process_key(exe);
            if crate::process_policy::is_os_protected(&key) || !should_capture_app(exe) {
                continue;
            }
            // Capture processes belonging to a graphical session or recognized dev/browser tools
            let has_gui_env = process.environ().iter().any(|e| {
                let s = e.to_string_lossy();
                s.starts_with("WAYLAND_DISPLAY=") || s.starts_with("DISPLAY=")
            });
            if has_gui_env || is_dev_executable(exe) {
                let title = process.name().to_string_lossy().into_owned();
                if !title.trim().is_empty() {
                    entries.push(WindowEntry {
                        title,
                        pid: pid_u32,
                    });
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
    system.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing()
            .with_exe(UpdateKind::OnlyIfNotSet)
            .with_cmd(UpdateKind::OnlyIfNotSet),
    );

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

fn should_capture_folder(path: &str) -> bool {
    let lower = path.replace('\\', "/").to_ascii_lowercase();
    if lower.contains("/.config/")
        || lower.contains("/.cache/")
        || lower.contains("/.local/share/")
        || lower.contains("/.vscode/extensions/")
        || lower.contains("/appdata/")
        || lower.contains("/node_modules/")
    {
        return false;
    }
    !lower.trim().is_empty()
}

fn should_capture_app(exe_path: &str) -> bool {
    let normalized = exe_path.replace('\\', "/");
    let lower_path = normalized.to_ascii_lowercase();

    // Never capture internal runtimes, helper daemons, or extension binaries.
    if lower_path.contains("/libexec/")
        || lower_path.contains("/usr/lib/jvm/")
        || lower_path.contains("/usr/lib/systemd/")
        || lower_path.contains("/.vscode/extensions/")
        || lower_path.contains("/resources/app/")
        || lower_path.contains("/resources/bin/")
        || lower_path.contains("/node_modules")
        || lower_path.contains("/contents/frameworks/")
    {
        return false;
    }

    let key = crate::process_policy::process_key(&normalized);
    if key.is_empty() || crate::process_policy::is_os_protected(&key) {
        return false;
    }

    let name = Path::new(&normalized)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(&normalized)
        .to_ascii_lowercase();

    #[cfg(target_os = "linux")]
    if crate::scanner::is_linux_system_process(&name) {
        return false;
    }

    if is_system_process(&name) || is_helper_or_runtime_binary(&key, &name) {
        return false;
    }

    !name.is_empty()
}

fn is_helper_or_runtime_binary(key: &str, name: &str) -> bool {
    if key.contains("crashpad")
        || key.contains("language_server")
        || key.contains("language-server")
        || key.ends_with("-helper")
        || key.ends_with("_helper")
        || key.ends_with("helper")
        || key.starts_with("xdg-")
        || key.starts_with("ibus-")
        || key.starts_with("goa-")
        || key.starts_with("gvfs")
        || key.starts_with("gsd-")
        || key.starts_with("at-spi")
        || key.starts_with("tracker-")
        || key.starts_with("python")
        || key.starts_with("dconf")
    {
        return true;
    }
    matches!(
        key,
        "java"
            | "javaw"
            | "node"
            | "deno"
            | "bun"
            | "gjs"
            | "gjs-console"
            | "catatonit"
            | "mutter-x11-frames"
            | "copilot-runtime"
            | "rust-analyzer"
            | "cargo"
            | "rustc"
            | "git"
            | "ssh"
            | "ssh-agent"
            | "gpg-agent"
            | "electron"
    ) || name.starts_with("python3")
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
    let key = crate::process_policy::process_key(exe_path);
    matches!(
        key.as_str(),
        "code"
            | "devenv"
            | "idea"
            | "idea64"
            | "webstorm"
            | "webstorm64"
            | "pycharm"
            | "pycharm64"
            | "rider"
            | "rider64"
            | "goland"
            | "goland64"
            | "clion"
            | "clion64"
            | "notepad++"
            | "windowsterminal"
            | "wt"
            | "powershell"
            | "pwsh"
            | "cmd"
            | "gnome-terminal"
            | "kgx"
            | "konsole"
            | "kitty"
            | "alacritty"
            | "msedge"
            | "microsoft-edge"
            | "chrome"
            | "google-chrome"
            | "chromium"
            | "chromium-browser"
            | "brave"
            | "brave-browser"
            | "firefox"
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

fn restore_native_path(value: &str) -> String {
    let trimmed = value.trim().trim_matches('"');
    #[cfg(windows)]
    {
        trimmed.replace('/', "\\")
    }
    #[cfg(not(windows))]
    {
        // Repair legacy Linux/macOS snapshots that mistakenly converted '/' to '\'.
        if trimmed.starts_with('\\') && !trimmed.starts_with("\\\\") {
            trimmed.replace('\\', "/")
        } else {
            trimmed.to_string()
        }
    }
}

fn normalize_path(value: &str) -> String {
    restore_native_path(value)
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
        let paths = extract_absolute_paths(r"Editing C:\Projects\SDOES\src\main.rs - App");
        assert!(paths.iter().any(|p| p.contains(r"C:\Projects\SDOES")));
    }

    #[test]
    fn sanitize_snapshot_removes_helpers_and_deduplicates_apps() {
        let dirty = WorkspaceSnapshot {
            id: Some(1),
            captured_at: "2026-12-17 16:21:43".to_string(),
            open_apps: vec![
                r"\opt\vscode\code".to_string(),
                r"\usr\bin\code".to_string(),
                r"\opt\vscode\chrome_crashpad_handler".to_string(),
                r"\opt\antigravity-2.0\resources\bin\language_server".to_string(),
                r"\usr\bin\dconf".to_string(),
                r"\usr\bin\python3.12".to_string(),
                r"\usr\libexec\ibus-portal".to_string(),
                r"\usr\libexec\xdg-document-portal".to_string(),
                r"\usr\lib\jvm\java-21-openjdk\bin\java".to_string(),
            ],
            open_folders: vec![
                r"\home\valtooy\.config\Code\User\globalStorage".to_string(),
                r"\home\valtooy\sdes".to_string(),
            ],
            open_tabs: vec![],
        };
        let clean = sanitize_snapshot(dirty);
        assert_eq!(clean.open_apps.len(), 1);
        #[cfg(not(windows))]
        {
            assert_eq!(clean.open_apps[0], "/opt/vscode/code");
            assert_eq!(clean.open_folders, vec!["/home/valtooy/sdes"]);
        }
    }
}
