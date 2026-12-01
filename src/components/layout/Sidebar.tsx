import { useMemo, useState } from "react";
import {
  Archive,
  Calendar,
  FolderKanban,
  Pencil,
  Plus,
  Settings,
} from "lucide-react";
import { useKanbanStore } from "@/store/useKanbanStore";
import { cn } from "@/lib/utils";

export function Sidebar() {
  const boards = useKanbanStore((s) => s.boards);
  const archivedBoards = useKanbanStore((s) => s.archivedBoards);
  const columns = useKanbanStore((s) => s.columns);
  const cards = useKanbanStore((s) => s.cards);
  const isLoading = useKanbanStore((s) => s.isLoading);
  const isTauri =
    typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
  const activeBoardId = useKanbanStore((s) => s.activeBoardId);
  const activeView = useKanbanStore((s) => s.activeView);
  const selectBoard = useKanbanStore((s) => s.selectBoard);
  const setActiveView = useKanbanStore((s) => s.setActiveView);
  const createBoard = useKanbanStore((s) => s.createBoard);
  const renameBoard = useKanbanStore((s) => s.renameBoard);
  const archiveBoard = useKanbanStore((s) => s.archiveBoard);
  const requestConfirm = useKanbanStore((s) => s.requestConfirm);
  const setSettingsOpen = useKanbanStore((s) => s.setSettingsOpen);

  const boardStats = useMemo(() => {
    const boardCols = columns.filter((col) => col.board_id === activeBoardId);
    const colIds = new Set(boardCols.map((col) => col.id));
    const boardCards = cards.filter(
      (card) => colIds.has(card.column_id) && !card.archived_at
    );
    const total = boardCards.length;
    const completed = boardCards.filter(
      (card) => card.completed_at !== null
    ).length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

    const now = new Date();
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );
    const weekEnd = new Date(todayStart);
    weekEnd.setDate(todayStart.getDate() + 7);

    let overdue = 0;
    let dueSoon = 0;
    for (const card of boardCards) {
      if (!card.due_at || card.completed_at !== null) continue;
      const parsed = new Date(`${card.due_at.slice(0, 10)}T00:00:00`);
      if (Number.isNaN(parsed.getTime())) continue;
      if (parsed < todayStart) {
        overdue += 1;
      } else if (parsed <= weekEnd) {
        dueSoon += 1;
      }
    }

    return {
      columnCount: boardCols.length,
      total,
      completed,
      pct,
      overdue,
      dueSoon,
      archivedCount: archivedBoards.length,
    };
  }, [columns, cards, archivedBoards, activeBoardId]);

  const [isAddingBoard, setIsAddingBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState("");
  const [renamingBoardId, setRenamingBoardId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const handleCreateBoard = () => {
    const trimmed = newBoardName.trim();
    if (trimmed) {
      void createBoard(trimmed);
    }
    setNewBoardName("");
    setIsAddingBoard(false);
  };

  const handleRenameSubmit = (boardId: string) => {
    const trimmed = renameValue.trim();
    if (trimmed) {
      void renameBoard(boardId, trimmed);
    }
    setRenamingBoardId(null);
    setRenameValue("");
  };

  return (
    <aside className="w-64 shrink-0 border-r border-border bg-muted/55 dark:bg-muted/30 flex flex-col justify-between p-4 select-none">
      <div className="space-y-6">
        {/* BOARDS section */}
        <div>
          <div className="px-2.5 mb-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Boards
          </div>
          <nav className="space-y-1.5">
            {boards.map((board) => {
              const isActive =
                activeView === "board" && board.id === activeBoardId;
              const isRenaming = renamingBoardId === board.id;

              if (isRenaming) {
                return (
                  <div key={board.id} className="py-0.5">
                    <input
                      type="text"
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleRenameSubmit(board.id);
                        } else if (e.key === "Escape") {
                          setRenamingBoardId(null);
                          setRenameValue("");
                        }
                      }}
                      onBlur={() => handleRenameSubmit(board.id)}
                      aria-label="Rename board"
                      className="w-full h-10 rounded-xl border border-input bg-card px-3 text-sm font-medium text-foreground shadow-[var(--shadow-control)] focus:outline-none focus:ring-2 focus:ring-ring select-text"
                    />
                  </div>
                );
              }

              return (
                <div
                  key={board.id}
                  className={cn(
                    "group relative flex items-center justify-between gap-1 rounded-xl pr-1.5 border transition-all",
                    isActive
                      ? "bg-card text-foreground font-semibold border-border shadow-[var(--shadow-card)]"
                      : "border-transparent text-foreground/75 hover:text-foreground hover:bg-card/65 hover:border-border/60"
                  )}
                >
                  {/* Left active accent indicator pill */}
                  {isActive && (
                    <span className="absolute left-1 top-2.5 bottom-2.5 w-1 rounded-full bg-primary" />
                  )}

                  <button
                    type="button"
                    onClick={() => void selectBoard(board.id)}
                    className={cn(
                      "flex-1 min-w-0 h-10 text-left pr-1.5 rounded-xl text-sm truncate cursor-default flex items-center gap-2.5",
                      isActive ? "pl-3.5" : "pl-3"
                    )}
                  >
                    <FolderKanban
                      className={cn(
                        "size-4 shrink-0 transition-colors",
                        isActive
                          ? "text-foreground"
                          : "text-muted-foreground group-hover:text-foreground/80"
                      )}
                    />
                    <span className="truncate">{board.name}</span>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenamingBoardId(board.id);
                        setRenameValue(board.name);
                      }}
                      title={`Rename ${board.name}`}
                      aria-label={`Rename ${board.name}`}
                      className={cn(
                        "size-7 inline-flex items-center justify-center rounded-lg transition-colors",
                        isActive
                          ? "text-muted-foreground hover:text-foreground hover:bg-muted"
                          : "text-muted-foreground/75 hover:text-foreground hover:bg-muted/80"
                      )}
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    {boards.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          requestConfirm({
                            title: `Archive board "${board.name}"?`,
                            description: `This will remove "${board.name}" from your active boards list.`,
                            confirmLabel: "Archive board",
                            variant: "destructive",
                            onConfirm: () => archiveBoard(board.id),
                          });
                        }}
                        title={`Archive ${board.name}`}
                        aria-label={`Archive ${board.name}`}
                        className={cn(
                          "size-7 inline-flex items-center justify-center rounded-lg transition-colors",
                          isActive
                            ? "text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            : "text-muted-foreground/75 hover:text-destructive hover:bg-destructive/10"
                        )}
                      >
                        <Archive className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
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
                  className="w-full h-10 rounded-xl border border-input bg-card px-3 text-sm text-foreground shadow-[var(--shadow-control)] focus:outline-none focus:ring-2 focus:ring-ring select-text"
                />
              </div>
            ) : (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setIsAddingBoard(true)}
                  className="w-full h-9 text-left px-3 rounded-xl border border-dashed border-border bg-background/55 hover:bg-card hover:border-foreground/30 text-sm font-medium text-foreground/80 hover:text-foreground shadow-2xs transition-all cursor-default flex items-center gap-2"
                >
                  <Plus className="size-4 text-muted-foreground" />
                  <span>New board</span>
                </button>
              </div>
            )}
          </nav>
        </div>

        {/* VIEWS section */}
        <div className="border-t border-border/80 pt-5">
          <div className="px-2.5 mb-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Views
          </div>
          <nav className="space-y-1.5">
            {(
              [
                {
                  id: "due-this-week",
                  label: "Due this week",
                  icon: Calendar,
                },
                {
                  id: "archive",
                  label: "Archive",
                  icon: Archive,
                },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const isActive = activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveView(id)}
                  className={cn(
                    "group relative w-full h-10 text-left rounded-xl border text-sm transition-all cursor-default flex items-center gap-2.5",
                    isActive
                      ? "pl-3.5 pr-3 bg-card text-foreground font-semibold border-border shadow-[var(--shadow-card)]"
                      : "px-3 border-transparent text-foreground/75 hover:text-foreground hover:bg-card/65 hover:border-border/60"
                  )}
                >
                  {isActive && (
                    <span className="absolute left-1 top-2.5 bottom-2.5 w-1 rounded-full bg-primary" />
                  )}
                  <Icon
                    className={cn(
                      "size-4 shrink-0 transition-colors",
                      isActive
                        ? "text-foreground"
                        : "text-muted-foreground group-hover:text-foreground/80"
                    )}
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Bottom Settings & live workspace status box */}
      <div className="space-y-3 border-t border-border/80 pt-4">
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="group w-full h-10 text-left px-3 rounded-xl border border-transparent hover:border-border/70 text-sm font-medium text-foreground/80 hover:text-foreground hover:bg-card/75 transition-all cursor-default flex items-center gap-2.5"
        >
          <Settings className="size-4 text-muted-foreground group-hover:text-foreground transition-colors" />
          <span>Settings</span>
        </button>

        <div className="rounded-xl border border-dashed border-border bg-card/75 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground space-y-2 shadow-[var(--shadow-control)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium text-foreground/90">
              <span
                className={cn(
                  "size-2 rounded-full shrink-0",
                  isLoading
                    ? "bg-sky-500 animate-pulse"
                    : isTauri
                      ? "bg-emerald-500"
                      : "bg-amber-500"
                )}
              />
              <span>
                {isLoading
                  ? "SQLite: syncing..."
                  : isTauri
                    ? "SQLite: active"
                    : "Storage: memory"}
              </span>
            </div>
            <span className="text-[11px] font-semibold text-foreground/80 tabular-nums">
              {boardStats.completed}/{boardStats.total} done
            </span>
          </div>

          {boardStats.total > 0 && (
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${boardStats.pct}%` }}
              />
            </div>
          )}

          <div className="space-y-0.5 pt-0.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span>Active cards</span>
              <span className="font-medium text-foreground/85 tabular-nums">
                {boardStats.total} in {boardStats.columnCount}{" "}
                {boardStats.columnCount === 1 ? "col" : "cols"}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span>Due this week</span>
              <span
                className={cn(
                  "font-medium tabular-nums",
                  boardStats.overdue > 0
                    ? "text-amber-500"
                    : "text-foreground/85"
                )}
              >
                {boardStats.dueSoon}
                {boardStats.overdue > 0 ? ` (${boardStats.overdue} overdue)` : ""}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span>Archived</span>
              <span className="font-medium text-foreground/85 tabular-nums">
                {boardStats.archivedCount}
              </span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
