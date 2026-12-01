//! Repository layer: the ONLY module in the application allowed to contain SQL queries.
//! Also houses the `REAL position` ordering math and unit tests.

use std::{collections::HashMap, path::Path};
use chrono::Utc;
use sqlx::{FromRow, SqlitePool};
use uuid::Uuid;

use crate::{
    error::AppError,
    models::{
        AppSettings, Board, BoardDetails, Card, CardRow, ChecklistItem, ChecklistItemRow, Column,
        Label, WorkspaceExport,
    },
};

/// Minimum allowed gap between two adjacent `REAL` positions before we renumber the column/board.
pub const MIN_POSITION_GAP: f64 = 1e-6;

/// Result of computing an insertion position among a sorted slice of neighbor positions.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct InsertPosition {
    pub position: f64,
    pub needs_renumber: bool,
}

/// Compute the new `REAL position` when inserting an item at `to_index` among `neighbor_positions`
/// (which must already exclude the item being moved and be sorted ascending).
pub fn compute_insert_position(neighbor_positions: &[f64], to_index: usize) -> InsertPosition {
    if neighbor_positions.is_empty() {
        return InsertPosition {
            position: 1.0,
            needs_renumber: false,
        };
    }

    if to_index == 0 {
        return InsertPosition {
            position: neighbor_positions[0] - 1.0,
            needs_renumber: false,
        };
    }

    if to_index >= neighbor_positions.len() {
        return InsertPosition {
            position: neighbor_positions[neighbor_positions.len() - 1] + 1.0,
            needs_renumber: false,
        };
    }

    let prev = neighbor_positions[to_index - 1];
    let next = neighbor_positions[to_index];
    let gap = (next - prev).abs();

    InsertPosition {
        position: (prev + next) / 2.0,
        needs_renumber: gap < MIN_POSITION_GAP,
    }
}

fn now_iso() -> String {
    Utc::now().to_rfc3339()
}

fn new_id() -> String {
    Uuid::new_v4().to_string()
}

/// Helper to load a single enriched `Card` by ID (including its labels and checklist items).
pub async fn get_card(pool: &SqlitePool, card_id: &str) -> Result<Card, AppError> {
    let row = sqlx::query_as::<_, CardRow>(
        "SELECT id, column_id, title, description, position,
                due_at, completed_at, archived_at, created_at, updated_at
         FROM cards
         WHERE id = ?1",
    )
    .bind(card_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::new(format!("Card '{card_id}' not found")))?;

    let labels = sqlx::query_as::<_, Label>(
        "SELECT l.id, l.board_id, l.name, l.color
         FROM card_labels cl
         INNER JOIN labels l ON l.id = cl.label_id
         WHERE cl.card_id = ?1
         ORDER BY l.name ASC",
    )
    .bind(card_id)
    .fetch_all(pool)
    .await?;

    let item_rows = sqlx::query_as::<_, ChecklistItemRow>(
        "SELECT id, card_id, text, done, position
         FROM checklist_items
         WHERE card_id = ?1
         ORDER BY position ASC",
    )
    .bind(card_id)
    .fetch_all(pool)
    .await?;

    let checklist_items: Vec<ChecklistItem> =
        item_rows.into_iter().map(ChecklistItem::from).collect();
    let checklist_total = checklist_items.len() as i64;
    let checklist_done = checklist_items.iter().filter(|i| i.done).count() as i64;

    Ok(Card {
        id: row.id,
        column_id: row.column_id,
        title: row.title,
        description: row.description,
        position: row.position,
        due_at: row.due_at,
        completed_at: row.completed_at,
        archived_at: row.archived_at,
        labels,
        checklist_items,
        checklist_done,
        checklist_total,
        created_at: row.created_at,
        updated_at: row.updated_at,
    })
}

// ============================================================================
// Boards
// ============================================================================

pub async fn list_boards(pool: &SqlitePool) -> Result<Vec<Board>, AppError> {
    let boards = sqlx::query_as::<_, Board>(
        "SELECT id, name, position, archived_at, created_at, updated_at
         FROM boards
         WHERE archived_at IS NULL
         ORDER BY position ASC",
    )
    .fetch_all(pool)
    .await?;

    Ok(boards)
}

pub async fn list_archived_boards(pool: &SqlitePool) -> Result<Vec<Board>, AppError> {
    let boards = sqlx::query_as::<_, Board>(
        "SELECT id, name, position, archived_at, created_at, updated_at
         FROM boards
         WHERE archived_at IS NOT NULL
         ORDER BY archived_at DESC, position ASC",
    )
    .fetch_all(pool)
    .await?;

    Ok(boards)
}

pub async fn create_board(pool: &SqlitePool, name: &str) -> Result<Board, AppError> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(AppError::new("Board name cannot be empty"));
    }

    let settings = get_settings(pool).await.unwrap_or_default();
    let default_names = if settings.default_columns.is_empty() {
        AppSettings::default().default_columns
    } else {
        settings.default_columns
    };

    let mut tx = pool.begin().await?;
    let max_pos: Option<f64> =
        sqlx::query_scalar("SELECT MAX(position) FROM boards WHERE archived_at IS NULL")
            .fetch_one(&mut *tx)
            .await?;

    let board = Board {
        id: new_id(),
        name: trimmed.to_string(),
        position: max_pos.unwrap_or(0.0) + 1.0,
        archived_at: None,
        created_at: now_iso(),
        updated_at: now_iso(),
    };

    sqlx::query(
        "INSERT INTO boards (id, name, position, archived_at, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
    )
    .bind(&board.id)
    .bind(&board.name)
    .bind(board.position)
    .bind(&board.archived_at)
    .bind(&board.created_at)
    .bind(&board.updated_at)
    .execute(&mut *tx)
    .await?;

    for (idx, col_name) in default_names.iter().enumerate() {
        let wip = if col_name.eq_ignore_ascii_case("In Progress") {
            Some(3_i64)
        } else {
            None
        };
        sqlx::query(
            "INSERT INTO columns (id, board_id, name, position, wip_limit, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        )
        .bind(new_id())
        .bind(&board.id)
        .bind(col_name)
        .bind((idx + 1) as f64)
        .bind(wip)
        .bind(&board.created_at)
        .bind(&board.updated_at)
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(board)
}

pub async fn rename_board(
    pool: &SqlitePool,
    board_id: &str,
    name: &str,
) -> Result<Board, AppError> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(AppError::new("Board name cannot be empty"));
    }
    let now = now_iso();

    let result = sqlx::query("UPDATE boards SET name = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(trimmed)
        .bind(&now)
        .bind(board_id)
        .execute(pool)
        .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::new("Board not found"));
    }

    let board = sqlx::query_as::<_, Board>(
        "SELECT id, name, position, archived_at, created_at, updated_at FROM boards WHERE id = ?1",
    )
    .bind(board_id)
    .fetch_one(pool)
    .await?;

    Ok(board)
}

pub async fn archive_board(pool: &SqlitePool, board_id: &str) -> Result<(), AppError> {
    let now = now_iso();
    let result =
        sqlx::query("UPDATE boards SET archived_at = ?1, updated_at = ?1 WHERE id = ?2")
            .bind(&now)
            .bind(board_id)
            .execute(pool)
            .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::new("Board not found"));
    }
    Ok(())
}

