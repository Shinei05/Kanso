import { useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { AlertTriangle, Pencil, Trash2 } from "lucide-react";
import type { CardItem, ColumnItem } from "@/types/kanban";
import { useKanbanStore } from "@/store/useKanbanStore";
import { SortableKanbanCard } from "./KanbanCard";
import { cn } from "@/lib/utils";

interface KanbanColumnProps {
  column: ColumnItem;
  cards: CardItem[];
  index?: number;
  showCrossColumnDropSlot?: boolean;
}

export function KanbanColumn({
  column,
  cards,
  index = 0,
  showCrossColumnDropSlot,
}: KanbanColumnProps) {
  const renameColumn = useKanbanStore((s) => s.renameColumn);
  const setWipLimit = useKanbanStore((s) => s.setWipLimit);
  const deleteColumn = useKanbanStore((s) => s.deleteColumn);
  const requestConfirm = useKanbanStore((s) => s.requestConfirm);
  const createCard = useKanbanStore((s) => s.createCard);
  const activeQuickAddColumnId = useKanbanStore(
    (s) => s.activeQuickAddColumnId
  );
  const setActiveQuickAddColumnId = useKanbanStore(
    (s) => s.setActiveQuickAddColumnId
  );

  const [isRenaming, setIsRenaming] = useState(false);
  const [nameInput, setNameInput] = useState(column.name);
  const [isEditingWip, setIsEditingWip] = useState(false);
  const [wipInput, setWipInput] = useState(
    column.wip_limit !== null ? String(column.wip_limit) : ""
  );
  const [newCardTitle, setNewCardTitle] = useState("");

  const isQuickAddOpen = activeQuickAddColumnId === column.id;

  const { setNodeRef } = useDroppable({
    id: column.id,
    data: {
      type: "column",
      columnId: column.id,
    },
  });

  const handleRenameSubmit = () => {
    const trimmed = nameInput.trim();
    if (trimmed && trimmed !== column.name) {
      void renameColumn(column.id, trimmed);
    } else {
      setNameInput(column.name);
    }
    setIsRenaming(false);
  };

  const handleWipSubmit = () => {
    const trimmed = wipInput.trim();
    if (!trimmed) {
      void setWipLimit(column.id, null);
    } else {
      const parsed = Number.parseInt(trimmed, 10);
      if (!Number.isNaN(parsed) && parsed > 0) {
        void setWipLimit(column.id, parsed);
      } else {
        void setWipLimit(column.id, null);
      }
    }
    setIsEditingWip(false);
  };

  const handleQuickAddSubmit = () => {
    const trimmed = newCardTitle.trim();
    if (trimmed) {
      void createCard(column.id, trimmed);
      setNewCardTitle("");
    } else {
      setActiveQuickAddColumnId(null);
    }
  };

  const isWipExceeded =
    column.wip_limit !== null && cards.length > column.wip_limit;

  return (
    <section
      style={{ animationDelay: `${index * 65}ms` }}
      className={cn(
        "animate-column-stagger group/col w-72 shrink-0 rounded-xl border p-3 flex flex-col gap-2.5 self-start max-h-full select-none shadow-[var(--shadow-column)] transition-all",
        isWipExceeded
          ? "border-amber-500/60 bg-amber-500/5"
          : "border-border/80 bg-muted/55 dark:bg-muted/40"
      )}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between gap-1.5">
        {isRenaming ? (
          <input
            type="text"
            autoFocus
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleRenameSubmit();
              } else if (e.key === "Escape") {
                setNameInput(column.name);
                setIsRenaming(false);
              }
            }}
            onBlur={handleRenameSubmit}
            className="flex-1 min-w-0 h-8 rounded-md border border-input bg-background px-2.5 text-sm font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setNameInput(column.name);
              setIsRenaming(true);
            }}
            title="Click to rename column"
            className="flex-1 min-w-0 h-8 px-2 rounded-md text-sm font-semibold text-foreground truncate text-left hover:bg-background/60 transition-colors cursor-default flex items-center"
          >
            <span className="truncate">{column.name}</span>
          </button>
        )}

        <div className="flex items-center gap-1 shrink-0">
          {!isRenaming && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setNameInput(column.name);
                  setIsRenaming(true);
                }}
                title="Rename column"
                aria-label={`Rename ${column.name}`}
                className="size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-background/80 transition-colors cursor-default"
              >
                <Pencil className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  requestConfirm({
                    title: `Delete column "${column.name}"?`,
                    description:
                      cards.length > 0
                        ? `This will permanently delete "${column.name}" and ${cards.length} card(s) inside it. This action cannot be undone.`
                        : `This will permanently delete the "${column.name}" column.`,
                    confirmLabel: "Delete column",
                    variant: "destructive",
                    onConfirm: () => deleteColumn(column.id),
                  })
                }
                title="Delete column"
                aria-label={`Delete ${column.name}`}
                className="size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-background/80 transition-colors cursor-default"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setWipInput(
                column.wip_limit !== null ? String(column.wip_limit) : ""
              );
              setIsEditingWip((v) => !v);
            }}
            title="Click to set column WIP limit"
            aria-label={`Set WIP limit for ${column.name}`}
            className={cn(
              "h-7 px-2 rounded-md text-xs tabular-nums inline-flex items-center gap-1 transition-colors hover:bg-background/80",
              isWipExceeded
                ? "text-amber-600 dark:text-amber-400 font-semibold bg-amber-500/15"
                : "text-muted-foreground"
            )}
          >
            {isWipExceeded && <AlertTriangle className="size-3.5" />}
            <span>
              {column.wip_limit !== null
                ? `${cards.length} / ${column.wip_limit} WIP`
                : cards.length}
            </span>
          </button>
        </div>
      </div>

      {/* Inline WIP Limit Editor */}
      {isEditingWip && (
        <div className="flex items-center gap-1.5 rounded-lg border border-border bg-background p-2">
          <input
            type="number"
            min={1}
            autoFocus
            value={wipInput}
            onChange={(e) => setWipInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleWipSubmit();
              } else if (e.key === "Escape") {
                setIsEditingWip(false);
              }
            }}
            placeholder="WIP limit (empty = none)"
            className="flex-1 min-w-0 h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
          />
          <button
            type="button"
            onClick={handleWipSubmit}
            className="h-8 px-2.5 rounded-md bg-primary text-primary-foreground text-xs font-medium"
          >
            Save
          </button>
          {column.wip_limit !== null && (
            <button
              type="button"
              onClick={() => {
                void setWipLimit(column.id, null);
                setIsEditingWip(false);
              }}
              className="h-8 px-2 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-muted"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {/* Visible WIP Limit Warning Banner when exceeded */}
      {isWipExceeded && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
          <AlertTriangle className="size-3.5 shrink-0" />
          <span>
            WIP limit exceeded ({cards.length} of {column.wip_limit})
          </span>
        </div>
      )}

      {/* Cards Sortable List */}
      <div
        ref={setNodeRef}
        className="flex flex-col gap-2.5 min-h-[28px] overflow-y-auto pr-0.5"
      >
        <SortableContext
          items={cards.map((c) => c.id)}
          strategy={verticalListSortingStrategy}
        >
          {cards.map((card) => (
            <SortableKanbanCard key={card.id} card={card} />
          ))}
        </SortableContext>

        {cards.length === 0 && !showCrossColumnDropSlot && (
          <div className="rounded-lg border border-dashed border-border/60 bg-background/20 px-3 py-5 text-center text-xs text-muted-foreground select-none">
            No cards yet
          </div>
        )}

        {showCrossColumnDropSlot && (
          <div className="rounded-lg border border-dashed border-muted-foreground/50 bg-muted/60 px-3 py-5 text-center text-xs text-muted-foreground select-none">
            Drop here: insertion slot
          </div>
        )}
      </div>

      {/* Inline Quick Add or "+ Add card" button */}
      {isQuickAddOpen ? (
        <div className="space-y-1.5 pt-0.5">
          <input
            type="text"
            autoFocus
            value={newCardTitle}
            onChange={(e) => setNewCardTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleQuickAddSubmit();
              } else if (e.key === "Escape") {
                setNewCardTitle("");
                setActiveQuickAddColumnId(null);
              }
            }}
            onBlur={() => {
              if (newCardTitle.trim()) {
                handleQuickAddSubmit();
              } else {
                setActiveQuickAddColumnId(null);
              }
            }}
            placeholder="Card title... (Enter to save)"
            className="w-full h-9 rounded-lg border border-input bg-card px-3 text-sm text-card-foreground shadow-2xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setNewCardTitle("");
            setActiveQuickAddColumnId(column.id);
          }}
          className="w-full h-9 rounded-lg border border-dashed border-border/90 bg-background/30 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-background/70 transition-colors cursor-default"
        >
          + Add card
        </button>
      )}
    </section>
  );
}
