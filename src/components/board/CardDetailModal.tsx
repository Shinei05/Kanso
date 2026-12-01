import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Link2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  getLabelDotClass,
  LABEL_COLORS,
  type CardItem,
  type ChecklistItem,
  type LabelColorId,
} from "@/types/kanban";
import { useKanbanStore } from "@/store/useKanbanStore";
import { cn } from "@/lib/utils";

let supportsDisplayTransition: boolean | undefined;
function canTransitionDisplay(): boolean {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (
    !window.CSS?.supports?.("transition-behavior", "allow-discrete") ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.cssText =
    "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = "none";
  supportsDisplayTransition = getComputedStyle(probe).display === "block";
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return (
    Boolean(window.CSS?.supports?.("overlay", "auto")) &&
    canTransitionDisplay()
  );
}

async function closeTopLayer(element: HTMLDialogElement): Promise<void> {
  if (!element.open) return;
  if (!supportsTopLayerExit()) {
    element.setAttribute("data-closing", "");
    const animations = element.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 2000)),
      ]);
    }
    if (!element.hasAttribute("data-closing")) return;
    element.removeAttribute("data-closing");
  }
  element.close();
}

/**
 * Lightweight, safe Markdown preview renderer for card descriptions
 * (headings, bullet lists, inline code, bold, italic, and paragraphs).
 */
function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded-xs bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      return <em key={idx}>{token.slice(1, -1)}</em>;
    }
    return token;
  });
}

function MarkdownPreview({ content }: { content: string }) {
  const trimmed = content.trim();
  if (!trimmed) {
    return (
      <p className="text-sm italic text-muted-foreground">
        No description yet. Click Write to add markdown notes.
      </p>
    );
  }

  const lines = trimmed.split(/\r?\n/);
  const elements: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: number) => {
    if (listItems.length > 0) {
      elements.push(
        <ul
          key={`list-${keyPrefix}`}
          className="list-disc pl-5 space-y-1 text-sm text-foreground"
        >
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }

    if (line.startsWith("- ") || line.startsWith("* ")) {
      listItems.push(line.slice(2));
      return;
    }

    flushList(idx);

    if (line.startsWith("### ")) {
      elements.push(
        <h4 key={idx} className="text-sm font-semibold text-foreground pt-1">
          {renderInlineMarkdown(line.slice(4))}
        </h4>
      );
    } else if (line.startsWith("## ")) {
      elements.push(
        <h3 key={idx} className="text-base font-semibold text-foreground pt-1">
          {renderInlineMarkdown(line.slice(3))}
        </h3>
      );
    } else if (line.startsWith("# ")) {
      elements.push(
        <h2 key={idx} className="text-base font-bold text-foreground pt-1">
          {renderInlineMarkdown(line.slice(2))}
        </h2>
      );
    } else {
      elements.push(
        <p key={idx} className="text-sm leading-relaxed text-foreground">
          {renderInlineMarkdown(line)}
        </p>
      );
    }
  });

  flushList(lines.length);

  return <div className="space-y-2 select-text">{elements}</div>;
}

interface SortableChecklistRowProps {
  item: ChecklistItem;
  onToggle: () => void;
  onDelete: () => void;
}

function SortableChecklistRow({
  item,
  onToggle,
  onDelete,
}: SortableChecklistRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "group flex items-center justify-between gap-2.5 rounded-lg py-1.5 px-2 hover:bg-muted/40 transition-colors",
        isDragging && "opacity-60 bg-muted"
      )}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={onToggle}
          aria-label={item.done ? "Mark item incomplete" : "Mark item complete"}
          className="size-6 shrink-0 inline-flex items-center justify-center rounded-md"
        >
          <span
            className={cn(
              "size-5 rounded-[5px] border inline-flex items-center justify-center transition-colors",
              item.done
                ? "bg-emerald-500 border-emerald-500 text-zinc-950"
                : "border-muted-foreground/45 bg-transparent hover:border-foreground"
            )}
          >
            {item.done && <Check className="size-3.5 stroke-[3]" />}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggle}
          className={cn(
            "text-sm leading-snug select-text truncate flex-1 text-left py-0.5",
            item.done ? "line-through text-muted-foreground" : "text-foreground"
          )}
        >
          {item.text}
        </button>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          {...attributes}
          {...listeners}
          title="Drag to reorder"
          aria-label="Drag to reorder checklist item"
          className="size-7 inline-flex items-center justify-center rounded-md text-muted-foreground/60 hover:text-foreground hover:bg-background/70 touch-none transition-colors"
        >
          <GripVertical className="size-4" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          title="Delete item"
          aria-label={`Delete ${item.text}`}
          className="size-7 inline-flex items-center justify-center rounded-md text-muted-foreground/60 hover:text-destructive hover:bg-background/70 transition-colors"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

