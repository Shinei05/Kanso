import { useEffect, useId, useRef } from "react";
import { Keyboard, X } from "lucide-react";
import { useKanbanStore } from "@/store/useKanbanStore";

interface ShortcutEntry {
  keys: string[];
  label: string;
  description: string;
}

interface ShortcutGroup {
  category: string;
  items: ShortcutEntry[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    category: "Cards & Quick Actions",
    items: [
      {
        keys: ["N"],
        label: "Quick add card",
        description:
          "Opens the inline quick-add input in the first column of the active board.",
      },
      {
        keys: ["Enter"],
        label: "Open focused card / Save inline input",
        description:
          "Opens the Card Detail Modal for the currently focused card, or saves an active inline input.",
      },
      {
        keys: ["C"],
        label: "Toggle card completion",
        description:
          "Marks the currently focused card as complete or reopens it directly from the board.",
      },
    ],
  },
  {
    category: "Board Navigation & Focus",
    items: [
      {
        keys: ["↑", "↓"],
        label: "Move focus within column",
        description:
          "Moves the keyboard selection ring to the previous or next card in the current column.",
      },
      {
        keys: ["←", "→"],
        label: "Move focus across columns",
        description:
          "Jumps the keyboard selection ring horizontally to the adjacent non-empty column.",
      },
    ],
  },
  {
    category: "Global & Dialogs",
    items: [
      {
        keys: ["Ctrl", "K"],
        label: "Open Command Palette",
        description:
          "Search cards, jump to any board, switch views, or run quick creation commands.",
      },
      {
        keys: ["Esc"],
        label: "Close modal / Cancel / Clear focus",
        description:
          "Dismisses the active modal or Command Palette, cancels inline inputs, or clears card focus.",
      },
    ],
  },
];

export function KeyboardShortcutsModal() {
  const headingId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);

  const isOpen = useKanbanStore((s) => s.isShortcutsModalOpen);
  const setOpen = useKanbanStore((s) => s.setShortcutsModalOpen);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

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
      aria-labelledby={headingId}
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
      className="m-auto w-full max-w-xl rounded-2xl border border-border bg-card text-card-foreground p-0 shadow-[var(--shadow-modal)] open:flex open:flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-6 py-4">
        <div className="flex items-center gap-2.5">
          <Keyboard className="size-5 text-muted-foreground" />
          <h1
            id={headingId}
            className="text-lg font-semibold tracking-tight text-foreground"
          >
            Keyboard Shortcuts
          </h1>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          title="Close (Esc)"
          aria-label="Close keyboard shortcuts"
          className="size-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.category} className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {group.category}
            </h2>
            <div className="divide-y divide-border rounded-xl border border-border bg-background/50 overflow-hidden">
              {group.items.map((item) => (
                <div
                  key={item.label}
                  className="flex items-start justify-between gap-4 p-3.5"
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="text-sm font-medium text-foreground">
                      {item.label}
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                    {item.keys.map((key, idx) => (
                      <span key={key} className="inline-flex items-center gap-1">
                        <kbd className="min-w-[28px] h-7 px-2 rounded-md border border-border bg-muted font-mono text-xs font-semibold text-foreground inline-flex items-center justify-center shadow-2xs">
                          {key}
                        </kbd>
                        {idx < item.keys.length - 1 && (
                          <span className="text-xs text-muted-foreground">
                            +
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </dialog>
  );
}
