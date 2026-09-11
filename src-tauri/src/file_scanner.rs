use crate::db::DbPool;
use rusqlite::params;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use tauri::{AppHandle, Emitter};

static FILE_SCAN_CANCEL: AtomicBool = AtomicBool::new(false);
static FILES_SCANNED: AtomicU64 = AtomicU64::new(0);

pub fn cancel_file_scan() {
    FILE_SCAN_CANCEL.store(true, Ordering::SeqCst);
}

fn is_cancelled() -> bool {
    FILE_SCAN_CANCEL.load(Ordering::SeqCst)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileEntryLite {
    pub path: String,
    pub name: String,
    pub size_bytes: u64,
    pub category: String,
    pub modified_ts: i64,
}

#[derive(Debug, Default)]
struct ScanState {
    total_files: u64,
    total_bytes: u64,
    categories: std::collections::HashMap<String, (u64, u64)>, // name -> (count, bytes)
    largest: Vec<FileEntryLite>,
}

const MAX_DEPTH: usize = 9;
const LARGEST_KEEP: usize = 120;

fn category_for(ext: &str) -> &'static str {
    match ext {
        "pdf" => "PDF",
        "doc" | "docx" | "odt" | "rtf" | "txt" | "md" | "tex" | "epub" | "mobi" => "Documents",
        "png" | "jpg" | "jpeg" | "gif" | "bmp" | "webp" | "svg" | "heic" | "tiff" | "ico" => {
            "Images"
        }
        "mp4" | "mkv" | "avi" | "mov" | "webm" | "wmv" | "flv" | "m4v" | "mpg" | "mpeg" => {
            "Videos"
        }
        "mp3" | "wav" | "flac" | "aac" | "ogg" | "m4a" | "wma" => "Audio",
        "zip" | "rar" | "7z" | "tar" | "gz" | "bz2" | "xz" | "iso" => "Archives",
        "js" | "ts" | "tsx" | "jsx" | "py" | "rs" | "go" | "java" | "c" | "cpp" | "h" | "hpp"
        | "cs" | "rb" | "php" | "swift" | "kt" | "html" | "css" | "scss" | "json" | "xml"
        | "yml" | "yaml" | "toml" | "sh" | "bat" | "ps1" | "sql" | "ipynb" => "Code",
        "exe" | "msi" | "dmg" | "deb" | "rpm" | "appimage" | "apk" => "Installers",
        "xls" | "xlsx" | "csv" | "ods" | "ppt" | "pptx" | "odp" => "Spreadsheets & Slides",
        _ => "Other",
    }
}

/// Directories never worth indexing (caches, node_modules, VCS internals…)
fn is_noise_dir(name: &str) -> bool {
    matches!(
        name.to_ascii_lowercase().as_str(),
        "node_modules"
            | ".git"
            | ".svn"
            | "__pycache__"
            | ".venv"
            | "venv"
            | "site-packages"
            | ".cargo"
            | ".rustup"
            | "cache"
            | "caches"
            | "$recycle.bin"
            | "system volume information"
            | "appdata"
    )
}

fn push_largest(largest: &mut Vec<FileEntryLite>, entry: FileEntryLite) {
    if largest.len() < LARGEST_KEEP {
        largest.push(entry);
        largest.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    } else if let Some(last) = largest.last() {
        if entry.size_bytes > last.size_bytes {
            largest.pop();
            largest.push(entry);
            largest.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
        }
    }
}

fn walk_dir(
    dir: &std::path::Path,
    depth: usize,
    state: &mut ScanState,
    progress_counter: &mut u64,
    app: &AppHandle,
) {
    if is_cancelled() || depth > MAX_DEPTH {
        return;
    }
    let entries = match std::fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };

    for entry in entries.flatten() {
        if is_cancelled() {
            return;
        }
        let path = entry.path();
        let Ok(meta) = entry.metadata() else { continue };

        if meta.is_dir() {
            let name = entry.file_name().to_string_lossy().to_string();
            if is_noise_dir(&name) {
                continue;
            }
            // Do not descend into other users' system dirs on unix
            walk_dir(&path, depth + 1, state, progress_counter, app);
            continue;
        }

        if !meta.is_file() {
            continue;
        }

        let size = meta.len();
        let name = entry.file_name().to_string_lossy().to_string();
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
            .unwrap_or_default();
        let category = category_for(&ext).to_string();
        let modified_ts = meta
            .modified()
            .ok()
            .and_then(|m| m.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);

        state.total_files += 1;
        state.total_bytes += size;
        let cat_entry = state.categories.entry(category.clone()).or_insert((0, 0));
        cat_entry.0 += 1;
        cat_entry.1 += size;

        push_largest(
            &mut state.largest,
            FileEntryLite {
                path: path.to_string_lossy().to_string(),
                name,
                size_bytes: size,
                category,
                modified_ts,
            },
        );

        *progress_counter += 1;
        let n = FILES_SCANNED.fetch_add(1, Ordering::Relaxed);
        if *progress_counter % 250 == 0 {
            let _ = app.emit(
                "file-scan-progress",
                serde_json::json!({ "scanned_files": n + 1 }),
            );
        }
    }
}

