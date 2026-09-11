use crate::db::DbPool;
use base64::Engine;
use rusqlite::params;
use serde::Deserialize;
#[cfg(any(windows, target_os = "macos"))]
use std::process::Command;
use std::collections::HashSet;
use std::path::{Path, PathBuf};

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

/// RHEL/Fedora/GNOME system processes and tools that must NEVER appear as
/// blockable apps. These are OS infrastructure, not user applications.
#[cfg(target_os = "linux")]
const LINUX_SYSTEM_WHITELIST: &[&str] = &[
    // Core system daemons
    "systemd", "systemd-journald", "systemd-logind", "systemd-udevd", "systemd-resolved",
    "systemd-networkd", "systemd-timesyncd", "dbus-daemon", "dbus-broker",
    "init", "bash", "sh", "dash", "fish", "zsh",
    // RHEL/Fedora package management
    "dnf", "rpm", "yum", "dnf-automatic", "packagekitd", "pk-offline-update",
    "subscription-manager",
    // Display server / Wayland / X11
    "gnome-shell", "gdm", "gdm3", "gdm-session-worker", "gdm-wayland-session",
    "Xwayland", "Xorg", "X", "xwayland",
    "kwin_wayland", "kwin_x11", "plasmashell", "plasma_session",
    "xfce4-session", "lxsession", "openbox", "i3", "sway", "wayfire",
    "mutter", "muffin", "compiz", "marco",
    // GNOME core (RHEL uses GNOME)
    "gnome-session", "gnome-session-binary", "gnome-settings-daemon",
    "gsd-color", "gsd-keyboard", "gsd-media-keys", "gsd-power",
    "gsd-print-notifications", "gsd-rfkill", "gsd-screensaver-proxy",
    "gsd-sharing", "gsd-smartcard", "gsd-sound", "gsd-usb-protection",
    "gsd-wacom", "gsd-xsettings", "gsd-datetime", "gsd-housekeeping",
    "gnome-shell-calendar-server", "gnome-keyring-daemon", "gnome-keyring",
    "goa-daemon", "goa-identity-service", "evolution-data-server",
    "evolution-calendar-factory", "evolution-source-registry",
    "evolution-addressbook-factory",
    // GNOME system utilities shown in .desktop (these are utilities, not apps to block)
    "gnome-about-panel", "gnome-applications-panel", "gnome-background-panel",
    "gnome-bluetooth-panel", "gnome-color-panel", "gnome-datetime-panel",
    "gnome-disk-image-mounter", "gnome-disk-image-writer", "gnome-display-panel",
    "gnome-online-accounts-panel", "gnome-privacy-panel", "gnome-region-panel",
    "gnome-sharing-panel", "gnome-sound-panel", "gnome-universal-access-panel",
    "gnome-updates-panel", "gnome-user-accounts-panel", "gnome-wacom-panel",
    "gnome-wifi-panel", "nautilus-autorun-software",
    // IBus input method (keyboard support)
    "ibus-daemon", "ibus-engine-anthy", "ibus-engine-hangul", "ibus-setup",
    "ibus-setup-anthy", "ibus-setup-hangul", "ibus-setup-libbopomofo",
    "ibus-setup-libpinyin", "ibus-setup-libzhuyin", "ibus-setup-m17n",
    "ibus-setup-typing-booster",
    // Audio system
    "pulseaudio", "pipewire", "pipewire-pulse", "wireplumber", "jackd",
    // Network management
    "NetworkManager", "nm-applet", "wpa_supplicant", "dhcpcd", "dhclient",
    "firewalld", "nftables",
    // Security / auth
    "polkit", "polkitd", "policykit-1", "sssd", "realmd", "oddjobd",
    // GTK/accessibility infrastructure
    "at-spi-bus-launcher", "at-spi2-registryd", "gcm-import", "gcm-picker",
    "gcr-prompter", "gcr-viewer", "geoclue", "geoclue-demo-agent",
    // SDES itself — never block
    "sdes", "sdes-desktop",
    // Freedesktop infra
    "xdg-desktop-portal", "xdg-desktop-portal-gnome", "xdg-desktop-portal-gtk",
    "flatpak-portal", "flatpak-session-helper",
    // Printing
    "cupsd", "cups-browsed",
    // Bluetooth
    "bluetoothd", "blueman-applet",
    // Remote desktop
    "gnome-remote-desktop-daemon",
    // Online accounts OAuth handlers
    "gnome-online-accounts-oauth2",
    // Java jconsole (system monitoring tool)
    "jconsole",
    // GTK demo apps (dev tools, not user apps)
    "gtk3-demo", "gtk3-icon-browser", "gtk3-widget-factory",
];

