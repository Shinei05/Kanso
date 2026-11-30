import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Square, X } from "lucide-react";

export function TitleBar() {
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
      className="h-8 shrink-0 border-b border-border bg-muted/70 flex items-center justify-between px-3 select-none"
    >
      {/* Left window control dots matching wireframe */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleClose}
          title="Close"
          aria-label="Close window"
          className="size-3 rounded-full bg-muted-foreground/35 hover:bg-red-500 transition-colors cursor-default"
        />
        <button
          type="button"
          onClick={handleMinimize}
          title="Minimize"
          aria-label="Minimize window"
          className="size-3 rounded-full bg-muted-foreground/35 hover:bg-amber-500 transition-colors cursor-default"
        />
        <button
          type="button"
          onClick={handleToggleMaximize}
          title="Maximize"
          aria-label="Maximize window"
          className="size-3 rounded-full bg-muted-foreground/35 hover:bg-emerald-500 transition-colors cursor-default"
        />
      </div>

      {/* Centered title */}
      <div
        data-tauri-drag-region
        className="text-xs text-muted-foreground font-normal tracking-tight pointer-events-none"
      >
        Kanban: custom title bar
      </div>

      {/* Right native-style window controls for Windows/Linux convenience */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={handleMinimize}
          title="Minimize"
          aria-label="Minimize"
          className="h-6 w-7 inline-flex items-center justify-center rounded-xs text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-default"
        >
          <Minus className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={handleToggleMaximize}
          title="Maximize"
          aria-label="Maximize"
          className="h-6 w-7 inline-flex items-center justify-center rounded-xs text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-default"
        >
          <Square className="size-3" />
        </button>
        <button
          type="button"
          onClick={handleClose}
          title="Close"
          aria-label="Close"
          className="h-6 w-7 inline-flex items-center justify-center rounded-xs text-muted-foreground hover:bg-red-500 hover:text-white transition-colors cursor-default"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </header>
  );
}