pub async fn restore_board(pool: &SqlitePool, board_id: &str) -> Result<Board, AppError> {
    let now = now_iso();
    let max_pos: Option<f64> =
        sqlx::query_scalar("SELECT MAX(position) FROM boards WHERE archived_at IS NULL")
            .fetch_one(pool)
            .await?;
    let next_pos = max_pos.unwrap_or(0.0) + 1.0;

    let result = sqlx::query(
        "UPDATE boards
         SET archived_at = NULL, position = ?1, updated_at = ?2
         WHERE id = ?3",
    )
    .bind(next_pos)
    .bind(&now)
    .bind(board_id)
    .execute(pool)
    .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::new("Board not found"));
    }

    let board = sqlx::query_as::<_, Board>(
        "SELECT id, name, position, archived_at, created_at, updated_at
         FROM boards
         WHERE id = ?1",
    )
    .bind(board_id)
    .fetch_one(pool)
    .await?;

    Ok(board)
}

pub async fn delete_board(pool: &SqlitePool, board_id: &str) -> Result<(), AppError> {
    let result = sqlx::query("DELETE FROM boards WHERE id = ?1")
        .bind(board_id)
        .execute(pool)
        .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::new("Board not found"));
    }
    Ok(())
}

/// Coarse-grained board loader: returns the board, its columns, active cards, archived cards,
/// labels, and checklist items/counts in one round-trip.
pub async fn get_board(pool: &SqlitePool, board_id: &str) -> Result<BoardDetails, AppError> {
    let board = sqlx::query_as::<_, Board>(
        "SELECT id, name, position, archived_at, created_at, updated_at
         FROM boards
         WHERE id = ?1",
    )
    .bind(board_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::new(format!("Board '{board_id}' not found")))?;

    let columns = sqlx::query_as::<_, Column>(
        "SELECT id, board_id, name, position, wip_limit, created_at, updated_at
         FROM columns
         WHERE board_id = ?1
         ORDER BY position ASC",
    )
    .bind(board_id)
    .fetch_all(pool)
    .await?;

    let labels = sqlx::query_as::<_, Label>(
        "SELECT id, board_id, name, color
         FROM labels
         WHERE board_id = ?1
         ORDER BY name ASC",
    )
    .bind(board_id)
    .fetch_all(pool)
    .await?;

    let all_card_rows = sqlx::query_as::<_, CardRow>(
        "SELECT c.id, c.column_id, c.title, c.description, c.position,
                c.due_at, c.completed_at, c.archived_at, c.created_at, c.updated_at
         FROM cards c
         INNER JOIN columns col ON col.id = c.column_id
         WHERE col.board_id = ?1
         ORDER BY c.position ASC",
    )
    .bind(board_id)
    .fetch_all(pool)
    .await?;

    // Fetch card -> label associations for this board
    #[derive(FromRow)]
    struct CardLabelJoinRow {
        card_id: String,
        label_id: String,
        board_id: String,
        name: String,
        color: String,
    }

    let card_label_rows = sqlx::query_as::<_, CardLabelJoinRow>(
        "SELECT cl.card_id, l.id AS label_id, l.board_id, l.name, l.color
         FROM card_labels cl
         INNER JOIN labels l ON l.id = cl.label_id
         WHERE l.board_id = ?1
         ORDER BY l.name ASC",
    )
    .bind(board_id)
    .fetch_all(pool)
    .await?;

    let mut labels_by_card: HashMap<String, Vec<Label>> = HashMap::new();
    for row in card_label_rows {
        labels_by_card.entry(row.card_id).or_default().push(Label {
            id: row.label_id,
            board_id: row.board_id,
            name: row.name,
            color: row.color,
        });
    }

    // Fetch all checklist items for cards on this board
    let checklist_rows = sqlx::query_as::<_, ChecklistItemRow>(
        "SELECT ci.id, ci.card_id, ci.text, ci.done, ci.position
         FROM checklist_items ci
         INNER JOIN cards c ON c.id = ci.card_id
         INNER JOIN columns col ON col.id = c.column_id
         WHERE col.board_id = ?1
         ORDER BY ci.position ASC",
    )
    .bind(board_id)
    .fetch_all(pool)
    .await?;

    let mut checklist_by_card: HashMap<String, Vec<ChecklistItem>> = HashMap::new();
    for row in checklist_rows {
        checklist_by_card
            .entry(row.card_id.clone())
            .or_default()
            .push(ChecklistItem::from(row));
    }

    let mut cards = Vec::new();
    let mut archived_cards = Vec::new();

    for row in all_card_rows {
        let card_labels = labels_by_card.remove(&row.id).unwrap_or_default();
        let checklist_items = checklist_by_card.remove(&row.id).unwrap_or_default();
        let checklist_total = checklist_items.len() as i64;
        let checklist_done = checklist_items.iter().filter(|i| i.done).count() as i64;

        let card = Card {
            id: row.id,
            column_id: row.column_id,
            title: row.title,
            description: row.description,
            position: row.position,
            due_at: row.due_at,
            completed_at: row.completed_at,
            archived_at: row.archived_at.clone(),
            labels: card_labels,
            checklist_items,
            checklist_done,
            checklist_total,
            created_at: row.created_at,
            updated_at: row.updated_at,
        };

        if row.archived_at.is_some() {
            archived_cards.push(card);
        } else {
            cards.push(card);
        }
    }

    // Sort archived cards most recently archived first
    archived_cards.sort_by(|a, b| b.archived_at.cmp(&a.archived_at));

    Ok(BoardDetails {
        board,
        columns,
        cards,
        archived_cards,
        labels,
    })
}

// ============================================================================
// Columns
// ============================================================================

pub async fn create_column(
    pool: &SqlitePool,
    board_id: &str,
    name: &str,
) -> Result<Column, AppError> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(AppError::new("Column name cannot be empty"));
    }

    let max_pos: Option<f64> =
        sqlx::query_scalar("SELECT MAX(position) FROM columns WHERE board_id = ?1")
            .bind(board_id)
            .fetch_one(pool)
            .await?;

    let now = now_iso();
    let column = Column {
        id: new_id(),
        board_id: board_id.to_string(),
        name: trimmed.to_string(),
        position: max_pos.unwrap_or(0.0) + 1.0,
        wip_limit: None,
        created_at: now.clone(),
        updated_at: now,
    };

    sqlx::query(
        "INSERT INTO columns (id, board_id, name, position, wip_limit, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
    )
    .bind(&column.id)
    .bind(&column.board_id)
    .bind(&column.name)
    .bind(column.position)
    .bind(column.wip_limit)
    .bind(&column.created_at)
    .bind(&column.updated_at)
    .execute(pool)
    .await?;

    Ok(column)
}

