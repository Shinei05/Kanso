pub mod commands;
pub mod db;
pub mod error;
pub mod models;
pub mod repo;

use std::path::PathBuf;
use serde::{Deserialize, Serialize};
use tauri::{Manager, PhysicalPosition, PhysicalSize, WindowEvent};

/// Saved desktop window bounds persisted in `app_data_dir()/window_state.json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct SavedWindowState {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    maximized: bool,
}

fn window_state_file(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|dir| dir.join("window_state.json"))
}

fn is_rect_visible_on_monitors<I>(
    monitors: I,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
) -> bool
where
    I: IntoIterator<Item = (i32, i32, u32, u32)>,
{
    let win_right = x.saturating_add(width);
    let win_bottom = y.saturating_add(height);

    monitors.into_iter().any(|(mon_left, mon_top, mon_w, mon_h)| {
        let mon_right = mon_left.saturating_add(mon_w as i32);
        let mon_bottom = mon_top.saturating_add(mon_h as i32);

        let overlap_x = win_right.min(mon_right) - x.max(mon_left);
        let overlap_y = win_bottom.min(mon_bottom) - y.max(mon_top);
        // Keep the top drag/title bar accessible on-screen so the user can always move or close it
        let titlebar_visible =
            y >= mon_top.saturating_sub(8) && y <= mon_bottom.saturating_sub(40);
        overlap_x >= 80 && overlap_y >= 40 && titlebar_visible
    })
}

fn restore_window_state(app: &tauri::AppHandle) {
    let Some(path) = window_state_file(app) else {
        return;
    };
    let Ok(raw) = std::fs::read_to_string(&path) else {
        return;
    };
    let Ok(saved) = serde_json::from_str::<SavedWindowState>(&raw) else {
        return;
    };
    let Some(win) = app.get_webview_window("main") else {
        return;
    };

    if saved.width >= 600 && saved.height >= 400 {
        let _ = win.set_size(PhysicalSize::new(saved.width, saved.height));
    }

    let on_screen = win
        .available_monitors()
        .map(|monitors| {
            is_rect_visible_on_monitors(
                monitors.into_iter().map(|m| {
                    let pos = m.position();
                    let size = m.size();
                    (pos.x, pos.y, size.width, size.height)
                }),
                saved.x,
                saved.y,
                saved.width.max(600) as i32,
                saved.height.max(400) as i32,
            )
        })
        .unwrap_or(false);

    if on_screen {
        let _ = win.set_position(PhysicalPosition::new(saved.x, saved.y));
    } else {
        let _ = win.center();
    }

    if saved.maximized {
        let _ = win.maximize();
    }
}

fn persist_window_state(window: &tauri::Window) {
    if window.label() != "main" {
        return;
    }
    if window.is_minimized().unwrap_or(false) {
        return;
    }
    let Some(path) = window_state_file(window.app_handle()) else {
        return;
    };
    let Ok(pos) = window.outer_position() else {
        return;
    };
    let Ok(size) = window.inner_size() else {
        return;
    };
    if size.width < 600 || size.height < 400 {
        return;
    }
    let maximized = window.is_maximized().unwrap_or(false);
    let state = SavedWindowState {
        x: pos.x,
        y: pos.y,
        width: size.width,
        height: size.height,
        maximized,
    };
    if let Ok(json) = serde_json::to_string_pretty(&state) {
        let _ = std::fs::write(path, json);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app_data_dir");
            let db_path = app_data_dir.join("kanban.db");

            let pool = tauri::async_runtime::block_on(async {
                let pool = db::init_pool(&db_path).await?;
                repo::seed_default_data_if_empty(&pool).await?;
                Ok::<_, error::AppError>(pool)
            })
            .expect("failed to initialize SQLite database");

            app.manage(pool);
            restore_window_state(app.handle());
            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::Resized(_)
            | WindowEvent::Moved(_)
            | WindowEvent::CloseRequested { .. } => {
                persist_window_state(window);
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            commands::ping,
            commands::list_boards,
            commands::list_archived_boards,
            commands::create_board,
            commands::rename_board,
            commands::archive_board,
            commands::restore_board,
            commands::delete_board,
            commands::get_board,
            commands::create_column,
            commands::rename_column,
            commands::set_wip_limit,
            commands::move_column,
            commands::delete_column,
            commands::create_card,
            commands::update_card,
            commands::toggle_complete,
            commands::move_card,
            commands::archive_card,
            commands::restore_card,
            commands::delete_card,
            commands::search_cards,
            commands::create_label,
            commands::delete_label,
            commands::set_card_labels,
            commands::add_item,
            commands::toggle_item,
            commands::delete_item,
            commands::move_item,
            commands::get_settings,
            commands::save_settings,
            commands::export_workspace_json,
            commands::import_workspace_json,
            commands::backup_database,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::is_rect_visible_on_monitors;

    #[test]
    fn test_window_restore_guard_handles_disconnected_monitors() {
        let single_monitor = [(0, 0, 1920, 1080)];

        // Normal on-screen placement
        assert!(is_rect_visible_on_monitors(single_monitor, 120, 80, 1200, 800));
        // Was saved on an external monitor to the right (now unplugged)
        assert!(!is_rect_visible_on_monitors(single_monitor, 2200, 100, 1200, 800));
        // Was saved on an external monitor to the left (now unplugged)
        assert!(!is_rect_visible_on_monitors(single_monitor, -1920, 100, 1200, 800));
        // Titlebar tucked off the top or below taskbar
        assert!(!is_rect_visible_on_monitors(single_monitor, 100, -100, 1200, 800));
        assert!(!is_rect_visible_on_monitors(single_monitor, 100, 1060, 1200, 800));

        // Still valid when second monitor is connected
        let dual_monitors = [(0, 0, 1920, 1080), (1920, 0, 2560, 1440)];
        assert!(is_rect_visible_on_monitors(dual_monitors, 2200, 100, 1200, 800));
    }
}
