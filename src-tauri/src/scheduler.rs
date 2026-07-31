use crate::db::DbPool;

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
        docs.push(("learning_domain", "python-standard-library"));
    }
    if lower.contains("engineering") || lower.contains("management") {
        docs.push(("documentation", "https://www.apm.org.uk/"));
        docs.push(("learning_domain", "engineering-management"));
    }
    if lower.contains("dsa") || lower.contains("algorithm") {
        docs.push(("documentation", "https://leetcode.com/problemset/"));
        docs.push(("learning_domain", "data-structures-algorithms"));
    }
    if lower.contains("machine learning") || lower.contains("ml") {
        docs.push(("documentation", "https://scikit-learn.org/stable/"));
        docs.push(("learning_domain", "machine-learning"));
    }
    if lower.contains("web") || lower.contains("react") || lower.contains("typescript") {
        docs.push(("documentation", "https://developer.mozilla.org/"));
        docs.push(("learning_domain", "web-development"));
    }

    if docs.is_empty() {
        docs.push(("documentation", "https://developer.mozilla.org/"));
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

    if let Ok(userprofile) = std::env::var("USERPROFILE") {
        return format!(r"{userprofile}\Documents\SDES\Books\{subfolder}");
    }
    format!(r"C:\SDES\Books\{subfolder}")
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
                &["code.exe", "devenv.exe", "idea64.exe", "pycharm"],
            )
            .unwrap_or_else(|| r"C:\Program Files\Microsoft VS Code\Code.exe".to_string());

            push_resource("ide", ide_path);

            if let Some(folder) = query_installed_path(
                conn,
                &["Git", "Node.js", "Python"],
                &["git.exe", "node.exe", "python.exe"],
            ) {
                push_resource("toolchain", folder);
            }

            for (rtype, value) in documentation_for_task(task_name) {
                push_resource(rtype, value.to_string());
            }

            let docs_folder = default_book_folder(task_name).replace("Books", "Projects");
            push_resource("documentation_folder", docs_folder);
        }
        TaskKind::Study => {
            let pdf_viewer = query_installed_path(
                conn,
                &["Adobe Acrobat", "SumatraPDF", "Foxit", "PDF-XChange"],
                &["acrobat.exe", "sumatrapdf.exe", "foxit"],
            )
            .unwrap_or_else(|| "msedge.exe".to_string());

            push_resource("pdf_viewer", pdf_viewer);
            push_resource("book_folder", default_book_folder(task_name));

            for (rtype, value) in documentation_for_task(task_name) {
                push_resource(rtype, value.to_string());
            }
        }
        TaskKind::General | TaskKind::Break => {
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
        "INSERT INTO schedules (task_name, start_time, end_time, date_stamp, status)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            block.task_name,
            block.start_time,
            block.end_time,
            block.date_stamp,
            block.status,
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



pub fn update_block(pool: &DbPool, block: ScheduleBlock) -> Result<(), String> {
    if block.status.eq_ignore_ascii_case("deleted") {
        let id = block
            .id
            .ok_or_else(|| "cannot delete schedule block without id".to_string())?;
        return delete_block(pool, id);
    }

    let conn = pool.get().map_err(|e| e.to_string())?;

    match block.id {
        Some(id) => {
            let rows = conn
                .execute(
                    "UPDATE schedules
                     SET task_name = ?1,
                         start_time = ?2,
                         end_time = ?3,
                         date_stamp = ?4,
                         status = ?5
                     WHERE id = ?6",
                    params![
                        block.task_name,
                        block.start_time,
                        block.end_time,
                        block.date_stamp,
                        block.status,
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
        }
        None => {
            persist_block(&conn, &block)?;
        }
    }

    Ok(())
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

pub fn fetch_current_day_schedule(pool: &DbPool) -> Result<Vec<serde_json::Value>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare(
            "SELECT id, task_name, start_time, end_time, date_stamp, status
             FROM schedules
             ORDER BY start_time ASC",
        )
        .map_err(|e| format!("prepare schedule query: {e}"))?;

    let block_rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, i64>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, String>(5)?,
            ))
        })
        .map_err(|e| format!("query schedules: {e}"))?;

    let mut result = Vec::new();

    for row in block_rows {
        let (id, task_name, start_time, end_time, date_stamp, status) =
            row.map_err(|e| format!("read schedule row: {e}"))?;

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

        result.push(serde_json::json!({
            "id": id,
            "task_name": task_name,
            "start_time": start_time,
            "end_time": end_time,
            "date_stamp": date_stamp,
            "status": status,
            "resources": resources,
        }));
    }

    Ok(result)
}
