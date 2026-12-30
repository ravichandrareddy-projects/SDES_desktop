use crate::db::DbPool;

use chrono::Local;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};



#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScheduleBlock {
    pub id: Option<i64>,
    pub task_name: String,
    pub start_time: String,
    pub end_time: String,
    pub date_stamp: String,
    pub status: String,
    #[serde(default)]
    pub template_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssignedResource {
    pub id: Option<i64>,
    pub schedule_id: i64,
    pub resource_type: String,
    pub resource_value: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum TaskKind {
    Development,
    Study,
    Break,
    General,
}





fn classify_task(task_name: &str) -> TaskKind {
    let lower = task_name.to_ascii_lowercase();
    if lower.contains("break") || lower.contains("lunch") || lower.contains("rest") {
        return TaskKind::Break;
    }
    if lower.contains("python")
        || lower.contains("programming")
        || lower.contains("engineering")
        || lower.contains("development")
        || lower.contains("project")
        || lower.contains("code")
        || lower.contains("software")
        || lower.contains("web")
        || lower.contains("api")
    {
        return TaskKind::Development;
    }
    if lower.contains("dsa")
        || lower.contains("study")
        || lower.contains("machine learning")
        || lower.contains("reading")
        || lower.contains("book")
        || lower.contains("exam")
        || lower.contains("course")
        || lower.contains("lecture")
    {
        return TaskKind::Study;
    }
    TaskKind::General
}



fn documentation_for_task(task_name: &str) -> Vec<(&'static str, &'static str)> {
    let lower = task_name.to_ascii_lowercase();
    let mut docs = Vec::new();

    if lower.contains("python") {
        docs.push(("documentation", "https://docs.python.org/3/"));
        docs.push(("website", "https://www.google.com/search?q=python+programming+reference"));
        docs.push(("youtube", "https://www.youtube.com/results?search_query=python+programming+tutorial"));
    }
    if lower.contains("engineering") || lower.contains("management") {
        docs.push(("documentation", "https://www.apm.org.uk/"));
        docs.push(("website", "https://www.google.com/search?q=engineering+management"));
    }
    if lower.contains("dsa") || lower.contains("algorithm") {
        docs.push(("documentation", "https://leetcode.com/problemset/"));
        docs.push(("youtube", "https://www.youtube.com/results?search_query=data+structures+algorithms"));
    }
    if lower.contains("machine learning") || lower.contains("ml") {
        docs.push(("documentation", "https://scikit-learn.org/stable/"));
        docs.push(("youtube", "https://www.youtube.com/results?search_query=machine+learning+tutorial"));
    }
    if lower.contains("web") || lower.contains("react") || lower.contains("typescript") {
        docs.push(("documentation", "https://developer.mozilla.org/"));
        docs.push(("youtube", "https://www.youtube.com/results?search_query=web+development+tutorial"));
    }

    if docs.is_empty() {
        docs.push(("documentation", "https://www.google.com/"));
        docs.push(("website", "https://developer.mozilla.org/"));
    }

    docs
}

fn default_book_folder(task_name: &str) -> String {
    let lower = task_name.to_ascii_lowercase();
    let subfolder = if lower.contains("python") {
        "Python"
    } else if lower.contains("engineering") {
        "Engineering"
    } else if lower.contains("dsa") {
        "DSA"
    } else if lower.contains("machine learning") {
        "Machine Learning"
    } else {
        "General Study"
    };

    // Cross-platform Documents dir (Windows / macOS / Linux)
    if let Some(docs) = dirs::document_dir() {
        return docs.join("SDOES").join("Books").join(subfolder).to_string_lossy().to_string();
    }
    if let Some(home) = dirs::home_dir() {
        return home
            .join("Documents")
            .join("SDOES")
            .join("Books")
            .join(subfolder)
            .to_string_lossy()
            .to_string();
    }
    format!("SDES/Books/{subfolder}")
}

fn query_installed_path(
    conn: &Connection,
    like_patterns: &[&str],
    exe_patterns: &[&str],
) -> Option<String> {
    for pattern in like_patterns {
        let like = format!("%{pattern}%");
        if let Ok(path) = conn.query_row(
            "SELECT COALESCE(install_path, display_name)
             FROM installed_apps
             WHERE LOWER(display_name) LIKE LOWER(?1)
                OR LOWER(exe_name) LIKE LOWER(?1)
             ORDER BY is_whitelisted ASC, display_name ASC
             LIMIT 1",
            [like],
            |row| row.get::<_, String>(0),
        ) {
            if !path.trim().is_empty() {
                return Some(path);
            }
        }
    }

    for pattern in exe_patterns {
        let like = format!("%{pattern}%");
        if let Ok(path) = conn.query_row(
            "SELECT COALESCE(install_path, exe_name)
             FROM installed_apps
             WHERE LOWER(exe_name) LIKE LOWER(?1)
             ORDER BY is_whitelisted ASC
             LIMIT 1",
            [like],
            |row| row.get::<_, String>(0),
        ) {
            if !path.trim().is_empty() {
                return Some(path);
            }
        }
    }

    None
}

fn assign_resources_for_block(
    conn: &Connection,
    schedule_id: i64,
    task_name: &str,
) -> Result<Vec<AssignedResource>, String> {
    if classify_task(task_name) == TaskKind::Break {
        return Ok(Vec::new());
    }

    let kind = classify_task(task_name);
    let mut resources: Vec<AssignedResource> = Vec::new();

    let mut push_resource = |resource_type: &str, resource_value: String| {
        resources.push(AssignedResource {
            id: None,
            schedule_id,
            resource_type: resource_type.to_string(),
            resource_value,
        });
    };

    match kind {
        TaskKind::Development => {
            #[cfg(windows)]
            let default_ide = r"C:\Program Files\Microsoft VS Code\Code.exe".to_string();
            #[cfg(not(windows))]
            let default_ide = "code".to_string();

            let ide_path = query_installed_path(
                conn,
                &[
                    "Visual Studio Code",
                    "VS Code",
                    "IntelliJ",
                    "WebStorm",
                    "PyCharm",
                    "Visual Studio",
                    "Android Studio",
                ],
                &["code.exe", "code", "devenv.exe", "idea64.exe", "idea", "pycharm"],
            )
            .unwrap_or(default_ide);

            push_resource("ide", ide_path);

            if let Some(folder) = query_installed_path(
                conn,
                &["Git", "Node.js", "Python"],
                &["git.exe", "git", "node.exe", "node", "python.exe", "python3"],
            ) {
                push_resource("toolchain", folder);
            }

            for (rtype, value) in documentation_for_task(task_name) {
                push_resource(rtype, value.to_string());
            }

            let docs_folder = default_book_folder(task_name).replace("Books", "Projects");
            push_resource("documentation_folder", docs_folder);
            #[cfg(windows)]
            push_resource("app", "cmd.exe".to_string());
            #[cfg(target_os = "linux")]
            {
                let term = query_installed_path(
                    conn,
                    &["GNOME Terminal", "Terminal", "Konsole", "Ptyxis"],
                    &["gnome-terminal", "kgx", "konsole", "ptyxis"],
                )
                .unwrap_or_else(|| "gnome-terminal".to_string());
                push_resource("app", term);
            }
        }
        TaskKind::Study => {
            #[cfg(windows)]
            let default_pdf = "msedge.exe".to_string();
            #[cfg(not(windows))]
            let default_pdf = "firefox".to_string();

            let pdf_viewer = query_installed_path(
                conn,
                &["Evince", "Okular", "Document Viewer", "Adobe Acrobat", "SumatraPDF", "Foxit", "PDF-XChange"],
                &["evince", "okular", "acrobat.exe", "sumatrapdf.exe", "foxit"],
            )
            .unwrap_or(default_pdf);

            push_resource("pdf_viewer", pdf_viewer);
            push_resource("book_folder", default_book_folder(task_name));
            #[cfg(windows)]
            push_resource("app", "notepad.exe".to_string());
            #[cfg(target_os = "linux")]
            {
                let notes_app = query_installed_path(
                    conn,
                    &["Text Editor", "Obsidian", "LibreOffice Writer", "Gedit", "Kate"],
                    &["gnome-text-editor", "gedit", "kate", "obsidian", "libreoffice"],
                )
                .unwrap_or_else(|| "gnome-text-editor".to_string());
                push_resource("app", notes_app);
            }

            for (rtype, value) in documentation_for_task(task_name) {
                push_resource(rtype, value.to_string());
            }
        }
        TaskKind::General | TaskKind::Break => {
            #[cfg(windows)]
            push_resource("app", "notepad.exe".to_string());
            #[cfg(target_os = "linux")]
            {
                let notes_app = query_installed_path(
                    conn,
                    &["Text Editor", "Gedit", "Kate", "Obsidian"],
                    &["gnome-text-editor", "gedit", "kate", "obsidian"],
                )
                .unwrap_or_else(|| "gnome-text-editor".to_string());
                push_resource("app", notes_app);
            }
            for (rtype, value) in documentation_for_task(task_name) {
                push_resource(rtype, value.to_string());
            }
            push_resource("book_folder", default_book_folder(task_name));
        }
    }

    Ok(resources)
}

pub fn persist_block(
    conn: &Connection,
    block: &ScheduleBlock,
) -> Result<(i64, Vec<AssignedResource>), String> {
    conn.execute(
        "INSERT INTO schedules (task_name, start_time, end_time, date_stamp, status, template_id)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            block.task_name,
            block.start_time,
            block.end_time,
            block.date_stamp,
            block.status,
            block.template_id,
        ],
    )
    .map_err(|e| format!("insert schedule block: {e}"))?;

    let schedule_id = conn.last_insert_rowid();
    let resources = assign_resources_for_block(conn, schedule_id, &block.task_name)?;

    for resource in &resources {
        conn.execute(
            "INSERT INTO assigned_resources (schedule_id, resource_type, resource_value)
             VALUES (?1, ?2, ?3)",
            params![schedule_id, resource.resource_type, resource.resource_value],
        )
        .map_err(|e| format!("insert assigned resource: {e}"))?;
    }

    Ok((schedule_id, resources))
}



