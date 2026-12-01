//! Database connection pool initialization and migrations.

use std::path::Path;
use sqlx::{
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions},
    SqlitePool,
};
use crate::error::AppError;

/// Initialize the SQLite connection pool at `db_path`, enabling WAL mode and foreign keys,
/// and apply all pending SQL migrations from `src-tauri/migrations/`.
pub async fn init_pool(db_path: &Path) -> Result<SqlitePool, AppError> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| {
            AppError::new(format!("Failed to create database directory: {e}"))
        })?;
    }

    // Configure PRAGMA foreign_keys = ON and PRAGMA journal_mode = WAL on every connection
    let options = SqliteConnectOptions::new()
        .filename(db_path)
        .create_if_missing(true)
        .foreign_keys(true)
        .journal_mode(SqliteJournalMode::Wal);

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect_with(options)
        .await?;

    sqlx::migrate!("./migrations").run(&pool).await?;

    Ok(pool)
}

/// Create an isolated in-memory SQLite pool with migrations applied (used by unit tests).
#[cfg(test)]
pub async fn init_test_pool() -> SqlitePool {
    let options = SqliteConnectOptions::new()
        .filename(":memory:")
        .foreign_keys(true);

    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(options)
        .await
        .expect("failed to create in-memory sqlite pool");

    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("failed to run migrations on in-memory pool");

    pool
}
