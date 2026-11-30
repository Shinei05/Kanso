# Implementation Phases Path

Build order for the personal kanban desktop app (Tauri + React + SQLite). Each phase ends in something you can run and check. Don't start the next phase until the current one's **done when** list is true.

**Legend:** `[ ]` = to do

---

## Phase 0: Setup and foundations

**Goal:** an empty app that builds and runs on your machine.

- [x] Install prerequisites (Rust toolchain, Node, platform webview dependencies per the Tauri docs)
- [x] Scaffold with `npm create tauri-app@latest` (React + TypeScript)
- [x] Add Tailwind, then initialize shadcn/ui (follow the current Vite guide)
- [x] Add `lucide-react`, `zustand`, `dnd-kit`
- [x] Set up the Rust module layout: `db/`, `models/`, `repo/`, `commands/`
- [x] Initialize a git repo with a sensible `.gitignore`

**Done when:** `npm run tauri dev` opens a window showing a basic React page, and a test Tauri command (`ping`) round-trips from React to Rust.

---

## Phase 1: Board UI on in-memory state

**Goal:** the full look and drag-and-drop feel, with fake data and no database.

- [ ] App shell: custom title bar, sidebar, header, columns area (match the wireframe)
- [ ] Column and card components, with seed data in a Zustand store
- [ ] Drag-and-drop: reorder within a column and move across columns, with a drop-slot indicator
- [ ] Quick add card (inline input, Enter to save)
- [ ] Add, rename, and delete columns
- [ ] Light and dark theme from the OS setting
- [ ] Desktop polish pass: no stray text selection, default cursors, no browser context menu on chrome

**Done when:** you can build and rearrange a board that feels smooth. Data resets on restart, and that's expected.

---

## Phase 2: Persistence with Rust and SQLite

**Goal:** the board survives restarts, with Rust owning the data.

- [ ] Add `sqlx` (SQLite), migrations, and DB init at app start (WAL and foreign keys on)
- [ ] Apply the first migration (boards, columns, cards, labels, card_labels, checklist_items)
- [ ] Models and the `repo/` layer for boards, columns, and cards
- [ ] Position math: midpoint insert, top and bottom insert, renumber when gaps get tiny
- [ ] Unit tests for the position math and `move_card`
- [ ] Commands: `list_boards`, `create_board`, `get_board`, `create_column`, `create_card`, `move_card`, `move_column`, rename and delete variants
- [ ] Generate TypeScript types from the Rust structs (`specta` or `ts-rs`)
- [ ] Swap the Zustand store from fake data to command calls, using **optimistic updates** so drags feel instant and roll back on error
- [ ] Error type surfaced as toasts

**Done when:** you create a board, add cards, drag them around, close the app, reopen it, and everything is exactly where you left it.

---

## Phase 3: Card details

**Goal:** cards carry the useful information.

- [ ] Card detail modal (title, markdown description with preview)
- [ ] Due dates with a date picker, and overdue and due-soon styling on cards
- [ ] Labels per board: create, color, assign, remove
- [ ] Checklist: add, toggle, delete, reorder, with progress on the card face
- [ ] `toggle_complete` and archiving a card, plus an Archive view
- [ ] Commands: `update_card`, `archive_card`, `create_label`, `set_card_labels`, `add_item`, `toggle_item`, `delete_item`

**Done when:** every item on the card face in the wireframe is real and persisted.

---

## Phase 4: Speed and keyboard

**Goal:** it's faster to use than the app you use today.

- [ ] Shortcuts: N (new card), Esc (close), arrow keys to move focus between cards, a key to open a card
- [ ] Command palette (shadcn `Command`): jump to a board, create a card, run actions
- [ ] Search: `search_cards` with `LIKE` first, then upgrade to FTS5 if it feels slow or limited
- [ ] Filter by label and due date
- [ ] Column WIP limits with a visible warning when exceeded
- [ ] Board management: switch, create, rename, archive; "Due this week" view

**Done when:** you can run a whole workday in the app without reaching for the mouse much.

---

## Phase 5: Desktop polish and first release build

**Goal:** it behaves like a real native app. This is your MVP.

- [ ] Remember window size, position, and last-open board
- [ ] Empty states (new board, empty column, no search results)
- [ ] Settings screen (theme, default columns for new boards)
- [ ] Data export and import (JSON), plus a simple database backup
- [ ] App name, icon, and window title
- [ ] Test on each target OS and fix webview quirks (especially drag-and-drop on Linux)
- [ ] Produce installers with `tauri build`

**Done when:** you've used the installed build for a week as your real task manager, and the annoyances list is short. **Stop and decide here whether GitHub integration is worth it.**

---

## Phase 6: GitHub integration

**Goal:** the board stays in sync with the real work.

- [ ] Register a GitHub OAuth app and implement the **device flow** in Rust
- [ ] Store the token in the OS keychain (`keyring`)
- [ ] Settings: connect and disconnect GitHub, choose repos
- [ ] Migration for `card_links` (card_id, repo, number, kind, url, state)
- [ ] Link a card to an issue or PR, and show a state chip on the card and in the detail modal
- [ ] Import assigned issues into a Backlog column
- [ ] Background sync (polling, with a manual refresh and rate-limit handling)
- [ ] Auto-move a card to a chosen column when its PR merges (per-card toggle)
- [ ] Rust emits events so the UI updates when sync changes something

**Done when:** merging a linked PR on GitHub moves its card on your board without you touching anything.

---

## Phase 7: Later and optional

Only after real use shows you want them:

- [ ] Recurring cards and board templates
- [ ] Multi-device sync: an Axum API + Postgres, with SQLite staying as the local cache
- [ ] Other integrations (calendar, Linear, etc.)
- [ ] Auto-update, crash reporting, and signed builds for distribution
- [ ] FTS5 search, richer filters, and saved views

---

## Cross-cutting checklist (every phase)

- Keep SQL only in `repo/`. Commands stay thin.
- Keep commands coarse-grained.
- Regenerate shared TypeScript types after changing Rust structs.
- Commit at the end of every working step.
- Don't add anything from the out-of-scope list in `prompt.md`.

## Suggested order of attention

If time is short, the minimum useful product is **Phases 0 to 3**. Phase 4 makes it pleasant, Phase 5 makes it shippable, and Phase 6 is the differentiator.