#[cfg(target_os = "linux")]
pub(crate) fn is_linux_system_process(exe_name: &str) -> bool {
    let lower = exe_name.to_ascii_lowercase();
    LINUX_SYSTEM_WHITELIST
        .iter()
        .any(|s| lower == *s || lower.starts_with(&format!("{s}-")) || lower.starts_with(&format!("{s}_")))
}

fn encode_icon_bytes(bytes: &[u8]) -> Option<String> {
    if bytes.is_empty() || bytes.len() > 512 * 1024 {
        return None;
    }
    Some(base64::engine::general_purpose::STANDARD.encode(bytes))
}

fn finalize_apps(mut apps: Vec<DiscoveredApp>) -> Vec<DiscoveredApp> {
    for app in &mut apps {
        app.is_whitelisted = app.is_whitelisted || is_whitelisted_exe(&app.exe_name);
        #[cfg(target_os = "linux")]
        {
            app.is_whitelisted = app.is_whitelisted || is_linux_system_process(&app.exe_name);
        }
    }
    apps.sort_by(|a, b| {
        a.display_name
            .to_ascii_lowercase()
            .cmp(&b.display_name.to_ascii_lowercase())
    });
    let mut seen: HashSet<String> = HashSet::new();
    apps.retain(|a| seen.insert(a.exe_name.to_ascii_lowercase()));
    apps
}

/* ═══════════════════════ WINDOWS ═══════════════════════ */

#[cfg(windows)]
fn scan_system_apps() -> Result<Vec<DiscoveredApp>, String> {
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
        return Err(format!(
            "powershell scanner failed with code {:?}: {}",
            output.status.code(),
            stderr
        ));
    }

    let stdout_str = String::from_utf8(output.stdout)
        .map_err(|e| format!("failed to parse powershell stdout as utf8: {e}"))?;

    let mut apps: Vec<DiscoveredApp> = serde_json::from_str(&stdout_str)
        .map_err(|e| format!("failed to parse powershell json: {e}"))?;
    // PowerShell emits a single object (not array) when only one app is found
    if apps.is_empty() && !stdout_str.trim_start().starts_with('[') {
        if let Ok(one) = serde_json::from_str::<DiscoveredApp>(&stdout_str) {
            apps.push(one);
        }
    }

    Ok(finalize_apps(apps))
}

/* ═══════════════════════ macOS ═══════════════════════ */

#[cfg(target_os = "macos")]
fn plist_xml_value(xml: &str, key: &str) -> Option<String> {
    // Extracts <key>KEY</key>\n<string>VALUE</string>
    let needle = format!("<key>{}</key>", key);
    let start = xml.find(&needle)? + needle.len();
    let rest = &xml[start..];
    let s_open = rest.find("<string>")?;
    let after = &rest[s_open + "<string>".len()..];
    let s_close = after.find("</string>")?;
    let value = after[..s_close].trim().to_string();
    if value.is_empty() {
        None
    } else {
        Some(value)
    }
}

#[cfg(target_os = "macos")]
fn read_plist_xml(plist: &Path) -> Option<String> {
    if let Ok(text) = std::fs::read_to_string(plist) {
        if !text.starts_with("bplist00") && text.contains("<key>") {
            return Some(text);
        }
    }
    // Binary plist → convert via system plutil
    let output = Command::new("plutil")
        .arg("-convert")
        .arg("xml1")
        .arg("-o")
        .arg("-")
        .arg(plist)
        .output()
        .ok()?;
    if output.status.success() {
        String::from_utf8(output.stdout).ok()
    } else {
        None
    }
}

