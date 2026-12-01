//! Thin Tauri command wrappers that take managed `SqlitePool` state and delegate to `repo`.

use chrono::Utc;
use sqlx::SqlitePool;
use tauri::{AppHandle, Manager, State};

use crate::{
    error::AppError,
    models::{AppSettings, Board, BoardDetails, Card, ChecklistItem, Column, Label},
    repo,
};

#[tauri::command]
pub fn ping() -> Result<String, AppError> {
    Ok("pong from Rust (Tauri v2)".to_string())
}

// ============================================================================
// Board commands
// ============================================================================

#[tauri::command]
pub async fn list_boards(pool: State<'_, SqlitePool>) -> Result<Vec<Board>, AppError> {
    repo::list_boards(&pool).await
}

#[tauri::command]
pub async fn list_archived_boards(pool: State<'_, SqlitePool>) -> Result<Vec<Board>, AppError> {
    repo::list_archived_boards(&pool).await
}

#[tauri::command]
pub async fn create_board(
    pool: State<'_, SqlitePool>,
    name: String,
) -> Result<Board, AppError> {
    repo::create_board(&pool, &name).await
}

#[tauri::command]
pub async fn rename_board(
    pool: State<'_, SqlitePool>,
    board_id: String,
    name: String,
) -> Result<Board, AppError> {
    repo::rename_board(&pool, &board_id, &name).await
}

#[tauri::command]
pub async fn archive_board(
    pool: State<'_, SqlitePool>,
    board_id: String,
) -> Result<(), AppError> {
    repo::archive_board(&pool, &board_id).await
}

#[tauri::command]
pub async fn restore_board(
    pool: State<'_, SqlitePool>,
    board_id: String,
) -> Result<Board, AppError> {
    repo::restore_board(&pool, &board_id).await
}

#[tauri::command]
pub async fn delete_board(
    pool: State<'_, SqlitePool>,
    board_id: String,
) -> Result<(), AppError> {
    repo::delete_board(&pool, &board_id).await
}

#[tauri::command]
pub async fn get_board(
    pool: State<'_, SqlitePool>,
    board_id: String,
) -> Result<BoardDetails, AppError> {
    repo::get_board(&pool, &board_id).await
}

// ============================================================================
// Column commands
// ============================================================================

#[tauri::command]
pub async fn create_column(
    pool: State<'_, SqlitePool>,
    board_id: String,
    name: String,
) -> Result<Column, AppError> {
    repo::create_column(&pool, &board_id, &name).await
}

#[tauri::command]
pub async fn rename_column(
    pool: State<'_, SqlitePool>,
    column_id: String,
    name: String,
) -> Result<Column, AppError> {
    repo::rename_column(&pool, &column_id, &name).await
}

#[tauri::command]
pub async fn set_wip_limit(
    pool: State<'_, SqlitePool>,
    column_id: String,
    wip_limit: Option<i64>,
) -> Result<Column, AppError> {
    repo::set_wip_limit(&pool, &column_id, wip_limit).await
}

#[tauri::command]
pub async fn move_column(
    pool: State<'_, SqlitePool>,
    column_id: String,
    new_index: usize,
) -> Result<Vec<Column>, AppError> {
    repo::move_column(&pool, &column_id, new_index).await
}

#[tauri::command]
pub async fn delete_column(
    pool: State<'_, SqlitePool>,
    column_id: String,
) -> Result<(), AppError> {
    repo::delete_column(&pool, &column_id).await
}

// ============================================================================
// Card commands
// ============================================================================

#[tauri::command]
pub async fn create_card(
    pool: State<'_, SqlitePool>,
    column_id: String,
    title: String,
) -> Result<Card, AppError> {
    repo::create_card(&pool, &column_id, &title).await
}

#[tauri::command]
pub async fn update_card(
    pool: State<'_, SqlitePool>,
    card_id: String,
    title: String,
    description: String,
    due_at: Option<String>,
) -> Result<Card, AppError> {
    repo::update_card(&pool, &card_id, &title, &description, due_at.as_deref()).await
}

#[tauri::command]
pub async fn toggle_complete(
    pool: State<'_, SqlitePool>,
    card_id: String,
) -> Result<Card, AppError> {
    repo::toggle_complete(&pool, &card_id).await
}