pub async fn rename_column(
    pool: &SqlitePool,
    column_id: &str,
    name: &str,
) -> Result<Column, AppError> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(AppError::new("Column name cannot be empty"));
    }

    let now = now_iso();
    let result = sqlx::query("UPDATE columns SET name = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(trimmed)
        .bind(&now)
        .bind(column_id)
        .execute(pool)
        .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::new("Column not found"));
    }

    let column = sqlx::query_as::<_, Column>(
        "SELECT id, board_id, name, position, wip_limit, created_at, updated_at
         FROM columns
         WHERE id = ?1",
    )
    .bind(column_id)
    .fetch_one(pool)
    .await?;

    Ok(column)
}

pub async fn set_wip_limit(
    pool: &SqlitePool,
    column_id: &str,
    wip_limit: Option<i64>,
) -> Result<Column, AppError> {
    let now = now_iso();
    let result =
        sqlx::query("UPDATE columns SET wip_limit = ?1, updated_at = ?2 WHERE id = ?3")
            .bind(wip_limit)
            .bind(&now)
            .bind(column_id)
            .execute(pool)
            .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::new("Column not found"));
    }

    let column = sqlx::query_as::<_, Column>(
        "SELECT id, board_id, name, position, wip_limit, created_at, updated_at
         FROM columns
         WHERE id = ?1",
    )
    .bind(column_id)
    .fetch_one(pool)
    .await?;

    Ok(column)
}

pub async fn move_column(
    pool: &SqlitePool,
    column_id: &str,
    new_index: usize,
) -> Result<Vec<Column>, AppError> {
    let mut tx = pool.begin().await?;

    let target_col = sqlx::query_as::<_, Column>(
        "SELECT id, board_id, name, position, wip_limit, created_at, updated_at
         FROM columns
         WHERE id = ?1",
    )
    .bind(column_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::new("Column not found"))?;

    let neighbors = sqlx::query_as::<_, Column>(
        "SELECT id, board_id, name, position, wip_limit, created_at, updated_at
         FROM columns
         WHERE board_id = ?1 AND id != ?2
         ORDER BY position ASC",
    )
    .bind(&target_col.board_id)
    .bind(column_id)
    .fetch_all(&mut *tx)
    .await?;

    let clamped_index = new_index.min(neighbors.len());
    let neighbor_positions: Vec<f64> = neighbors.iter().map(|c| c.position).collect();
    let insert = compute_insert_position(&neighbor_positions, clamped_index);
    let now = now_iso();

    if !insert.needs_renumber {
        sqlx::query("UPDATE columns SET position = ?1, updated_at = ?2 WHERE id = ?3")
            .bind(insert.position)
            .bind(&now)
            .bind(column_id)
            .execute(&mut *tx)
            .await?;
    } else {
        let mut ordered_ids: Vec<String> = neighbors.into_iter().map(|c| c.id).collect();
        ordered_ids.insert(clamped_index, column_id.to_string());
        for (idx, id) in ordered_ids.iter().enumerate() {
            let new_pos = (idx + 1) as f64;
            sqlx::query("UPDATE columns SET position = ?1, updated_at = ?2 WHERE id = ?3")
                .bind(new_pos)
                .bind(&now)
                .bind(id)
                .execute(&mut *tx)
                .await?;
        }
    }

    let updated = sqlx::query_as::<_, Column>(
        "SELECT id, board_id, name, position, wip_limit, created_at, updated_at
         FROM columns
         WHERE board_id = ?1
         ORDER BY position ASC",
    )
    .bind(&target_col.board_id)
    .fetch_all(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(updated)
}

pub async fn delete_column(pool: &SqlitePool, column_id: &str) -> Result<(), AppError> {
    let result = sqlx::query("DELETE FROM columns WHERE id = ?1")
        .bind(column_id)
        .execute(pool)
        .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::new("Column not found"));
    }
    Ok(())
}

// ============================================================================
// Cards
// ============================================================================

pub async fn create_card(
    pool: &SqlitePool,
    column_id: &str,
    title: &str,
) -> Result<Card, AppError> {
    let trimmed = title.trim();
    if trimmed.is_empty() {
        return Err(AppError::new("Card title cannot be empty"));
    }

    let neighbor_positions: Vec<f64> = sqlx::query_scalar(
        "SELECT position FROM cards
         WHERE column_id = ?1 AND archived_at IS NULL
         ORDER BY position ASC",
    )
    .bind(column_id)
    .fetch_all(pool)
    .await?;

    let insert = compute_insert_position(&neighbor_positions, neighbor_positions.len());
    let now = now_iso();

    let card = Card {
        id: new_id(),
        column_id: column_id.to_string(),
        title: trimmed.to_string(),
        description: String::new(),
        position: insert.position,
        due_at: None,
        completed_at: None,
        archived_at: None,
        labels: Vec::new(),
        checklist_items: Vec::new(),
        checklist_done: 0,
        checklist_total: 0,
        created_at: now.clone(),
        updated_at: now,
    };

    sqlx::query(
        "INSERT INTO cards (id, column_id, title, description, position, due_at, completed_at, archived_at, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
    )
    .bind(&card.id)
    .bind(&card.column_id)
    .bind(&card.title)
    .bind(&card.description)
    .bind(card.position)
    .bind(&card.due_at)
    .bind(&card.completed_at)
    .bind(&card.archived_at)
    .bind(&card.created_at)
    .bind(&card.updated_at)
    .execute(pool)
    .await?;

    Ok(card)
}

pub async fn update_card(
    pool: &SqlitePool,
    card_id: &str,
    title: &str,
    description: &str,
    due_at: Option<&str>,
) -> Result<Card, AppError> {
    let trimmed_title = title.trim();
    if trimmed_title.is_empty() {
        return Err(AppError::new("Card title cannot be empty"));
    }

    let normalized_due = due_at
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);
    let now = now_iso();

    let result = sqlx::query(
        "UPDATE cards
         SET title = ?1, description = ?2, due_at = ?3, updated_at = ?4
         WHERE id = ?5",
    )
    .bind(trimmed_title)
    .bind(description)
    .bind(&normalized_due)
    .bind(&now)
    .bind(card_id)
    .execute(pool)
    .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::new("Card not found"));
    }

    get_card(pool, card_id).await
}

