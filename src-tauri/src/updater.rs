use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

const DEFAULT_MANIFEST_URL: &str = "https://sdes-website.vercel.app/version.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub notes: String,
    pub date: String,
    pub download_url: String,
}

#[derive(Debug, Clone, Serialize)]
struct UpdateProgressEvent {
    downloaded: u64,
    total: u64,
    percent: u8,
    status: String,
}

#[derive(Debug, Deserialize)]
struct RemoteVersionManifest {
    version: String,
    #[serde(default)]
    date: String,
    #[serde(default)]
    notes: String,
    windows: Option<PlatformUrl>,
    linux: Option<LinuxUrls>,
    macos: Option<PlatformUrl>,
}

#[derive(Debug, Deserialize)]
struct PlatformUrl {
    url: String,
}

#[derive(Debug, Deserialize)]
struct LinuxUrls {
    deb: Option<String>,
    rpm: Option<String>,
}

fn parse_semver(v: &str) -> (u64, u64, u64) {
    let clean = v.trim().trim_start_matches('v').trim_start_matches('V');
    let mut parts = clean.split(['.', '-', '+']);
    let major = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let minor = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let patch = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    (major, minor, patch)
}

fn is_newer(remote: &str, current: &str) -> bool {
    parse_semver(remote) > parse_semver(current)
}

fn pick_download_url(manifest: &RemoteVersionManifest) -> String {
    #[cfg(target_os = "windows")]
    {
        if let Some(w) = &manifest.windows {
            return w.url.clone();
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Some(m) = &manifest.macos {
            return m.url.clone();
        }
    }
    #[cfg(target_os = "linux")]
    {
        if let Some(l) = &manifest.linux {
            if let Some(deb) = &l.deb {
                return deb.clone();
            }
            if let Some(rpm) = &l.rpm {
                return rpm.clone();
            }
        }
    }
    manifest
        .windows
        .as_ref()
        .map(|w| w.url.clone())
        .unwrap_or_else(|| "https://sdes-website.vercel.app/".to_string())
}

#[tauri::command]
pub async fn check_app_update(app: AppHandle) -> Result<UpdateCheckResult, String> {
    let current = app.package_info().version.to_string();
    let ts = chrono::Utc::now().timestamp();
    let url = format!("{DEFAULT_MANIFEST_URL}?t={ts}");

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| format!("http client error: {e}"))?;

    let resp = client
        .get(&url)
        .header("Cache-Control", "no-cache")
        .send()
        .await
        .map_err(|e| format!("failed to reach update server: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("update server returned HTTP {}", resp.status()));
    }

    let manifest: RemoteVersionManifest = resp
        .json()
        .await
        .map_err(|e| format!("invalid version manifest: {e}"))?;

    let download_url = pick_download_url(&manifest);
    let update_available = is_newer(&manifest.version, &current);

    Ok(UpdateCheckResult {
        current_version: current,
        latest_version: manifest.version,
        update_available,
        notes: manifest.notes,
        date: manifest.date,
        download_url,
    })
}

#[tauri::command]
pub async fn download_and_install_update(
    app: AppHandle,
    download_url: String,
) -> Result<String, String> {
    let _ = app.emit(
        "sdes-update-progress",
        UpdateProgressEvent {
            downloaded: 0,
            total: 0,
            percent: 2,
            status: "Connecting to update server...".into(),
        },
    );

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(300))
        .build()
        .map_err(|e| format!("http client error: {e}"))?;

    let mut resp = client
        .get(&download_url)
        .header("Cache-Control", "no-cache")
        .send()
        .await
        .map_err(|e| format!("download failed: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("download returned HTTP {}", resp.status()));
    }

    let total = resp.content_length().unwrap_or(0);
    let file_name = if cfg!(target_os = "windows") {
        "SDES_V3_Update_Setup.exe"
    } else if cfg!(target_os = "macos") {
        "install-sdes-mac.command"
    } else if download_url.ends_with(".rpm") {
        "SDES_V3_x86_64.rpm"
    } else {
        "SDES_V3_amd64.deb"
    };

    let dest_dir = if cfg!(target_os = "windows") {
        std::env::temp_dir()
    } else {
        dirs::download_dir().unwrap_or_else(std::env::temp_dir)
    };
    let dest_path = dest_dir.join(file_name);

    let mut bytes_buf: Vec<u8> = if total > 0 {
        Vec::with_capacity(total as usize)
    } else {
        Vec::new()
    };

    let mut downloaded: u64 = 0;
    let mut last_pct: u8 = 0;

    while let Some(chunk) = resp
        .chunk()
        .await
        .map_err(|e| format!("stream error: {e}"))?
    {
        downloaded += chunk.len() as u64;
        bytes_buf.extend_from_slice(&chunk);

        let pct = if total > 0 {
            ((downloaded * 100) / total).min(100) as u8
        } else {
            50
        };
        if pct != last_pct || downloaded == total {
            last_pct = pct;
            let mb_done = downloaded as f64 / (1024.0 * 1024.0);
            let status = if total > 0 {
                let mb_total = total as f64 / (1024.0 * 1024.0);
                format!("Downloading update... {mb_done:.1} / {mb_total:.1} MB ({pct}%)")
            } else {
                format!("Downloading update... {mb_done:.1} MB")
            };
            let _ = app.emit(
                "sdes-update-progress",
                UpdateProgressEvent {
                    downloaded,
                    total,
                    percent: pct,
                    status,
                },
            );
        }
    }

    if bytes_buf.is_empty() {
        return Err("downloaded update file was empty".into());
    }

    std::fs::write(&dest_path, &bytes_buf)
        .map_err(|e| format!("failed to write update file: {e}"))?;

    let _ = app.emit(
        "sdes-update-progress",
        UpdateProgressEvent {
            downloaded,
            total: total.max(downloaded),
            percent: 100,
            status: "Installing update and restarting SDOES V3...".into(),
        },
    );

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;

        let current_exe = std::env::current_exe()
            .map_err(|e| format!("cannot resolve current executable: {e}"))?;
        let script_path = std::env::temp_dir().join("sdes_v3_apply_update.cmd");

        let installer_str = dest_path.to_string_lossy();
        let exe_str = current_exe.to_string_lossy();

        // Wait for this process to release its exe lock, run NSIS silently (/S),
        // then relaunch the freshly installed executable automatically.
        let script = format!(
            "@echo off\r\n\
             timeout /t 2 /nobreak >nul\r\n\
             start /wait \"\" \"{installer_str}\" /S\r\n\
             timeout /t 1 /nobreak >nul\r\n\
             if exist \"{exe_str}\" (\r\n\
               start \"\" \"{exe_str}\"\r\n\
             )\r\n\
             del \"{installer_str}\" >nul 2>&1\r\n\
             del \"%~f0\" >nul 2>&1\r\n"
        );

        std::fs::write(&script_path, script)
            .map_err(|e| format!("failed to create updater helper script: {e}"))?;

        std::process::Command::new("cmd")
            .args(["/C", "start", "", "/B", &script_path.to_string_lossy()])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("failed to launch installer: {e}"))?;

        let app_clone = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(700)).await;
            app_clone.exit(0);
        });

        Ok("installing".into())
    }

    #[cfg(not(target_os = "windows"))]
    {
        use tauri_plugin_opener::OpenerExt;
        let _ = app
            .opener()
            .open_path(dest_path.to_string_lossy().to_string(), None::<&str>);
        Ok(dest_path.to_string_lossy().to_string())
    }
}
