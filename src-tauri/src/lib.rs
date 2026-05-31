mod analytics;

mod commands;

mod db;

mod guardian;

mod guardian_watchdog;

mod reports;

mod scanner;

mod scheduler;

mod telemetry;

mod web_enforcer;

mod startup;

mod workspace;



#[cfg_attr(mobile, tauri::mobile_entry_point)]

pub fn run() {

    let pool = db::init_pool().expect("failed to initialize SDES SQLite database");

    let health = telemetry::HealthMonitor::new();

    let db_path = db::database_path().expect("failed to resolve SDES database path");

    let health_pool = pool.clone();

    let watchdog_pool = pool.clone();

    let startup_pool = pool.clone();

    let watchdog_db_path = db_path.clone();



    tauri::Builder::default()

        .plugin(tauri_plugin_opener::init())

        .plugin(tauri_plugin_notification::init())

        .setup(move |app| {
            let handle = app.handle().clone();

            if let Err(err) = startup::ensure_windows_startup_on_launch(&startup_pool) {
                eprintln!("[SDES] startup registration: {err}");
            }

            analytics::spawn_health_monitor(handle.clone(), health_pool);

            guardian::spawn_guardian_loop(handle.clone(), db_path.clone());

            guardian_watchdog::initialize_guardian_watchdog(

                handle.clone(),

                watchdog_pool,

                watchdog_db_path,

            );

            web_enforcer::spawn_web_enforcer(handle, db_path);

            Ok(())

        })

        .manage(commands::AppState { db: pool, health })

        .invoke_handler(tauri::generate_handler![

            commands::check_init_status,

            commands::trigger_system_discovery,

            commands::cmd_get_current_system_health,

            commands::get_health_poll_settings,

            commands::set_health_poll_interval,

            commands::get_dashboard_summary,

            commands::get_recent_violations,

            commands::start_focus_session,

            commands::stop_focus_session,

            commands::get_focus_session_status,

            commands::get_installed_apps,

            commands::get_analytics_summary,

            commands::get_focus_history_trends,

            commands::modify_focus_score,

            commands::set_app_whitelist,

            commands::export_productivity_report,

            commands::update_app_category,

            commands::update_system_setting,

            commands::get_system_settings,

            commands::get_latest_workspace_snapshot,

            commands::generate_ai_schedule,

            commands::update_schedule_block,

            commands::get_current_day_schedule,

            commands::cmd_capture_workspace,

            commands::cmd_resume_workspace,

        ])

        .run(tauri::generate_context!())

        .expect("error while running tauri application");

}


