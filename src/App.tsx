import { useEffect } from "react";
import { TitleBar } from "@/components/layout/TitleBar";
import { Sidebar } from "@/components/layout/Sidebar";
import { BoardHeader } from "@/components/layout/BoardHeader";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { SettingsModal } from "@/components/layout/SettingsModal";
import { KeyboardShortcutsModal } from "@/components/layout/KeyboardShortcutsModal";
import { BoardView } from "@/components/board/BoardView";
import { CardDetailModal } from "@/components/board/CardDetailModal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { ToastContainer } from "@/components/ui/ToastContainer";
import { useKanbanStore } from "@/store/useKanbanStore";
import "./App.css";

function App() {
  const initialize = useKanbanStore((s) => s.initialize);
  const themeSetting = useKanbanStore((s) => s.settings.theme);

  // Load initial boards, settings, and last-opened board from Rust SQLite on startup
  useEffect(() => {
    void initialize();
  }, [initialize]);

  // Apply explicit theme ("light" | "dark") or follow OS light/dark ("system")
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      const isDark =
        themeSetting === "dark" ||
        (themeSetting !== "light" && media.matches);
      document.documentElement.classList.toggle("dark", isDark);
      document.documentElement.classList.toggle("light", !isDark);
      document.documentElement.style.colorScheme = isDark ? "dark" : "light";
    };
    applyTheme();

    const listener = () => applyTheme();
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [themeSetting]);

  // Suppress default browser context menu on UI chrome while keeping it on inputs and selectable card text
  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const allowNativeMenu =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable ||
        target.closest(".select-text") !== null;
      if (!allowNativeMenu) {
        e.preventDefault();
      }
    };

    window.addEventListener("contextmenu", handleContextMenu);
    return () => window.removeEventListener("contextmenu", handleContextMenu);
  }, []);

  return (
    <div className="h-screen w-screen overflow-hidden bg-background text-foreground flex flex-col select-none">
      <TitleBar />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <Sidebar />

        <main className="flex-1 min-w-0 flex flex-col overflow-hidden bg-background">
          <BoardHeader />
          <BoardView />
        </main>
      </div>

      <CommandPalette />
      <SettingsModal />
      <KeyboardShortcutsModal />
      <CardDetailModal />
      <ConfirmModal />
      <ToastContainer />
    </div>
  );
}

export default App;
