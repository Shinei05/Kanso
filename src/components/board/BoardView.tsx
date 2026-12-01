import { useEffect, useMemo, useState } from "react";
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import {
  Archive,
  ArchiveRestore,
  Calendar,
  FilterX,
  FolderKanban,
  SearchX,
  Trash2,
} from "lucide-react";
import {
  cardMatchesBoardFilters,
  isDueWithinDays,
  useKanbanStore,
} from "@/store/useKanbanStore";
import { KanbanColumn } from "./KanbanColumn";
import { KanbanCardView } from "./KanbanCard";
import { Button } from "@/components/ui/button";

export function BoardView() {
  const activeBoardId = useKanbanStore((s) => s.activeBoardId);
  const activeView = useKanbanStore((s) => s.activeView);
  const columns = useKanbanStore((s) => s.columns);
  const cards = useKanbanStore((s) => s.cards);
  const archivedBoards = useKanbanStore((s) => s.archivedBoards);
  const searchQuery = useKanbanStore((s) => s.searchQuery);
  const searchMatchedCardIds = useKanbanStore((s) => s.searchMatchedCardIds);
  const filterLabelIds = useKanbanStore((s) => s.filterLabelIds);
  const filterDue = useKanbanStore((s) => s.filterDue);
  const clearFilters = useKanbanStore((s) => s.clearFilters);

  const selectedCardId = useKanbanStore((s) => s.selectedCardId);
  const focusedCardId = useKanbanStore((s) => s.focusedCardId);
  const isCommandPaletteOpen = useKanbanStore((s) => s.isCommandPaletteOpen);
  const isSettingsOpen = useKanbanStore((s) => s.isSettingsOpen);
  const isShortcutsModalOpen = useKanbanStore((s) => s.isShortcutsModalOpen);
  const confirmDialog = useKanbanStore((s) => s.confirmDialog);
  const setSelectedCardId = useKanbanStore((s) => s.setSelectedCardId);
  const setFocusedCardId = useKanbanStore((s) => s.setFocusedCardId);
  const moveCardFocus = useKanbanStore((s) => s.moveCardFocus);
  const toggleComplete = useKanbanStore((s) => s.toggleComplete);

  const createColumn = useKanbanStore((s) => s.createColumn);
  const beginCardDrag = useKanbanStore((s) => s.beginCardDrag);
  const previewMoveCard = useKanbanStore((s) => s.previewMoveCard);
  const commitMoveCard = useKanbanStore((s) => s.commitMoveCard);
  const restoreBoard = useKanbanStore((s) => s.restoreBoard);
  const deleteBoard = useKanbanStore((s) => s.deleteBoard);
  const requestConfirm = useKanbanStore((s) => s.requestConfirm);
  const openQuickAddOnFirstColumn = useKanbanStore(
    (s) => s.openQuickAddOnFirstColumn
  );
  const setActiveQuickAddColumnId = useKanbanStore(
    (s) => s.setActiveQuickAddColumnId
  );

  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [overColumnId, setOverColumnId] = useState<string | null>(null);
  const [isAddingColumn, setIsAddingColumn] = useState(false);
  const [newColumnName, setNewColumnName] = useState("");

  // Keyboard shortcuts: N (new card), Arrow keys (move focus between cards), Enter (open focused card), C (complete focused card), Esc (close/clear)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Do not intercept shortcuts when a modal, command palette, or settings dialog is open
      if (
        selectedCardId !== null ||
        isCommandPaletteOpen ||
        isSettingsOpen ||
        isShortcutsModalOpen ||
        confirmDialog !== null
      ) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        setActiveQuickAddColumnId(null);
        setIsAddingColumn(false);
        setFocusedCardId(null);
        return;
      }

      if (isEditingText) {
        return;
      }

      if ((e.key === "n" || e.key === "N") && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        openQuickAddOnFirstColumn();
        return;
      }

      if (e.key === "ArrowUp") {
        e.preventDefault();
        moveCardFocus("up");
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        moveCardFocus("down");
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        moveCardFocus("left");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        moveCardFocus("right");
      } else if (e.key === "Enter" && focusedCardId) {
        e.preventDefault();
        setSelectedCardId(focusedCardId);
      } else if (
        (e.key === "c" || e.key === "C") &&
        focusedCardId &&
        !e.ctrlKey &&
        !e.metaKey
      ) {
        e.preventDefault();
        void toggleComplete(focusedCardId);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    selectedCardId,
    isCommandPaletteOpen,
    isSettingsOpen,
    isShortcutsModalOpen,
    confirmDialog,
    focusedCardId,
    openQuickAddOnFirstColumn,
    setActiveQuickAddColumnId,
    setFocusedCardId,
    moveCardFocus,
    setSelectedCardId,
    toggleComplete,
  ]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 4,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const boardColumns = useMemo(
    () =>
      columns
        .filter((col) => col.board_id === activeBoardId)
        .sort((a, b) => a.position - b.position),
    [columns, activeBoardId]
  );

  const hasActiveFilters =
    filterLabelIds.length > 0 ||
    filterDue !== "all" ||
    searchQuery.trim().length > 0;

  const cardsByColumn = useMemo(() => {
    const map = new Map<string, typeof cards>();
    for (const col of boardColumns) {
      const colCards = cards
        .filter(
          (c) =>
            c.column_id === col.id &&
            c.archived_at === null &&
            cardMatchesBoardFilters(c, {
              searchQuery,
              searchMatchedCardIds,
              filterLabelIds,
              filterDue,
            })
        )
        .sort((a, b) => a.position - b.position);
      map.set(col.id, colCards);
    }
    return map;
  }, [
    boardColumns,
    cards,
    searchQuery,
    searchMatchedCardIds,
    filterLabelIds,
    filterDue,
  ]);

  const activeCard = useMemo(
    () =>
      activeCardId ? cards.find((c) => c.id === activeCardId) ?? null : null,
    [activeCardId, cards]
  );

  const findColumnIdForTarget = (id: string): string | null => {
    if (boardColumns.some((col) => col.id === id)) {
      return id;
    }
    const card = cards.find((c) => c.id === id);
    return card ? card.column_id : null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    beginCardDrag();
    const id = String(event.active.id);
    setActiveCardId(id);
    const colId = findColumnIdForTarget(id);
    setOverColumnId(colId);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const sourceColId = findColumnIdForTarget(activeId);
    const targetColId = findColumnIdForTarget(overId);
    setOverColumnId(targetColId);

    if (!sourceColId || !targetColId || sourceColId === targetColId) {
      return;
    }

    const destCards = (cardsByColumn.get(targetColId) ?? []).filter(
      (c) => c.id !== activeId
    );
    const overCardIndex = destCards.findIndex((c) => c.id === overId);
    const insertIndex = overCardIndex >= 0 ? overCardIndex : destCards.length;

    previewMoveCard(activeId, targetColId, insertIndex);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);
    setOverColumnId(null);

    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const sourceColId = findColumnIdForTarget(activeId);
    const targetColId = findColumnIdForTarget(overId);

    if (!sourceColId || !targetColId) return;

    const targetCards = cardsByColumn.get(targetColId) ?? [];
    const remainingTargetCards = targetCards.filter((c) => c.id !== activeId);

    let toIndex = remainingTargetCards.length;
    if (overId !== targetColId) {
      const overIdxInAll = targetCards.findIndex((c) => c.id === overId);
      const activeIdxInAll = targetCards.findIndex((c) => c.id === activeId);

      if (overIdxInAll >= 0) {
        if (sourceColId === targetColId && activeIdxInAll >= 0) {
          toIndex = overIdxInAll;
        } else {
          const overIdxInRemaining = remainingTargetCards.findIndex(
            (c) => c.id === overId
          );
          toIndex =
            overIdxInRemaining >= 0
              ? overIdxInRemaining
              : remainingTargetCards.length;
        }
      }
    }

    void commitMoveCard(activeId, targetColId, toIndex);
  };

  const handleCreateColumn = () => {
    const trimmed = newColumnName.trim();
    if (trimmed) {
      void createColumn(trimmed);
    }
    setNewColumnName("");
    setIsAddingColumn(false);
  };

  const totalVisibleCards = useMemo(() => {
    let count = 0;
    for (const col of boardColumns) {
      count += (cardsByColumn.get(col.id) ?? []).length;
    }
    return count;
  }, [boardColumns, cardsByColumn]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  if (activeView === "due-this-week") {
    const dueCards = cards
      .filter((c) => {
        if (!c.due_at || c.archived_at !== null) return false;
        if (!isDueWithinDays(c.due_at, 7)) return false;
        if (!normalizedQuery) return true;
        return (
          c.title.toLowerCase().includes(normalizedQuery) ||
          c.description.toLowerCase().includes(normalizedQuery)
        );
      })
      .sort((a, b) => (a.due_at ?? "").localeCompare(b.due_at ?? ""));

    if (dueCards.length === 0) {
      return (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center space-y-3 shadow-[var(--shadow-column)]">
            <div className="mx-auto size-11 rounded-xl bg-muted flex items-center justify-center text-muted-foreground">
              <Calendar className="size-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-foreground">
                No cards due this week
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Cards on this board with a due date within the next 7 days (or
                overdue) will appear here.
              </p>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-xl mx-auto space-y-3">
          {dueCards.map((card) => {
            const colName =
              boardColumns.find((col) => col.id === card.column_id)?.name ??
              "Column";
            return (
              <div key={card.id} className="space-y-1">
                <div className="text-xs font-medium text-muted-foreground px-1">
                  {colName}
                </div>
                <KanbanCardView
                  card={card}
                  isFocused={focusedCardId === card.id}
                  onClick={() => setSelectedCardId(card.id)}
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (activeView === "archive") {
    const filteredArchivedBoards = archivedBoards.filter((b) => {
      if (!normalizedQuery) return true;
      return b.name.toLowerCase().includes(normalizedQuery);
    });

    if (filteredArchivedBoards.length === 0) {
      return (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center space-y-3 shadow-[var(--shadow-column)]">
            <div className="mx-auto size-11 rounded-xl bg-muted flex items-center justify-center text-muted-foreground">
              <Archive className="size-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-foreground">
                No archived boards
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Boards you archive from the sidebar will appear here so you can
                restore or permanently delete them anytime.
              </p>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-xl mx-auto space-y-2.5">
          {filteredArchivedBoards.map((board) => {
            const archivedDate = board.archived_at
              ? new Date(board.archived_at).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
              : null;

            return (
              <div
                key={board.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="size-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground shrink-0">
                    <FolderKanban className="size-4" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="text-sm font-semibold text-foreground truncate">
                      {board.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {archivedDate ? `Archived ${archivedDate}` : "Archived board"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void restoreBoard(board.id)}
                    className="h-8 px-3 text-xs font-normal"
                  >
                    <ArchiveRestore className="size-3.5" />
                    Restore
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      requestConfirm({
                        title: `Permanently delete "${board.name}"?`,
                        description:
                          "This will permanently delete this board, all of its columns, cards, and checklist items from the database. This action cannot be undone.",
                        confirmLabel: "Delete board",
                        variant: "destructive",
                        onConfirm: () => deleteBoard(board.id),
                      })
                    }
                    className="h-8 px-3 text-xs font-normal text-red-500 dark:text-red-400 hover:text-red-600 dark:hover:text-red-300 hover:bg-destructive/15"
                  >
                    <Trash2 className="size-3.5" />
                    Delete
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {hasActiveFilters && (
        <div className="shrink-0 border-b border-border/60 bg-muted/30 px-6 py-2 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Filtering active{" "}
            {searchQuery.trim() && `· Query: "${searchQuery.trim()}"`}{" "}
            {filterLabelIds.length > 0 &&
              `· ${filterLabelIds.length} label(s)`}{" "}
            {filterDue !== "all" && `· Due: ${filterDue}`}
          </span>
          <button
            type="button"
            onClick={clearFilters}
            className="h-7 px-2.5 rounded-md inline-flex items-center gap-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
          >
            <FilterX className="size-3.5" />
            Clear filters
          </button>
        </div>
      )}

      {hasActiveFilters && totalVisibleCards === 0 ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center space-y-4">
            <div className="mx-auto size-11 rounded-xl bg-muted flex items-center justify-center text-muted-foreground">
              <SearchX className="size-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-foreground">
                No matching cards found
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                No cards on this board match your active search query or
                filters.
              </p>
            </div>
            <div className="flex items-center justify-center pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={clearFilters}
                className="h-9 px-4 text-xs font-medium"
              >
                <FilterX className="size-4" />
                Clear all filters
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-x-auto overflow-y-hidden p-5">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <div
            key={activeBoardId ?? "board"}
            className="flex items-start gap-3.5 h-full"
          >
            {boardColumns.map((column, index) => {
              const colCards = cardsByColumn.get(column.id) ?? [];
              const showCrossColumnDropSlot =
                activeCard !== null &&
                overColumnId === column.id &&
                !colCards.some((c) => c.id === activeCard.id);

              return (
                <KanbanColumn
                  key={column.id}
                  column={column}
                  cards={colCards}
                  index={index}
                  showCrossColumnDropSlot={showCrossColumnDropSlot}
                />
              );
            })}

            {/* "+ Column" button / inline input matching wireframe */}
            <div
              style={{ animationDelay: `${boardColumns.length * 65}ms` }}
              className="animate-column-stagger w-64 shrink-0"
            >
              {isAddingColumn ? (
                <div className="rounded-xl border border-border bg-muted/40 p-2.5">
                  <input
                    type="text"
                    autoFocus
                    value={newColumnName}
                    onChange={(e) => setNewColumnName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleCreateColumn();
                      } else if (e.key === "Escape") {
                        setNewColumnName("");
                        setIsAddingColumn(false);
                      }
                    }}
                    onBlur={handleCreateColumn}
                    placeholder="Column name... (Enter)"
                    className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsAddingColumn(true)}
                  className="w-full h-10 rounded-xl border border-dashed border-border px-4 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors cursor-default select-none"
                >
                  + Column
                </button>
              )}
            </div>
          </div>

          <DragOverlay>
            {activeCard ? <KanbanCardView card={activeCard} isOverlay /> : null}
          </DragOverlay>
        </DndContext>
      </div>
      )}
    </div>
  );
}
