import { useEffect } from "react";
import { TitleBar } from "@/components/layout/TitleBar";
import { Sidebar } from "@/components/layout/Sidebar";
import { BoardHeader } from "@/components/layout/BoardHeader";
import { BoardView } from "@/components/board/BoardView";
import { FooterBar } from "@/components/layout/FooterBar";
import "./App.css";

function App() {
  // Follow OS light/dark theme automatically
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = (isDark: boolean) => {
      document.documentElement.classList.toggle("dark", isDark);
    };
    applyTheme(media.matches);

    const listener = (e: MediaQueryListEvent) => applyTheme(e.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);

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
          <FooterBar />
        </main>
      </div>
    </div>
  );
}

export default App;