function formatRelativeUpdated(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Updated recently";
  const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (diffSec < 60) return "Updated just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Updated ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Updated ${diffHr}h ago`;
  return `Updated ${d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  })}`;
}

function formatDueSubtitle(dueAt: string | null): string | null {
  if (!dueAt) return null;
  const datePart = dueAt.slice(0, 10);
  const [y, m, d] = datePart.split("-").map(Number);
  const dueDate = y && m && d ? new Date(y, m - 1, d) : new Date(dueAt);
  if (Number.isNaN(dueDate.getTime())) return null;

  const formattedDate = dueDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const now = new Date();
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const diffDays = Math.round(
    (dueDate.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
  );

  let rel = "";
  if (diffDays === 0) rel = "today";
  else if (diffDays === 1) rel = "tomorrow";
  else if (diffDays > 1) rel = `in ${diffDays} days`;
  else if (diffDays === -1) rel = "yesterday";
  else rel = `${Math.abs(diffDays)} days ago`;

  return `${formattedDate} · ${rel}`;
}

function toIsoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getColumnDotColor(index: number): string {
  const palette = [
    "bg-zinc-400",
    "bg-blue-500",
    "bg-amber-500",
    "bg-emerald-500",
    "bg-violet-500",
  ];
  return palette[index % palette.length];
}

export function CardDetailModal() {
  const titleHeadingId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);

  const selectedCardId = useKanbanStore((s) => s.selectedCardId);
  const setSelectedCardId = useKanbanStore((s) => s.setSelectedCardId);
  const cards = useKanbanStore((s) => s.cards);
  const archivedCards = useKanbanStore((s) => s.archivedCards);
  const columns = useKanbanStore((s) => s.columns);
  const activeBoardId = useKanbanStore((s) => s.activeBoardId);
  const boardLabels = useKanbanStore((s) => s.labels);

  const updateCard = useKanbanStore((s) => s.updateCard);
  const toggleComplete = useKanbanStore((s) => s.toggleComplete);
  const commitMoveCard = useKanbanStore((s) => s.commitMoveCard);
  const archiveCard = useKanbanStore((s) => s.archiveCard);
  const restoreCard = useKanbanStore((s) => s.restoreCard);
  const deleteCard = useKanbanStore((s) => s.deleteCard);
  const requestConfirm = useKanbanStore((s) => s.requestConfirm);
  const createLabel = useKanbanStore((s) => s.createLabel);
  const deleteLabel = useKanbanStore((s) => s.deleteLabel);
  const setCardLabels = useKanbanStore((s) => s.setCardLabels);
  const addChecklistItem = useKanbanStore((s) => s.addChecklistItem);
  const toggleChecklistItem = useKanbanStore((s) => s.toggleChecklistItem);
  const deleteChecklistItem = useKanbanStore((s) => s.deleteChecklistItem);
  const moveChecklistItem = useKanbanStore((s) => s.moveChecklistItem);

  const boardColumns = useMemo(
    () =>
      columns
        .filter((c) => c.board_id === activeBoardId)
        .sort((a, b) => a.position - b.position),
    [columns, activeBoardId]
  );

  // Ordered list of active cards across columns for `<` / `>` prev/next navigation
  const orderedBoardCards = useMemo(() => {
    const colOrder = new Map<string, number>();
    boardColumns.forEach((col, idx) => colOrder.set(col.id, idx));
    return [...cards]
      .filter((c) => colOrder.has(c.column_id) && !c.archived_at)
      .sort((a, b) => {
        const colDiff =
          (colOrder.get(a.column_id) ?? 0) - (colOrder.get(b.column_id) ?? 0);
        return colDiff !== 0 ? colDiff : a.position - b.position;
      });
  }, [cards, boardColumns]);

  const selectedCard = useMemo(() => {
    if (!selectedCardId) return null;
    return (
      cards.find((c) => c.id === selectedCardId) ??
      archivedCards.find((c) => c.id === selectedCardId) ??
      null
    );
  }, [selectedCardId, cards, archivedCards]);

  // Retain the last displayed card in DOM so exit transition animates smoothly before unmounting contents
  const [cachedCard, setCachedCard] = useState<CardItem | null>(null);
  useEffect(() => {
    if (selectedCard) {
      setCachedCard(selectedCard);
    }
  }, [selectedCard]);

  const card = selectedCard ?? cachedCard;

  const currentCardNavIndex = useMemo(
    () =>
      card ? orderedBoardCards.findIndex((c) => c.id === card.id) : -1,
    [card, orderedBoardCards]
  );

  const prevCardId =
    currentCardNavIndex > 0
      ? orderedBoardCards[currentCardNavIndex - 1].id
      : null;
  const nextCardId =
    currentCardNavIndex >= 0 &&
    currentCardNavIndex < orderedBoardCards.length - 1
      ? orderedBoardCards[currentCardNavIndex + 1].id
      : null;

  const [titleInput, setTitleInput] = useState("");
  const [descriptionInput, setDescriptionInput] = useState("");
  const [isPreviewingMarkdown, setIsPreviewingMarkdown] = useState(false);
  const [showSavedBadge, setShowSavedBadge] = useState(true);

  const [isAddingChecklist, setIsAddingChecklist] = useState(false);
  const [newChecklistText, setNewChecklistText] = useState("");

  const [isLabelPickerOpen, setIsLabelPickerOpen] = useState(false);
  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState<LabelColorId>("blue");

  useEffect(() => {
    if (card) {
      setTitleInput(card.title);
      setDescriptionInput(card.description);
      setIsPreviewingMarkdown(false);
      setIsAddingChecklist(false);
      setNewChecklistText("");
      setIsLabelPickerOpen(false);
      setShowSavedBadge(true);
    }
  }, [card?.id]);

  // Open / close native modal `<dialog>` using showModal() and closeTopLayer()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (selectedCard) {
      dialog.removeAttribute("data-closing");
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      void closeTopLayer(dialog);
    }
  }, [selectedCard]);

  // Route native cancel (Esc / closedby light dismiss) through closeTopLayer so exit animates
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      void closeTopLayer(dialog);
    };
    dialog.addEventListener("cancel", handleCancel);
    return () => dialog.removeEventListener("cancel", handleCancel);
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 3 },
    })
  );

  const requestCloseModal = () => {
    const dialog = dialogRef.current;
    if (dialog && dialog.open) {
      void closeTopLayer(dialog);
    } else {
      setSelectedCardId(null);
    }
  };

  if (!card) {
    return <dialog ref={dialogRef} />;
  }

  const activeColIndex = Math.max(
    0,
    boardColumns.findIndex((c) => c.id === card.column_id)
  );

  const extractInlineChecklistLines = (rawDesc: string): string => {
    const lines = rawDesc.split(/\r?\n/);
    const keptLines: string[] = [];
    for (const line of lines) {
      const match = line.match(/^\s*-\s*\[\s*\]\s+(.+)$/);
      if (match && match[1].trim()) {
        void addChecklistItem(card.id, match[1].trim());
      } else {
        keptLines.push(line);
      }
    }
    return keptLines.join("\n");
  };

  const saveCardFields = (
    nextTitle = titleInput,
    nextDescription = descriptionInput,
    nextDueAt = card.due_at
  ) => {
    const trimmedTitle = nextTitle.trim() || card.title;
    const processedDesc = extractInlineChecklistLines(nextDescription);
    setTitleInput(trimmedTitle);
    if (processedDesc !== nextDescription) {
      setDescriptionInput(processedDesc);
    }

    if (
      trimmedTitle !== card.title ||
      processedDesc !== card.description ||
      nextDueAt !== card.due_at
    ) {
      setShowSavedBadge(false);
      void updateCard(card.id, {
        title: trimmedTitle,
        description: processedDesc,
        due_at: nextDueAt,
      }).then(() => setShowSavedBadge(true));
    }
  };

  const handleAddChecklist = () => {
    const trimmed = newChecklistText.trim();
    if (trimmed) {
      void addChecklistItem(card.id, trimmed);
      setNewChecklistText("");
    } else {
      setIsAddingChecklist(false);
    }
  };

  const handleChecklistDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = card.checklist_items.findIndex(
      (i) => i.id === String(active.id)
    );
    const newIndex = card.checklist_items.findIndex(
      (i) => i.id === String(over.id)
    );
    if (oldIndex < 0 || newIndex < 0) return;
    void moveChecklistItem(card.id, String(active.id), newIndex);
  };

  const handleToggleCardLabel = (labelId: string) => {
    const currentIds = card.labels.map((l) => l.id);
    const nextIds = currentIds.includes(labelId)
      ? currentIds.filter((id) => id !== labelId)
      : [...currentIds, labelId];
    void setCardLabels(card.id, nextIds);
  };

  const handleCreateAndAssignLabel = async () => {
    const trimmed = newLabelName.trim();
    if (!trimmed) return;
    const created = await createLabel(trimmed, newLabelColor);
    if (created) {
      const currentIds = card.labels.map((l) => l.id);
      void setCardLabels(card.id, [...currentIds, created.id]);
      setNewLabelName("");
    }
  };

  const progressPct =
    card.checklist_total > 0
      ? Math.round((card.checklist_done / card.checklist_total) * 100)
      : 0;

  const dueSubtitle = formatDueSubtitle(card.due_at);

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

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleHeadingId}
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        setSelectedCardId(null);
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
          requestCloseModal();
        }
        pressedOutsideRef.current = false;
      }}
      className="m-auto w-full max-w-[820px] rounded-2xl border border-border bg-card text-card-foreground p-0 shadow-[var(--shadow-modal)] open:flex open:flex-col overflow-hidden"
    >
      {/* Top Header: 28x28px Circle completion toggle + Title on left, 32x32px < > X buttons on right */}
      <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <button
            type="button"
            onClick={() => void toggleComplete(card.id)}
            title={card.completed_at ? "Mark incomplete" : "Mark complete"}
            aria-label={card.completed_at ? "Mark incomplete" : "Mark complete"}
            className="size-7 shrink-0 rounded-full inline-flex items-center justify-center"
          >
            <span
              className={cn(
                "size-6 rounded-full border-[1.75px] inline-flex items-center justify-center transition-colors",
                card.completed_at
                  ? "border-emerald-500 bg-emerald-500 text-zinc-950"
                  : "border-muted-foreground/50 hover:border-foreground"
              )}
            >
              {card.completed_at && <Check className="size-3.5 stroke-[3]" />}
            </span>
          </button>

          <h1 id={titleHeadingId} className="flex-1 min-w-0">
            <input
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              onBlur={() => saveCardFields()}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              aria-label="Card title"
              className={cn(
                "w-full h-9 rounded-lg border border-transparent hover:border-border/70 focus:border-input bg-transparent px-2.5 py-1 text-lg font-semibold tracking-tight text-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text",
                card.completed_at && "line-through text-muted-foreground"
              )}
            />
          </h1>
        </div>

        <div className="flex items-center gap-1 shrink-0 text-muted-foreground">
          <button
            type="button"
            disabled={!prevCardId}
            onClick={() => prevCardId && setSelectedCardId(prevCardId)}
            title="Previous card"
            aria-label="Previous card"
            className="size-8 inline-flex items-center justify-center rounded-lg hover:bg-muted hover:text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            disabled={!nextCardId}
            onClick={() => nextCardId && setSelectedCardId(nextCardId)}
            title="Next card"
            aria-label="Next card"
            className="size-8 inline-flex items-center justify-center rounded-lg hover:bg-muted hover:text-foreground disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <ChevronRight className="size-4" />
          </button>
          <button
            type="button"
            onClick={requestCloseModal}
            title="Close (Esc)"
            aria-label="Close modal"
            className="size-8 ml-1 inline-flex items-center justify-center rounded-lg hover:bg-muted hover:text-foreground transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {/* Main 2-column Body */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_270px] divide-y md:divide-y-0 md:divide-x divide-border max-h-[72vh] overflow-y-auto">
        {/* Left Column: Description & Checklist */}
        <div className="p-6 space-y-6 min-w-0">
          {/* Description section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="card-description-input"
                className="text-xs font-medium text-muted-foreground"
              >
                Description
              </label>

              {/* Segmented Write / Preview toggle pill (32px tall) */}
              <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setIsPreviewingMarkdown(false)}
                  className={cn(
                    "h-7 rounded-md px-3 text-xs transition-colors inline-flex items-center",
                    !isPreviewingMarkdown
                      ? "bg-secondary text-foreground font-medium shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Write
                </button>
                <button
                  type="button"
                  onClick={() => {
                    saveCardFields();
                    setIsPreviewingMarkdown(true);
                  }}
                  className={cn(
                    "h-7 rounded-md px-3 text-xs transition-colors inline-flex items-center",
                    isPreviewingMarkdown
                      ? "bg-secondary text-foreground font-medium shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Preview
                </button>
              </div>
            </div>

            {isPreviewingMarkdown ? (
              <div
                onClick={() => setIsPreviewingMarkdown(false)}
                className="min-h-[140px] rounded-xl border border-border bg-background/60 p-4"
              >
                <MarkdownPreview content={descriptionInput} />
              </div>
            ) : (
              <textarea
                id="card-description-input"
                rows={5}
                value={descriptionInput}
                onChange={(e) => setDescriptionInput(e.target.value)}
                onBlur={() => saveCardFields()}
                placeholder="Add markdown notes..."
                className="w-full min-h-[140px] resize-y rounded-xl border border-border bg-background/60 p-4 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
              />
            )}

            <p className="text-xs text-muted-foreground">
              Markdown supported. Type{" "}
              <code className="font-mono text-muted-foreground/90">- [ ]</code>{" "}
              to start a checklist.
            </p>
          </div>

          {/* Checklist section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Checklist · {card.checklist_done} of {card.checklist_total}
              </span>
            </div>

            {/* Emerald Progress Bar */}
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-200 rounded-full"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Sortable Checklist Items */}
            {card.checklist_items.length > 0 && (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleChecklistDragEnd}
              >
                <SortableContext
                  items={card.checklist_items.map((i) => i.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-1 pt-0.5">
                    {card.checklist_items.map((item) => (
                      <SortableChecklistRow
                        key={item.id}
                        item={item}
                        onToggle={() =>
                          void toggleChecklistItem(card.id, item.id)
                        }
                        onDelete={() =>
                          void deleteChecklistItem(card.id, item.id)
                        }
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}

            {/* Dashed "+ Add item" button (36px tall) */}
            {isAddingChecklist ? (
              <div className="pt-1">
                <input
                  type="text"
                  autoFocus
                  value={newChecklistText}
                  onChange={(e) => setNewChecklistText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddChecklist();
                    } else if (e.key === "Escape") {
                      e.stopPropagation();
                      setNewChecklistText("");
                      setIsAddingChecklist(false);
                    }
                  }}
                  onBlur={() => {
                    if (newChecklistText.trim()) {
                      handleAddChecklist();
                    } else {
                      setIsAddingChecklist(false);
                    }
                  }}
                  placeholder="Checklist item... (Enter to add)"
                  className="w-full h-9 rounded-lg border border-input bg-background/70 px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
                />
              </div>
            ) : (
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => setIsAddingChecklist(true)}
                  className="h-9 rounded-lg border border-dashed border-border px-3.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors inline-flex items-center"
                >
                  + Add item
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Side Panel */}
        <div className="p-5 space-y-5 bg-card">
          {/* Column */}
          <div className="space-y-1.5">
            <label
              htmlFor="card-column-select"
              className="block text-xs font-medium text-muted-foreground"
            >
              Column
            </label>
            <div className="relative flex items-center">
              <span
                className={cn(
                  "pointer-events-none absolute left-3 size-2.5 rounded-full",
                  getColumnDotColor(activeColIndex)
                )}
              />
              <select
                id="card-column-select"
                value={card.column_id}
                onChange={(e) => {
                  const targetColId = e.target.value;
                  if (targetColId !== card.column_id) {
                    const targetCount = cards.filter(
                      (c) => c.column_id === targetColId && !c.archived_at
                    ).length;
                    void commitMoveCard(card.id, targetColId, targetCount);
                  }
                }}
                className="w-full h-10 appearance-none rounded-lg border border-border bg-background/60 pl-8 pr-8 text-sm font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              >
                {boardColumns.map((col) => (
                  <option
                    key={col.id}
                    value={col.id}
                    className="bg-popover text-popover-foreground"
                  >
                    {col.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 size-4 text-muted-foreground" />
            </div>
          </div>

          {/* Due date + presets (Today, Tomorrow, Next week) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="card-due-date"
                className="block text-xs font-medium text-muted-foreground"
              >
                Due date
              </label>
              {card.due_at && (
                <button
                  type="button"
                  onClick={() =>
                    saveCardFields(titleInput, descriptionInput, null)
                  }
                  className="h-7 px-2.5 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors inline-flex items-center"
                >
                  Clear
                </button>
              )}
            </div>

            <input
              id="card-due-date"
              type="date"
              value={card.due_at ? card.due_at.slice(0, 10) : ""}
              onChange={(e) => {
                const val = e.target.value || null;
                saveCardFields(titleInput, descriptionInput, val);
              }}
              className="w-full h-10 rounded-lg border border-border bg-background/60 px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />

            {dueSubtitle && (
              <div className="text-xs text-muted-foreground">
                {dueSubtitle}
              </div>
            )}

            {/* Quick date preset pills (32px tall) */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() =>
                  saveCardFields(
                    titleInput,
                    descriptionInput,
                    toIsoDateOffset(0)
                  )
                }
                className="h-8 rounded-full border border-border bg-background/50 hover:bg-muted px-3 text-xs font-medium text-foreground transition-colors inline-flex items-center"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() =>
                  saveCardFields(
                    titleInput,
                    descriptionInput,
                    toIsoDateOffset(1)
                  )
                }
                className="h-8 rounded-full border border-border bg-background/50 hover:bg-muted px-3 text-xs font-medium text-foreground transition-colors inline-flex items-center"
              >
                Tomorrow
              </button>
              <button
                type="button"
                onClick={() =>
                  saveCardFields(
                    titleInput,
                    descriptionInput,
                    toIsoDateOffset(7)
                  )
                }
                className="h-8 rounded-full border border-border bg-background/50 hover:bg-muted px-3 text-xs font-medium text-foreground transition-colors inline-flex items-center"
              >
                Next week
              </button>
            </div>
          </div>

          {/* Labels */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-muted-foreground">
              Labels
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {card.labels.map((label) => (
                <span
                  key={label.id}
                  className="h-8 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/50 pl-3 pr-1 text-xs font-medium text-foreground"
                >
                  <span
                    className={cn(
                      "size-2.5 rounded-full shrink-0",
                      getLabelDotClass(label.color)
                    )}
                  />
                  <span>{label.name}</span>
                  <button
                    type="button"
                    onClick={() => handleToggleCardLabel(label.id)}
                    aria-label={`Remove label ${label.name}`}
                    className="size-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}

              <button
                type="button"
                onClick={() => setIsLabelPickerOpen((v) => !v)}
                className="h-8 inline-flex items-center rounded-full border border-border bg-background/40 hover:bg-muted px-3.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                + Add label
              </button>
            </div>

            {/* Inline Label Picker & Creator */}
            {isLabelPickerOpen && (
              <div className="mt-2 rounded-xl border border-border bg-background p-3 space-y-3 shadow-sm">
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {boardLabels.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No board labels yet.
                    </p>
                  ) : (
                    boardLabels.map((lbl) => {
                      const isAssigned = card.labels.some(
                        (cl) => cl.id === lbl.id
                      );
                      return (
                        <div
                          key={lbl.id}
                          className="flex items-center justify-between gap-1.5 rounded-lg px-1 py-0.5 hover:bg-muted/60"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleCardLabel(lbl.id)}
                            className="h-8 px-2 flex items-center gap-2.5 text-xs font-medium text-foreground flex-1 text-left rounded-md"
                          >
                            <span
                              className={cn(
                                "size-2.5 rounded-full shrink-0",
                                getLabelDotClass(lbl.color)
                              )}
                            />
                            <span className="truncate">{lbl.name}</span>
                            {isAssigned && (
                              <Check className="size-3.5 text-emerald-500 ml-auto" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteLabel(lbl.id)}
                            title="Delete label from board"
                            aria-label={`Delete label ${lbl.name}`}
                            className="size-7 inline-flex items-center justify-center rounded-md text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 transition-colors"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Create new board label */}
                <div className="border-t border-border pt-2.5 space-y-2.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newLabelName}
                      onChange={(e) => setNewLabelName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleCreateAndAssignLabel();
                        }
                      }}
                      placeholder="New label..."
                      className="flex-1 min-w-0 h-8 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCreateAndAssignLabel()}
                      title="Create label"
                      aria-label="Create label"
                      className="size-8 shrink-0 rounded-lg bg-primary text-primary-foreground inline-flex items-center justify-center hover:bg-primary/90 transition-colors"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {LABEL_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setNewLabelColor(c.id)}
                        title={c.label}
                        aria-label={`Select ${c.label} color`}
                        className={cn(
                          "size-6 rounded-full transition-transform",
                          getLabelDotClass(c.id),
                          newLabelColor === c.id &&
                            "ring-2 ring-ring ring-offset-2 ring-offset-background scale-105"
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* GitHub */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-muted-foreground">
              GitHub
            </span>
            <button
              type="button"
              className="w-full h-10 rounded-lg border border-border bg-background/40 hover:bg-muted/60 px-3.5 text-xs font-medium text-foreground inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Link2 className="size-4 text-muted-foreground" />
              {card.github_link
                ? `${card.github_link.text} (${card.github_link.state})`
                : "Link an issue or PR"}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Footer: 36px-tall Archive / Delete buttons + Updated just now + Saved ✓ on left, 36px-tall Mark complete on right */}
      <div className="flex items-center justify-between gap-4 border-t border-border px-6 py-3.5 bg-card">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {card.archived_at ? (
            <button
              type="button"
              onClick={() => {
                void restoreCard(card.id);
                requestCloseModal();
              }}
              className="h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <ArchiveRestore className="size-4" />
              Restore
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                requestConfirm({
                  title: `Archive "${card.title}"?`,
                  description:
                    "This card will be moved to the Archive view. You can restore it or permanently delete it anytime.",
                  confirmLabel: "Archive card",
                  variant: "warning",
                  onConfirm: () => {
                    void archiveCard(card.id);
                    requestCloseModal();
                  },
                })
              }
              className="h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <Archive className="size-4" />
              Archive
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              requestConfirm({
                title: `Permanently delete "${card.title}"?`,
                description:
                  "This will permanently delete this card and its checklist items from the database. This action cannot be undone.",
                confirmLabel: "Delete permanently",
                variant: "destructive",
                onConfirm: () => {
                  void deleteCard(card.id);
                  requestCloseModal();
                },
              })
            }
            className="h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
          >
            <Trash2 className="size-4" />
            Delete
          </button>

          <span className="pl-1">{formatRelativeUpdated(card.updated_at)}</span>

          {showSavedBadge && (
            <span className="text-emerald-500 font-medium">Saved ✓</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => void toggleComplete(card.id)}
          className={cn(
            "h-9 rounded-lg px-4 text-xs font-semibold transition-colors inline-flex items-center",
            card.completed_at
              ? "border border-border bg-secondary text-secondary-foreground hover:bg-secondary/80"
              : "bg-foreground text-background hover:bg-foreground/90"
          )}
        >
          {card.completed_at ? "Completed ✓" : "Mark complete"}
        </button>
      </div>
    </dialog>
  );
}
