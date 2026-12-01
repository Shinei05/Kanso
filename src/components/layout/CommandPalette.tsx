import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Calendar,
  Columns3,
  FileText,
  FilterX,
  FolderKanban,
  Keyboard,
  Plus,
  Search,
  Settings,
  X,
} from "lucide-react";
import { useKanbanStore } from "@/store/useKanbanStore";
import { cn } from "@/lib/utils";

interface CommandItem {
  id: string;
  group: "Actions" | "Boards" | "Cards";
  label: string;
  sublabel?: string;
  shortcut?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

type PromptMode = null | "create-card" | "create-board" | "create-column";

export function CommandPalette() {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pressedOutsideRef = useRef(false);

  const isOpen = useKanbanStore((s) => s.isCommandPaletteOpen);
  const setOpen = useKanbanStore((s) => s.setCommandPaletteOpen);
  const boards = useKanbanStore((s) => s.boards);
  const activeBoardId = useKanbanStore((s) => s.activeBoardId);
  const columns = useKanbanStore((s) => s.columns);
  const cards = useKanbanStore((s) => s.cards);
  const filterLabelIds = useKanbanStore((s) => s.filterLabelIds);
  const filterDue = useKanbanStore((s) => s.filterDue);
  const searchQuery = useKanbanStore((s) => s.searchQuery);

  const selectBoard = useKanbanStore((s) => s.selectBoard);
  const setActiveView = useKanbanStore((s) => s.setActiveView);
  const setSelectedCardId = useKanbanStore((s) => s.setSelectedCardId);
  const setSettingsOpen = useKanbanStore((s) => s.setSettingsOpen);
  const setShortcutsModalOpen = useKanbanStore((s) => s.setShortcutsModalOpen);
  const openQuickAddOnFirstColumn = useKanbanStore(
    (s) => s.openQuickAddOnFirstColumn
  );
  const clearFilters = useKanbanStore((s) => s.clearFilters);
  const createCard = useKanbanStore((s) => s.createCard);
  const createBoard = useKanbanStore((s) => s.createBoard);
  const createColumn = useKanbanStore((s) => s.createColumn);

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [promptMode, setPromptMode] = useState<PromptMode>(null);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setOpen(!isOpen);
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [isOpen, setOpen]);

  // Open / close native modal `<dialog>`
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      setQuery("");
      setActiveIndex(0);
      setPromptMode(null);
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const boardColumns = useMemo(
    () =>
      columns
        .filter((col) => col.board_id === activeBoardId)
        .sort((a, b) => a.position - b.position),
    [columns, activeBoardId]
  );