pub fn update_block(pool: &DbPool, block: ScheduleBlock) -> Result<i64, String> {
    if block.status.eq_ignore_ascii_case("deleted") {
        let id = block
            .id
            .ok_or_else(|| "cannot delete schedule block without id".to_string())?;
        delete_block(pool, id)?;
        return Ok(id);
    }

    let conn = pool.get().map_err(|e| e.to_string())?;

    let saved_id = match block.id {
        Some(id) => {
            let rows = conn
                .execute(
                    "UPDATE schedules
                     SET task_name = ?1,
                         start_time = ?2,
                         end_time = ?3,
                         date_stamp = ?4,
                         status = ?5,
                         template_id = COALESCE(?6, template_id)
                     WHERE id = ?7",
                    params![
                        block.task_name,
                        block.start_time,
                        block.end_time,
                        block.date_stamp,
                        block.status,
                        block.template_id,
                        id,
                    ],
                )
                .map_err(|e| format!("update schedule block: {e}"))?;

            if rows == 0 {
                return Err(format!("schedule block {id} not found"));
            }

            if classify_task(&block.task_name) != TaskKind::Break {
                conn.execute(
                    "DELETE FROM assigned_resources WHERE schedule_id = ?1",
                    [id],
                )
                .map_err(|e| format!("clear resources on update: {e}"))?;

                let resources = assign_resources_for_block(&conn, id, &block.task_name)?;
                for resource in resources {
                    conn.execute(
                        "INSERT INTO assigned_resources (schedule_id, resource_type, resource_value)
                         VALUES (?1, ?2, ?3)",
                        params![id, resource.resource_type, resource.resource_value],
                    )
                    .map_err(|e| format!("reinsert resource: {e}"))?;
                }
            }
            id
        }
        None => {
            let (new_id, _) = persist_block(&conn, &block)?;
            new_id
        }
    };

    Ok(saved_id)
}