#[tauri::command]
pub async fn move_card(
    pool: State<'_, SqlitePool>,
    card_id: String,
    to_column_id: String,
    to_index: usize,
) -> Result<(), AppError> {
    repo::move_card(&pool, &card_id, &to_column_id, to_index).await
}

#[tauri::command]
pub async fn archive_card(
    pool: State<'_, SqlitePool>,
    card_id: String,
) -> Result<Card, AppError> {
    repo::archive_card(&pool, &card_id).await
}

#[tauri::command]
pub async fn restore_card(
    pool: State<'_, SqlitePool>,
    card_id: String,
) -> Result<Card, AppError> {
    repo::restore_card(&pool, &card_id).await
}

#[tauri::command]
pub async fn delete_card(
    pool: State<'_, SqlitePool>,
    card_id: String,
) -> Result<(), AppError> {
    repo::delete_card(&pool, &card_id).await
}

#[tauri::command]
pub async fn search_cards(
    pool: State<'_, SqlitePool>,
    board_id: String,
    query: String,
) -> Result<Vec<Card>, AppError> {
    repo::search_cards(&pool, &board_id, &query).await
}

// ============================================================================
// Label commands
// ============================================================================

#[tauri::command]
pub async fn create_label(
    pool: State<'_, SqlitePool>,
    board_id: String,
    name: String,
    color: String,
) -> Result<Label, AppError> {
    repo::create_label(&pool, &board_id, &name, &color).await
}

#[tauri::command]
pub async fn delete_label(
    pool: State<'_, SqlitePool>,
    label_id: String,
) -> Result<(), AppError> {
    repo::delete_label(&pool, &label_id).await
}

#[tauri::command]
pub async fn set_card_labels(
    pool: State<'_, SqlitePool>,
    card_id: String,
    label_ids: Vec<String>,
) -> Result<Card, AppError> {
    repo::set_card_labels(&pool, &card_id, &label_ids).await
}

// ============================================================================
// Checklist commands
// ============================================================================

#[tauri::command]
pub async fn add_item(
    pool: State<'_, SqlitePool>,
    card_id: String,
    text: String,
) -> Result<ChecklistItem, AppError> {
    repo::add_item(&pool, &card_id, &text).await
}

#[tauri::command]
pub async fn toggle_item(
    pool: State<'_, SqlitePool>,
    item_id: String,
) -> Result<ChecklistItem, AppError> {
    repo::toggle_item(&pool, &item_id).await
}

#[tauri::command]
pub async fn delete_item(
    pool: State<'_, SqlitePool>,
    item_id: String,
) -> Result<(), AppError> {
    repo::delete_item(&pool, &item_id).await
}

#[tauri::command]
pub async fn move_item(
    pool: State<'_, SqlitePool>,
    item_id: String,
    to_index: usize,
) -> Result<Vec<ChecklistItem>, AppError> {
    repo::move_item(&pool, &item_id, to_index).await
}

// ============================================================================
// Settings, Export/Import & Backup commands (Phase 5)
// ============================================================================

#[tauri::command]
pub async fn get_settings(pool: State<'_, SqlitePool>) -> Result<AppSettings, AppError> {
    repo::get_settings(&pool).await
}

#[tauri::command]
pub async fn save_settings(
    pool: State<'_, SqlitePool>,
    settings: AppSettings,
) -> Result<AppSettings, AppError> {
    repo::save_settings(&pool, &settings).await
}

#[tauri::command]
pub async fn export_workspace_json(pool: State<'_, SqlitePool>) -> Result<String, AppError> {
    repo::export_workspace_json(&pool).await
}

#[tauri::command]
pub async fn import_workspace_json(
    pool: State<'_, SqlitePool>,
    json_str: String,
) -> Result<(), AppError> {
    repo::import_workspace_json(&pool, &json_str).await
}

#[tauri::command]
pub async fn backup_database(
    app: AppHandle,
    pool: State<'_, SqlitePool>,
) -> Result<String, AppError> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| AppError::new(format!("Failed to resolve app_data_dir: {e}")))?;
    let stamp = Utc::now().format("%Y%m%d-%H%M%S");
    let backup_path = app_data_dir
        .join("backups")
        .join(format!("kanban-backup-{stamp}.db"));

    repo::backup_database(&pool, &backup_path).await
}