  const colNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const col of boardColumns) {
      map.set(col.id, col.name);
    }
    return map;
  }, [boardColumns]);

  const hasActiveFilters =
    filterLabelIds.length > 0 ||
    filterDue !== "all" ||
    searchQuery.trim().length > 0;

  const allItems = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      {
        id: "act-quick-card",
        group: "Actions",
        label: "Quick add card in first column",
        shortcut: "N",
        icon: <Plus className="size-4 text-muted-foreground" />,
        onSelect: () => {
          setOpen(false);
          setActiveView("board");
          openQuickAddOnFirstColumn();
        },
      },
      {
        id: "act-prompt-card",
        group: "Actions",
        label: "Create new card with title...",
        icon: <Plus className="size-4 text-muted-foreground" />,
        onSelect: () => {
          setPromptMode("create-card");
          setQuery("");
        },
      },
      {
        id: "act-prompt-column",
        group: "Actions",
        label: "Add new column to current board...",
        icon: <Columns3 className="size-4 text-muted-foreground" />,
        onSelect: () => {
          setPromptMode("create-column");
          setQuery("");
        },
      },
      {
        id: "act-prompt-board",
        group: "Actions",
        label: "Create new board...",
        icon: <FolderKanban className="size-4 text-muted-foreground" />,
        onSelect: () => {
          setPromptMode("create-board");
          setQuery("");
        },
      },
      {
        id: "act-view-due",
        group: "Actions",
        label: "Open view: Due this week",
        icon: <Calendar className="size-4 text-muted-foreground" />,
        onSelect: () => {
          setActiveView("due-this-week");
          setOpen(false);
        },
      },
      {
        id: "act-view-archive",
        group: "Actions",
        label: "Open view: Archive",
        icon: <Archive className="size-4 text-muted-foreground" />,
        onSelect: () => {
          setActiveView("archive");
          setOpen(false);
        },
      },
      {
        id: "act-open-settings",
        group: "Actions",
        label: "Open Settings (theme, default columns, export/backup)",
        icon: <Settings className="size-4 text-muted-foreground" />,
        onSelect: () => {
          setOpen(false);
          setSettingsOpen(true);
        },
      },
      {
        id: "act-view-shortcuts",
        group: "Actions",
        label: "View Keyboard Shortcuts",
        icon: <Keyboard className="size-4 text-muted-foreground" />,
        onSelect: () => {
          setOpen(false);
          setShortcutsModalOpen(true);
        },
      },
    ];

    if (hasActiveFilters) {
      items.push({
        id: "act-clear-filters",
        group: "Actions",
        label: "Clear all search & filters",
        icon: <FilterX className="size-4 text-muted-foreground" />,
        onSelect: () => {
          clearFilters();
          setOpen(false);
        },
      });
    }

    for (const board of boards) {
      items.push({
        id: `board-${board.id}`,
        group: "Boards",
        label: `Switch to board: ${board.name}`,
        sublabel: board.id === activeBoardId ? "Current" : undefined,
        icon: <FolderKanban className="size-4 text-muted-foreground" />,
        onSelect: () => {
          void selectBoard(board.id);
          setOpen(false);
        },
      });
    }

    for (const card of cards) {
      if (card.archived_at !== null) continue;
      const colName = colNameById.get(card.column_id);
      if (!colName) continue;
      items.push({
        id: `card-${card.id}`,
        group: "Cards",
        label: card.title,
        sublabel: colName,
        icon: <FileText className="size-4 text-muted-foreground" />,
        onSelect: () => {
          setOpen(false);
          setSelectedCardId(card.id);
        },
      });
    }

    return items;
  }, [
    boards,
    activeBoardId,
    cards,
    colNameById,
    hasActiveFilters,
    setOpen,
    setActiveView,
    openQuickAddOnFirstColumn,
    clearFilters,
    selectBoard,
    setSelectedCardId,
    setSettingsOpen,
    setShortcutsModalOpen,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.sublabel && item.sublabel.toLowerCase().includes(q)) ||
        item.group.toLowerCase().includes(q)
    );
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, promptMode]);

  const handlePromptSubmit = () => {
    const trimmed = query.trim();
    if (!trimmed) {
      setPromptMode(null);
      return;
    }

    if (promptMode === "create-card") {
      if (boardColumns.length > 0) {
        void createCard(boardColumns[0].id, trimmed);
      }
    } else if (promptMode === "create-board") {
      void createBoard(trimmed);
    } else if (promptMode === "create-column") {
      void createColumn(trimmed);
    }

    setPromptMode(null);
    setQuery("");
    setOpen(false);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (promptMode !== null) {
      if (e.key === "Enter") {
        e.preventDefault();
        handlePromptSubmit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setPromptMode(null);
        setQuery("");
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filteredItems.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIndex(
          (prev) => (prev - 1 + filteredItems.length) % filteredItems.length
        );
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filteredItems[activeIndex];
      if (target) {
        target.onSelect();
      }
    }
  };

  const isOutsideDialog = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const r = dialog.getBoundingClientRect();
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    );
  };

  const promptPlaceholder =
    promptMode === "create-card"
      ? "Enter new card title and press Enter..."
      : promptMode === "create-board"
      ? "Enter new board name and press Enter..."
      : promptMode === "create-column"
      ? "Enter new column name and press Enter..."
      : "Type a command, board, or card title...";

  return (
    <dialog
      ref={dialogRef}
      aria-label="Command palette"
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        setOpen(false);
      }}
      onPointerDown={(e) => {
        if (!("closedBy" in HTMLDialogElement.prototype)) {
          pressedOutsideRef.current = isOutsideDialog(e);
        }
      }}
      onPointerUp={(e) => {
        if (
          !("closedBy" in HTMLDialogElement.prototype) &&
          pressedOutsideRef.current &&
          isOutsideDialog(e)
        ) {
          dialogRef.current?.close();
        }
        pressedOutsideRef.current = false;
      }}
      className="mx-auto mt-[14vh] mb-auto w-full max-w-lg rounded-2xl border border-border bg-popover text-popover-foreground p-0 shadow-[var(--shadow-modal)] open:flex open:flex-col overflow-hidden"
    >
      {/* Top Search / Command Input */}
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Search className="size-4 text-muted-foreground shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder={promptPlaceholder}
          aria-label="Command palette input"
          className="flex-1 min-w-0 h-8 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none select-text"
        />
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          title="Close (Esc)"
          aria-label="Close command palette"
          className="size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Results or Prompt Hint */}
      {promptMode !== null ? (
        <div className="p-4 text-xs text-muted-foreground flex items-center justify-between">
          <span>
            Press <strong className="text-foreground">Enter</strong> to create,
            or <strong className="text-foreground">Esc</strong> to go back.
          </span>
        </div>
      ) : (
        <div className="max-h-80 overflow-y-auto p-2 space-y-2">
          {filteredItems.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No matching commands, boards, or cards.
            </div>
          ) : (
            (["Actions", "Boards", "Cards"] as const).map((group) => {
              const groupItems = filteredItems.filter(
                (i) => i.group === group
              );
              if (groupItems.length === 0) return null;

              return (
                <div key={group} className="space-y-0.5">
                  <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group}
                  </div>
                  {groupItems.map((item) => {
                    const globalIdx = filteredItems.findIndex(
                      (fi) => fi.id === item.id
                    );
                    const isHighlighted = globalIdx === activeIndex;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(globalIdx)}
                        onClick={item.onSelect}
                        className={cn(
                          "w-full h-10 px-3 rounded-lg text-sm flex items-center justify-between gap-3 text-left transition-colors",
                          isHighlighted
                            ? "bg-secondary text-foreground font-medium"
                            : "text-foreground/90 hover:bg-muted/60"
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          {item.icon}
                          <span className="truncate">{item.label}</span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.sublabel && (
                            <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                              {item.sublabel}
                            </span>
                          )}
                          {item.shortcut && (
                            <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                              {item.shortcut}
                            </kbd>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
      )}
    </dialog>
  );
}
