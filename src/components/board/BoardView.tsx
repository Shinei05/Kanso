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
import { useKanbanStore } from "@/store/useKanbanStore";
import { KanbanColumn } from "./KanbanColumn";
import { KanbanCardView } from "./KanbanCard";

export function BoardView() {
  const activeBoardId = useKanbanStore((s) => s.activeBoardId);
  const activeView = useKanbanStore((s) => s.activeView);
  const columns = useKanbanStore((s) => s.columns);
  const cards = useKanbanStore((s) => s.cards);
  const searchQuery = useKanbanStore((s) => s.searchQuery);
  const createColumn = useKanbanStore((s) => s.createColumn);
  const moveCard = useKanbanStore((s) => s.moveCard);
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

  // Keyboard shortcut: N opens quick-add in first column, Esc closes inline forms
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        setActiveQuickAddColumnId(null);
        setIsAddingColumn(false);
        return;
      }

      if (!isEditingText && (e.key === "n" || e.key === "N") && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        openQuickAddOnFirstColumn();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [openQuickAddOnFirstColumn, setActiveQuickAddColumnId]);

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

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const cardsByColumn = useMemo(() => {
    const map = new Map<string, typeof cards>();
    for (const col of boardColumns) {
      const colCards = cards
        .filter((c) => {
          if (c.column_id !== col.id || c.archived_at !== null) return false;
          if (!normalizedQuery) return true;
          return (
            c.title.toLowerCase().includes(normalizedQuery) ||
            c.description.toLowerCase().includes(normalizedQuery) ||
            c.labels.some((l) => l.name.toLowerCase().includes(normalizedQuery))
          );
        })
        .sort((a, b) => a.position - b.position);
      map.set(col.id, colCards);
    }
    return map;
  }, [boardColumns, cards, normalizedQuery]);

  const activeCard = useMemo(
    () => (activeCardId ? cards.find((c) => c.id === activeCardId) ?? null : null),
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

    // Live cross-column preview so the drop-slot indicator moves directly into the destination column
    const destCards = (cardsByColumn.get(targetColId) ?? []).filter(
      (c) => c.id !== activeId
    );
    const overCardIndex = destCards.findIndex((c) => c.id === overId);
    const insertIndex =
      overCardIndex >= 0 ? overCardIndex : destCards.length;

    moveCard(activeId, targetColId, insertIndex);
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
          // Within same column, place at exact index of over card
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

    moveCard(activeId, targetColId, toIndex);
  };

  const handleCreateColumn = () => {
    const trimmed = newColumnName.trim();
    if (trimmed) {
      createColumn(trimmed);
    }
    setNewColumnName("");
    setIsAddingColumn(false);
  };

  if (activeView === "due-this-week") {
    const dueCards = cards.filter((c) => c.due_at !== null && !c.archived_at);
    return (
      <div className="flex-1 overflow-y-auto p-5">
        <div className="max-w-xl space-y-2">
          {dueCards.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No cards due this week.
            </p>
          ) : (
            dueCards.map((card) => <KanbanCardView key={card.id} card={card} />)
          )}
        </div>
      </div>
    );
  }

  if (activeView === "archive") {
    const archivedCards = cards.filter((c) => c.archived_at !== null);
    return (
      <div className="flex-1 overflow-y-auto p-5">
        <div className="max-w-xl space-y-2">
          {archivedCards.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No archived cards yet.
            </p>
          ) : (
            archivedCards.map((card) => (
              <KanbanCardView key={card.id} card={card} />
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-x-auto overflow-y-hidden p-5">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="flex items-start gap-3.5 h-full">
          {boardColumns.map((column) => {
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
                showCrossColumnDropSlot={showCrossColumnDropSlot}
              />
            );
          })}

          {/* "+ Column" button / inline input matching wireframe */}
          <div className="w-36 shrink-0">
            {isAddingColumn ? (
              <div className="rounded-lg border border-border bg-muted/40 p-2">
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
                  placeholder="Column name..."
                  className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsAddingColumn(true)}
                className="w-full rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors cursor-default select-none"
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
  );
}