pub async fn toggle_complete(pool: &SqlitePool, card_id: &str) -> Result<Card, AppError> {
    let current: Option<Option<String>> =
        sqlx::query_scalar("SELECT completed_at FROM cards WHERE id = ?1")
            .bind(card_id)
            .fetch_optional(pool)
            .await?;

    let current_completed =
        current.ok_or_else(|| AppError::new(format!("Card '{card_id}' not found")))?;
    let now = now_iso();
    let next_completed = if current_completed.is_some() {
        None
    } else {
        Some(now.clone())
    };

    sqlx::query("UPDATE cards SET completed_at = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&next_completed)
        .bind(&now)
        .bind(card_id)
        .execute(pool)
        .await?;

    get_card(pool, card_id).await
}

/// Move a card to `to_index` within `to_column_id`.
/// Touches a single row unless the gap between neighbors shrinks below `1e-6`,
/// in which case the destination column is renumbered (`1.0, 2.0, 3.0, ...`) in one transaction.
pub async fn move_card(
    pool: &SqlitePool,
    card_id: &str,
    to_column_id: &str,
    to_index: usize,
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;

    let exists: Option<String> = sqlx::query_scalar("SELECT id FROM cards WHERE id = ?1")
        .bind(card_id)
        .fetch_optional(&mut *tx)
        .await?;

    if exists.is_none() {
        return Err(AppError::new(format!("Card '{card_id}' not found")));
    }

    #[derive(FromRow)]
    struct NeighborRow {
        id: String,
        position: f64,
    }

    let neighbors = sqlx::query_as::<_, NeighborRow>(
        "SELECT id, position
         FROM cards
         WHERE column_id = ?1 AND archived_at IS NULL AND id != ?2
         ORDER BY position ASC",
    )
    .bind(to_column_id)
    .bind(card_id)
    .fetch_all(&mut *tx)
    .await?;

    let clamped_index = to_index.min(neighbors.len());
    let neighbor_positions: Vec<f64> = neighbors.iter().map(|n| n.position).collect();
    let insert = compute_insert_position(&neighbor_positions, clamped_index);
    let now = now_iso();

    if !insert.needs_renumber {
        sqlx::query(
            "UPDATE cards
             SET column_id = ?1, position = ?2, updated_at = ?3
             WHERE id = ?4",
        )
        .bind(to_column_id)
        .bind(insert.position)
        .bind(&now)
        .bind(card_id)
        .execute(&mut *tx)
        .await?;
    } else {
        let mut ordered_ids: Vec<String> = neighbors.into_iter().map(|n| n.id).collect();
        ordered_ids.insert(clamped_index, card_id.to_string());

        for (idx, id) in ordered_ids.iter().enumerate() {
            let new_pos = (idx + 1) as f64;
            if id == card_id {
                sqlx::query(
                    "UPDATE cards
                     SET column_id = ?1, position = ?2, updated_at = ?3
                     WHERE id = ?4",
                )
                .bind(to_column_id)
                .bind(new_pos)
                .bind(&now)
                .bind(id)
                .execute(&mut *tx)
                .await?;
            } else {
                sqlx::query("UPDATE cards SET position = ?1 WHERE id = ?2")
                    .bind(new_pos)
                    .bind(id)
                    .execute(&mut *tx)
                    .await?;
            }
        }
    }

    tx.commit().await?;
    Ok(())
}

pub async fn archive_card(pool: &SqlitePool, card_id: &str) -> Result<Card, AppError> {
    let now = now_iso();
    let result = sqlx::query("UPDATE cards SET archived_at = ?1, updated_at = ?1 WHERE id = ?2")
        .bind(&now)
        .bind(card_id)
        .execute(pool)
        .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::new("Card not found"));
    }
    get_card(pool, card_id).await
}

pub async fn restore_card(pool: &SqlitePool, card_id: &str) -> Result<Card, AppError> {
    let now = now_iso();
    let result = sqlx::query("UPDATE cards SET archived_at = NULL, updated_at = ?1 WHERE id = ?2")
        .bind(&now)
        .bind(card_id)
        .execute(pool)
        .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::new("Card not found"));
    }
    get_card(pool, card_id).await
}

pub async fn delete_card(pool: &SqlitePool, card_id: &str) -> Result<(), AppError> {
    let result = sqlx::query("DELETE FROM cards WHERE id = ?1")
        .bind(card_id)
        .execute(pool)
        .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::new("Card not found"));
    }
    Ok(())
}

/// Search active cards on `board_id` matching `query` in title, description, or label name (case-insensitive LIKE).
pub async fn search_cards(
    pool: &SqlitePool,
    board_id: &str,
    query: &str,
) -> Result<Vec<Card>, AppError> {
    let trimmed = query.trim();
    let details = get_board(pool, board_id).await?;
    if trimmed.is_empty() {
        return Ok(details.cards);
    }

    let pattern = format!("%{}%", trimmed.to_lowercase());
    let matched_ids: Vec<String> = sqlx::query_scalar(
        "SELECT DISTINCT c.id
         FROM cards c
         INNER JOIN columns col ON col.id = c.column_id
         LEFT JOIN card_labels cl ON cl.card_id = c.id
         LEFT JOIN labels l ON l.id = cl.label_id
         WHERE col.board_id = ?1
           AND c.archived_at IS NULL
           AND (
             LOWER(c.title) LIKE ?2
             OR LOWER(c.description) LIKE ?2
             OR LOWER(COALESCE(l.name, '')) LIKE ?2
           )",
    )
    .bind(board_id)
    .bind(&pattern)
    .fetch_all(pool)
    .await?;

    let matched_set: std::collections::HashSet<String> = matched_ids.into_iter().collect();
    let filtered = details
        .cards
        .into_iter()
        .filter(|c| matched_set.contains(&c.id))
        .collect();

    Ok(filtered)
}

// ============================================================================
// Settings, JSON Export/Import & Database Backup (Phase 5)
// ============================================================================

pub async fn get_settings(pool: &SqlitePool) -> Result<AppSettings, AppError> {
    let json_val: Option<String> =
        sqlx::query_scalar("SELECT value FROM app_settings WHERE key = 'settings'")
            .fetch_optional(pool)
            .await?;

    if let Some(raw) = json_val {
        if let Ok(parsed) = serde_json::from_str::<AppSettings>(&raw) {
            return Ok(parsed);
        }
    }
    Ok(AppSettings::default())
}

