import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { CardItem } from "@/types/kanban";
import { cn } from "@/lib/utils";

interface KanbanCardViewProps {
  card: CardItem;
  isOverlay?: boolean;
}

export function KanbanCardView({ card, isOverlay }: KanbanCardViewProps) {
  const hasChecklist = card.checklist_total > 0;
  const hasInlineChecklist =
    hasChecklist && !card.github_link && !card.due_label && !card.completed_at;
  const hasSecondRowChecklist =
    hasChecklist && !hasInlineChecklist;

  return (
    <div
      className={cn(
        "rounded-md border border-border bg-card text-card-foreground p-2.5 shadow-2xs space-y-1.5 transition-shadow",
        isOverlay && "shadow-md ring-1 ring-ring/40 rotate-[1deg]"
      )}
    >
      {/* Keep text selection enabled inside card text per desktop polish spec */}
      <div className="text-xs font-medium leading-snug text-card-foreground select-text">
        {card.title}
      </div>

      {(card.labels.length > 0 ||
        card.github_link ||
        card.due_label ||
        card.completed_at ||
        hasInlineChecklist) && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 select-none">
          {card.labels.map((label) => (
            <span
              key={label.id}
              className="inline-flex items-center rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[10px] leading-none text-muted-foreground"
            >
              {label.name}
            </span>
          ))}

          {card.github_link && (
            <span className="inline-flex items-center rounded-full border border-dashed border-border bg-background/60 px-2 py-0.5 text-[10px] leading-none text-muted-foreground">
              {card.github_link.text}
            </span>
          )}

          {card.due_label && (
            <span className="text-[11px] leading-none text-muted-foreground">
              {card.due_label}
            </span>
          )}

          {card.completed_at && (
            <span className="text-[11px] leading-none text-muted-foreground">
              Completed
            </span>
          )}

          {hasInlineChecklist && (
            <span className="text-[11px] leading-none text-muted-foreground">
              {card.checklist_done}/{card.checklist_total} checklist
            </span>
          )}
        </div>
      )}

      {hasSecondRowChecklist && (
        <div className="text-[11px] leading-none text-muted-foreground pt-0.5 select-none">
          {card.checklist_done}/{card.checklist_total} checklist
        </div>
      )}
    </div>
  );
}

interface SortableKanbanCardProps {
  card: CardItem;
}

export function SortableKanbanCard({ card }: SortableKanbanCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: card.id,
    data: {
      type: "card",
      card,
      columnId: card.column_id,
    },
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="rounded-md border border-dashed border-muted-foreground/50 bg-muted/60 px-3 py-4 text-center text-[11px] text-muted-foreground select-none"
      >
        Drop here: insertion slot
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="cursor-default touch-none"
    >
      <KanbanCardView card={card} />
    </div>
  );
}