/// Syncs schedule-level allowlisted apps & URLs into `assigned_resources` so
/// Recommended Resources and batch auto-launch stay consistent.
pub fn sync_assigned_resources_from_allowlist(
    conn: &Connection,
    schedule_id: i64,
    apps: &[String],
    urls: &[String],
) -> Result<(), String> {
    conn.execute(
        "DELETE FROM assigned_resources WHERE schedule_id = ?1",
        [schedule_id],
    )
    .map_err(|e| format!("clear assigned resources: {e}"))?;

    for app_exe in apps {
        let trimmed = app_exe.trim();
        if trimmed.is_empty() {
            continue;
        }
        let resource_val: String = conn
            .query_row(
                "SELECT COALESCE(install_path, exe_name) FROM installed_apps WHERE LOWER(exe_name) = LOWER(?1) LIMIT 1",
                [trimmed],
                |row| row.get(0),
            )
            .unwrap_or_else(|_| trimmed.to_string());
        conn.execute(
            "INSERT INTO assigned_resources (schedule_id, resource_type, resource_value) VALUES (?1, 'app', ?2)",
            params![schedule_id, resource_val],
        )
        .map_err(|e| format!("insert assigned app resource: {e}"))?;
    }

    for url in urls {
        let trimmed = url.trim();
        if trimmed.is_empty() {
            continue;
        }
        let lower = trimmed.to_ascii_lowercase();
        let rtype = if lower.contains("youtube.com") || lower.contains("youtu.be") {
            "youtube"
        } else {
            "website"
        };
        let normalized = if lower.starts_with("http://") || lower.starts_with("https://") {
            trimmed.to_string()
        } else {
            format!("https://{trimmed}")
        };
        conn.execute(
            "INSERT INTO assigned_resources (schedule_id, resource_type, resource_value) VALUES (?1, ?2, ?3)",
            params![schedule_id, rtype, normalized],
        )
        .map_err(|e| format!("insert assigned url resource: {e}"))?;
    }

    Ok(())
}

