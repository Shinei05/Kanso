use serde::Serialize;

/// All Tauri commands return `Result<T, AppError>`.
/// Tauri requires the error type of a command to implement `serde::Serialize`
/// so it can be sent across the IPC bridge to React as JSON.
#[derive(Debug, Serialize)]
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
