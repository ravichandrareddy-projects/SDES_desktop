mod ai_client;
mod analytics;

mod commands;

mod db;
mod ego_speech;

mod file_scanner;

mod guardian;
#[cfg(windows)]
mod ego_overlay;

mod guardian_watchdog;

mod launcher;
mod local_ego;

mod notifications;

mod process_policy;

mod reports;

mod scanner;

mod scheduler;

mod templates;

mod telemetry;

mod web_enforcer;

mod startup;

mod supabase_auth;

mod tray;

mod updater;

mod workspace;



use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]

pub fn run() {
    notifications::ensure_windows_aumid();

    let db_path = db::database_path().unwrap_or_else(|err| {
        eprintln!("[SDOES Startup] Failed to resolve database path: {err}");
        std::path::PathBuf::from("sdes_v3.db")
    });

    let pool = match db::init_pool() {
        Ok(p) => p,
        Err(err) => {
            eprintln!("[SDOES Startup] Database initialization failed: {err}. Attempting lazy fallback pool for self-healing.");
            match db::init_pool_lazy() {
                Ok(p) => p,
                Err(lazy_err) => {
                    eprintln!("[SDOES Startup] Critical: Lazy pool creation also failed: {lazy_err}. Panicking as a last resort.");
                    std::process::exit(1);
                }
            }
        }
    };

    let health = std::sync::Arc::new(telemetry::HealthMonitor::new());
    let health_for_monitor = std::sync::Arc::clone(&health);

    let health_pool = pool.clone();

    let watchdog_pool = pool.clone();

    let startup_pool = pool.clone();

    let guardian_pool = pool.clone();

    let web_enforcer_pool = pool.clone();

    let watchdog_db_path = db_path.clone();



    tauri::Builder::default()

        .plugin(tauri_plugin_opener::init())

        .plugin(tauri_plugin_notification::init())

        .on_window_event(|window, event| {
            if window.label() != "main" { return; }
            if matches!(event, tauri::WindowEvent::Destroyed) {
                if let Some(win) = window.app_handle().get_webview_window("ego-complete") {
                    let _ = win.destroy();
                }
                if let Some(overlay) = window.app_handle().get_webview_window("ego-overlay") {
                    let _ = overlay.destroy();
                }
            }
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let window_clone = window.clone();
                let app_handle = window.app_handle().clone();

                tauri::async_runtime::spawn(async move {
                    // Tray enabled? Then X hides to tray instead of quitting.
                    let tray_on = app_handle
                        .try_state::<crate::commands::AppState>()
                        .map(|state| crate::db::read_setting_flag(&state.db, "tray_enabled", false))
                        .unwrap_or(false);

                    if tray_on {
                        println!("[SDOES Close Hook] Tray enabled — hiding to system tray.");
                        let _ = window_clone.hide();
                        return;
                    }

                    println!("[SDOES Close Hook] Intercepted close requested. Saving workspace snapshot...");
                    if let Some(state) = app_handle.try_state::<crate::commands::AppState>() {
                        let pool = state.db.clone();
                        match tauri::async_runtime::spawn_blocking(move || {
                            crate::workspace::capture_workspace_if_meaningful(&pool)
                        }).await {
                            Ok(Ok(Some(id))) => println!("[SDOES Close Hook] Saved snapshot: {}", id),
                            Ok(Ok(None)) => println!("[SDOES Close Hook] Snapshot unchanged/empty; preserved latest snapshot."),
                            Ok(Err(err)) => eprintln!("[SDOES Close Hook] Failed to save snapshot: {}", err),
                            Err(err) => eprintln!("[SDOES Close Hook] Thread error: {:?}", err),
                        }
                    }
                    tokio::time::sleep(std::time::Duration::from_millis(600)).await;
                    println!("[SDOES Close Hook] Closing window now.");
                    let _ = window_clone.destroy();
                });
            }
        })

        .setup(move |app| {
            let handle = app.handle().clone();

            // System tray (respects tray_enabled setting; live-toggled from Settings)
            {
                let pool_ref = startup_pool.clone();
                let tray_on = crate::db::read_setting_flag(&pool_ref, "tray_enabled", false);
                if tray_on {
                    if let Err(err) = tray::setup_tray(app) {
                        eprintln!("[SDOES Tray] setup failed: {err}");
                    }
                }
            }

            let startup_pool_clone = startup_pool.clone();
            tauri::async_runtime::spawn(async move {
                if let Err(err) = startup::ensure_windows_startup_on_launch(&startup_pool_clone) {
                    eprintln!("[SDOES] startup registration: {err}");
                }
            });

            analytics::spawn_health_monitor(handle.clone(), health_pool, health_for_monitor);

            guardian::spawn_guardian_loop(handle.clone(), db_path.clone(), guardian_pool);
            #[cfg(windows)]
            ego_overlay::start(handle.clone());

            guardian_watchdog::initialize_guardian_watchdog(

                handle.clone(),

                watchdog_pool,

                watchdog_db_path,

            );

            web_enforcer::spawn_web_enforcer(handle, web_enforcer_pool);

            workspace::spawn_workspace_autosave(startup_pool);

            Ok(())

        })

        .manage(commands::AppState { db: pool, health })

        .invoke_handler(tauri::generate_handler![
            #[cfg(windows)]
            ego_overlay::ego_notice,
            #[cfg(windows)]
            ego_overlay::ego_return,
            #[cfg(windows)]
            ego_overlay::demo_block_notepad,
            #[cfg(windows)]
            ego_overlay::demo_resize_notepad,
            #[cfg(windows)]
            ego_overlay::demo_stop,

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
            
            commands::complete_schedule_block,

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

            commands::change_password,

            commands::factory_reset,

            commands::assess_workspace_with_ai,
            commands::get_active_processes,
            commands::get_system_scan_stats,
            commands::save_schedule_bulk,
            commands::force_system_refresh,
            commands::resume_previous_task,
            commands::get_most_recent_session,
            commands::trigger_enforcement_test,
            commands::save_manual_assessment,
            commands::load_manual_assessment,
            commands::cmd_cache_and_restart,
            commands::launch_resource,
            commands::launch_resources_batch,
            commands::send_test_os_notification,
            commands::check_extension_active,
            commands::get_local_ip,
            commands::get_mobile_pairing_info,
            commands::is_mobile_connected,
            commands::get_mobile_connection_status,
            commands::import_ai_schedule_plan,
            commands::get_schedule_history,
            commands::list_focus_templates,
            commands::set_block_allowlist,
            commands::apply_template_to_block,
            commands::list_scan_roots,
            commands::start_file_scan,
            commands::search_scanned_files,
            commands::get_latest_file_scan_report,
            commands::cancel_file_scan,
            commands::open_extension_folder,
            commands::verify_password,
            commands::get_extension_status,
            commands::export_analytics_report,
            commands::write_tester_changes_file,
            updater::check_app_update,
            updater::download_and_install_update,
            supabase_auth::start_browser_login,
            supabase_auth::get_auth_session,
            supabase_auth::clear_auth_session,
            local_ego::ego_get_status,
            local_ego::ego_list_models,
            local_ego::ego_pick_gguf_file,
            local_ego::ego_import_model,
            local_ego::ego_select_model,
            local_ego::ego_remove_model,
            local_ego::ego_download_muse_model,
            local_ego::ego_cancel_download,
            local_ego::ego_start_runtime,
            local_ego::ego_stop_runtime,
            local_ego::ego_cancel_request,
            local_ego::ego_chat,
            local_ego::ego_test_chat,
            local_ego::ego_test_scheduling,
            local_ego::ego_generate_schedule_draft,
            local_ego::ego_classify_ambiguous_page,
            ego_speech::ego_list_voices,
            ego_speech::ego_speak,
            ego_speech::ego_stop_speech,
        ])

        .build(tauri::generate_context!())

        .expect("error while building tauri application")
        .run(|app_handle, event| {
            if matches!(event, tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit) {
                local_ego::shutdown_sidecar();
                ego_speech::stop_speech_internal();
                if let Some(state) = app_handle.try_state::<crate::commands::AppState>() {
                    let _ = crate::workspace::capture_workspace_if_meaningful(&state.db);
                }
            }
        });
}