/// Collects `(resource_type, resource_value)` pairs for a block, falling back to
/// per-block allowlists when `assigned_resources` is empty.
pub fn collect_block_launch_targets(
    conn: &Connection,
    schedule_id: i64,
) -> Result<Vec<(String, String)>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT resource_type, resource_value
             FROM assigned_resources
             WHERE schedule_id = ?1
             ORDER BY id ASC",
        )
        .map_err(|e| format!("prepare launch targets query: {e}"))?;

    let mut targets: Vec<(String, String)> = stmt
        .query_map([schedule_id], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|e| format!("query launch targets: {e}"))?
        .filter_map(|r| r.ok())
        .collect();

    if targets.is_empty() {
        let apps = crate::db::load_schedule_permitted_apps(conn, schedule_id)?;
        for app_exe in apps {
            let val: String = conn
                .query_row(
                    "SELECT COALESCE(install_path, exe_name) FROM installed_apps WHERE LOWER(exe_name) = LOWER(?1) LIMIT 1",
                    [app_exe.trim()],
                    |row| row.get(0),
                )
                .unwrap_or_else(|_| app_exe.trim().to_string());
            if !val.is_empty() {
                targets.push(("app".to_string(), val));
            }
        }
        let urls = crate::db::load_schedule_permitted_urls(conn, schedule_id)?;
        for u in urls {
            let trimmed = u.trim();
            if trimmed.is_empty() {
                continue;
            }
            let rtype = if trimmed.to_ascii_lowercase().contains("youtube") {
                "youtube"
            } else {
                "website"
            };
            let full = if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
                trimmed.to_string()
            } else {
                format!("https://{trimmed}")
            };
            targets.push((rtype.to_string(), full));
        }
    }

    Ok(targets)
}

fn delete_block(pool: &DbPool, id: i64) -> Result<(), String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    conn.execute(
        "DELETE FROM assigned_resources WHERE schedule_id = ?1",
        [id],
    )
    .map_err(|e| format!("delete resources: {e}"))?;
    conn.execute("DELETE FROM schedules WHERE id = ?1", [id])
        .map_err(|e| format!("delete schedule: {e}"))?;
    Ok(())
}

