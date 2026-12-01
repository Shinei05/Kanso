import { useEffect, useId, useRef, useState } from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  DatabaseBackup,
  Download,
  GripVertical,
  Keyboard,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Upload,
  X,
} from "lucide-react";
import { notify } from "@/lib/notify";
import type { ThemeMode } from "@/types/kanban";
import { useKanbanStore } from "@/store/useKanbanStore";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const DEFAULT_COLUMNS_PRESET = ["To Do", "In Progress", "Review", "Done"];

interface SortableDefaultColumnPillProps {
  colName: string;
  index: number;
  onRemove: (colName: string) => void;
}

function SortableDefaultColumnPill({
  colName,
  index,
  onRemove,
}: SortableDefaultColumnPillProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: colName });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      title="Drag to reorder column sequence"
      className={cn(
        "h-9 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/80 pl-2.5 pr-1.5 text-xs font-medium text-foreground shadow-[var(--shadow-control)] select-none touch-none transition-shadow",
        isDragging && "z-20 opacity-85 ring-2 ring-primary shadow-md"
      )}
    >
      <GripVertical className="size-3.5 text-muted-foreground/70 shrink-0" />
      <span className="size-5 rounded-full bg-muted text-[11px] font-semibold text-muted-foreground inline-flex items-center justify-center tabular-nums shrink-0">
        {index + 1}
      </span>
      <span className="px-0.5">{colName}</span>
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onRemove(colName);
        }}
        title={`Remove ${colName}`}
        aria-label={`Remove default column ${colName}`}
        className="size-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}