#[cfg(target_os = "macos")]
fn macos_app_icon(bundle: &Path, icon_name: Option<&str>) -> Option<String> {
    let icon_rel = icon_name?;
    let icon_path = if icon_rel.ends_with(".icns") || icon_rel.ends_with(".png") {
        bundle.join("Contents/Resources").join(icon_rel)
    } else {
        let res = bundle.join("Contents/Resources");
        let icns = res.join(format!("{icon_rel}.icns"));
        if icns.exists() {
            icns
        } else {
            res.join(format!("{icon_rel}.png"))
        }
    };
    if !icon_path.exists() {
        return None;
    }
    if icon_path.extension().and_then(|e| e.to_str()) == Some("png") {
        return std::fs::read(&icon_path).ok().and_then(|b| encode_icon_bytes(&b));
    }
    // Convert .icns → .png via built-in sips tool
    let tmp_png = std::env::temp_dir().join("sdes_app_icon.png");
    let ok = Command::new("sips")
        .arg("-s")
        .arg("format")
        .arg("png")
        .arg(&icon_path)
        .arg("--out")
        .arg(&tmp_png)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false);
    if !ok {
        return None;
    }
    let bytes = std::fs::read(&tmp_png).ok();
    let _ = std::fs::remove_file(&tmp_png);
    bytes.and_then(|b| encode_icon_bytes(&b))
}

#[cfg(target_os = "macos")]
fn parse_macos_bundle(bundle: &Path) -> Option<DiscoveredApp> {
    let file_name = bundle.file_name()?.to_str()?.to_string();
    if !file_name.ends_with(".app") {
        return None;
    }
    let fallback_name = file_name.trim_end_matches(".app").to_string();

    let (display_name, exec_name, icon_name) =
        match read_plist_xml(&bundle.join("Contents/Info.plist")) {
            Some(xml) => (
                plist_xml_value(&xml, "CFBundleDisplayName")
                    .or_else(|| plist_xml_value(&xml, "CFBundleName")),
                plist_xml_value(&xml, "CFBundleExecutable"),
                plist_xml_value(&xml, "CFBundleIconFile")
                    .or_else(|| plist_xml_value(&xml, "CFBundleIconName")),
            ),
            None => (None, None, None),
        };

    let display_name = display_name.unwrap_or_else(|| fallback_name.clone());
    let exe_name = exec_name.unwrap_or_else(|| fallback_name.clone());

    Some(DiscoveredApp {
        exe_name,
        display_name,
        install_path: Some(bundle.to_string_lossy().to_string()),
        category: "application".to_string(),
        icon_base64: macos_app_icon(bundle, icon_name.as_deref()),
        is_whitelisted: false,
    })
}

#[cfg(target_os = "macos")]
fn scan_system_apps() -> Result<Vec<DiscoveredApp>, String> {
    let mut search_dirs: Vec<PathBuf> = vec![
        PathBuf::from("/Applications"),
        PathBuf::from("/System/Applications"),
        PathBuf::from("/System/Applications/Utilities"),
        PathBuf::from("/Applications/Utilities"),
        PathBuf::from("/System/CORE_SERVICES"),
    ];
    if let Some(home) = dirs::home_dir() {
        search_dirs.push(home.join("Applications"));
    }

    let mut apps: Vec<DiscoveredApp> = Vec::new();
    let mut seen_paths: HashSet<String> = HashSet::new();

    for dir in &search_dirs {
        let entries = match std::fs::read_dir(dir) {
            Ok(e) => e,
            Err(_) => continue,
        };
        for entry in entries.flatten() {
            let path = entry.path();
            // .app bundles are DIRECTORIES — this was the old bug (is_file check)
            if path.is_dir() {
                let name = entry.file_name().to_string_lossy().to_string();
                if name.ends_with(".app") && seen_paths.insert(name.clone()) {
                    if let Some(app) = parse_macos_bundle(&path) {
                        apps.push(app);
                    }
                }
            }
        }
    }

    if apps.is_empty() {
        return Err("No .app bundles found in standard application directories".to_string());
    }

    Ok(finalize_apps(apps))
}

/* ═══════════════════════ LINUX ═══════════════════════ */

#[cfg(target_os = "linux")]
fn desktop_file_dirs() -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = vec![
        PathBuf::from("/usr/share/applications"),
        PathBuf::from("/usr/local/share/applications"),
        PathBuf::from("/var/lib/flatpak/exports/share/applications"),
        PathBuf::from("/var/lib/snapd/desktop/applications"),
    ];
    if let Some(home) = dirs::home_dir() {
        dirs.push(home.join(".local/share/applications"));
        dirs.push(home.join(".local/share/flatpak/exports/share/applications"));
    }
    dirs
}

