use crate::db::DbPool;
use rusqlite::params;
use serde::Serialize;
use std::collections::HashSet;
#[cfg(windows)]
use std::os::windows::fs::MetadataExt;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::Instant;
use sysinfo::Disks;
use tauri::{AppHandle, Emitter};

static FILE_SCAN_CANCEL: AtomicBool = AtomicBool::new(false);
static FILE_SCAN_RUNNING: AtomicBool = AtomicBool::new(false);
static FILES_SCANNED: AtomicU64 = AtomicU64::new(0);

#[cfg(windows)]
const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0400;

struct ScanRunGuard;
impl Drop for ScanRunGuard {
    fn drop(&mut self) {
        FILE_SCAN_RUNNING.store(false, Ordering::SeqCst);
    }
}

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
    indexed_files: Vec<FileEntryLite>,
}

const MAX_DEPTH: usize = 64;
const LARGEST_KEEP: usize = 120;
const INDEX_BATCH_CAP: usize = 250_000;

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

/// Virtual / protected OS dirs and legacy Windows junctions skipped to prevent permission loops or OS churn.
fn is_os_protected_dir(path: &std::path::Path, name: &str, include_dev: bool) -> bool {
    let lower = name.to_ascii_lowercase();
    if matches!(
        lower.as_str(),
        "$recycle.bin"
            | "$winreagent"
            | "$windows.~bt"
            | "$windows.~ws"
            | "$sysreset"
            | "system volume information"
            | "recovery"
            | "config.msi"
            | "msocache"
            | "perflogs"
            | "winsxs"
            | "windows.old"
            | "documents and settings"
            | "onedrivetemp"
    ) {
        return true;
    }

    let full = path.to_string_lossy().to_ascii_lowercase().replace('/', "\\");
    if full == r"c:\windows"
        || full.starts_with(r"c:\windows\winsxs")
        || full.starts_with(r"c:\windows\servicing")
        || full == r"c:\program files\windowsapps"
    {
        return true;
    }
    #[cfg(target_os = "linux")]
    if matches!(full.as_str(), "/proc" | "/sys" | "/dev" | "/run" | "/tmp") {
        return true;
    }
    #[cfg(target_os = "macos")]
    if matches!(full.as_str(), "/system" | "/dev" | "/private/var/vm") {
        return true;
    }

    if !include_dev
        && matches!(
            lower.as_str(),
            "node_modules" | ".git" | ".svn" | "__pycache__" | ".venv" | "venv" | ".cargo"
        )
    {
        return true;
    }

    false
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
    include_dev: bool,
    state: &mut ScanState,
    progress_counter: &mut u64,
    last_emit: &mut Instant,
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
        // Skip symlinks / NTFS junctions so directory loops cannot cause unbounded recursion.
        if entry.file_type().map(|t| t.is_symlink()).unwrap_or(false) {
            continue;
        }
        let path = entry.path();
        let Ok(meta) = std::fs::symlink_metadata(&path) else {
            continue;
        };

        if meta.is_dir() {
            #[cfg(windows)]
            if (meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT) != 0 {
                continue;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            if is_os_protected_dir(&path, &name, include_dev) {
                continue;
            }
            walk_dir(&path, depth + 1, include_dev, state, progress_counter, last_emit, app);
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

        let lite = FileEntryLite {
            path: path.to_string_lossy().to_string(),
            name,
            size_bytes: size,
            category,
            modified_ts,
        };
        if state.indexed_files.len() < INDEX_BATCH_CAP {
            state.indexed_files.push(lite.clone());
        }
        push_largest(&mut state.largest, lite);

        *progress_counter += 1;
        let n = FILES_SCANNED.fetch_add(1, Ordering::Relaxed) + 1;
        if *progress_counter % 400 == 0 || last_emit.elapsed().as_millis() >= 250 {
            *last_emit = Instant::now();
            let _ = app.emit(
                "file-scan-progress",
                serde_json::json!({
                    "scanned_files": n,
                    "current_root": dir.to_string_lossy(),
                    "phase": "scanning",
                }),
            );
        }
    }
}

/// Lists all fixed local drives (e.g. C:\, D:\) and personal folders on the laptop.
pub fn list_scan_roots() -> serde_json::Value {
    let mut fixed_drives = Vec::new();
    let mut seen = HashSet::new();
    let disks = Disks::new_with_refreshed_list();
    for disk in disks.list() {
        if disk.is_removable() {
            continue;
        }
        let mount = disk.mount_point().to_string_lossy().to_string();
        if !mount.is_empty() && seen.insert(mount.to_ascii_lowercase()) {
            fixed_drives.push(mount);
        }
    }
    fixed_drives.sort();

    let quick_folders = quick_user_roots();
    serde_json::json!({
        "fixedDrives": fixed_drives,
        "quickFolders": quick_folders,
    })
}

fn quick_user_roots() -> Vec<String> {
    let mut roots = Vec::new();
    if let Some(home) = dirs::home_dir() {
        for sub in ["Downloads", "Documents", "Desktop", "Pictures", "Videos", "Music"] {
            let p = home.join(sub);
            if p.exists() {
                roots.push(p.to_string_lossy().to_string());
            }
        }
        if roots.is_empty() {
            roots.push(home.to_string_lossy().to_string());
        }
    }
    roots
}

fn all_drive_roots() -> Vec<String> {
    let info = list_scan_roots();
    let drives: Vec<String> = info["fixedDrives"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(str::to_string))
                .collect()
        })
        .unwrap_or_default();

    if drives.is_empty() {
        quick_user_roots()
    } else {
        drives
    }
}