pub fn fetch_current_day_schedule(
    pool: &DbPool,
    date_override: &str,
) -> Result<Vec<serde_json::Value>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;
    let today = if date_override.trim().is_empty() {
        Local::now().format("%Y-%m-%d").to_string()
    } else {
        date_override.to_string()
    };

    let mut stmt = conn
        .prepare(
            "SELECT id, task_name, start_time, end_time, date_stamp, status,
                    COALESCE(tick_status, 'pending'), COALESCE(focus_seconds, 0), template_id,
                    COALESCE(device_mode, 'both'), COALESCE(mobile_allowed_apps_json, '[]')
             FROM schedules
             WHERE date_stamp = ?1
             ORDER BY start_time ASC",
        )
        .map_err(|e| format!("prepare schedule query: {e}"))?;

    let block_rows = stmt
        .query_map([&today], |row| {
            Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, String>(5)?,
                row.get::<_, String>(6)?,
                row.get::<_, i64>(7)?,
                row.get::<_, Option<String>>(8)?,
                row.get::<_, String>(9)?,
                row.get::<_, String>(10)?,
            ))
        })
        .map_err(|e| format!("query schedules: {e}"))?;

    let mut result = Vec::new();

    for row in block_rows {
        let (
            id,
            task_name,
            start_time,
            end_time,
            date_stamp,
            status,
            tick_status,
            focus_seconds,
            template_id,
            device_mode,
            mobile_allowed_apps_json,
        ) = row.map_err(|e| format!("read schedule row: {e}"))?;

        let mut resource_stmt = conn
            .prepare(
                "SELECT id, schedule_id, resource_type, resource_value
                 FROM assigned_resources
                 WHERE schedule_id = ?1
                 ORDER BY id ASC",
            )
            .map_err(|e| format!("prepare resource query: {e}"))?;

        let resources: Vec<serde_json::Value> = resource_stmt
            .query_map([id], |row| {
                let resource_type: String = row.get(2)?;
                let resource_value: String = row.get(3)?;

                let path_label = std::path::Path::new(&resource_value)
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or(&resource_value);

                let label = match resource_type.as_str() {
                    "ide" | "pdf_viewer" | "toolchain" => path_label.to_string(),
                    "documentation" => "Documentation".to_string(),
                    "learning_domain" => resource_value.replace('-', " "),
                    "book_folder" | "documentation_folder" => std::path::Path::new(&resource_value)
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("Study Materials")
                        .to_string(),
                    _ => path_label.to_string(),
                };

                Ok(serde_json::json!({
                    "id": row.get::<_, i64>(0)?,
                    "scheduleId": row.get::<_, i64>(1)?,
                    "resourceType": resource_type,
                    "resourceValue": resource_value,
                    "label": label,
                    "sub": resource_value,
                }))
            })
            .map_err(|e| format!("query resources: {e}"))?
            .filter_map(|r| r.ok())
            .collect();

        // Per-block allowed apps + websites (single source of truth for enforcement UI)
        let permitted_apps: Vec<String> = {
            let mut stmt = conn
                .prepare("SELECT process_name FROM schedule_permitted_apps WHERE schedule_id = ?1 ORDER BY id")
                .map_err(|e| format!("prepare permitted apps: {e}"))?;
            let rows = stmt
                .query_map([id], |r| r.get::<_, String>(0))
                .map_err(|e| format!("query permitted apps: {e}"))?;
            rows.flatten().collect()
        };
        let permitted_urls: Vec<String> = {
            let mut stmt = conn
                .prepare("SELECT domain_pattern FROM schedule_permitted_urls WHERE schedule_id = ?1 ORDER BY id")
                .map_err(|e| format!("prepare permitted urls: {e}"))?;
            let rows = stmt
                .query_map([id], |r| r.get::<_, String>(0))
                .map_err(|e| format!("query permitted urls: {e}"))?;
            rows.flatten().collect()
        };

        let mobile_allowed_apps: Vec<String> =
            serde_json::from_str(&mobile_allowed_apps_json).unwrap_or_default();

        result.push(serde_json::json!({
            "id": id,
            "task_name": task_name,
            "start_time": start_time,
            "end_time": end_time,
            "date_stamp": date_stamp,
            "status": status,
            "tick_status": tick_status,
            "focus_seconds": focus_seconds,
            "template_id": template_id,
            "device_mode": device_mode,
            "mobile_allowed_apps": mobile_allowed_apps,
            "resources": resources,
            "permitted_apps": permitted_apps,
            "permitted_urls": permitted_urls,
        }));
    }

    Ok(result)
}

#[derive(Debug, Clone, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiBridgeScheduleBlock {
    #[serde(alias = "task_name")]
    pub task_name: String,
    #[serde(alias = "start_time")]
    pub start_time: String,
    #[serde(alias = "end_time")]
    pub end_time: String,
    #[serde(default = "default_device_mode", alias = "device_mode")]
    pub device_mode: String,
    #[serde(default, alias = "allowed_apps")]
    pub allowed_apps: Vec<String>,
    #[serde(default, alias = "allowed_websites")]
    pub allowed_websites: Vec<String>,
    #[serde(default, alias = "allowed_files")]
    pub allowed_files: Vec<String>,
    #[serde(default, alias = "mobile_allowed_apps")]
    pub mobile_allowed_apps: Vec<String>,
}

fn default_device_mode() -> String {
    "both".to_string()
}

