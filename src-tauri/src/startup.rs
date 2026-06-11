/// Register SDES to launch when Windows starts (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`).
#[cfg(windows)]
pub fn register_windows_startup() -> Result<(), String> {
    if cfg!(debug_assertions) {
        println!("[SDES Startup] Debug build detected. Skipping Windows startup registry registration.");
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

#[cfg(not(windows))]
pub fn register_windows_startup() -> Result<(), String> {
    Ok(())
}

/// Remove SDES from Windows startup.
#[cfg(windows)]
pub fn unregister_windows_startup() -> Result<(), String> {
    use winreg::enums::{HKEY_CURRENT_USER, KEY_SET_VALUE};
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let run = hkcu
        .open_subkey_with_flags(
            r"Software\Microsoft\Windows\CurrentVersion\Run",
            KEY_SET_VALUE,
        )
        .map_err(|e| format!("open Run registry key: {e}"))?;

    let _ = run.delete_value("SDES_V3");
    Ok(())
}

#[cfg(not(windows))]
pub fn unregister_windows_startup() -> Result<(), String> {
    Ok(())
}

/// Apply startup registration based on the persisted `startup_enabled` setting.
pub fn sync_startup_registration(pool: &crate::db::DbPool) -> Result<(), String> {
    if cfg!(debug_assertions) {
        println!("[SDES Startup] Debug build detected. Skipping startup registration sync.");
        let _ = unregister_windows_startup();
        return Ok(());
    }
    let enabled = crate::db::read_system_setting(pool, "startup_enabled")?
        .map(|v| v != "0" && !v.eq_ignore_ascii_case("false"))
        .unwrap_or(true);

    if enabled {
        register_windows_startup()
    } else {
        unregister_windows_startup()
    }
}

/// Called on every application launch — syncs Windows Run with persisted preference.
pub fn ensure_windows_startup_on_launch(pool: &crate::db::DbPool) -> Result<(), String> {
    if cfg!(debug_assertions) {
        println!("[SDES Startup] Debug build detected. Unregistering startup entry if exists to avoid ERR_CONNECTION_REFUSED on reboot.");
        let _ = unregister_windows_startup();
        return Ok(());
    }
    match crate::db::read_system_setting(pool, "startup_enabled")? {
        None => {
            register_windows_startup()?;
            let _ = crate::db::update_system_setting(pool, "startup_enabled", "1");
        }
        Some(v) if v == "0" || v.eq_ignore_ascii_case("false") => {
            unregister_windows_startup()?;
        }
        Some(_) => register_windows_startup()?,
    }
    Ok(())
}
