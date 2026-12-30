//! Non-destructive Windows mode. Guardian supplies eligible windows, and this
//! presenter covers only the active one. Switching to another app stays possible.
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder};
use windows::Win32::Foundation::{BOOL, HWND, LPARAM, RECT};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetClassNameW, GetForegroundWindow, GetSystemMetrics, GetWindowRect,
    GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible, SetForegroundWindow,
    SetWindowPos, ShowWindow, SM_CXSCREEN, SM_CYSCREEN, SWP_NOACTIVATE, SWP_NOZORDER, SW_MAXIMIZE,
    SW_RESTORE,
};

const LABEL: &str = "ego-overlay";

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Notice {
    pub name: String,
    pub icon: Option<String>,
    pub task: Option<String>,
    pub until: Option<i64>,
    pub schedule: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub demo: Option<bool>,
}

struct Targets {
    updated: Instant,
    by_window: HashMap<isize, (u32, Notice)>,
}

struct DemoTarget {
    hwnd: isize,
    notice: Notice,
}

static TARGETS: Mutex<Option<Targets>> = Mutex::new(None);
static DEMO: Mutex<Option<DemoTarget>> = Mutex::new(None);
static CURRENT: Mutex<Option<(isize, Notice, RECT)>> = Mutex::new(None);
static LAST_APP: Mutex<Option<(i64, String)>> = Mutex::new(None);
static FINISHED: Mutex<Option<serde_json::Value>> = Mutex::new(None);

pub fn remember(schedule: i64, name: String) {
    *LAST_APP.lock().unwrap() = Some((schedule, name));
}

pub fn completed(
    app: &AppHandle,
    conn: &rusqlite::Connection,
    session: &crate::db::FocusSessionState,
    next_task: Option<&str>,
) {
    let Some(id) = session.schedule_id else {
        return;
    };
    let Some(end) = crate::web_enforcer::block_end_epoch_ms(conn, id) else {
        return;
    };
    if !(0..60_000).contains(&(chrono::Local::now().timestamp_millis() - end)) {
        return;
    }
    let name = LAST_APP
        .lock()
        .unwrap()
        .take()
        .filter(|(block, _)| *block == id)
        .map(|(_, name)| name);
    *FINISHED.lock().unwrap() = Some(serde_json::json!({
        "done": true, "name": name, "task": session.task_name,
        "nextTask": next_task, "nextMs": crate::guardian::next_focus_ms(conn),
    }));
    if let Ok(win) = WebviewWindowBuilder::new(
        app,
        "ego-complete",
        WebviewUrl::App("index.html?ego-complete".into()),
    )
    .title("SDOES · Focus complete")
    .decorations(false)
    .resizable(false)
    .inner_size(820., 444.)
    .center()
    .skip_taskbar(true)
    .focused(false)
    .always_on_top(true)
    .build()
    {
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_secs(9)).await;
            let _ = win.destroy();
        });
    }
}

pub fn publish(by_window: HashMap<isize, (u32, Notice)>) {
    *TARGETS.lock().unwrap() = (!by_window.is_empty()).then(|| Targets {
        updated: Instant::now(),
        by_window,
    });
}

#[tauri::command]
pub fn ego_notice(window: tauri::WebviewWindow) -> Option<serde_json::Value> {
    if window.label() == "ego-complete" {
        return FINISHED.lock().ok()?.clone();
    }
    if window.label() != LABEL {
        return None;
    }
    CURRENT
        .lock()
        .ok()?
        .as_ref()
        .map(|(_, n, _)| serde_json::json!(n))
}

#[tauri::command]
pub fn ego_return(app: AppHandle, window: tauri::WebviewWindow) -> Result<(), String> {
    if window.label() == "ego-complete" {
        return window.destroy().map_err(|e| e.to_string());
    }
    if window.label() != LABEL {
        return Err("Not a guardian window".into());
    }
    let main = app.get_webview_window("main").ok_or("SDOES is closed")?;
    main.show().map_err(|e| e.to_string())?;
    main.unminimize().map_err(|e| e.to_string())?;
    main.set_focus().map_err(|e| e.to_string())
}

fn find_notepad_window() -> Option<(isize, u32)> {
    struct Search {
        found: Option<(isize, u32)>,
    }
    unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }
        let mut buf = [0u16; 64];
        let len = GetClassNameW(hwnd, &mut buf);
        if len > 0 {
            let class = String::from_utf16_lossy(&buf[..len as usize]);
            if class == "Notepad" {
                let mut pid = 0u32;
                GetWindowThreadProcessId(hwnd, Some(&mut pid));
                let state = &mut *(lparam.0 as *mut Search);
                state.found = Some((hwnd.0 as isize, pid));
                return BOOL(0);
            }
        }
        BOOL(1)
    }
    let mut search = Search { found: None };
    unsafe {
        let _ = EnumWindows(Some(enum_proc), LPARAM(&mut search as *mut _ as isize));
    }
    search.found
}

