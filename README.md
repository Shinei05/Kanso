# Kanso

A fast, local-first personal Kanban desktop application for solo builders. Powered by **Tauri v2**, **Rust**, and **SQLite** on the backend with a **React + TypeScript + Tailwind CSS** interface.

Your data stays 100% on your machine in a local SQLite database — no accounts, no cloud lock-in, and instant startup.

## Features

- **Boards, Columns & Cards:** Organize multiple boards with customizable default column presets, drag-and-drop card and column reordering, and Rust-owned fractional `REAL` position math.
- **Rich Card Details:** Edit Markdown descriptions with live `Write` / `Preview` tabs, automatically extract `- [ ]` lines into sortable checklists, assign color-coded labels, and set due dates with quick presets (`Today`, `Tomorrow`, `Next week`).
- **Keyboard-First Workflow:**
  - `Ctrl+K` — Open Command Palette to jump across boards and cards
  - `↑` `↓` `←` `→` — Navigate focused cards across columns
  - `Enter` — Open selected card
  - `N` — Quick-add a card to the first column
  - `C` — Toggle card completion
  - `?` — Open keyboard shortcuts reference
  - `Esc` — Clear focus or close modals
- **WIP Limits & Filtering:** Set per-column Work-In-Progress limits with exceeded-limit warnings, search cards across titles/descriptions/labels, and filter by labels or due status.
- **Focus Views:** Dedicated **Due this week** view for upcoming and overdue cards, plus a board **Archive** with restore and permanent delete confirmations.
- **Native Desktop Polish:** Frameless custom title bar, Light / Dark / System themes, monitor-safe window size & position persistence, JSON workspace export/import, and one-click `VACUUM INTO` SQLite database backups.

## Installation (Windows / macOS / Linux)

Download the latest installer from the [Releases](https://github.com/Shinei05/Kanso/releases) page:

- **Windows:** `Kanso_<version>_x64-setup.exe` (NSIS) or `Kanso_<version>_x64_en-US.msi`
- **macOS:** `.dmg` (Apple Silicon & Intel)
- **Linux:** `.AppImage` or `.deb`

> **Note for early (`v0.1.x`) releases:** Installers are currently unsigned.
> - **Windows SmartScreen:** Click **More info** → **Run anyway**.
> - **macOS Gatekeeper:** Right-click the app → **Open**, or allow it in **System Settings → Privacy & Security**.

## Tech Stack

- **Desktop & Backend:** Tauri v2, Rust, `sqlx` (SQLite with WAL mode & migrations), `ts-rs`
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, `@dnd-kit`, `lucide-react`, `react-toastify`

## Development

```bash
# Install frontend dependencies
npm install

# Run in Tauri desktop dev mode
npm run tauri dev

# Run Rust unit tests & regenerate shared TypeScript types
cargo test --manifest-path src-tauri/Cargo.toml

# Build production desktop installers
npm run tauri build
```

## License

MIT — see [LICENSE](LICENSE).
