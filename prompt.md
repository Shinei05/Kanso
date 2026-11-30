# Project Prompt: Personal Kanban Desktop App

You are helping me build a **native desktop kanban app for solo users**, using **Tauri (Rust) + React**. Read this whole brief before writing any code. Work in phases (see `implementation-phases-path.md`) and **stop for my review at the end of each phase**.

## 1. Product summary

A fast, local-first, keyboard-friendly kanban board for personal use. The kanban board is the core. Integrations come second, and GitHub is the only one planned for now.

**Principles**
- Instant, offline-first, no account required
- The board must feel native, not like "a website in a window"
- Keyboard-driven (quick add, command palette, shortcuts)
- Simple over feature-rich. Solo use means **no** teams, sharing, comments, activity feeds, or notifications

## 2. Tech stack (decided)

| Layer | Choice |
|---|---|
| Shell / backend | **Tauri v2** with a **Rust** core |
| Frontend | **React + TypeScript + Vite** |
| UI | **Tailwind CSS + shadcn/ui** (components copied into the repo), `lucide-react` icons |
| Drag and drop | **dnd-kit** |
| Frontend state | **Zustand** |
| Database | **SQLite** via **`sqlx`** with migration files (local, single file) |
| HTTP / GitHub | `reqwest`, `tokio`, `octocrab` |
| Secrets | OS keychain via the **`keyring`** crate |
| Type sharing | **`specta`** or **`ts-rs`** to generate TypeScript types from Rust structs |

**Not using:** Electron, GPUI, Postgres (maybe later, for optional sync), or any cloud backend. Do not add them.

> Library versions and setup steps change often (especially Tauri v2, Tailwind, and shadcn). **Check the current official docs** before scaffolding. Do not rely on memory or old tutorials.

## 3. Architecture rules

1. **Rust owns data and system access:** the database, GitHub calls, token storage, and position math. React never touches the database directly.
2. React talks to Rust only through **Tauri commands** (`invoke`) and **events** (Rust → UI).
3. Keep commands **coarse-grained**. Example: `move_card(card_id, to_column_id, to_index)`, not several small calls. The frontend says "put this card at index 2 of that column" and Rust computes the stored position.
4. Rust layout:
   - `db/` (pool, migrations)
   - `models/` (structs with `serde` and `sqlx::FromRow`)
   - `repo/` (**the only code that contains SQL**)
   - `commands/` (thin Tauri wrappers that call `repo`)
   - `github/` (added in a later phase)
5. Commands return `Result<T, AppError>`, with `AppError` serializable so the UI can show useful messages.
6. Rust types are the source of truth. Generate TypeScript types from them so the two sides never drift.
7. Keep the Rust simple: plain structs, straightforward `Result` handling. This is my first native desktop app, so favor readable code over clever abstractions. Add short comments where Rust or Tauri concepts are non-obvious.

## 4. Data model

Design the data layer so a future move to Postgres or multi-device sync is cheap.

- **IDs are UUIDs stored as TEXT**, generated client-side or in Rust (never auto-increment)
- Timestamps as ISO-8601 TEXT, with `created_at` and `updated_at` everywhere
- **Soft delete** via `archived_at` where noted
- On connect: `PRAGMA foreign_keys = ON;` and `PRAGMA journal_mode = WAL;`
- **Ordering uses a `REAL position` column.** To insert between two neighbors, use the midpoint. At the top, use `first - 1.0`. At the bottom, use `last + 1.0`. If gaps shrink below about `1e-6`, renumber that column in one transaction. A move touches one row.

**First migration**