fn apply_notepad_preset(hwnd: HWND, preset: &str) -> Result<RECT, String> {
    unsafe {
        if preset == "full" {
            let _ = ShowWindow(hwnd, SW_MAXIMIZE);
        } else {
            let _ = ShowWindow(hwnd, SW_RESTORE);
            let sw = GetSystemMetrics(SM_CXSCREEN).max(800);
            let sh = GetSystemMetrics(SM_CYSCREEN).max(600);
            let (w, h) = match preset {
                "large" => (1100.min(sw - 40), 700.min(sh - 80)),
                "medium" => (760.min(sw - 40), 520.min(sh - 80)),
                "small" => (520.min(sw - 40), 380.min(sh - 80)),
                "short" => (760.min(sw - 40), 260.min(sh - 80)),
                "tiny" => (380.min(sw - 40), 260.min(sh - 80)),
                _ => (960.min(sw - 40), 620.min(sh - 80)),
            };
            let x = ((sw - w) / 2).max(0);
            let y = ((sh - h - 40) / 2).max(0);
            let _ = SetWindowPos(hwnd, None, x, y, w, h, SWP_NOZORDER | SWP_NOACTIVATE);
        }
        let _ = SetForegroundWindow(hwnd);
        let mut rect = RECT::default();
        GetWindowRect(hwnd, &mut rect).map_err(|e| e.to_string())?;
        Ok(rect)
    }
}

#[tauri::command]
pub async fn demo_block_notepad(app: AppHandle) -> Result<(), String> {
    let mut found = find_notepad_window();
    if found.is_none() {
        std::process::Command::new("notepad.exe")
            .spawn()
            .map_err(|e| format!("Failed to launch Notepad: {e}"))?;
        for _ in 0..25 {
            tokio::time::sleep(Duration::from_millis(120)).await;
            found = find_notepad_window();
            if found.is_some() {
                break;
            }
        }
    }
    let (handle, _pid) = found.ok_or("Notepad window did not open in time")?;
    let hwnd = HWND(handle as _);
    let _ = apply_notepad_preset(hwnd, "large")?;
    let icon = app
        .try_state::<crate::commands::AppState>()
        .and_then(|st| st.db.get().ok())
        .and_then(|conn| {
            conn.query_row(
                "SELECT icon_base64 FROM installed_apps WHERE LOWER(exe_name) LIKE '%notepad%' OR LOWER(display_name) LIKE '%notepad%' LIMIT 1",
                [],
                |row| row.get::<_, Option<String>>(0),
            )
            .ok()
            .flatten()
        });
    let notice = Notice {
        name: "Notepad".into(),
        icon,
        task: Some("Demo Focus Session".into()),
        until: Some(chrono::Local::now().timestamp_millis() + 15 * 60 * 1000),
        schedule: -1,
        demo: Some(true),
    };
    *DEMO.lock().unwrap() = Some(DemoTarget { hwnd: handle, notice });
    // Clear any stale overlay so refresh() immediately presents the fresh demo overlay.
    if let Some(win) = app.get_webview_window(LABEL) {
        let _ = win.destroy();
    }
    *CURRENT.lock().unwrap() = None;
    Ok(())
}

#[tauri::command]
pub fn demo_resize_notepad(app: AppHandle, preset: String) -> Result<(), String> {
    let handle = DEMO
        .lock()
        .unwrap()
        .as_ref()
        .map(|d| d.hwnd)
        .ok_or("Demo is not active")?;
    let hwnd = HWND(handle as _);
    unsafe {
        if !IsWindow(hwnd).as_bool() {
            return Err("Notepad was closed".into());
        }
    }
    let rect = apply_notepad_preset(hwnd, &preset)?;
    if let Some(win) = app.get_webview_window(LABEL) {
        let _ = win.set_position(PhysicalPosition::new(rect.left, rect.top));
        let _ = win.set_size(PhysicalSize::new(
            (rect.right - rect.left).max(1) as u32,
            (rect.bottom - rect.top).max(1) as u32,
        ));
        let _ = win.set_focus();
    }
    if let Some(cur) = CURRENT.lock().unwrap().as_mut() {
        cur.2 = rect;
    }
    Ok(())
}

#[tauri::command]
pub fn demo_stop(app: AppHandle) -> Result<(), String> {
    *DEMO.lock().unwrap() = None;
    *CURRENT.lock().unwrap() = None;
    if let Some(win) = app.get_webview_window(LABEL) {
        let _ = win.destroy();
    }
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
        let _ = main.unminimize();
        let _ = main.set_focus();
    }
    Ok(())
}

