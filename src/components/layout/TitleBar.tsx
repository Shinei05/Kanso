import { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, X } from "lucide-react";
import { useKanbanStore } from "@/store/useKanbanStore";

export function TitleBar() {
  const boards = useKanbanStore((s) => s.boards);
  const activeBoardId = useKanbanStore((s) => s.activeBoardId);
  const activeBoard = boards.find((b) => b.id === activeBoardId);
  const windowTitle = activeBoard ? `Kanso — ${activeBoard.name}` : "Kanso";

  useEffect(() => {
    document.title = windowTitle;
    try {
      void getCurrentWindow().setTitle(windowTitle);
    } catch {
      // Ignored when running in regular browser outside Tauri
    }
  }, [windowTitle]);

  const handleMinimize = async () => {
    try {
      await getCurrentWindow().minimize();
    } catch {
      // Ignored when running in regular browser outside Tauri
    }
  };

  const handleToggleMaximize = async () => {
    try {
      await getCurrentWindow().toggleMaximize();
    } catch {
      // Ignored when running in regular browser outside Tauri
    }
  };

  const handleClose = async () => {
    try {
      await getCurrentWindow().close();
    } catch {
      // Ignored when running in regular browser outside Tauri
    }
  };

  return (
    <header
      data-tauri-drag-region
      onDoubleClick={handleToggleMaximize}
      className="h-9 shrink-0 border-b border-border bg-muted/70 flex items-center justify-between pl-4 pr-1 select-none"
    >
      {/* Window title */}
      <div
        data-tauri-drag-region
        className="flex items-center gap-2 text-xs text-muted-foreground font-medium tracking-tight pointer-events-none truncate"
      >
        <img
          src="/kanso-icon.png"
          alt=""
          className="size-4 rounded-[4px] shrink-0"
        />
        <span className="truncate">{windowTitle}</span>
      </div>

      {/* Right native-style window controls */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={handleMinimize}
          title="Minimize"
          aria-label="Minimize"
          className="h-7 w-9 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-default"
        >
          <Minus className="size-4" />
        </button>
        <button
          type="button"
          onClick={handleToggleMaximize}
          title="Maximize"
          aria-label="Maximize"
          className="h-7 w-9 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-default"
        >
          <Square className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={handleClose}
          title="Close"
          aria-label="Close"
          className="h-7 w-9 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-red-500 hover:text-white transition-colors cursor-default"
        >
          <X className="size-4" />
        </button>
      </div>
    </header>
  );
}
