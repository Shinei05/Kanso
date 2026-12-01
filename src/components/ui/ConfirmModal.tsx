import { useEffect, useId, useRef } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import { useKanbanStore } from "@/store/useKanbanStore";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ConfirmModal() {
  const headingId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const pressedOutsideRef = useRef(false);

  const confirmDialog = useKanbanStore((s) => s.confirmDialog);
  const closeConfirm = useKanbanStore((s) => s.closeConfirm);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (confirmDialog) {
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => {
        cancelBtnRef.current?.focus();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [confirmDialog]);

  const handleConfirm = async () => {
    if (!confirmDialog) return;
    const action = confirmDialog.onConfirm;
    dialogRef.current?.close();
    await action();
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

  const isDestructive = confirmDialog?.variant === "destructive";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      aria-describedby={descId}
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        closeConfirm();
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
      className="m-auto w-full max-w-sm rounded-2xl border border-border bg-card text-card-foreground p-0 shadow-[var(--shadow-modal)] open:flex open:flex-col overflow-hidden"
    >
      {confirmDialog && (
        <>
          <div className="relative flex flex-col items-center text-center px-6 pt-6 pb-5">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              title="Close (Esc)"
              aria-label="Close confirmation dialog"
              className="absolute right-3.5 top-3.5 size-7 shrink-0 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <X className="size-4" />
            </button>

            <div
              className={cn(
                "size-12 shrink-0 rounded-2xl flex items-center justify-center mb-3.5 border",
                isDestructive
                  ? "bg-destructive/15 text-red-400/90 border-destructive/30"
                  : "bg-amber-500/12 text-amber-400/90 border-amber-500/25"
              )}
            >
              {isDestructive ? (
                <Trash2 className="size-5" />
              ) : (
                <AlertTriangle className="size-5" />
              )}
            </div>

            <h1
              id={headingId}
              className="text-base font-semibold tracking-tight text-foreground leading-snug"
            >
              {confirmDialog.title}
            </h1>
            <p
              id={descId}
              className="mt-1.5 text-xs text-muted-foreground leading-relaxed max-w-[300px]"
            >
              {confirmDialog.description}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 border-t border-border bg-muted/20 px-6 py-3.5">
            <Button
              ref={cancelBtnRef}
              type="button"
              variant="outline"
              autoFocus
              onClick={() => dialogRef.current?.close()}
              className="h-9 w-full text-xs font-medium"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirm()}
              className="h-9 w-full text-xs font-semibold"
            >
              {confirmDialog.confirmLabel}
            </Button>
          </div>
        </>
      )}
    </dialog>
  );
}