pub fn run_scan(
    pool: &DbPool,
    app: AppHandle,
    roots: Vec<String>,
    all_drives: bool,
    include_dev: bool,
) -> Result<serde_json::Value, String> {
    if FILE_SCAN_RUNNING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Err("A file scan is already in progress.".to_string());
    }
    let _run_guard = ScanRunGuard;

    FILE_SCAN_CANCEL.store(false, Ordering::SeqCst);
    FILES_SCANNED.store(0, Ordering::SeqCst);

    let roots = if !roots.is_empty() {
        roots
    } else if all_drives {
        all_drive_roots()
    } else {
        quick_user_roots()
    };
    let started = std::time::Instant::now();

    let mut state = ScanState::default();
    let mut progress_counter: u64 = 0;
    let mut last_emit = Instant::now();

    for root in &roots {
        if is_cancelled() {
            break;
        }
        let p = PathBuf::from(root);
        if p.exists() {
            let _ = app.emit(
                "file-scan-progress",
                serde_json::json!({
                    "scanned_files": state.total_files,
                    "current_root": p.to_string_lossy(),
                    "phase": "scanning",
                }),
            );
            walk_dir(&p, 0, include_dev, &mut state, &mut progress_counter, &mut last_emit, &app);
        }
    }

    let _ = app.emit(
        "file-scan-progress",
        serde_json::json!({
            "scanned_files": state.total_files,
            "current_root": format!("Saving {} indexed entries to database...", state.indexed_files.len()),
            "phase": "saving",
        }),
    );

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
        "indexedCount": state.indexed_files.len(),
        "categories": categories,
        "largest": state.largest,
        "junk": junk,
        "durationMs": duration_ms,
        "cancelled": is_cancelled(),
        "scannedAt": chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
    });

    let mut conn = pool.get().map_err(|e| e.to_string())?;
    let tx = conn
        .transaction()
        .map_err(|e| format!("begin file scan save transaction: {e}"))?;

    tx.execute("DELETE FROM scanned_files", [])
        .map_err(|e| format!("clear scanned files index: {e}"))?;
    {
        let mut insert_stmt = tx
            .prepare_cached(
                "INSERT INTO scanned_files (path, name, size_bytes, category, modified_ts)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
            )
            .map_err(|e| format!("prepare scanned files insert: {e}"))?;
        for f in &state.indexed_files {
            insert_stmt
                .execute(params![
                    f.path,
                    f.name,
                    f.size_bytes as i64,
                    f.category,
                    f.modified_ts
                ])
                .map_err(|e| format!("insert scanned file '{}': {e}", f.name))?;
        }
    }

    tx.execute(
        "INSERT INTO file_scan_reports (roots_json, categories_json, largest_json, total_files, total_bytes, junk_json, duration_ms)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            payload["roots"].to_string(),
            payload["categories"].to_string(),
            payload["largest"].to_string(),
            state.total_files as i64,
            state.total_bytes as i64,
            payload["junk"].to_string(),
            duration_ms,
        ],
    )
    .map_err(|e| format!("save file scan report: {e}"))?;

    tx.commit()
        .map_err(|e| format!("commit file scan save transaction: {e}"))?;

    let _ = app.emit("file-scan-complete", payload.clone());
    Ok(payload)
}

/// Searches indexed laptop files by name/path substring and optional category.
pub fn search_scanned_files(
    pool: &DbPool,
    query: &str,
    category: Option<&str>,
    limit: usize,
) -> Result<Vec<FileEntryLite>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let trimmed = query.trim();
    let like = format!("%{trimmed}%");
    let cap = limit.clamp(1, 200) as i64;
    let cat_filter = category
        .map(str::trim)
        .filter(|c| !c.is_empty() && !c.eq_ignore_ascii_case("all"));

    let mut results = Vec::new();
    if let Some(cat) = cat_filter {
        let mut stmt = conn
            .prepare(
                "SELECT path, name, size_bytes, category, modified_ts
                 FROM scanned_files
                 WHERE LOWER(category) = LOWER(?1)
                   AND (LOWER(name) LIKE LOWER(?2) OR LOWER(path) LIKE LOWER(?2))
                 ORDER BY size_bytes DESC
                 LIMIT ?3",
            )
            .map_err(|e| format!("prepare filtered file search: {e}"))?;
        let rows = stmt
            .query_map(params![cat, like, cap], |row| {
                Ok(FileEntryLite {
                    path: row.get(0)?,
                    name: row.get(1)?,
                    size_bytes: row.get::<_, i64>(2)?.max(0) as u64,
                    category: row.get(3)?,
                    modified_ts: row.get(4)?,
                })
            })
            .map_err(|e| format!("query filtered files: {e}"))?;
        for r in rows.flatten() {
            results.push(r);
        }
    } else {
        let mut stmt = conn
            .prepare(
                "SELECT path, name, size_bytes, category, modified_ts
                 FROM scanned_files
                 WHERE LOWER(name) LIKE LOWER(?1) OR LOWER(path) LIKE LOWER(?1)
                 ORDER BY size_bytes DESC
                 LIMIT ?2",
            )
            .map_err(|e| format!("prepare file search: {e}"))?;
        let rows = stmt
            .query_map(params![like, cap], |row| {
                Ok(FileEntryLite {
                    path: row.get(0)?,
                    name: row.get(1)?,
                    size_bytes: row.get::<_, i64>(2)?.max(0) as u64,
                    category: row.get(3)?,
                    modified_ts: row.get(4)?,
                })
            })
            .map_err(|e| format!("query scanned files: {e}"))?;
        for r in rows.flatten() {
            results.push(r);
        }
    }

    Ok(results)
}

pub fn latest_report(pool: &DbPool) -> Result<Option<serde_json::Value>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let indexed_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM scanned_files", [], |row| row.get(0))
        .unwrap_or(0);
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
                "indexedCount": indexed_count,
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