pub async fn save_settings(
    pool: &SqlitePool,
    settings: &AppSettings,
) -> Result<AppSettings, AppError> {
    let mut normalized = settings.clone();
    normalized.default_columns = normalized
        .default_columns
        .into_iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();

    if normalized.default_columns.is_empty() {
        normalized.default_columns = AppSettings::default().default_columns;
    }

    let serialized = serde_json::to_string(&normalized)
        .map_err(|e| AppError::new(format!("Failed to serialize settings: {e}")))?;

    sqlx::query(
        "INSERT INTO app_settings (key, value) VALUES ('settings', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .bind(&serialized)
    .execute(pool)
    .await?;

    Ok(normalized)
}

pub async fn export_workspace_json(pool: &SqlitePool) -> Result<String, AppError> {
    let settings = get_settings(pool).await?;
    let boards = sqlx::query_as::<_, Board>(
        "SELECT id, name, position, archived_at, created_at, updated_at
         FROM boards
         ORDER BY position ASC",
    )
    .fetch_all(pool)
    .await?;

    let columns = sqlx::query_as::<_, Column>(
        "SELECT id, board_id, name, position, wip_limit, created_at, updated_at
         FROM columns
         ORDER BY position ASC",
    )
    .fetch_all(pool)
    .await?;

    let labels = sqlx::query_as::<_, Label>(
        "SELECT id, board_id, name, color
         FROM labels
         ORDER BY name ASC",
    )
    .fetch_all(pool)
    .await?;

    let card_rows = sqlx::query_as::<_, CardRow>(
        "SELECT id, column_id, title, description, position,
                due_at, completed_at, archived_at, created_at, updated_at
         FROM cards
         ORDER BY position ASC",
    )
    .fetch_all(pool)
    .await?;

    let mut cards = Vec::with_capacity(card_rows.len());
    for row in card_rows {
        cards.push(get_card(pool, &row.id).await?);
    }

    let export = WorkspaceExport {
        version: "1.0".to_string(),
        exported_at: now_iso(),
        settings,
        boards,
        columns,
        cards,
        labels,
    };

    serde_json::to_string_pretty(&export)
        .map_err(|e| AppError::new(format!("Failed to serialize workspace export: {e}")))
}

pub async fn import_workspace_json(pool: &SqlitePool, json_str: &str) -> Result<(), AppError> {
    let payload: WorkspaceExport = serde_json::from_str(json_str)
        .map_err(|e| AppError::new(format!("Invalid Kanban export JSON: {e}")))?;

    if payload.boards.is_empty() {
        return Err(AppError::new(
            "Import file must contain at least one board",
        ));
    }

    let mut tx = pool.begin().await?;

    // Clear existing workspace tables inside the transaction (cascades to columns, cards, labels, checklist_items)
    sqlx::query("DELETE FROM boards").execute(&mut *tx).await?;

    for board in &payload.boards {
        sqlx::query(
            "INSERT INTO boards (id, name, position, archived_at, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        )
        .bind(&board.id)
        .bind(&board.name)
        .bind(board.position)
        .bind(&board.archived_at)
        .bind(&board.created_at)
        .bind(&board.updated_at)
        .execute(&mut *tx)
        .await?;
    }

    for col in &payload.columns {
        sqlx::query(
            "INSERT INTO columns (id, board_id, name, position, wip_limit, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        )
        .bind(&col.id)
        .bind(&col.board_id)
        .bind(&col.name)
        .bind(col.position)
        .bind(col.wip_limit)
        .bind(&col.created_at)
        .bind(&col.updated_at)
        .execute(&mut *tx)
        .await?;
    }

    for lbl in &payload.labels {
        sqlx::query("INSERT INTO labels (id, board_id, name, color) VALUES (?1, ?2, ?3, ?4)")
            .bind(&lbl.id)
            .bind(&lbl.board_id)
            .bind(&lbl.name)
            .bind(&lbl.color)
            .execute(&mut *tx)
            .await?;
    }

    for card in &payload.cards {
        sqlx::query(
            "INSERT INTO cards (id, column_id, title, description, position, due_at, completed_at, archived_at, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        )
        .bind(&card.id)
        .bind(&card.column_id)
        .bind(&card.title)
        .bind(&card.description)
        .bind(card.position)
        .bind(&card.due_at)
        .bind(&card.completed_at)
        .bind(&card.archived_at)
        .bind(&card.created_at)
        .bind(&card.updated_at)
        .execute(&mut *tx)
        .await?;

        for lbl in &card.labels {
            sqlx::query("INSERT OR IGNORE INTO card_labels (card_id, label_id) VALUES (?1, ?2)")
                .bind(&card.id)
                .bind(&lbl.id)
                .execute(&mut *tx)
                .await?;
        }

        for item in &card.checklist_items {
            sqlx::query(
                "INSERT INTO checklist_items (id, card_id, text, done, position)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
            )
            .bind(&item.id)
            .bind(&card.id)
            .bind(&item.text)
            .bind(if item.done { 1_i64 } else { 0_i64 })
            .bind(item.position)
            .execute(&mut *tx)
            .await?;
        }
    }

    let serialized_settings = serde_json::to_string(&payload.settings)
        .map_err(|e| AppError::new(format!("Failed to serialize settings: {e}")))?;
    sqlx::query(
        "INSERT INTO app_settings (key, value) VALUES ('settings', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .bind(&serialized_settings)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(())
}

/// Create an atomic online SQLite backup at `backup_path` using `VACUUM INTO`.
pub async fn backup_database(pool: &SqlitePool, backup_path: &Path) -> Result<String, AppError> {
    if let Some(parent) = backup_path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| {
            AppError::new(format!("Failed to create backup directory: {e}"))
        })?;
    }
    if backup_path.exists() {
        let _ = std::fs::remove_file(backup_path);
    }

    let path_str = backup_path.to_string_lossy().to_string();
    sqlx::query("VACUUM INTO ?1")
        .bind(&path_str)
        .execute(pool)
        .await?;

    Ok(path_str)
}

// ============================================================================
// Labels
// ============================================================================

pub async fn create_label(
    pool: &SqlitePool,
    board_id: &str,
    name: &str,
    color: &str,
) -> Result<Label, AppError> {
    let trimmed_name = name.trim();
    if trimmed_name.is_empty() {
        return Err(AppError::new("Label name cannot be empty"));
    }
    let trimmed_color = if color.trim().is_empty() {
        "zinc"
    } else {
        color.trim()
    };

    let label = Label {
        id: new_id(),
        board_id: board_id.to_string(),
        name: trimmed_name.to_string(),
        color: trimmed_color.to_string(),
    };

    sqlx::query("INSERT INTO labels (id, board_id, name, color) VALUES (?1, ?2, ?3, ?4)")
        .bind(&label.id)
        .bind(&label.board_id)
        .bind(&label.name)
        .bind(&label.color)
        .execute(pool)
        .await?;

    Ok(label)
}

pub async fn delete_label(pool: &SqlitePool, label_id: &str) -> Result<(), AppError> {
    let result = sqlx::query("DELETE FROM labels WHERE id = ?1")
        .bind(label_id)
        .execute(pool)
        .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::new("Label not found"));
    }
    Ok(())
}

pub async fn set_card_labels(
    pool: &SqlitePool,
    card_id: &str,
    label_ids: &[String],
) -> Result<Card, AppError> {
    let mut tx = pool.begin().await?;

    let exists: Option<String> = sqlx::query_scalar("SELECT id FROM cards WHERE id = ?1")
        .bind(card_id)
        .fetch_optional(&mut *tx)
        .await?;

    if exists.is_none() {
        return Err(AppError::new("Card not found"));
    }

    sqlx::query("DELETE FROM card_labels WHERE card_id = ?1")
        .bind(card_id)
        .execute(&mut *tx)
        .await?;

    for label_id in label_ids {
        sqlx::query("INSERT OR IGNORE INTO card_labels (card_id, label_id) VALUES (?1, ?2)")
            .bind(card_id)
            .bind(label_id)
            .execute(&mut *tx)
            .await?;
    }

    let now = now_iso();
    sqlx::query("UPDATE cards SET updated_at = ?1 WHERE id = ?2")
        .bind(&now)
        .bind(card_id)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;
    get_card(pool, card_id).await
}

// ============================================================================
// Checklist items
// ============================================================================

pub async fn add_item(
    pool: &SqlitePool,
    card_id: &str,
    text: &str,
) -> Result<ChecklistItem, AppError> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Err(AppError::new("Checklist item text cannot be empty"));
    }

    let neighbor_positions: Vec<f64> = sqlx::query_scalar(
        "SELECT position FROM checklist_items WHERE card_id = ?1 ORDER BY position ASC",
    )
    .bind(card_id)
    .fetch_all(pool)
    .await?;

    let insert = compute_insert_position(&neighbor_positions, neighbor_positions.len());

    let item = ChecklistItem {
        id: new_id(),
        card_id: card_id.to_string(),
        text: trimmed.to_string(),
        done: false,
        position: insert.position,
    };

    sqlx::query(
        "INSERT INTO checklist_items (id, card_id, text, done, position)
         VALUES (?1, ?2, ?3, 0, ?4)",
    )
    .bind(&item.id)
    .bind(&item.card_id)
    .bind(&item.text)
    .bind(item.position)
    .execute(pool)
    .await?;

    let now = now_iso();
    sqlx::query("UPDATE cards SET updated_at = ?1 WHERE id = ?2")
        .bind(&now)
        .bind(card_id)
        .execute(pool)
        .await?;

    Ok(item)
}

