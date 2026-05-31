use crate::db::DbPool;
use chrono::Local;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

const FOCUS_BLOCK_MINUTES: i64 = 90;
const SHORT_BREAK_MINUTES: i64 = 15;
const LUNCH_BREAK_MINUTES: i64 = 45;
const DAY_START_MINUTES: i64 = 9 * 60; // 09:00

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

fn today_stamp() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

fn minutes_to_hhmm(total_minutes: i64) -> String {
    let hours = (total_minutes / 60) % 24;
    let minutes = total_minutes % 60;
    format!("{hours:02}:{minutes:02}")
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

fn merge_onboarding_goals(goals: &str, subjects: Option<&str>) -> String {
    let mut parts: Vec<&str> = Vec::new();
    if !goals.trim().is_empty() {
        parts.push(goals.trim());
    }
    if let Some(s) = subjects {
        if !s.trim().is_empty() {
            parts.push(s.trim());
        }
    }
    parts.join(", ")
}

/// Local onboarding processor: turns free-text goals + focus hours into a structured day timeline.
fn build_timeline_from_onboarding(
    goals: &str,
    focus_hours: u32,
    break_minutes: Option<u32>,
) -> Vec<(String, i64, i64, String)> {
    let mut topics = parse_goal_targets(goals);
    if topics.is_empty() {
        topics.push("Deep Focus".to_string());
    }

    let total_focus_minutes = (focus_hours.max(1) as i64) * 60;
    let mut blocks: Vec<(String, i64, i64, String)> = Vec::new();
    let mut cursor = DAY_START_MINUTES;
    let mut focus_budget = total_focus_minutes;
    let mut topic_index = 0usize;
    let mut minutes_since_lunch_anchor = 0i64;
    let mut lunch_placed = false;

    while focus_budget > 0 {
        let topic = topics[topic_index % topics.len()].clone();
        topic_index += 1;

        let block_minutes = focus_budget.min(FOCUS_BLOCK_MINUTES);
        let end = cursor + block_minutes;
        blocks.push((
            topic,
            cursor,
            end,
            "scheduled".to_string(),
        ));
        cursor = end;
        focus_budget -= block_minutes;
        minutes_since_lunch_anchor += block_minutes;

        if focus_budget <= 0 {
            break;
        }

        if !lunch_placed && minutes_since_lunch_anchor >= 150 {
            let lunch_end = cursor + LUNCH_BREAK_MINUTES;
            blocks.push((
                "Lunch Break".to_string(),
                cursor,
                lunch_end,
                "break".to_string(),
            ));
            cursor = lunch_end;
            lunch_placed = true;
            minutes_since_lunch_anchor = 0;
            continue;
        }

        let short_break = break_minutes.unwrap_or(SHORT_BREAK_MINUTES as u32) as i64;
        let break_end = cursor + short_break;
        blocks.push((
            "Short Break".to_string(),
            cursor,
            break_end,
            "break".to_string(),
        ));
        cursor = break_end;
    }

    blocks
}

fn parse_goal_targets(goals: &str) -> Vec<String> {
    let trimmed = goals.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }

    let mut segments: Vec<String> = trimmed
        .split(|c| c == ',' || c == ';' || c == '\n' || c == '|')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .collect();

    if segments.len() == 1 {
        let lower = segments[0].to_ascii_lowercase();
        if lower.starts_with("goals:") || lower.starts_with("subject:") || lower.starts_with("focus") {
            segments = segments[0]
                .split(|c| c == '.' || c == '-')
                .map(str::trim)
                .filter(|s| !s.is_empty() && s.len() > 2)
                .map(|s| s.to_string())
                .collect();
        }
    }

    segments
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

fn persist_block(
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

pub fn generate_and_persist(
    pool: &DbPool,
    goals: &str,
    focus_hours: u32,
    subjects: Option<&str>,
    break_minutes: Option<u32>,
) -> Result<Vec<ScheduleBlock>, String> {
    let merged_goals = merge_onboarding_goals(goals, subjects);
    let date_stamp = today_stamp();
    let timeline = build_timeline_from_onboarding(&merged_goals, focus_hours, break_minutes);

    let mut conn = pool.get().map_err(|e| e.to_string())?;
    let tx = conn
        .transaction()
        .map_err(|e| format!("begin schedule transaction: {e}"))?;

    tx.execute(
        "DELETE FROM assigned_resources
         WHERE schedule_id IN (SELECT id FROM schedules WHERE date_stamp = ?1)",
        params![date_stamp],
    )
    .map_err(|e| format!("clear resources for today: {e}"))?;

    tx.execute(
        "DELETE FROM schedules WHERE date_stamp = ?1",
        params![date_stamp],
    )
    .map_err(|e| format!("clear schedules for today: {e}"))?;

    let mut saved_blocks = Vec::new();

    for (task_name, start_min, end_min, status) in timeline {
        let block = ScheduleBlock {
            id: None,
            task_name,
            start_time: minutes_to_hhmm(start_min),
            end_time: minutes_to_hhmm(end_min),
            date_stamp: date_stamp.clone(),
            status,
        };

        let (id, _) = persist_block(&tx, &block)?;
        saved_blocks.push(ScheduleBlock {
            id: Some(id),
            ..block
        });
    }

    tx.commit()
        .map_err(|e| format!("commit schedule transaction: {e}"))?;

    Ok(saved_blocks)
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
    let date_stamp = today_stamp();
    let conn = pool.get().map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare(
            "SELECT id, task_name, start_time, end_time, date_stamp, status
             FROM schedules
             WHERE date_stamp = ?1
             ORDER BY start_time ASC",
        )
        .map_err(|e| format!("prepare schedule query: {e}"))?;

    let block_rows = stmt
        .query_map([date_stamp.clone()], |row| {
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
                Ok(serde_json::json!({
                    "id": row.get::<_, i64>(0)?,
                    "schedule_id": row.get::<_, i64>(1)?,
                    "resource_type": row.get::<_, String>(2)?,
                    "resource_value": row.get::<_, String>(3)?,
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