fn target(handle: isize) -> Option<(Notice, RECT)> {
    // Active Notepad demo takes priority for the demo window (never closes Notepad).
    if let Some(demo) = DEMO.lock().ok()?.as_ref() {
        if demo.hwnd == handle {
            let hwnd = HWND(handle as _);
            let mut pid = 0;
            let mut rect = RECT::default();
            unsafe {
                if !IsWindow(hwnd).as_bool()
                    || !IsWindowVisible(hwnd).as_bool()
                    || IsIconic(hwnd).as_bool()
                {
                    return None;
                }
                GetWindowThreadProcessId(hwnd, Some(&mut pid));
                GetWindowRect(hwnd, &mut rect).ok()?;
            }
            if rect.right > rect.left && rect.bottom > rect.top {
                return Some((demo.notice.clone(), rect));
            }
            return None;
        }
    }
    let targets = TARGETS.lock().ok()?;
    let targets = targets.as_ref()?;
    let (owner, notice) = targets.by_window.get(&handle)?;
    if targets.updated.elapsed() > Duration::from_secs(12)
        || notice
            .until
            .is_some_and(|end| end <= chrono::Local::now().timestamp_millis())
    {
        return None;
    }
    let hwnd = HWND(handle as _);
    let mut pid = 0;
    let mut rect = RECT::default();
    unsafe {
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid != *owner || !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
            return None;
        }
        GetWindowRect(hwnd, &mut rect).ok()?;
    }
    (rect.right > rect.left && rect.bottom > rect.top).then(|| (notice.clone(), rect))
}

fn foreground() -> isize {
    unsafe { GetForegroundWindow().0 as isize }
}

fn rects_equal(a: &RECT, b: &RECT) -> bool {
    a.left == b.left && a.top == b.top && a.right == b.right && a.bottom == b.bottom
}

fn refresh(app: &AppHandle) -> tauri::Result<()> {
    // Automatically clear demo if Notepad itself was closed.
    if let Some(hwnd) = DEMO.lock().unwrap().as_ref().map(|d| d.hwnd) {
        let alive = unsafe { IsWindow(HWND(hwnd as _)).as_bool() };
        if !alive {
            *DEMO.lock().unwrap() = None;
        }
    }
    let front = foreground();
    let existing = app.get_webview_window(LABEL);
    let previous = CURRENT.lock().unwrap().clone();
    let in_front = existing
        .as_ref()
        .and_then(|w| w.hwnd().ok())
        .is_some_and(|w| w.0 as isize == front);
    let handle = if in_front {
        previous.as_ref().map_or(0, |p| p.0)
    } else {
        front
    };
    let next = target(handle);
    if let Some(win) = existing {
        if let (Some((old, old_notice, old_rect)), Some((notice, new_rect))) = (&previous, &next) {
            if *old == handle
                && old_notice.schedule == notice.schedule
                && old_notice.name == notice.name
                && old_notice.until == notice.until
                && old_notice.task == notice.task
            {
                if !rects_equal(old_rect, new_rect) {
                    win.set_position(PhysicalPosition::new(new_rect.left, new_rect.top))?;
                    win.set_size(PhysicalSize::new(
                        (new_rect.right - new_rect.left).max(1) as u32,
                        (new_rect.bottom - new_rect.top).max(1) as u32,
                    ))?;
                    if let Some(cur) = CURRENT.lock().unwrap().as_mut() {
                        cur.2 = *new_rect;
                    }
                }
                if !in_front {
                    win.set_focus()?;
                }
                return Ok(());
            }
        }
        *CURRENT.lock().unwrap() = None;
        win.destroy()?;
        return Ok(());
    }
    let Some((notice, rect)) = next else {
        *CURRENT.lock().unwrap() = None;
        return Ok(());
    };
    if notice.demo != Some(true) {
        remember(notice.schedule, notice.name.clone());
    }
    *CURRENT.lock().unwrap() = Some((handle, notice, rect));
    let win =
        WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("index.html?ego-overlay".into()))
            .title("SDOES · EGO")
            .decorations(false)
            .resizable(false)
            .skip_taskbar(true)
            .visible(false)
            .focused(false)
            .build()?;
    // A webview can take a moment to start. Don't interrupt a switch back to work.
    if foreground() != handle || target(handle).is_none() {
        return win.destroy();
    }
    win.set_position(PhysicalPosition::new(rect.left, rect.top))?;
    win.set_size(PhysicalSize::new(
        (rect.right - rect.left) as u32,
        (rect.bottom - rect.top) as u32,
    ))?;
    win.show()?;
    win.set_focus()
}

pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_millis(240)).await;
            if TARGETS.lock().unwrap().is_none()
                && DEMO.lock().unwrap().is_none()
                && CURRENT.lock().unwrap().is_none()
            {
                continue;
            }
            if let Err(error) = refresh(&app) {
                eprintln!("[EGO] Could not show overlay: {error}");
                if let Some(win) = app.get_webview_window(LABEL) {
                    let _ = win.destroy();
                }
                *CURRENT.lock().unwrap() = None;
            }
        }
    });
}
