use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Manager,
};

pub const TRAY_ID: &str = "sdes-main-tray";

/// Build the system tray (call from setup — main thread).
pub fn setup_tray(app: &tauri::App) -> Result<(), String> {
    if app.remove_tray_by_id(TRAY_ID).is_some() {
        return Ok(()); // already existed
    }

    let show = MenuItem::with_id(app, "show", "Show SDOES", true, None::<&str>)
        .map_err(|e| format!("tray menu item: {e}"))?;
    let hide = MenuItem::with_id(app, "hide", "Hide to Tray", true, None::<&str>)
        .map_err(|e| format!("tray menu item: {e}"))?;
    let quit = MenuItem::with_id(app, "quit", "Quit SDOES", true, None::<&str>)
        .map_err(|e| format!("tray menu item: {e}"))?;
    let menu = Menu::with_items(app, &[&show, &hide, &quit])
        .map_err(|e| format!("tray menu: {e}"))?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("SDOES V3 Focus Engine")
        .menu(&menu)
        .show_menu_on_left_click(true);

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder
        .on_menu_event(|app_handle, event| match event.id().as_ref() {
            "show" => {
                if let Some(win) = app_handle.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.unminimize();
                    let _ = win.set_focus();
                }
            }
            "hide" => {
                if let Some(win) = app_handle.get_webview_window("main") {
                    let _ = win.hide();
                }
            }
            "quit" => {
                // Graceful exit still triggers the workspace snapshot via CloseRequested
                if let Some(win) = app_handle.get_webview_window("main") {
                    let _ = win.close();
                } else {
                    app_handle.exit(0);
                }
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            // Left-click on the tray icon itself restores the window
            if let tauri::tray::TrayIconEvent::Click { button: tauri::tray::MouseButton::Left, .. } = event {
                let app = tray.app_handle();
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.unminimize();
                    let _ = win.set_focus();
                }
            }
        })
        .build(app)
        .map_err(|e| format!("build tray icon: {e}"))?;

    Ok(())
}

pub fn remove_tray(app: &AppHandle) {
    let _ = app.remove_tray_by_id(TRAY_ID);
}

/// Live-apply the tray_enabled setting from any thread.
pub fn apply_tray_setting(app: &AppHandle, enabled: bool) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if enabled {
            if let Err(err) = setup_tray_from_handle(&handle) {
                eprintln!("[SDOES Tray] enable failed: {err}");
            }
        } else {
            remove_tray(&handle);
        }
    });
}

fn setup_tray_from_handle(app: &AppHandle) -> Result<(), String> {
    if app.remove_tray_by_id(TRAY_ID).is_some() {
        return Ok(());
    }
    let show = MenuItem::with_id(app, "show", "Show SDOES", true, None::<&str>)
        .map_err(|e| format!("tray menu item: {e}"))?;
    let quit = MenuItem::with_id(app, "quit", "Quit SDOES", true, None::<&str>)
        .map_err(|e| format!("tray menu item: {e}"))?;
    let menu = Menu::with_items(app, &[&show, &quit])
        .map_err(|e| format!("tray menu: {e}"))?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("SDOES V3 Focus Engine")
        .menu(&menu)
        .show_menu_on_left_click(true);
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder
        .on_menu_event(|app_handle, event| match event.id().as_ref() {
            "show" => {
                if let Some(win) = app_handle.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }
            "quit" => {
                if let Some(win) = app_handle.get_webview_window("main") {
                    let _ = win.close();
                } else {
                    app_handle.exit(0);
                }
            }
            _ => {}
        })
        .build(app)
        .map_err(|e| format!("build tray icon: {e}"))?;
    Ok(())
}
