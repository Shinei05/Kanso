//! Thin Tauri command wrappers that validate input and delegate to `repo`.

use crate::error::AppError;

/// Phase 0 sanity check command to verify the React <-> Rust IPC round-trip.
#[tauri::command]
pub fn ping() -> Result<String, AppError> {
    Ok("pong from Rust (Tauri v2)".to_string())
}
