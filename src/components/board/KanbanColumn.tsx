import { useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Pencil, Trash2 } from "lucide-react";
import type { CardItem, ColumnItem } from "@/types/kanban";
import { useKanbanStore } from "@/store/useKanbanStore";
import { SortableKanbanCard } from "./KanbanCard";
import { cn } from "@/lib/utils";

interface KanbanColumnProps {
  column: ColumnItem;
  cards: CardItem[];
  showCrossColumnDropSlot?: boolean;
}

export function KanbanColumn({
  column,
  cards,
  showCrossColumnDropSlot,
}: KanbanColumnProps) {
  const renameColumn = useKanbanStore((s) => s.renameColumn);
  const deleteColumn = useKanbanStore((s) => s.deleteColumn);
  const createCard = useKanbanStore((s) => s.createCard);
  const activeQuickAddColumnId = useKanbanStore(
    (s) => s.activeQuickAddColumnId
  );
  const setActiveQuickAddColumnId = useKanbanStore(
    (s) => s.setActiveQuickAddColumnId
  );

  const [isRenaming, setIsRenaming] = useState(false);
  const [nameInput, setNameInput] = useState(column.name);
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
      renameColumn(column.id, trimmed);
    } else {
      setNameInput(column.name);
    }
    setIsRenaming(false);
  };

  const handleQuickAddSubmit = () => {
    const trimmed = newCardTitle.trim();
    if (trimmed) {
      createCard(column.id, trimmed);
      setNewCardTitle("");
    } else {
      setActiveQuickAddColumnId(null);
    }
  };

  const isWipExceeded =
    column.wip_limit !== null && cards.length > column.wip_limit;

  return (
    <section className="group/col w-60 shrink-0 rounded-lg bg-muted/50 border border-border/60 p-2.5 flex flex-col gap-2 self-start max-h-full select-none">
      {/* Column Header */}
      <div className="flex items-center justify-between gap-2 px-1 py-0.5">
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
            className="flex-1 min-w-0 rounded-xs border border-input bg-background px-1.5 py-0.5 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setNameInput(column.name);
              setIsRenaming(true);
            }}
            title="Click to rename column"
            className="text-xs font-semibold text-foreground truncate text-left hover:underline underline-offset-2 cursor-default"
          >
            {column.name}
          </button>
        )}

        <div className="flex items-center gap-1 shrink-0">
          {!isRenaming && (
            <div className="hidden group-hover/col:flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  setNameInput(column.name);
                  setIsRenaming(true);
                }}
                title="Rename column"
                aria-label={`Rename ${column.name}`}
                className="p-1 rounded-xs text-muted-foreground hover:text-foreground hover:bg-background/70 transition-colors cursor-default"
              >
                <Pencil className="size-3" />
              </button>
              <button
                type="button"
                onClick={() => deleteColumn(column.id)}
                title="Delete column"
                aria-label={`Delete ${column.name}`}
                className="p-1 rounded-xs text-muted-foreground hover:text-destructive hover:bg-background/70 transition-colors cursor-default"
              >
                <Trash2 className="size-3" />
              </button>
            </div>
          )}

          <span
            className={cn(
              "text-xs tabular-nums",
              isWipExceeded
                ? "text-destructive font-semibold"
                : "text-muted-foreground"
            )}
          >
            {column.wip_limit !== null
              ? `${cards.length} / ${column.wip_limit} WIP`
              : cards.length}
          </span>
        </div>
      </div>

      {/* Cards Sortable List */}
      <div
        ref={setNodeRef}
        className="flex flex-col gap-2 min-h-[24px] overflow-y-auto"
      >
        <SortableContext
          items={cards.map((c) => c.id)}
          strategy={verticalListSortingStrategy}
        >
          {cards.map((card) => (
            <SortableKanbanCard key={card.id} card={card} />
          ))}
        </SortableContext>

        {showCrossColumnDropSlot && (
          <div className="rounded-md border border-dashed border-muted-foreground/50 bg-muted/60 px-3 py-4 text-center text-[11px] text-muted-foreground select-none">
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
            className="w-full rounded-md border border-input bg-card px-2.5 py-2 text-xs text-card-foreground shadow-2xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setNewCardTitle("");
            setActiveQuickAddColumnId(column.id);
          }}
          className="w-full rounded-md border border-dashed border-border/90 bg-background/30 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-background/70 transition-colors cursor-default"
        >
          + Add card
        </button>
      )}
    </section>
  );
}
