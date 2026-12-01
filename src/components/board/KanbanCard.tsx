import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CheckCircle2, Clock } from "lucide-react";
import { getLabelColorClasses, type CardItem } from "@/types/kanban";
import { useKanbanStore } from "@/store/useKanbanStore";
import { cn } from "@/lib/utils";

interface KanbanCardViewProps {
  card: CardItem;
  isOverlay?: boolean;
  isFocused?: boolean;
  onClick?: () => void;
}

export function KanbanCardView({
  card,
  isOverlay,
  isFocused,
  onClick,
}: KanbanCardViewProps) {
  const hasChecklist = card.checklist_total > 0;
  const hasInlineChecklist =
    hasChecklist && !card.github_link && !card.due_label && !card.completed_at;
  const hasSecondRowChecklist = hasChecklist && !hasInlineChecklist;

  const dueColorClasses =
    card.due_status === "overdue"
      ? "rounded-full border border-rose-500/35 bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300"
      : card.due_status === "due-soon"
      ? "rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300"
      : "text-xs text-muted-foreground";

  return (
    <div
      onClick={onClick}
      className={cn(
        "rounded-lg border border-border bg-card text-card-foreground p-3.5 shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] space-y-2.5 transition-all hover:border-ring/60",
        isFocused && "border-ring ring-1 ring-inset ring-ring/80",
        isOverlay && "shadow-[var(--shadow-card-hover)] ring-1 ring-ring/40 rotate-[1deg]"
      )}
    >
      {/* Keep text selection enabled inside card text per desktop polish spec */}
      <div
        className={cn(
          "text-sm font-medium leading-snug text-card-foreground select-text",
          card.completed_at && "line-through text-muted-foreground"
        )}
      >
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
              className={cn(
                "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs leading-tight",
                getLabelColorClasses(label.color)
              )}
            >
              {label.name}
            </span>
          ))}

          {card.github_link && (
            <span className="inline-flex items-center rounded-full border border-dashed border-border bg-background/60 px-2.5 py-0.5 text-xs leading-tight text-muted-foreground">
              {card.github_link.text}
            </span>
          )}

          {card.completed_at ? (
            <span className="inline-flex items-center gap-1 text-xs leading-tight text-emerald-600 dark:text-emerald-400 font-medium">
              <CheckCircle2 className="size-3.5" />
              Completed
            </span>
          ) : (
            card.due_label && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 leading-tight",
                  dueColorClasses
                )}
              >
                {(card.due_status === "overdue" ||
                  card.due_status === "due-soon") && (
                  <Clock className="size-3" />
                )}
                {card.due_label}
              </span>
            )
          )}

          {hasInlineChecklist && (
            <span
              className={cn(
                "text-xs leading-tight",
                card.checklist_done === card.checklist_total
                  ? "text-emerald-600 dark:text-emerald-400 font-medium"
                  : "text-muted-foreground"
              )}
            >
              {card.checklist_done}/{card.checklist_total} checklist
            </span>
          )}
        </div>
      )}

      {hasSecondRowChecklist && (
        <div
          className={cn(
            "text-xs leading-tight pt-0.5 select-none",
            card.checklist_done === card.checklist_total
              ? "text-emerald-600 dark:text-emerald-400 font-medium"
              : "text-muted-foreground"
          )}
        >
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
  const setSelectedCardId = useKanbanStore((s) => s.setSelectedCardId);
  const setFocusedCardId = useKanbanStore((s) => s.setFocusedCardId);
  const isFocused = useKanbanStore((s) => s.focusedCardId === card.id);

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
        className="rounded-lg border border-dashed border-muted-foreground/50 bg-muted/60 px-3 py-5 text-center text-xs text-muted-foreground select-none"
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
      className="cursor-default touch-none rounded-lg outline-none focus:outline-none focus-visible:outline-none"
    >
      <KanbanCardView
        card={card}
        isFocused={isFocused}
        onClick={() => {
          setFocusedCardId(null);
          setSelectedCardId(card.id);
        }}
      />
    </div>
  );
}
