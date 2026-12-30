//! Which processes SDOES may touch, on every OS.
//!
//! All comparisons use a *process key*: the lower-case file name without
//! `.exe` / `.app`, so `Code.exe`, `code` and `/usr/share/code/code` all
//! become `code`. This keeps Windows, Linux and macOS rules in one place.

/// Lower-case base name without `.exe` / `.app`.
pub fn process_key(raw: &str) -> String {
    let trimmed = raw.trim().trim_matches('"');
    // Split on both separators so Windows paths work on every OS (and vice versa).
    let file = trimmed.rsplit(['/', '\\']).next().unwrap_or(trimmed);
    let lower = file.to_lowercase();
    lower
        .strip_suffix(".exe")
        .or_else(|| lower.strip_suffix(".app"))
        .unwrap_or(&lower)
        .to_string()
}

/// ⚠️ TESTING SWITCH — Task Manager stays usable so the developer can close SDOES
/// if something goes wrong while testing.
/// Set to `false` before the production release: Task Manager then closes
/// instantly during focus blocks (like the other process tools below).
pub const ALLOW_TASK_MANAGER_FOR_TESTING: bool = true;

/// Each OS's built-in task manager (covered by the testing switch above).
const BUILTIN_TASK_MANAGERS: &[&str] = &[
    "taskmgr",                                   // Windows Task Manager
    "gnome-system-monitor", "plasma-systemmonitor", "ksysguard", "mission-center", "missioncenter", // Linux
    "activity monitor",                          // macOS
];

fn testing_task_manager(key: &str) -> bool {
    ALLOW_TASK_MANAGER_FOR_TESTING && BUILTIN_TASK_MANAGERS.contains(&key)
}

/// OS pieces that must never be closed (desktop shell, display server, audio,
/// input methods, terminals, file managers) plus SDOES itself.
const OS_PROTECTED: &[&str] = &[
    // SDOES itself
    "sdes", "sdes_v3", "sdes v3", "sdes-desktop", "tauri-app",
    // ── Windows ──
    "explorer", "systemsettings", "applicationframehost", "startmenuexperiencehost",
    "searchhost", "searchapp", "powershell", "pwsh", "windowsterminal", "openconsole",
    "rustup", "cargo", "rustc", "git", "textinputhost", "ctfmon", "conhost", "cmd",
    "dwm", "rundll32", "dllhost", "smartscreen", "services", "lsass", "svchost",
    "wininit", "winlogon", "csrss", "smss", "fontdrvhost", "spoolsv",
    "shellexperiencehost", "securityhealthservice", "searchindexer", "wlanext",
    "oneapp.igcc.winservice", "igfxem", "wsl", "wslhost", "lockapp", "logonui",
    "msedgewebview2", "sihost", "taskhostw", "runtimebroker", "widgets",
    // ── Linux ──
    "systemd", "init", "dbus-daemon", "dbus-broker", "bash", "sh", "dash", "zsh", "fish",
    "xorg", "x", "xwayland", "xvfb", "gnome-shell", "gnome-session", "gnome-session-binary",
    "gnome-settings-daemon", "gdm", "gdm3", "sddm", "lightdm", "kwin_x11", "kwin_wayland",
    "plasmashell", "ksmserver", "xfce4-session", "xfce4-panel", "xfwm4", "cinnamon",
    "mutter", "muffin", "marco", "openbox", "i3", "sway", "hyprland", "wayfire",
    "pipewire", "pipewire-pulse", "wireplumber", "pulseaudio", "networkmanager",
    "nm-applet", "polkitd", "ibus-daemon", "ibus-x11", "fcitx", "fcitx5",
    "at-spi-bus-launcher", "at-spi2-registryd", "xdg-desktop-portal",
    "xdg-desktop-portal-gnome", "xdg-desktop-portal-gtk", "xdg-desktop-portal-kde",
    "gnome-terminal", "gnome-terminal-server", "kgx", "konsole", "xterm", "alacritty",
    "kitty", "tilix", "xfce4-terminal", "terminator", "wezterm",
    "nautilus", "dolphin", "nemo", "thunar", "pcmanfm",
    "gnome-control-center", "systemsettings5", "webkitwebprocess", "webkitnetworkprocess",
    // ── macOS ──
    "finder", "dock", "windowserver", "loginwindow", "systemuiserver", "controlcenter",
    "notificationcenter", "spotlight", "launchd", "coreaudiod", "terminal", "iterm2",
    "system settings", "system preferences", "universalaccessd", "textinputmenuagent",
];