pub async fn toggle_item(pool: &SqlitePool, item_id: &str) -> Result<ChecklistItem, AppError> {
    let existing = sqlx::query_as::<_, ChecklistItemRow>(
        "SELECT id, card_id, text, done, position FROM checklist_items WHERE id = ?1",
    )
    .bind(item_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::new("Checklist item not found"))?;

    let next_done: i64 = if existing.done == 0 { 1 } else { 0 };

    sqlx::query("UPDATE checklist_items SET done = ?1 WHERE id = ?2")
        .bind(next_done)
        .bind(item_id)
        .execute(pool)
        .await?;

    let now = now_iso();
    sqlx::query("UPDATE cards SET updated_at = ?1 WHERE id = ?2")
        .bind(&now)
        .bind(&existing.card_id)
        .execute(pool)
        .await?;

    Ok(ChecklistItem {
        id: existing.id,
        card_id: existing.card_id,
        text: existing.text,
        done: next_done != 0,
        position: existing.position,
    })
}

pub async fn delete_item(pool: &SqlitePool, item_id: &str) -> Result<(), AppError> {
    let existing = sqlx::query_as::<_, ChecklistItemRow>(
        "SELECT id, card_id, text, done, position FROM checklist_items WHERE id = ?1",
    )
    .bind(item_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::new("Checklist item not found"))?;

    sqlx::query("DELETE FROM checklist_items WHERE id = ?1")
        .bind(item_id)
        .execute(pool)
        .await?;

    let now = now_iso();
    sqlx::query("UPDATE cards SET updated_at = ?1 WHERE id = ?2")
        .bind(&now)
        .bind(&existing.card_id)
        .execute(pool)
        .await?;

    Ok(())
}