```sql
CREATE TABLE boards (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  position    REAL NOT NULL,
  archived_at TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE columns (
  id         TEXT PRIMARY KEY,
  board_id   TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  position   REAL NOT NULL,
  wip_limit  INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE cards (
  id           TEXT PRIMARY KEY,
  column_id    TEXT NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  position     REAL NOT NULL,
  due_at       TEXT,
  completed_at TEXT,
  archived_at  TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE labels (
  id       TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  name     TEXT NOT NULL,
  color    TEXT NOT NULL
);

CREATE TABLE card_labels (
  card_id  TEXT NOT NULL REFERENCES cards(id)  ON DELETE CASCADE,
  label_id TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY (card_id, label_id)
);

CREATE TABLE checklist_items (
  id       TEXT PRIMARY KEY,
  card_id  TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  text     TEXT NOT NULL,
  done     INTEGER NOT NULL DEFAULT 0,
  position REAL NOT NULL
);

CREATE INDEX idx_columns_board ON columns(board_id, position);
CREATE INDEX idx_cards_column  ON cards(column_id, position);
CREATE INDEX idx_cards_due     ON cards(due_at) WHERE due_at IS NOT NULL;
```

GitHub links go in their **own later migration** (`card_links`: card_id, repo, issue/PR number, url, state). Keep them out of the core schema.

## 5. Tauri command surface (initial)

- **Boards:** `list_boards`, `create_board`, `rename_board`, `archive_board`
- **Load:** `get_board(board_id)` returns the board with columns, cards, labels, and checklist counts in one call
- **Columns:** `create_column`, `rename_column`, `set_wip_limit`, `move_column(column_id, new_index)`, `delete_column`
- **Cards:** `create_card`, `update_card`, `move_card(card_id, to_column_id, to_index)`, `archive_card`, `toggle_complete`
- **Labels:** `create_label`, `set_card_labels`
- **Checklist:** `add_item`, `toggle_item`, `delete_item`
- **Search:** `search_cards(query)`, starting with `LIKE` and moving to FTS5 later

## 6. UI spec

Refer to the wireframe (the "Kanban App Wireframe" canvas: https://claude.ai/artifact/ReFmWs2p2AQw4yRFGu1RGS).

**Main board view**
- Custom title bar (Tauri window APIs)
- **Left sidebar:** list of boards, "+ New board", saved views (Due this week, Archive), and a GitHub connection status box at the bottom
- **Header:** board name, search input (Ctrl+K), filter (labels, due date), "+ Add card" (N)
- **Columns:** default To Do, In Progress, Review, Done. Each has a name, a card count, an optional **WIP limit indicator**, a "+ Add card" button, and a "+ Column" control
- **Cards show:** title, label chips, due date, checklist progress (e.g. 2/5), and a GitHub link chip when linked
- **Dragging:** a visible drop-slot indicator at the insertion point
- Footer hint bar listing the main shortcuts

**Card detail (modal)**
- Title, markdown description, checklist with a progress bar
- Side panel: column, due date, labels, linked GitHub issue/PR (with an "auto-move on merge" toggle), archive, and mark complete
- Esc closes it

**Not drawn yet** (design these when we reach them): command palette, GitHub connect flow, settings, and the empty state for a new board.

**Desktop polish checklist**
- No text selection or default context menu on UI chrome (keep selection in card text)
- `cursor: default` on buttons
- Remember window size and position between launches
- Follow the OS light/dark setting
- Bundle fonts locally (no CDN)
- Test on every target OS. Linux's WebKitGTK is the usual source of CSS and drag-and-drop quirks.

## 7. GitHub integration (later phase)

- Auth with the OAuth **device flow** (no redirect server, no embedded client secret)
- Store the token in the OS keychain, never in SQLite or plain files
- Import issues assigned to me into a Backlog column
- Link a card to an issue or PR and show its state on the card
- Auto-move a card when its PR merges (a toggle per card)

## 8. Out of scope (do not build)

Teams and sharing, comments, activity feeds, notifications, automation rules, a mobile app, any integration other than GitHub, cloud accounts or sync.

## 9. How I want you to work

1. Start by summarizing your understanding in a few lines and list any questions. Do not ask more than you need.
2. Follow `implementation-phases-path.md` in order. **Finish one phase, tell me how to run and verify it, then wait for my go-ahead.**
3. Explain Rust and Tauri concepts briefly as they come up, since this is my first native desktop app.
4. Prefer small, working increments over large rewrites. Keep the project running at the end of each step.
5. If a requirement is ambiguous, or you'd deviate from this brief, say so and propose an option instead of silently deciding.
6. Add tests where they pay off most: the position math and the repo layer in Rust.