/// Normalize an LLM-suggested desktop app label (e.g. "VS Code", "vscode", "pycharm")
/// into executable names matching Windows (.exe) and Linux binaries as well as any
/// matching `installed_apps` rows.
pub fn resolve_ai_app_names(conn: &Connection, raw_apps: &[String]) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut seen = std::collections::HashSet::new();

    let mut push = |val: String| {
        let clean = val.trim().to_string();
        if !clean.is_empty() && seen.insert(clean.to_ascii_lowercase()) {
            out.push(clean);
        }
    };

    for raw in raw_apps {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            continue;
        }
        let lower = trimmed.to_ascii_lowercase();

        // Try matching discovered installed apps first by exe_name or display_name.
        let like_pat = format!("%{lower}%");
        if let Ok(mut stmt) = conn.prepare(
            "SELECT exe_name FROM installed_apps
             WHERE LOWER(exe_name) = ?1
                OR LOWER(display_name) LIKE ?2
                OR LOWER(exe_name) LIKE ?2
             LIMIT 3",
        ) {
            if let Ok(rows) = stmt.query_map(params![lower, like_pat], |r| r.get::<_, String>(0)) {
                let matched: Vec<String> = rows.flatten().collect();
                if !matched.is_empty() {
                    for m in matched {
                        push(m);
                    }
                    continue;
                }
            }
        }

        // Cross-platform alias mapping (Windows + Linux)
        let aliases: &[&str] = match lower.as_str() {
            "vscode" | "vs code" | "visual studio code" | "code" | "code.exe" => {
                if cfg!(windows) { &["code.exe"] } else { &["code", "code-oss"] }
            }
            "pycharm" | "pycharm64" | "pycharm64.exe" => {
                if cfg!(windows) { &["pycharm64.exe", "pycharm.exe"] } else { &["pycharm", "pycharm.sh"] }
            }
            "intellij" | "intellij idea" | "idea" | "idea64.exe" => {
                if cfg!(windows) { &["idea64.exe"] } else { &["idea", "idea.sh"] }
            }
            "android studio" | "studio64.exe" => {
                if cfg!(windows) { &["studio64.exe"] } else { &["studio", "studio.sh"] }
            }
            "chrome" | "google chrome" | "chrome.exe" => {
                if cfg!(windows) { &["chrome.exe"] } else { &["google-chrome", "chromium", "chrome"] }
            }
            "edge" | "microsoft edge" | "msedge.exe" => {
                if cfg!(windows) { &["msedge.exe"] } else { &["microsoft-edge"] }
            }
            "brave" | "brave.exe" => {
                if cfg!(windows) { &["brave.exe"] } else { &["brave-browser", "brave"] }
            }
            "firefox" | "firefox.exe" => {
                if cfg!(windows) { &["firefox.exe"] } else { &["firefox"] }
            }
            "terminal" | "windows terminal" | "cmd" | "powershell" | "bash" => {
                if cfg!(windows) {
                    &["WindowsTerminal.exe", "powershell.exe", "pwsh.exe", "cmd.exe"]
                } else {
                    &["gnome-terminal", "konsole", "kitty", "alacritty", "bash", "zsh"]
                }
            }
            "python" | "python3" | "idle" => {
                if cfg!(windows) { &["python.exe", "pythonw.exe"] } else { &["python3", "python"] }
            }
            "jupyter" | "jupyter notebook" | "jupyter lab" => {
                if cfg!(windows) { &["python.exe", "chrome.exe"] } else { &["python3", "jupyter-lab"] }
            }
            "notion" | "notion.exe" => {
                if cfg!(windows) { &["Notion.exe"] } else { &["notion", "notion-app"] }
            }
            "obsidian" | "obsidian.exe" => {
                if cfg!(windows) { &["Obsidian.exe"] } else { &["obsidian"] }
            }
            _ => &[],
        };

        if !aliases.is_empty() {
            for a in aliases {
                push((*a).to_string());
            }
        } else {
            push(trimmed.to_string());
        }
    }

    out
}

fn normalize_device_mode(mode: &str) -> &'static str {
    match mode.trim().to_ascii_lowercase().as_str() {
        "laptop_strict" | "laptop-strict" | "laptop" | "desktop_only" | "desktop_strict" => "laptop_strict",
        "mobile_allowed" | "mobile-allowed" | "mobile" | "mobile_ok" => "mobile_allowed",
        _ => "both",
    }
}

