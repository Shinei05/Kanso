import { useState } from "react";
import { useKanbanStore } from "@/store/useKanbanStore";
import { cn } from "@/lib/utils";

export function Sidebar() {
  const boards = useKanbanStore((s) => s.boards);
  const activeBoardId = useKanbanStore((s) => s.activeBoardId);
  const activeView = useKanbanStore((s) => s.activeView);
  const selectBoard = useKanbanStore((s) => s.selectBoard);
  const setActiveView = useKanbanStore((s) => s.setActiveView);
  const createBoard = useKanbanStore((s) => s.createBoard);

  const [isAddingBoard, setIsAddingBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState("");

  const handleCreateBoard = () => {
    const trimmed = newBoardName.trim();
    if (trimmed) {
      createBoard(trimmed);
    }
    setNewBoardName("");
    setIsAddingBoard(false);
  };

  return (
    <aside className="w-52 shrink-0 border-r border-border bg-muted/35 flex flex-col justify-between p-3 select-none">
      <div className="space-y-5">
        {/* BOARDS section */}
        <div>
          <div className="px-2.5 mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Boards
          </div>
          <nav className="space-y-0.5">
            {boards.map((board) => {
              const isActive =
                activeView === "board" && board.id === activeBoardId;
              return (
                <button
                  key={board.id}
                  type="button"
                  onClick={() => selectBoard(board.id)}
                  className={cn(
                    "w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors truncate cursor-default",
                    isActive
                      ? "bg-secondary text-foreground font-medium"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  )}
                >
                  {board.name}
                </button>
              );
            })}

            {isAddingBoard ? (
              <div className="pt-1">
                <input
                  type="text"
                  autoFocus
                  value={newBoardName}
                  onChange={(e) => setNewBoardName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleCreateBoard();
                    } else if (e.key === "Escape") {
                      setNewBoardName("");
                      setIsAddingBoard(false);
                    }
                  }}
                  onBlur={handleCreateBoard}
                  placeholder="Board name..."
                  className="w-full rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsAddingBoard(true)}
                className="w-full text-left px-2.5 py-1.5 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-default"
              >
                + New board
              </button>
            )}
          </nav>
        </div>

        {/* VIEWS section */}
        <div>
          <div className="px-2.5 mb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Views
          </div>
          <nav className="space-y-0.5">
            <button
              type="button"
              onClick={() => setActiveView("due-this-week")}
              className={cn(
                "w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-default",
                activeView === "due-this-week"
                  ? "bg-secondary text-foreground font-medium"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              )}
            >
              Due this week
            </button>
            <button
              type="button"
              onClick={() => setActiveView("archive")}
              className={cn(
                "w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-default",
                activeView === "archive"
                  ? "bg-secondary text-foreground font-medium"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              )}
            >
              Archive
            </button>
          </nav>
        </div>
      </div>

      {/* Bottom GitHub connection status box matching wireframe */}
      <div className="rounded-md border border-dashed border-border bg-background/60 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
        <div>GitHub: connected</div>
        <div>Linked repos: 2</div>
        <div>Last sync: 2 min ago</div>
      </div>
    </aside>
  );
}