#[cfg(target_os = "linux")]
struct DesktopEntry {
    name: String,
    exec: Option<String>,
    try_exec: Option<String>,
    icon: Option<String>,
    categories: Vec<String>,
    no_display: bool,
    hidden: bool,
    terminal: bool,
    app_type: String,
}

#[cfg(target_os = "linux")]
fn parse_desktop_file(path: &Path) -> Option<DesktopEntry> {
    let content = std::fs::read_to_string(path).ok()?;
    let mut name = None;
    let mut name_generic = None;
    let mut exec = None;
    let mut try_exec = None;
    let mut icon = None;
    let mut categories = String::new();
    let mut no_display = false;
    let mut hidden = false;
    let mut terminal = false;
    let mut app_type = String::from("Application");

    for line in content.lines() {
        // Only honor keys from the [Desktop Entry] section (first section)
        if line.starts_with('[') && !line.starts_with("[Desktop Entry]") {
            break;
        }
        if let Some((k, v)) = line.split_once('=') {
            let v = v.trim();
            match k.trim() {
                "Name" if name.is_none() => name = Some(v.to_string()),
                "GenericName" => name_generic = Some(v.to_string()),
                "Exec" if exec.is_none() => exec = Some(v.to_string()),
                "TryExec" if try_exec.is_none() => try_exec = Some(v.to_string()),
                "Icon" if icon.is_none() => icon = Some(v.to_string()),
                "Categories" if categories.is_empty() => categories = v.to_string(),
                "NoDisplay" => no_display = v.eq_ignore_ascii_case("true"),
                "Hidden" => hidden = v.eq_ignore_ascii_case("true"),
                "Terminal" => terminal = v.eq_ignore_ascii_case("true"),
                "Type" => app_type = v.to_string(),
                _ => {}
            }
        }
    }

    let name = name.or(name_generic).unwrap_or_else(|| {
        path.file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default()
    });

    Some(DesktopEntry {
        name,
        exec,
        try_exec,
        icon,
        categories: categories.split(';').map(|s| s.trim().to_string()).collect(),
        no_display,
        hidden,
        terminal,
        app_type,
    })
}

#[cfg(target_os = "linux")]
fn clean_exec_token(exec_line: &str) -> Option<(String, Option<String>)> {
    let first = exec_line.split_whitespace().next()?;
    let token = first.trim_matches('"');
    if token.is_empty() {
        return None;
    }
    let full_path = if token.starts_with('/') {
        Some(token.to_string())
    } else {
        None
    };
    let basename = Path::new(token)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(token)
        .to_string();
    Some((basename, full_path))
}

#[cfg(target_os = "linux")]
fn map_linux_category(categories: &[String], terminal: bool) -> String {
    for c in categories {
        match c.as_str() {
            "Game" => return "game".to_string(),
            "Development" | "IDE" | "WebDevelopment" => return "development".to_string(),
            "WebBrowser" => return "browser".to_string(),
            "Network" => return "application".to_string(),
            "Graphics" => return "application".to_string(),
            "Office" | "ProjectManagement" | "Presentation" | "Spreadsheet" | "WordProcessor" => {
                return "productivity".to_string()
            }
            "Science" | "Education" | "Math" | "CSBN" => return "education".to_string(),
            "AudioVideo" | "Audio" | "Video" | "Player" => return "media".to_string(),
            "Utility" => return "utility".to_string(),
            "System" | "Settings" => return "system".to_string(),
            _ => {}
        }
    }
    if terminal {
        "utility".to_string()
    } else {
        "application".to_string()
    }
}