/// Imports a parsed External-LLM schedule plan (`SDES_SCHEDULE_V1`) atomically,
/// populating `schedules`, `schedule_permitted_apps`, `schedule_permitted_urls`,
/// and `assigned_resources` (including matched local files/docs).
pub fn import_ai_schedule_plan(
    pool: &DbPool,
    blocks: Vec<AiBridgeScheduleBlock>,
    replace_today: bool,
) -> Result<Vec<serde_json::Value>, String> {
    if blocks.is_empty() {
        return Err("AI schedule plan contains no blocks.".to_string());
    }
    let today = Local::now().format("%Y-%m-%d").to_string();

    {
        let conn = pool.get().map_err(|e| e.to_string())?;
        if replace_today {
            // Preserve any currently active focus session's schedule row
            let active_id: Option<i64> = conn
                .query_row(
                    "SELECT schedule_id FROM focus_sessions WHERE id = 1 AND is_active = 1",
                    [],
                    |r| r.get(0),
                )
                .ok()
                .flatten();

            if let Some(aid) = active_id {
                conn.execute(
                    "DELETE FROM schedules WHERE date_stamp = ?1 AND id != ?2",
                    params![today, aid],
                )
                .map_err(|e| format!("clear today schedules: {e}"))?;
            } else {
                conn.execute("DELETE FROM schedules WHERE date_stamp = ?1", [&today])
                    .map_err(|e| format!("clear today schedules: {e}"))?;
            }
        }

        for b in &blocks {
            let task = b.task_name.trim();
            if task.is_empty() {
                continue;
            }
            let start = b.start_time.trim();
            let end = b.end_time.trim();
            if start.is_empty() || end.is_empty() {
                continue;
            }
            let device_mode = normalize_device_mode(&b.device_mode);
            let mobile_apps: Vec<String> = if device_mode == "laptop_strict" {
                Vec::new()
            } else {
                b.mobile_allowed_apps
                    .iter()
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .collect()
            };
            let mobile_apps_json =
                serde_json::to_string(&mobile_apps).unwrap_or_else(|_| "[]".to_string());

            conn.execute(
                "INSERT INTO schedules (task_name, start_time, end_time, date_stamp, status, device_mode, mobile_allowed_apps_json)
                 VALUES (?1, ?2, ?3, ?4, 'scheduled', ?5, ?6)",
                params![task, start, end, today, device_mode, mobile_apps_json],
            )
            .map_err(|e| format!("insert AI schedule block: {e}"))?;
            let schedule_id = conn.last_insert_rowid();

            // Resolve cross-platform allowed apps and clean URLs
            let resolved_apps = resolve_ai_app_names(&conn, &b.allowed_apps);
            let clean_urls: Vec<String> = b
                .allowed_websites
                .iter()
                .map(|u| u.trim().to_string())
                .filter(|u| !u.is_empty())
                .collect();

            // Populate schedule_permitted_apps & schedule_permitted_urls
            for app in &resolved_apps {
                let _ = conn.execute(
                    "INSERT INTO schedule_permitted_apps (schedule_id, process_name) VALUES (?1, ?2)",
                    params![schedule_id, app],
                );
            }
            for url in &clean_urls {
                let _ = conn.execute(
                    "INSERT INTO schedule_permitted_urls (schedule_id, domain_pattern) VALUES (?1, ?2)",
                    params![schedule_id, url],
                );
            }

            // Populate assigned_resources from apps + websites
            let _ = sync_assigned_resources_from_allowlist(&conn, schedule_id, &resolved_apps, &clean_urls);

            // Attach matched scanned_files or literal file hints from allowed_files
            for fhint in &b.allowed_files {
                let clean = fhint.trim();
                if clean.is_empty() {
                    continue;
                }
                let search_key = clean
                    .trim_start_matches("*.")
                    .trim_start_matches('.')
                    .to_ascii_lowercase();
                let mut matched_paths: Vec<String> = Vec::new();
                if !search_key.is_empty() {
                    let like = format!("%{search_key}%");
                    if let Ok(mut stmt) = conn.prepare(
                        "SELECT path FROM scanned_files WHERE LOWER(name) LIKE ?1 OR LOWER(path) LIKE ?1 LIMIT 3",
                    ) {
                        if let Ok(rows) = stmt.query_map([like], |r| r.get::<_, String>(0)) {
                            matched_paths = rows.flatten().collect();
                        }
                    }
                }
                if matched_paths.is_empty() {
                    let _ = conn.execute(
                        "INSERT INTO assigned_resources (schedule_id, resource_type, resource_value) VALUES (?1, 'documentation', ?2)",
                        params![schedule_id, clean],
                    );
                } else {
                    for p in matched_paths {
                        let _ = conn.execute(
                            "INSERT INTO assigned_resources (schedule_id, resource_type, resource_value) VALUES (?1, 'file', ?2)",
                            params![schedule_id, p],
                        );
                    }
                }
            }
        }
    }

    fetch_current_day_schedule(pool, "")
}