/// Process viewers / killers. During a focus block these close immediately
/// (no grace period), so SDOES can't simply be ended from them.
const TAMPER_TOOLS: &[&str] = &[
    // Windows
    "taskmgr", "resmon", "procexp", "procexp64", "procexp64a", "processhacker",
    "systeminformer", "perfmon", "taskkill",
    // Linux
    "gnome-system-monitor", "ksysguard", "plasma-systemmonitor", "xkill", "htop", "btop",
    "mission-center", "missioncenter",
    // macOS
    "activity monitor",
];

const BROWSERS: &[&str] = &[
    "chrome", "google-chrome", "google-chrome-stable", "google chrome", "chromium",
    "chromium-browser", "msedge", "microsoft-edge", "microsoft-edge-stable", "microsoft edge",
    "brave", "brave-browser", "brave browser", "firefox", "firefox-bin", "firefox-esr",
    "opera", "vivaldi", "vivaldi-bin", "arc", "safari",
];

const WINDOWS_CORE_OS_BINARIES: &[&str] = &[
    "explorer", "systemsettings", "applicationframehost", "startmenuexperiencehost",
    "searchhost", "searchapp", "textinputhost", "ctfmon", "conhost",
    "dwm", "rundll32", "dllhost", "smartscreen", "services", "lsass", "svchost",
    "wininit", "winlogon", "csrss", "smss", "fontdrvhost", "spoolsv",
    "shellexperiencehost", "securityhealthservice", "searchindexer", "wlanext",
    "lockapp", "logonui", "sihost", "taskhostw", "runtimebroker", "widgets",
];

fn matches_list(key: &str, list: &[&str]) -> bool {
    list.iter().any(|item| key == *item)
}

pub fn is_os_protected(key: &str) -> bool {
    if testing_task_manager(key) {
        return true;
    }
    if matches_list(key, OS_PROTECTED) {
        return true;
    }
    // Linux GNOME helpers: gsd-power, gsd-keyboard, ...
    key.starts_with("gsd-") || key.starts_with("gvfs") || key.starts_with("evolution-")
}

