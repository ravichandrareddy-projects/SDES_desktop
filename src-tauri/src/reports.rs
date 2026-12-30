use crate::analytics;
use crate::db::DbPool;
use chrono::Local;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone)]
pub struct ProductivityReport {
    pub generated_at: String,
    pub payload: serde_json::Value,
}

pub fn downloads_dir() -> Result<PathBuf, String> {
    let home = std::env::var("USERPROFILE")
        .or_else(|_| std::env::var("HOME"))
        .map_err(|e| format!("resolve home directory: {e}"))?;
    let dir = PathBuf::from(home).join("Downloads");
    fs::create_dir_all(&dir).map_err(|e| format!("create downloads directory: {e}"))?;
    Ok(dir)
}

/// Compiles structured user activity summaries from SQLite metrics tables.
pub fn compile_user_activity_summary(pool: &DbPool) -> Result<ProductivityReport, String> {
    let generated_at = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    let analytics = analytics::build_analytics_summary(pool)?;
    let trends = analytics::build_focus_history_trends(pool)?;
    let conn = pool.get().map_err(|e| e.to_string())?;

    let violation_count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM focus_logs WHERE event_type = 'VIOLATION'",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);

    let focus_score = crate::db::read_focus_score(pool)?;

    let payload = serde_json::json!({
        "reportType": "SDOES Productivity Report",
        "generatedAt": generated_at,
        "focusScore": focus_score,
        "productivity": {
            "totalFocusTime": analytics.get("totalFocusTime"),
            "totalFocusTimeMinutes": analytics.get("totalFocusTimeMinutes"),
            "totalSessions": analytics.get("totalSessions"),
            "averageFocusScore": analytics.get("averageFocusScore"),
        },
        "violationsToday": analytics.get("violationsToday"),
        "totalViolations": violation_count,
        "totalApplications": analytics.get("totalApplications"),
        "whitelistedApplications": analytics.get("whitelistedApplications"),
        "dailyFocus": analytics.get("dailyFocus"),
        "focusHistoryTrends": trends,
        "distractionSites": analytics.get("distractionSites"),
        "sessions": analytics.get("sessions"),
        "categoryBreakdown": analytics.get("categoryBreakdown"),
    });

    Ok(ProductivityReport {
        generated_at,
        payload,
    })
}

pub fn export_productivity_report(pool: &DbPool, format: &str) -> Result<String, String> {
    let normalized = format.trim().to_ascii_lowercase();
    let report = compile_user_activity_summary(pool)?;
    let stamp = Local::now().format("%Y-%m-%d_%H%M%S").to_string();
    let downloads = downloads_dir()?;

    let output_path = match normalized.as_str() {
        "csv" => {
            let path = downloads.join(format!("sdes-productivity-report-{stamp}.csv"));
            write_csv_report(&path, &report)?;
            path
        }
        "pdf" => {
            let path = downloads.join(format!("sdes-productivity-report-{stamp}.pdf"));
            write_pdf_report(&path, &report)?;
            path
        }
        other => return Err(format!("unsupported export format '{other}' — use 'csv' or 'pdf'")),
    };

    Ok(output_path.to_string_lossy().into_owned())
}

fn write_csv_report(path: &Path, report: &ProductivityReport) -> Result<(), String> {
    let mut lines = Vec::new();
    lines.push("section,key,value".to_string());
    lines.push(format!(
        "meta,generated_at,\"{}\"",
        csv_escape(&report.generated_at)
    ));
    lines.push(format!(
        "meta,report_type,\"{}\"",
        csv_escape("SDOES Productivity Report")
    ));

    flatten_json_for_csv(&report.payload, "summary", &mut lines);

    let sessions = report
        .payload
        .get("sessions")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    lines.push("sessions,count,value".to_string());
    lines.push(format!("sessions,total,{}", sessions.len()));

    for (idx, session) in sessions.iter().enumerate() {
        let task = session
            .get("task")
            .and_then(|v| v.as_str())
            .unwrap_or("—");
        let date = session
            .get("dateStamp")
            .and_then(|v| v.as_str())
            .unwrap_or("—");
        let start = session
            .get("startTime")
            .and_then(|v| v.as_str())
            .unwrap_or("—");
        let end = session
            .get("endTime")
            .and_then(|v| v.as_str())
            .unwrap_or("—");
        lines.push(format!(
            "session,{idx},\"{task} | {date} {start}-{end}\""
        ));
    }

    fs::write(path, lines.join("\n")).map_err(|e| format!("write csv report: {e}"))
}