pub async fn move_item(
    pool: &SqlitePool,
    item_id: &str,
    to_index: usize,
) -> Result<Vec<ChecklistItem>, AppError> {
    let mut tx = pool.begin().await?;

    let target = sqlx::query_as::<_, ChecklistItemRow>(
        "SELECT id, card_id, text, done, position FROM checklist_items WHERE id = ?1",
    )
    .bind(item_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::new("Checklist item not found"))?;

    let neighbors = sqlx::query_as::<_, ChecklistItemRow>(
        "SELECT id, card_id, text, done, position
         FROM checklist_items
         WHERE card_id = ?1 AND id != ?2
         ORDER BY position ASC",
    )
    .bind(&target.card_id)
    .bind(item_id)
    .fetch_all(&mut *tx)
    .await?;

    let clamped_index = to_index.min(neighbors.len());
    let neighbor_positions: Vec<f64> = neighbors.iter().map(|n| n.position).collect();
    let insert = compute_insert_position(&neighbor_positions, clamped_index);

    if !insert.needs_renumber {
        sqlx::query("UPDATE checklist_items SET position = ?1 WHERE id = ?2")
            .bind(insert.position)
            .bind(item_id)
            .execute(&mut *tx)
            .await?;
    } else {
        let mut ordered_ids: Vec<String> = neighbors.into_iter().map(|n| n.id).collect();
        ordered_ids.insert(clamped_index, item_id.to_string());
        for (idx, id) in ordered_ids.iter().enumerate() {
            let new_pos = (idx + 1) as f64;
            sqlx::query("UPDATE checklist_items SET position = ?1 WHERE id = ?2")
                .bind(new_pos)
                .bind(id)
                .execute(&mut *tx)
                .await?;
        }
    }

    let now = now_iso();
    sqlx::query("UPDATE cards SET updated_at = ?1 WHERE id = ?2")
        .bind(&now)
        .bind(&target.card_id)
        .execute(&mut *tx)
        .await?;

    let updated_rows = sqlx::query_as::<_, ChecklistItemRow>(
        "SELECT id, card_id, text, done, position
         FROM checklist_items
         WHERE card_id = ?1
         ORDER BY position ASC",
    )
    .bind(&target.card_id)
    .fetch_all(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(updated_rows.into_iter().map(ChecklistItem::from).collect())
}

// ============================================================================
// Initial database seed (only runs when `boards` table is completely empty)
// ============================================================================

pub async fn seed_default_data_if_empty(pool: &SqlitePool) -> Result<(), AppError> {
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM boards")
        .fetch_one(pool)
        .await?;

    if count > 0 {
        return Ok(());
    }

    let mut tx = pool.begin().await?;
    let now_dt = Utc::now();
    let now = now_dt.to_rfc3339();
    let due_in_2_days = (now_dt + chrono::Duration::days(2))
        .format("%Y-%m-%d")
        .to_string();
    let due_in_5_days = (now_dt + chrono::Duration::days(5))
        .format("%Y-%m-%d")
        .to_string();

    let board_workspace = "board-welcome";
    let board_personal = "board-personal";

    for (id, name, pos) in [
        (board_workspace, "My Workspace", 1.0_f64),
        (board_personal, "Personal", 2.0_f64),
    ] {
        sqlx::query(
            "INSERT INTO boards (id, name, position, archived_at, created_at, updated_at)
             VALUES (?1, ?2, ?3, NULL, ?4, ?4)",
        )
        .bind(id)
        .bind(name)
        .bind(pos)
        .bind(&now)
        .execute(&mut *tx)
        .await?;
    }

    let col_todo = "col-todo";
    let col_in_progress = "col-in-progress";
    let col_review = "col-review";
    let col_done = "col-done";

    for (id, board_id, name, pos, wip) in [
        (col_todo, board_workspace, "To Do", 1.0_f64, None),
        (col_in_progress, board_workspace, "In Progress", 2.0_f64, Some(3_i64)),
        (col_review, board_workspace, "Review", 3.0_f64, None),
        (col_done, board_workspace, "Done", 4.0_f64, None),
        ("col-personal-todo", board_personal, "To Do", 1.0_f64, None),
        ("col-personal-doing", board_personal, "In Progress", 2.0_f64, Some(3_i64)),
        ("col-personal-review", board_personal, "Review", 3.0_f64, None),
        ("col-personal-done", board_personal, "Done", 4.0_f64, None),
    ] {
        sqlx::query(
            "INSERT INTO columns (id, board_id, name, position, wip_limit, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)",
        )
        .bind(id)
        .bind(board_id)
        .bind(name)
        .bind(pos)
        .bind(wip)
        .bind(&now)
        .execute(&mut *tx)
        .await?;
    }

    // Starter labels for My Workspace
    for (id, name, color) in [
        ("lbl-tips", "tips", "emerald"),
        ("lbl-workflow", "workflow", "blue"),
        ("lbl-shortcuts", "shortcuts", "violet"),
        ("lbl-setup", "setup", "amber"),
    ] {
        sqlx::query("INSERT INTO labels (id, board_id, name, color) VALUES (?1, ?2, ?3, ?4)")
            .bind(id)
            .bind(board_workspace)
            .bind(name)
            .bind(color)
            .execute(&mut *tx)
            .await?;
    }

    // Welcoming starter cards showcasing Kanso's core workflow
    let cards = [
        (
            "card-1",
            col_todo,
            "Explore keyboard shortcuts",
            "Navigate your board without touching the mouse:\n\n- `Ctrl+K` — Open Command Palette\n- `Arrow keys` — Move focus between cards\n- `Enter` — Open selected card\n- `N` — Quick-add card in the first column\n- `C` — Toggle card completion",
            1.0_f64,
            None,
            None,
            "lbl-shortcuts",
        ),
        (
            "card-2",
            col_todo,
            "Write Markdown & checklists",
            "Switch between **Write** and **Preview** tabs in the card editor.\n\n- [ ] Add notes with Markdown formatting\n- [ ] Extract `- [ ]` lines into checklists automatically\n- [ ] Assign labels and due dates",
            2.0_f64,
            Some(due_in_2_days.as_str()),
            None,
            "lbl-tips",
        ),
        (
            "card-3",
            col_in_progress,
            "Drag cards across columns",
            "Grab any card to reorder it within a lane or move it across columns. Click a column's `WIP` badge to set a Work-In-Progress limit.",
            1.0_f64,
            None,
            None,
            "lbl-workflow",
        ),
        (
            "card-4",
            col_in_progress,
            "Customize theme & backups",
            "Open **Settings** from the bottom-left sidebar to pick Light, Dark, or System appearance, customize default columns for new boards, or create a SQLite backup.",
            2.0_f64,
            Some(due_in_5_days.as_str()),
            None,
            "lbl-setup",
        ),
        (
            "card-5",
            col_review,
            "Track upcoming deadlines",
            "Cards with due dates inside the next 7 days automatically surface in **Due this week** in the sidebar.",
            1.0_f64,
            None,
            None,
            "lbl-workflow",
        ),
        (
            "card-6",
            col_done,
            "Welcome to Kanso",
            "Everything lives locally in a fast SQLite database on your machine — no account required.",
            1.0_f64,
            None,
            Some(now.as_str()),
            "lbl-tips",
        ),
    ];

    for (id, col_id, title, desc, pos, due_at, completed_at, label_id) in cards {
        sqlx::query(
            "INSERT INTO cards (id, column_id, title, description, position, due_at, completed_at, archived_at, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, NULL, ?8, ?8)",
        )
        .bind(id)
        .bind(col_id)
        .bind(title)
        .bind(desc)
        .bind(pos)
        .bind(due_at)
        .bind(completed_at)
        .bind(&now)
        .execute(&mut *tx)
        .await?;

        sqlx::query("INSERT INTO card_labels (card_id, label_id) VALUES (?1, ?2)")
            .bind(id)
            .bind(label_id)
            .execute(&mut *tx)
            .await?;
    }

    for (idx, text) in [
        "Add notes with Markdown formatting",
        "Extract `- [ ]` lines into checklists automatically",
        "Assign labels and due dates",
    ]
    .iter()
    .enumerate()
    {
        sqlx::query(
            "INSERT INTO checklist_items (id, card_id, text, done, position)
             VALUES (?1, 'card-2', ?2, 0, ?3)",
        )
        .bind(new_id())
        .bind(*text)
        .bind((idx + 1) as f64)
        .execute(&mut *tx)
        .await?;
    }

    for (idx, (text, done)) in [
        ("Reorder a card inside To Do", 1_i64),
        ("Move a card into In Progress", 0_i64),
        ("Try setting a WIP limit", 0_i64),
    ]
    .iter()
    .enumerate()
    {
        sqlx::query(
            "INSERT INTO checklist_items (id, card_id, text, done, position)
             VALUES (?1, 'card-3', ?2, ?3, ?4)",
        )
        .bind(new_id())
        .bind(*text)
        .bind(*done)
        .bind((idx + 1) as f64)
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(())
}

// ============================================================================
// Unit Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_test_pool;

    #[test]
    fn test_compute_insert_position_empty_top_bottom_midpoint() {
        let empty = compute_insert_position(&[], 0);
        assert_eq!(empty.position, 1.0);
        assert!(!empty.needs_renumber);

        let positions = vec![1.0, 2.0, 3.0];

        let top = compute_insert_position(&positions, 0);
        assert_eq!(top.position, 0.0);
        assert!(!top.needs_renumber);

        let bottom = compute_insert_position(&positions, 3);
        assert_eq!(bottom.position, 4.0);
        assert!(!bottom.needs_renumber);

        let mid = compute_insert_position(&positions, 1);
        assert_eq!(mid.position, 1.5);
        assert!(!mid.needs_renumber);
    }

    #[test]
    fn test_compute_insert_position_triggers_renumber_when_gap_tiny() {
        let tight_positions = vec![1.0, 1.0 + 5e-7];
        let res = compute_insert_position(&tight_positions, 1);
        assert!(
            res.needs_renumber,
            "Expected needs_renumber = true when gap < 1e-6"
        );
    }

    #[tokio::test]
    async fn test_move_card_within_and_across_columns() {
        let pool = init_test_pool().await;
        let board = create_board(&pool, "Test Board").await.unwrap();
        let details = get_board(&pool, &board.id).await.unwrap();
        let todo_col = &details.columns[0];
        let doing_col = &details.columns[1];

        let c1 = create_card(&pool, &todo_col.id, "Card 1").await.unwrap();
        let c2 = create_card(&pool, &todo_col.id, "Card 2").await.unwrap();
        let c3 = create_card(&pool, &todo_col.id, "Card 3").await.unwrap();

        assert_eq!(c1.position, 1.0);
        assert_eq!(c2.position, 2.0);
        assert_eq!(c3.position, 3.0);

        // Move Card 3 between Card 1 and Card 2 (index 1)
        move_card(&pool, &c3.id, &todo_col.id, 1).await.unwrap();
        let after_reorder = get_board(&pool, &board.id).await.unwrap();
        let todo_cards: Vec<&Card> = after_reorder
            .cards
            .iter()
            .filter(|c| c.column_id == todo_col.id)
            .collect();

        assert_eq!(todo_cards.len(), 3);
        assert_eq!(todo_cards[0].id, c1.id);
        assert_eq!(todo_cards[1].id, c3.id);
        assert_eq!(todo_cards[1].position, 1.5);
        assert_eq!(todo_cards[2].id, c2.id);

        // Move Card 1 across to "In Progress" at index 0
        move_card(&pool, &c1.id, &doing_col.id, 0).await.unwrap();
        let after_cross = get_board(&pool, &board.id).await.unwrap();
        let doing_cards: Vec<&Card> = after_cross
            .cards
            .iter()
            .filter(|c| c.column_id == doing_col.id)
            .collect();

        assert_eq!(doing_cards.len(), 1);
        assert_eq!(doing_cards[0].id, c1.id);
        assert_eq!(doing_cards[0].position, 1.0);
    }

    #[tokio::test]
    async fn test_move_card_renumbers_column_when_gap_below_threshold() {
        let pool = init_test_pool().await;
        let board = create_board(&pool, "Renumber Board").await.unwrap();
        let details = get_board(&pool, &board.id).await.unwrap();
        let col_id = &details.columns[0].id;

        let c1 = create_card(&pool, col_id, "First").await.unwrap();
        let c2 = create_card(&pool, col_id, "Second").await.unwrap();
        let c3 = create_card(&pool, col_id, "Third").await.unwrap();

        sqlx::query("UPDATE cards SET position = ?1 WHERE id = ?2")
            .bind(1.0_f64)
            .bind(&c1.id)
            .execute(&pool)
            .await
            .unwrap();
        sqlx::query("UPDATE cards SET position = ?1 WHERE id = ?2")
            .bind(1.0_f64 + 5e-7)
            .bind(&c2.id)
            .execute(&pool)
            .await
            .unwrap();

        move_card(&pool, &c3.id, col_id, 1).await.unwrap();

        let updated = get_board(&pool, &board.id).await.unwrap();
        let col_cards: Vec<&Card> = updated
            .cards
            .iter()
            .filter(|c| &c.column_id == col_id)
            .collect();

        assert_eq!(col_cards.len(), 3);
        assert_eq!(col_cards[0].id, c1.id);
        assert_eq!(col_cards[0].position, 1.0);
        assert_eq!(col_cards[1].id, c3.id);
        assert_eq!(col_cards[1].position, 2.0);
        assert_eq!(col_cards[2].id, c2.id);
        assert_eq!(col_cards[2].position, 3.0);
    }

    #[tokio::test]
    async fn test_card_details_labels_and_checklist() {
        let pool = init_test_pool().await;
        let board = create_board(&pool, "Details Board").await.unwrap();
        let details = get_board(&pool, &board.id).await.unwrap();
        let col_id = &details.columns[0].id;

        let card = create_card(&pool, col_id, "Initial title").await.unwrap();

        // Update title, markdown description, and due date
        let updated = update_card(
            &pool,
            &card.id,
            "Updated title",
            "## Notes\n- item 1",
            Some("2026-12-10"),
        )
        .await
        .unwrap();
        assert_eq!(updated.title, "Updated title");
        assert_eq!(updated.description, "## Notes\n- item 1");
        assert_eq!(updated.due_at.as_deref(), Some("2026-12-10"));

        // Create and assign labels
        let l1 = create_label(&pool, &board.id, "frontend", "emerald")
            .await
            .unwrap();
        let l2 = create_label(&pool, &board.id, "urgent", "rose")
            .await
            .unwrap();

        let with_labels =
            set_card_labels(&pool, &card.id, &[l1.id.clone(), l2.id.clone()])
                .await
                .unwrap();
        assert_eq!(with_labels.labels.len(), 2);

        // Checklist add, toggle, reorder, delete
        let item1 = add_item(&pool, &card.id, "Step 1").await.unwrap();
        let item2 = add_item(&pool, &card.id, "Step 2").await.unwrap();
        let toggled = toggle_item(&pool, &item1.id).await.unwrap();
        assert!(toggled.done);

        let reordered = move_item(&pool, &item2.id, 0).await.unwrap();
        assert_eq!(reordered[0].id, item2.id);
        assert_eq!(reordered[1].id, item1.id);

        let card_with_checklist = get_card(&pool, &card.id).await.unwrap();
        assert_eq!(card_with_checklist.checklist_total, 2);
        assert_eq!(card_with_checklist.checklist_done, 1);

        delete_item(&pool, &item1.id).await.unwrap();
        let after_del = get_card(&pool, &card.id).await.unwrap();
        assert_eq!(after_del.checklist_total, 1);

        // Toggle complete and archive/restore
        let completed = toggle_complete(&pool, &card.id).await.unwrap();
        assert!(completed.completed_at.is_some());

        let archived = archive_card(&pool, &card.id).await.unwrap();
        assert!(archived.archived_at.is_some());

        let board_after_archive = get_board(&pool, &board.id).await.unwrap();
        assert_eq!(board_after_archive.cards.len(), 0);
        assert_eq!(board_after_archive.archived_cards.len(), 1);

        let restored = restore_card(&pool, &card.id).await.unwrap();
        assert!(restored.archived_at.is_none());

        // Search cards by title, description, and label name
        let by_title = search_cards(&pool, &board.id, "Updated").await.unwrap();
        assert_eq!(by_title.len(), 1);
        let by_label = search_cards(&pool, &board.id, "urgent").await.unwrap();
        assert_eq!(by_label.len(), 1);
        let no_match = search_cards(&pool, &board.id, "nonexistent_xyz").await.unwrap();
        assert_eq!(no_match.len(), 0);
    }

    #[tokio::test]
    async fn test_settings_and_json_export_import() {
        let pool = init_test_pool().await;

        let custom_settings = AppSettings {
            theme: "dark".to_string(),
            default_columns: vec!["Backlog".to_string(), "Doing".to_string(), "Shipped".to_string()],
            last_board_id: None,
        };
        let saved = save_settings(&pool, &custom_settings).await.unwrap();
        assert_eq!(saved.theme, "dark");
        assert_eq!(saved.default_columns.len(), 3);

        // Creating a board now uses the custom default columns
        let board = create_board(&pool, "Custom Cols Board").await.unwrap();
        let details = get_board(&pool, &board.id).await.unwrap();
        assert_eq!(details.columns.len(), 3);
        assert_eq!(details.columns[0].name, "Backlog");

        let _card = create_card(&pool, &details.columns[0].id, "Exported Card")
            .await
            .unwrap();

        let exported_json = export_workspace_json(&pool).await.unwrap();
        assert!(exported_json.contains("Exported Card"));

        // Import into a brand new database pool and verify state matches
        let pool2 = init_test_pool().await;
        import_workspace_json(&pool2, &exported_json).await.unwrap();

        let boards2 = list_boards(&pool2).await.unwrap();
        assert_eq!(boards2.len(), 1);
        assert_eq!(boards2[0].name, "Custom Cols Board");

        let details2 = get_board(&pool2, &boards2[0].id).await.unwrap();
        assert_eq!(details2.columns.len(), 3);
        assert_eq!(details2.cards.len(), 1);
        assert_eq!(details2.cards[0].title, "Exported Card");
    }

    #[tokio::test]
    async fn test_seed_default_data_if_empty_is_idempotent_with_valid_dates() {
        let pool = init_test_pool().await;
        seed_default_data_if_empty(&pool).await.unwrap();
        // Calling twice should not duplicate data
        seed_default_data_if_empty(&pool).await.unwrap();

        let boards = list_boards(&pool).await.unwrap();
        assert_eq!(boards.len(), 2);
        assert_eq!(boards[0].name, "My Workspace");

        let details = get_board(&pool, &boards[0].id).await.unwrap();
        assert_eq!(details.columns.len(), 4);
        assert_eq!(details.cards.len(), 6);
        assert!(details.cards.iter().any(|c| c.due_at.is_some()));
    }
}
