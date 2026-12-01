use serde::Serialize;
use ts_rs::TS;

/// All Tauri commands return `Result<T, AppError>`.
/// Implementing `serde::Serialize` lets Tauri send structured errors to React,
/// and deriving `TS` generates the matching TypeScript interface.
#[derive(Debug, Clone, Serialize, TS)]
pub struct AppError {
    pub message: String,
}

impl AppError {
    pub fn new(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
        }
    }
}

impl std::fmt::Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.message)
    }
}

impl std::error::Error for AppError {}

impl From<sqlx::Error> for AppError {
    fn from(err: sqlx::Error) -> Self {
        Self::new(format!("Database error: {err}"))
    }
}

impl From<sqlx::migrate::MigrateError> for AppError {
    fn from(err: sqlx::migrate::MigrateError) -> Self {
        Self::new(format!("Migration error: {err}"))
    }
}