fn default_roots() -> Vec<String> {
    let mut roots = Vec::new();
    if let Some(home) = dirs::home_dir() {
        for sub in ["Downloads", "Documents", "Desktop", "Pictures", "Videos", "Music"] {
            let p = home.join(sub);
            if p.exists() {
                roots.push(p.to_string_lossy().to_string());
            }
        }
        // Windows may localize these; fall back to home itself
        if roots.is_empty() {
            roots.push(home.to_string_lossy().to_string());
        }
    }
    roots
}

pub fn run_scan(pool: &DbPool, app: AppHandle, roots: Vec<String>) -> Result<serde_json::Value, String> {
    FILE_SCAN_CANCEL.store(false, Ordering::SeqCst);
    FILES_SCANNED.store(0, Ordering::SeqCst);

    let roots = if roots.is_empty() { default_roots() } else { roots };
    let started = std::time::Instant::now();

    let mut state = ScanState::default();
    let mut progress_counter: u64 = 0;

    for root in &roots {
        if is_cancelled() {
            break;
        }
        let p = PathBuf::from(root);
        if p.exists() {
            walk_dir(&p, 0, &mut state, &mut progress_counter, &app);
        }
    }

    let duration_ms = started.elapsed().as_millis() as i64;

    let mut categories: Vec<serde_json::Value> = state
        .categories
        .into_iter()
        .filter(|(_, (_, bytes))| *bytes > 0)
        .map(|(name, (count, bytes))| {
            serde_json::json!({ "category": name, "count": count, "bytes": bytes })
        })
        .collect();
    categories.sort_by(|a, b| {
        b["bytes"]
            .as_u64()
            .unwrap_or(0)
            .cmp(&a["bytes"].as_u64().unwrap_or(0))
    });

    // Junk candidates: large files in any scanned root untouched for 60+ days
    let cutoff = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64 - 60 * 24 * 3600)
        .unwrap_or(0);
    let junk: Vec<&FileEntryLite> = state
        .largest
        .iter()
        .filter(|f| f.modified_ts > 0 && f.modified_ts < cutoff && f.size_bytes > 50 * 1024 * 1024)
        .take(40)
        .collect();

    let payload = serde_json::json!({
        "roots": roots,
        "totalFiles": state.total_files,
        "totalBytes": state.total_bytes,
        "categories": categories,
        "largest": state.largest,
        "junk": junk,
        "durationMs": duration_ms,
        "cancelled": is_cancelled(),
        "scannedAt": chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
    });

    // Persist snapshot
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO file_scan_reports (roots_json, categories_json, largest_json, total_files, total_bytes, junk_json, duration_ms)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            payload["roots"].to_string(),
            payload["categories"].to_string(),
            payload["largest"].to_string(),
            state_total_files(&payload),
            payload["totalBytes"].as_u64().unwrap_or(0),
            payload["junk"].to_string(),
            duration_ms,
        ],
    )
    .map_err(|e| format!("save file scan report: {e}"))?;

    let _ = app.emit("file-scan-complete", payload.clone());
    Ok(payload)
}

fn state_total_files(payload: &serde_json::Value) -> i64 {
    payload["totalFiles"].as_u64().unwrap_or(0) as i64
}

pub fn latest_report(pool: &DbPool) -> Result<Option<serde_json::Value>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let result = conn.query_row(
        "SELECT roots_json, categories_json, largest_json, total_files, total_bytes, junk_json, duration_ms, scanned_at
         FROM file_scan_reports ORDER BY id DESC LIMIT 1",
        [],
        |row| {
            let roots: String = row.get(0)?;
            let cats: String = row.get(1)?;
            let largest: String = row.get(2)?;
            let total_files: i64 = row.get(3)?;
            let total_bytes: i64 = row.get(4)?;
            let junk: String = row.get(5)?;
            let duration_ms: i64 = row.get(6)?;
            let scanned_at: String = row.get(7)?;
            Ok(serde_json::json!({
                "roots": serde_json::from_str::<serde_json::Value>(&roots).unwrap_or(serde_json::json!([])),
                "categories": serde_json::from_str::<serde_json::Value>(&cats).unwrap_or(serde_json::json!([])),
                "largest": serde_json::from_str::<serde_json::Value>(&largest).unwrap_or(serde_json::json!([])),
                "totalFiles": total_files,
                "totalBytes": total_bytes,
                "junk": serde_json::from_str::<serde_json::Value>(&junk).unwrap_or(serde_json::json!([])),
                "durationMs": duration_ms,
                "scannedAt": scanned_at,
            }))
        },
    );
    match result {
        Ok(v) => Ok(Some(v)),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(e) => Err(format!("read file scan report: {e}")),
    }
}