export function SettingsModal() {
  const headingId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pressedOutsideRef = useRef(false);

  const isOpen = useKanbanStore((s) => s.isSettingsOpen);
  const setOpen = useKanbanStore((s) => s.setSettingsOpen);
  const setShortcutsModalOpen = useKanbanStore((s) => s.setShortcutsModalOpen);
  const settings = useKanbanStore((s) => s.settings);
  const updateSettings = useKanbanStore((s) => s.updateSettings);
  const exportWorkspaceJson = useKanbanStore((s) => s.exportWorkspaceJson);
  const importWorkspaceJson = useKanbanStore((s) => s.importWorkspaceJson);
  const backupDatabase = useKanbanStore((s) => s.backupDatabase);
  const requestConfirm = useKanbanStore((s) => s.requestConfirm);

  const [newColName, setNewColName] = useState("");
  const [lastBackupPath, setLastBackupPath] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 3 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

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

  const handleThemeChange = (theme: ThemeMode) => {
    void updateSettings({ theme });
  };

  const handleAddDefaultColumn = () => {
    const trimmed = newColName.trim();
    if (!trimmed) return;
    if (settings.default_columns.includes(trimmed)) {
      setNewColName("");
      return;
    }
    void updateSettings({
      default_columns: [...settings.default_columns, trimmed],
    });
    setNewColName("");
  };

  const handleRemoveDefaultColumn = (colName: string) => {
    const remaining = settings.default_columns.filter((c) => c !== colName);
    if (remaining.length === 0) {
      notify.warning(
        "Cannot remove column",
        "At least one default column is required for new boards."
      );
      return;
    }
    void updateSettings({ default_columns: remaining });
  };

  const handleDefaultColumnsDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = settings.default_columns.indexOf(String(active.id));
    const newIndex = settings.default_columns.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;

    const reordered = arrayMove(settings.default_columns, oldIndex, newIndex);
    void updateSettings({ default_columns: reordered });
  };

  const handleResetDefaultColumns = () => {
    void updateSettings({ default_columns: DEFAULT_COLUMNS_PRESET });
  };

  const handleExportJson = async () => {
    const json = await exportWorkspaceJson();
    if (!json) return;

    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `kanban-export-${dateStamp}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    notify.success(
      "Workspace exported",
      `Downloaded kanban-export-${dateStamp}.json`
    );
  };

  const handleImportFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      requestConfirm({
        title: "Import workspace and replace current data?",
        description: `Importing "${file.name}" will replace your current boards, columns, and cards with the data in this backup file.`,
        confirmLabel: "Import & replace",
        variant: "destructive",
        onConfirm: async () => {
          await importWorkspaceJson(text);
        },
      });
    } catch (err) {
      notify.error("Failed to read import file", String(err));
    }
  };

  const handleBackupDatabase = async () => {
    const path = await backupDatabase();
    if (path) {
      setLastBackupPath(path);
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
      className="m-auto w-full max-w-lg rounded-2xl border border-border bg-card text-card-foreground p-0 shadow-[var(--shadow-modal)] open:flex open:flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-6 py-4">
        <h1
          id={headingId}
          className="text-lg font-semibold tracking-tight text-foreground"
        >
          Settings
        </h1>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          title="Close (Esc)"
          aria-label="Close settings"
          className="size-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
        {/* 1. Theme selection */}
        <section className="space-y-2.5">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Appearance
            </h2>
            <p className="text-xs text-muted-foreground">
              Choose how Kanban looks or follow your operating system theme.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "system", label: "System", icon: Monitor },
                { id: "light", label: "Light", icon: Sun },
                { id: "dark", label: "Dark", icon: Moon },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const isSelected = settings.theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleThemeChange(id)}
                  className={cn(
                    "h-10 rounded-xl border px-3 text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors",
                    isSelected
                      ? "border-primary bg-secondary text-foreground shadow-[var(--shadow-control)]"
                      : "border-border bg-background/50 text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  )}
                >
                  <Icon className="size-4" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Default columns for new boards (Drag to reorder sequence) */}
        <section className="space-y-3 border-t border-border pt-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Default Columns for New Boards
              </h2>
              <p className="text-xs text-muted-foreground">
                Drag pills to rearrange the left-to-right column order for new
                boards.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetDefaultColumns}
              className="h-8 px-2.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <RotateCcw className="size-3.5" />
              Reset
            </button>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDefaultColumnsDragEnd}
          >
            <SortableContext
              items={settings.default_columns}
              strategy={rectSortingStrategy}
            >
              <div className="flex flex-wrap items-center gap-2">
                {settings.default_columns.map((colName, idx) => (
                  <SortableDefaultColumnPill
                    key={colName}
                    colName={colName}
                    index={idx}
                    onRemove={handleRemoveDefaultColumn}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddDefaultColumn();
                }
              }}
              placeholder="Add default column name..."
              className="flex-1 h-9 rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleAddDefaultColumn}
              className="h-9 px-3.5 text-xs font-medium"
            >
              <Plus className="size-4" />
              Add
            </Button>
          </div>
        </section>

        {/* 3. Data Export / Import & SQLite Backup */}
        <section className="space-y-3 border-t border-border pt-5">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Data & Backups
            </h2>
            <p className="text-xs text-muted-foreground">
              Export or restore your entire workspace as JSON, or create an
              atomic SQLite database snapshot.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleExportJson()}
              className="h-9 px-3.5 text-xs font-medium"
            >
              <Download className="size-4" />
              Export JSON
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-3.5 text-xs font-medium"
            >
              <Upload className="size-4" />
              Import JSON
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleImportFileChange(e)}
              className="hidden"
            />

            <Button
              type="button"
              variant="outline"
              onClick={() => void handleBackupDatabase()}
              className="h-9 px-3.5 text-xs font-medium"
            >
              <DatabaseBackup className="size-4" />
              Backup SQLite DB
            </Button>
          </div>

          {lastBackupPath && (
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground break-all select-text">
              Latest backup:{" "}
              <span className="font-mono text-foreground">{lastBackupPath}</span>
            </div>
          )}
        </section>

        {/* 4. Keyboard Shortcuts */}
        <section className="space-y-3 border-t border-border pt-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Keyboard Shortcuts
              </h2>
              <p className="text-xs text-muted-foreground">
                View all keyboard shortcuts and how to navigate the board
                hands-free.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                dialogRef.current?.close();
                setShortcutsModalOpen(true);
              }}
              className="h-9 px-3.5 text-xs font-medium shrink-0"
            >
              <Keyboard className="size-4" />
              View Keyboard Shortcuts
            </Button>
          </div>
        </section>
      </div>
    </dialog>
  );
}