/// Verifies Windows core OS binaries reside in trusted system directories when path is known,
/// preventing trivial executable-rename bypasses (e.g. copied `dwm.exe` in Downloads).
pub fn is_os_protected_with_path(key: &str, exe_path: Option<&std::path::Path>) -> bool {
    if !is_os_protected(key) {
        return false;
    }
    #[cfg(windows)]
    if matches_list(key, WINDOWS_CORE_OS_BINARIES) {
        if let Some(p) = exe_path {
            let lower = p.to_string_lossy().to_ascii_lowercase().replace('/', "\\");
            let sys_root = std::env::var("SystemRoot")
                .unwrap_or_else(|_| r"C:\Windows".to_string())
                .to_ascii_lowercase();
            let in_windows = lower.starts_with(&format!("{sys_root}\\"))
                || lower.starts_with(r"c:\program files\windowsapps\");
            return in_windows;
        }
    }
    #[cfg(not(windows))]
    let _ = exe_path;
    true
}

pub fn is_tamper_tool(key: &str) -> bool {
    if testing_task_manager(key) {
        return false;
    }
    matches_list(key, TAMPER_TOOLS)
}

pub fn is_browser(key: &str) -> bool {
    matches_list(key, BROWSERS)
}

/// Friendly name shown in warnings and logs.
pub fn display_name_for(key: &str) -> &str {
    match key {
        "chrome" | "google-chrome" | "google-chrome-stable" | "google chrome" => "Google Chrome",
        "msedge" | "microsoft-edge" | "microsoft-edge-stable" | "microsoft edge" => "Microsoft Edge",
        "brave" | "brave-browser" | "brave browser" => "Brave Browser",
        "firefox" | "firefox-bin" | "firefox-esr" => "Mozilla Firefox",
        "opera" => "Opera Browser",
        "vivaldi" | "vivaldi-bin" => "Vivaldi Browser",
        "code" => "VS Code",
        "idea64" => "IntelliJ IDEA",
        "devenv" => "Visual Studio",
        "taskmgr" => "Task Manager",
        "activity monitor" => "Activity Monitor",
        "gnome-system-monitor" => "System Monitor",
        _ => key,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keys_are_os_neutral() {
        assert_eq!(process_key("C:\\Program Files\\Code.exe"), "code");
        assert_eq!(process_key("/usr/share/code/code"), "code");
        assert_eq!(process_key("Google Chrome"), "google chrome");
        assert_eq!(process_key("\"steam.exe\""), "steam");
        assert_eq!(process_key("Discord.app"), "discord");
    }

    #[test]
    fn desktop_is_never_a_target() {
        for k in ["gnome-shell", "xorg", "xwayland", "pipewire", "explorer", "dwm", "finder",
                  "windowserver", "gsd-power", "nautilus", "tauri-app", "webkitwebprocess"] {
            assert!(is_os_protected(k), "{k} must be protected");
        }
        for k in ["steam", "discord", "spotify", "code"] {
            assert!(!is_os_protected(k), "{k} must not be protected");
        }
    }

    #[test]
    fn task_manager_follows_testing_switch() {
        if ALLOW_TASK_MANAGER_FOR_TESTING {
            assert!(is_os_protected("taskmgr"));
            assert!(!is_tamper_tool("taskmgr"));
        } else {
            assert!(is_tamper_tool("taskmgr"));
            assert!(!is_os_protected("taskmgr"));
        }
        assert_eq!(is_os_protected("gnome-system-monitor"), ALLOW_TASK_MANAGER_FOR_TESTING);
        assert_eq!(is_os_protected("activity monitor"), ALLOW_TASK_MANAGER_FOR_TESTING);
        // third-party process killers are always locked during focus blocks
        assert!(is_tamper_tool("procexp64"));
        assert!(is_tamper_tool("processhacker"));
        assert!(is_tamper_tool("xkill"));
    }

    #[test]
    fn original_windows_whitelist_is_kept() {
        for k in ["explorer", "systemsettings", "applicationframehost", "startmenuexperiencehost", "searchhost",
                  "powershell", "rustup", "cargo", "rustc", "git", "textinputhost", "ctfmon", "conhost", "cmd",
                  "dwm", "rundll32", "dllhost", "smartscreen", "services", "lsass", "svchost", "wininit",
                  "winlogon", "csrss", "smss", "fontdrvhost", "spoolsv", "shellexperiencehost",
                  "securityhealthservice", "searchindexer", "wlanext", "oneapp.igcc.winservice", "igfxem",
                  "wsl", "wslhost", "sdes", "sdes_v3", "tauri-app"] {
            assert!(is_os_protected(k), "{k} must stay allowed");
        }
    }

    #[test]
    fn browsers_detected_on_all_platforms() {
        for k in ["chrome", "msedge", "google-chrome", "chromium-browser", "firefox", "google chrome", "brave-browser"] {
            assert!(is_browser(k), "{k}");
        }
        assert!(!is_browser("code"));
    }

    #[cfg(windows)]
    #[test]
    fn rejects_spoofed_windows_system_binary_outside_system_dir() {
        assert!(is_os_protected_with_path(
            "explorer",
            Some(std::path::Path::new(r"C:\Windows\explorer.exe")),
        ));
        assert!(!is_os_protected_with_path(
            "explorer",
            Some(std::path::Path::new(r"C:\Users\Student\Downloads\explorer.exe")),
        ));
    }
}