fn flatten_json_for_csv(value: &serde_json::Value, prefix: &str, lines: &mut Vec<String>) {
    match value {
        serde_json::Value::Object(map) => {
            for (key, nested) in map {
                let path = format!("{prefix}.{key}");
                match nested {
                    serde_json::Value::Object(_) | serde_json::Value::Array(_) => {
                        flatten_json_for_csv(nested, &path, lines);
                    }
                    serde_json::Value::Null => {
                        lines.push(format!("{},{},", prefix, csv_escape(key)));
                    }
                    other => {
                        lines.push(format!(
                            "{},{},\"{}\"",
                            prefix,
                            csv_escape(key),
                            csv_escape(&other.to_string())
                        ));
                    }
                }
            }
        }
        serde_json::Value::Array(items) => {
            for (idx, item) in items.iter().enumerate() {
                flatten_json_for_csv(item, &format!("{prefix}[{idx}]"), lines);
            }
        }
        other => {
            lines.push(format!("{},{},\"{}\"", prefix, "value", csv_escape(&other.to_string())));
        }
    }
}

fn csv_escape(value: &str) -> String {
    value.replace('"', "\"\"")
}

fn write_pdf_report(path: &Path, report: &ProductivityReport) -> Result<(), String> {
    let mut body_lines = vec![
        "SDOES V3 — Productivity Report".to_string(),
        format!("Generated: {}", report.generated_at),
        String::new(),
        "Summary".to_string(),
    ];

    if let Some(obj) = report.payload.get("productivity").and_then(|v| v.as_object()) {
        for (key, value) in obj {
            body_lines.push(format!("{key}: {value}"));
        }
    }

    if let Some(score) = report.payload.get("focusScore") {
        body_lines.push(format!("Current focus score: {score}"));
    }
    if let Some(v) = report.payload.get("violationsToday") {
        body_lines.push(format!("Violations today: {v}"));
    }
    if let Some(v) = report.payload.get("totalViolations") {
        body_lines.push(format!("Total violations: {v}"));
    }
    if let Some(v) = report.payload.get("totalApplications") {
        body_lines.push(format!("Indexed applications: {v}"));
    }

    body_lines.push(String::new());
    body_lines.push("Recent sessions".to_string());
    if let Some(sessions) = report.payload.get("sessions").and_then(|v| v.as_array()) {
        if sessions.is_empty() {
            body_lines.push("No sessions recorded.".to_string());
        } else {
            for session in sessions.iter().take(15) {
                let task = session.get("task").and_then(|v| v.as_str()).unwrap_or("—");
                let date = session
                    .get("dateStamp")
                    .and_then(|v| v.as_str())
                    .unwrap_or("—");
                body_lines.push(format!("- {task} ({date})"));
            }
        }
    }

    write_simple_text_pdf(path, &body_lines)
}

fn write_simple_text_pdf(path: &Path, lines: &[String]) -> Result<(), String> {
    let mut content = String::from("BT\n/F1 11 Tf\n72 770 Td\n");
    for (idx, line) in lines.iter().enumerate() {
        if idx > 0 {
            content.push_str("0 -14 Td\n");
        }
        content.push_str(&format!("({}) Tj\n", pdf_escape(line)));
    }
    content.push_str("ET");

    let content_len = content.len();
    let mut pdf = String::new();
    pdf.push_str("%PDF-1.4\n");
    let mut offsets = Vec::new();

    offsets.push(pdf.len());
    pdf.push_str("1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n");

    offsets.push(pdf.len());
    pdf.push_str("2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n");

    offsets.push(pdf.len());
    pdf.push_str("3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>endobj\n");

    offsets.push(pdf.len());
    pdf.push_str("4 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n");

    offsets.push(pdf.len());
    pdf.push_str(&format!("5 0 obj<< /Length {content_len} >>stream\n{content}endstream endobj\n"));

    let xref_pos = pdf.len();
    pdf.push_str(&format!("xref\n0 {}\n", offsets.len() + 1));
    pdf.push_str("0000000000 65535 f \n");
    for offset in &offsets {
        pdf.push_str(&format!("{offset:010} 00000 n \n"));
    }
    pdf.push_str(&format!(
        "trailer<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF",
        offsets.len() + 1
    ));

    fs::write(path, pdf).map_err(|e| format!("write pdf report: {e}"))
}

fn pdf_escape(value: &str) -> String {
    value
        .replace('\\', "\\\\")
        .replace('(', "\\(")
        .replace(')', "\\)")
}
