/// Register SDOES to launch when Windows starts (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`).
#[cfg(windows)]
pub fn register_windows_startup() -> Result<(), String> {
    if cfg!(debug_assertions) {
        println!("[SDOES Startup] Debug build detected. Skipping Windows startup registry registration.");
        return Ok(());
    }
    use winreg::enums::{HKEY_CURRENT_USER, KEY_SET_VALUE};
    use winreg::RegKey;

    let exe = std::env::current_exe().map_err(|e| format!("resolve executable path: {e}"))?;
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let run = hkcu
        .open_subkey_with_flags(
            r"Software\Microsoft\Windows\CurrentVersion\Run",
            KEY_SET_VALUE,
        )
        .map_err(|e| format!("open Run registry key: {e}"))?;

    run.set_value("SDES_V3", &exe.to_string_lossy().to_string())
        .map_err(|e| format!("write SDES_V3 Run value: {e}"))?;
    Ok(())
}

#[cfg(target_os = "macos")]
pub fn register_windows_startup() -> Result<(), String> {
    // On macOS, we register via launchctl as a login item
    // The actual binary path is determined at runtime
    let exe = std::env::current_exe().map_err(|e| format!("resolve executable path: {e}"))?;
    let exe_path = exe.to_string_lossy().to_string();
    
    // Write a plist to ~/Library/LaunchAgents/
    let plist_dir = dirs::home_dir()
        .ok_or_else(|| "home directory not found".to_string())?
        .join("Library/LaunchAgents");
    
    std::fs::create_dir_all(&plist_dir).map_err(|e| format!("create launch agents dir: {e}"))?;
    
    let plist_name = "com.sdes.v3.plist";
    let plist_path = plist_dir.join(plist_name);
    
    let plist_content = format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.sdes.v3</string>
    <key>ProgramArguments</key>
    <array>
        <string>{}</string>
    </array>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <false/>
</dict>
</plist>
"#,
        exe_path
    );
    
    std::fs::write(&plist_path, plist_content).map_err(|e| format!("write plist: {e}"))?;
    
    // Load the login item
    let _ = std::process::Command::new("launchctl")
        .args(["load", plist_path.to_str().ok_or("invalid plist path")?])
        .output();
    
    Ok(())
}

#[cfg(target_os = "linux")]
pub fn register_windows_startup() -> Result<(), String> {
    if cfg!(debug_assertions) {
        println!("[SDOES Startup] Debug build detected. Skipping Linux autostart registration.");
        return Ok(());
    }
    // On Linux, add to XDG autostart directory
    let exe = std::env::current_exe().map_err(|e| format!("resolve executable path: {e}"))?;
    let exe_escaped = exe
        .to_string_lossy()
        .replace('\\', "\\\\")
        .replace('"', "\\\"");

    let autostart_dir = dirs::home_dir()
        .ok_or_else(|| "home directory not found".to_string())?
        .join(".config/autostart");

    std::fs::create_dir_all(&autostart_dir).map_err(|e| format!("create autostart dir: {e}"))?;

    let desktop_file = autostart_dir.join("sdes-v3.desktop");
    let desktop_content = format!(
        "[Desktop Entry]\nType=Application\nExec=\"{exe_escaped}\"\nName=SDOES V3\nComment=Strict Discipline Obsessed EGO System\nStartupNotify=false\nX-GNOME-Autostart-enabled=true\n"
    );

    std::fs::write(&desktop_file, desktop_content).map_err(|e| format!("write desktop file: {e}"))?;

    Ok(())
}

/// Unregister SDOES from launching when Windows starts (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`).
#[cfg(windows)]
pub fn unregister_windows_startup() -> Result<(), String> {
    if cfg!(debug_assertions) {
        println!("[SDOES Startup] Debug build detected. Skipping Windows startup registry removal.");
        return Ok(());
    }
    use winreg::enums::{HKEY_CURRENT_USER, KEY_SET_VALUE};
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let run = hkcu
        .open_subkey_with_flags(
            r"Software\Microsoft\Windows\CurrentVersion\Run",
            KEY_SET_VALUE,
        )
        .map_err(|e| format!("open Run registry key: {e}"))?;

    match run.delete_value("SDES_V3") {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("delete SDES_V3 Run value: {e}")),
    }
}

#[cfg(not(windows))]
pub fn unregister_windows_startup() -> Result<(), String> {
    // Remove the startup registration based on platform
    #[cfg(target_os = "macos")]
    {
        let plist_dir = dirs::home_dir()
            .ok_or_else(|| "home directory not found".to_string())?
            .join("Library/LaunchAgents");
        let plist_path = plist_dir.join("com.sdes.v3.plist");
        let _ = std::fs::remove_file(&plist_path);
    }
    
    #[cfg(target_os = "linux")]
    {
        let autostart_dir = dirs::home_dir()
            .ok_or_else(|| "home directory not found".to_string())?
            .join(".config/autostart");
        let desktop_file = autostart_dir.join("sdes-v3.desktop");
        let _ = std::fs::remove_file(&desktop_file);
    }
    
    Ok(())
}

pub fn ensure_windows_startup_on_launch(pool: &r2d2::Pool<r2d2_sqlite::SqliteConnectionManager>) -> Result<(), String> {
    sync_startup_registration(pool)
}

pub fn sync_startup_registration(pool: &r2d2::Pool<r2d2_sqlite::SqliteConnectionManager>) -> Result<(), String> {
    let setting = crate::db::read_system_setting(pool, "startup_enabled")?;
    // Accepts "true"/"1"/"yes"/"on" — the UI historically wrote "1"/"0"
    let enabled = crate::db::parse_flag(setting.as_deref(), true);
    if enabled {
        register_windows_startup()
    } else {
        unregister_windows_startup()
    }
}
