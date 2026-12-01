# Kanso — Pre-Release Checklist (`v0.1.0`)

Checklist of everything to lock in and verify before cutting the first desktop GitHub Release.

---

## Priority 1 — Must-Do Before `v0.1.0`

Lock these down before publishing so existing users don't break on upgrades:

- [x] **Finalize bundle identifier (`identifier`)** in `src-tauri/tauri.conf.json` (`com.shinei05.kanso`).
  - *Why:* Tauri derives the OS `app_data_dir` path (where `kanban.db` and `window_state.json` live) from `identifier`. Changing it after `v0.1.0` will orphan users' local databases on upgrade.
- [x] **Rename product & metadata to `Kanso`:**
  - [x] `src-tauri/tauri.conf.json` (`productName: "Kanso"`, window `title: "Kanso"`)
  - [x] `src/components/layout/TitleBar.tsx` (`"Kanso"` / `"Kanso — {board}"`)
  - [x] `index.html` (`<title>Kanso</title>`)
  - [x] `package.json` (`"name": "kanso"`, version `"0.1.0"`)
  - [x] `src-tauri/Cargo.toml` (`name = "kanso"`, `lib.name = "kanso_lib"`, `description`, `authors = ["Shinei05"]`, `version = "0.1.0"`) & `src-tauri/src/main.rs`
- [x] **Replace default Tauri app icons** in `src-tauri/icons/`.
  - Generated custom minimalist Kanso app icon (`kanso-icon.png`) across `.ico`, `.icns`, `.png`, and Appx/mobile targets via `npx tauri icon`.
- [x] **Verify full release build & installer locally:**
  - [x] Run `npm run tauri build` (`Kanso_0.1.0_x64-setup.exe` & `Kanso_0.1.0_x64_en-US.msi` generated cleanly)
  - [x] Install and launch the generated `.exe` (`src-tauri/target/release/bundle/nsis/Kanso_0.1.0_x64-setup.exe`) or `.msi` (`src-tauri/target/release/bundle/msi/Kanso_0.1.0_x64_en-US.msi`) on Windows
  - [ ] Smoke-test window controls, drag-and-drop, and backups inside the installed build

---

## Priority 2 — Recommended Polish & Hardening

- [x] **Guard off-screen window restore** in `src-tauri/src/lib.rs` (`restore_window_state`).
  - Checks `available_monitors()` via `is_rect_visible_on_monitors` and calls `center()` if saved bounds are off-screen (e.g., disconnected secondary monitor).
- [x] **Enable Content Security Policy (CSP)** in `src-tauri/tauri.conf.json`.
  - Enabled strict `'self' customprotocol: asset:` CSP with Tauri IPC (`ipc: http://ipc.localhost`), local blobs/fonts, and inline styles.
- [x] **Review first-launch seed data** in `src-tauri/src/repo/mod.rs` (`seed_default_data_if_empty`).
  - Updated starter boards (`My Workspace`, `Personal`) with Kanso onboarding cards and dynamic relative due dates.
- [x] **Run full verification suite after final edits:**
  - `cargo test --manifest-path src-tauri/Cargo.toml`
  - `npm run build`

---

## Priority 3 — GitHub Repository & Release Distribution

- [x] **Add `README.md`** (app overview, features, shortcuts, installation & SmartScreen notes, dev setup).
- [x] **Add `LICENSE`** (MIT License present).
- [x] **Set up `.github/workflows/release.yml`** using `tauri-apps/tauri-action@v1` (cross-platform Windows, macOS Apple Silicon/Intel, and Ubuntu builds on `v*` tag push or manual dispatch).
- [ ] **Publish `v0.1.0` GitHub Release:**
  - Commit & push changes to `main`
  - Push tag (`git tag v0.1.0 && git push origin v0.1.0`) to trigger GitHub Actions **or** upload local `Kanso_0.1.0_x64-setup.exe` / `.msi` manually on GitHub
  - Review the generated Draft Release notes (already include SmartScreen / Gatekeeper notice) and click **Publish release**
- [ ] *(Later)* **Add `tauri-plugin-updater`** if you want in-app auto-updates from GitHub Releases.