/// History: per-day rollups with system tick marks for a date range.
pub fn get_schedule_history(
    pool: &DbPool,
    from_date: &str,
    to_date: &str,
) -> Result<Vec<serde_json::Value>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;

    let mut day_stmt = conn
        .prepare(
            "SELECT DISTINCT date_stamp FROM schedules
             WHERE date_stamp >= ?1 AND date_stamp <= ?2
             ORDER BY date_stamp DESC",
        )
        .map_err(|e| format!("prepare history days: {e}"))?;
    let days: Vec<String> = day_stmt
        .query_map([from_date, to_date], |r| r.get::<_, String>(0))
        .map_err(|e| format!("query history days: {e}"))?
        .flatten()
        .collect();

    let mut result = Vec::new();
    for day in days {
        let mut stmt = conn
            .prepare(
                "SELECT id, task_name, start_time, end_time, status,
                        COALESCE(tick_status,'pending'), COALESCE(focus_seconds,0), template_id
                 FROM schedules WHERE date_stamp = ?1 ORDER BY start_time",
            )
            .map_err(|e| format!("prepare history blocks: {e}"))?;
        let blocks: Vec<serde_json::Value> = stmt
            .query_map([&day], |r| {
                Ok(serde_json::json!({
                    "id": r.get::<_, i64>(0)?,
                    "task_name": r.get::<_, String>(1)?,
                    "start_time": r.get::<_, String>(2)?,
                    "end_time": r.get::<_, String>(3)?,
                    "status": r.get::<_, String>(4)?,
                    "tick_status": r.get::<_, String>(5)?,
                    "focus_seconds": r.get::<_, i64>(6)?,
                    "template_id": r.get::<_, Option<String>>(7)?,
                }))
            })
            .map_err(|e| format!("query history blocks: {e}"))?
            .flatten()
            .collect();

        let done = blocks.iter().filter(|b| b["tick_status"] == "done").count();
        let missed = blocks.iter().filter(|b| b["tick_status"] == "missed").count();
        let focus_secs: i64 = blocks
            .iter()
            .filter_map(|b| b["focus_seconds"].as_i64())
            .sum();

        result.push(serde_json::json!({
            "date": day,
            "blocks": blocks,
            "blocks_done": done,
            "blocks_missed": missed,
            "blocks_total": blocks.len(),
            "focus_minutes": focus_secs / 60,
        }));
    }

    Ok(result)
}

/// System-managed tick update (used by guardian auto-ticking).
pub fn set_block_tick(
    conn: &Connection,
    schedule_id: i64,
    tick_status: &str,
) -> Result<(), String> {
    conn.execute(
        "UPDATE schedules SET tick_status = ?1 WHERE id = ?2",
        params![tick_status, schedule_id],
    )
    .map_err(|e| format!("set block tick: {e}"))?;
    Ok(())
}

#[cfg(test)]
mod ai_bridge_tests {
    use super::*;

    #[test]
    fn normalizes_device_modes_cleanly() {
        assert_eq!(normalize_device_mode("laptop_strict"), "laptop_strict");
        assert_eq!(normalize_device_mode("DESKTOP_ONLY"), "laptop_strict");
        assert_eq!(normalize_device_mode("mobile_allowed"), "mobile_allowed");
        assert_eq!(normalize_device_mode("anything_else"), "both");
    }

    #[test]
    fn resolves_common_llm_app_aliases_cross_platform() {
        let conn = Connection::open_in_memory().expect("in-memory sqlite");
        conn.execute(
            "CREATE TABLE installed_apps (exe_name TEXT, display_name TEXT)",
            [],
        )
        .unwrap();
        let resolved = resolve_ai_app_names(
            &conn,
            &["vscode".to_string(), "chrome".to_string(), "python".to_string()],
        );
        assert!(resolved.len() >= 3);
        if cfg!(windows) {
            assert!(resolved.iter().any(|a| a.eq_ignore_ascii_case("code.exe")));
            assert!(resolved.iter().any(|a| a.eq_ignore_ascii_case("chrome.exe")));
        } else {
            assert!(resolved.iter().any(|a| a == "code"));
        }
    }
}