#[cfg(target_os = "linux")]
fn find_linux_icon_bytes(icon_name: &str) -> Option<Vec<u8>> {
    if icon_name.contains('/') {
        let p = PathBuf::from(icon_name);
        if p.exists() {
            return std::fs::read(p).ok();
        }
        return None;
    }
    let mut candidates: Vec<PathBuf> = Vec::new();
    const SIZES: &[&str] = &["256x256", "128x128", "512x512", "64x64", "48x48"];
    const THEME_ROOTS: &[&str] = &["hicolor", "Adwaita", "Yaru", "breeze", "Papirus"];

    if let Some(home) = dirs::home_dir() {
        for theme in THEME_ROOTS {
            for size in SIZES {
                candidates.push(home.join(format!(
                    ".local/share/icons/{theme}/{size}/apps/{icon_name}.png"
                )));
            }
            candidates.push(
                home.join(format!(".local/share/icons/{theme}/scalable/apps/{icon_name}.svg")),
            );
        }
    }
    for root in ["/usr/share/icons", "/var/lib/flatpak/exports/share/icons"] {
        for theme in THEME_ROOTS {
            for size in SIZES {
                candidates.push(PathBuf::from(format!(
                    "{root}/{theme}/{size}/apps/{icon_name}.png"
                )));
            }
        }
    }
    candidates.push(PathBuf::from(format!("/usr/share/pixmaps/{icon_name}.png")));
    candidates.push(PathBuf::from(format!("/usr/share/pixmaps/{icon_name}.xpm")));

    for c in candidates {
        if c.exists() {
            if let Ok(bytes) = std::fs::read(&c) {
                if c.extension().and_then(|e| e.to_str()) == Some("svg") {
                    continue; // SVG not usable in <img src=data:image/png>
                }
                return Some(bytes);
            }
        }
    }
    None
}

#[cfg(target_os = "linux")]
fn scan_system_apps() -> Result<Vec<DiscoveredApp>, String> {
    let mut apps: Vec<DiscoveredApp> = Vec::new();
    let mut seen_ids: HashSet<String> = HashSet::new();

    for dir in desktop_file_dirs() {
        let entries = match std::fs::read_dir(&dir) {
            Ok(e) => e,
            Err(_) => continue,
        };
        for entry in entries.flatten() {
            let fname = entry.file_name().to_string_lossy().to_string();
            if !fname.ends_with(".desktop") {
                continue;
            }
            let desktop_id = fname.trim_end_matches(".desktop").to_string();
            if !seen_ids.insert(desktop_id.clone()) {
                continue; // first match wins (user-local overrides system)
            }
            let Some(entry_data) = parse_desktop_file(&entry.path()) else {
                continue;
            };
            if entry_data.no_display || entry_data.hidden || entry_data.app_type != "Application" {
                continue;
            }

            let (exe_name, install_path) = entry_data
                .try_exec
                .as_deref()
                .map(|t| (t.to_string(), None))
                .or_else(|| entry_data.exec.as_deref().and_then(clean_exec_token))
                .unwrap_or((desktop_id.clone(), None));

            let icon_base64 = entry_data
                .icon
                .as_deref()
                .and_then(find_linux_icon_bytes)
                .and_then(|b| encode_icon_bytes(&b));

            apps.push(DiscoveredApp {
                exe_name,
                display_name: entry_data.name,
                install_path,
                category: map_linux_category(&entry_data.categories, entry_data.terminal),
                icon_base64,
                is_whitelisted: false,
            });
        }
    }

    if apps.is_empty() {
        return Err("No .desktop application entries found on this system".to_string());
    }

    Ok(finalize_apps(apps))
}

/* ═══════════════════ PERSIST (rule-preserving upsert) ═══════════════ */

struct ExistingAppRow {
    exe_name: String,
    display_name: String,
    install_path: Option<String>,
    category: String,
    is_whitelisted: i64,
    icon_base64: Option<String>,
}

pub fn scan_and_persist(pool: &DbPool) -> Result<u32, String> {
    let discovered = scan_system_apps()?;
    write_inventory_files(&discovered)?;
    let count = discovered.len() as u32;

    let mut conn = pool.get().map_err(|e| e.to_string())?;
    let tx = conn
        .transaction()
        .map_err(|e| format!("begin discovery transaction: {e}"))?;

    // Snapshot existing rows so user rules survive the rescan
    let existing: Vec<ExistingAppRow> = {
        let mut stmt = tx
            .prepare(
                "SELECT exe_name, display_name, install_path, category, is_whitelisted, icon_base64
                 FROM installed_apps",
            )
            .map_err(|e| format!("snapshot installed_apps: {e}"))?;
        let rows = stmt
            .query_map([], |r| {
                Ok(ExistingAppRow {
                    exe_name: r.get(0)?,
                    display_name: r.get(1)?,
                    install_path: r.get(2)?,
                    category: r.get(3)?,
                    is_whitelisted: r.get(4)?,
                    icon_base64: r.get(5)?,
                })
            })
            .map_err(|e| format!("snapshot installed_apps rows: {e}"))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("snapshot installed_apps collect: {e}"))?
    };

    let mut existing_map: std::collections::HashMap<String, &ExistingAppRow> =
        std::collections::HashMap::new();
    for row in &existing {
        existing_map.entry(row.exe_name.to_lowercase()).or_insert(row);
    }

    let mut discovered_keys: HashSet<String> = HashSet::new();

    for app in &discovered {
        let key = app.exe_name.to_lowercase();
        discovered_keys.insert(key.clone());

        let default_wl = app.is_whitelisted || is_whitelisted_exe(&app.exe_name);
        // User's explicit toggle wins over scanner defaults
        let whitelisted = match existing_map.get(&key) {
            Some(prev) => prev.is_whitelisted,
            None => if default_wl { 1 } else { 0 },
        };
        let category = match existing_map.get(&key) {
            Some(prev) if prev.category != "unknown" => prev.category.clone(),
            _ => app.category.clone(),
        };

        tx.execute(
            "INSERT INTO installed_apps (exe_name, display_name, install_path, category, is_whitelisted, icon_base64)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(exe_name, display_name) DO UPDATE SET
                install_path = excluded.install_path,
                icon_base64 = excluded.icon_base64",
            params![
                app.exe_name,
                app.display_name,
                app.install_path,
                category,
                whitelisted,
                app.icon_base64,
            ],
        )
        .map_err(|e| format!("insert app '{}': {e}", app.display_name))?;
    }

    // Remove stale rows the OS no longer reports — UNLESS the user customized them
    for row in &existing {
        let key = row.exe_name.to_lowercase();
        if discovered_keys.contains(&key) {
            continue;
        }
        let user_touched = row.is_whitelisted == 1 || row.category != "unknown";
        if user_touched {
            continue; // keep custom rules / deliberate permits
        }
        tx.execute(
            "DELETE FROM installed_apps WHERE lower(exe_name) = ?1 AND display_name = ?2",
            params![row.exe_name, row.display_name],
        )
        .map_err(|e| format!("prune stale app '{}': {e}", row.display_name))?;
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
    "Chromium",
    "Safari",
];

fn write_inventory_files(apps: &[DiscoveredApp]) -> Result<(), String> {
    let dir = crate::db::app_data_dir()?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("create app data dir: {e}"))?;

    let safe_lines: Vec<String> = WHITELISTED_EXE.iter().map(|e| e.to_string()).collect();
    std::fs::write(dir.join("safe_system_apps.txt"), safe_lines.join("\n"))
        .map_err(|e| format!("write safe_system_apps.txt: {e}"))?;

    let installed_lines: Vec<String> = apps
        .iter()
        .map(|a| {
            format!(
                "{} | {} | {} | permitted={}",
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
    std::fs::write(dir.join("installed_apps.txt"), installed_lines.join("\n"))
        .map_err(|e| format!("write installed_apps.txt: {e}"))?;

    let browser_lines: Vec<String> = apps
        .iter()
        .filter(|a| {
            BROWSER_NAMES.iter().any(|name| {
                a.display_name
                    .eq_ignore_ascii_case(name)
                    || a.display_name
                        .to_ascii_lowercase()
                        .contains(&name.to_ascii_lowercase())
            }) || a.exe_name.eq_ignore_ascii_case("chrome.exe")
                || a.exe_name.eq_ignore_ascii_case("msedge.exe")
                || a.exe_name.eq_ignore_ascii_case("firefox.exe")
                || a.exe_name.eq_ignore_ascii_case("brave.exe")
                || a.exe_name.eq_ignore_ascii_case("chromium")
                || a.exe_name.eq_ignore_ascii_case("google-chrome")
                || a.exe_name.eq_ignore_ascii_case("firefox")
        })
        .map(|a| format!("{} | {} | {:?}", a.exe_name, a.display_name, a.install_path))
        .collect();

    std::fs::write(
        dir.join("browser_inventory.txt"),
        if browser_lines.is_empty() {
            "No browsers detected in system scan.\n".to_string()
        } else {
            browser_lines.join("\n")
        },
    )
    .map_err(|e| format!("write browser_inventory.txt: {e}"))?;

    Ok(())
}
