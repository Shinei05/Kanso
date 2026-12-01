import { useEffect, useRef, useState } from "react";
import { Check, Command, Filter, X } from "lucide-react";
import {
  getLabelDotClass,
  type DueFilter,
} from "@/types/kanban";
import { useKanbanStore } from "@/store/useKanbanStore";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const DUE_FILTER_OPTIONS: { value: DueFilter; label: string }[] = [
  { value: "all", label: "All dates" },
  { value: "overdue", label: "Overdue" },
  { value: "due-soon", label: "Due soon (≤ 2 days)" },
  { value: "due-this-week", label: "Due this week (≤ 7 days)" },
  { value: "has-due", label: "Has a due date" },
  { value: "no-due", label: "No due date" },
];

export function BoardHeader() {
  const boards = useKanbanStore((s) => s.boards);
  const activeBoardId = useKanbanStore((s) => s.activeBoardId);
  const activeView = useKanbanStore((s) => s.activeView);
  const searchQuery = useKanbanStore((s) => s.searchQuery);
  const setSearchQuery = useKanbanStore((s) => s.setSearchQuery);
  const labels = useKanbanStore((s) => s.labels);
  const filterLabelIds = useKanbanStore((s) => s.filterLabelIds);
  const filterDue = useKanbanStore((s) => s.filterDue);
  const toggleFilterLabel = useKanbanStore((s) => s.toggleFilterLabel);
  const setFilterDue = useKanbanStore((s) => s.setFilterDue);
  const clearFilters = useKanbanStore((s) => s.clearFilters);
  const renameBoard = useKanbanStore((s) => s.renameBoard);
  const setCommandPaletteOpen = useKanbanStore((s) => s.setCommandPaletteOpen);
  const openQuickAddOnFirstColumn = useKanbanStore(
    (s) => s.openQuickAddOnFirstColumn
  );

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isRenamingTitle, setIsRenamingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState("");
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);

  const activeBoard = boards.find((b) => b.id === activeBoardId);

  const title =
    activeView === "due-this-week"
      ? "Due this week"
      : activeView === "archive"
      ? "Archive"
      : activeBoard?.name ?? "Board";

  const activeFilterCount =
    filterLabelIds.length + (filterDue !== "all" ? 1 : 0);

  // Close filter popover when clicking outside
  useEffect(() => {
    if (!isFilterOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        filterPopoverRef.current &&
        !filterPopoverRef.current.contains(e.target as Node)
      ) {
        setIsFilterOpen(false);
      }
    };
    window.addEventListener("mousedown", handlePointerDown);
    return () => window.removeEventListener("mousedown", handlePointerDown);
  }, [isFilterOpen]);

  const handleRenameTitleSubmit = () => {
    const trimmed = titleInput.trim();
    if (trimmed && activeBoard && trimmed !== activeBoard.name) {
      void renameBoard(activeBoard.id, trimmed);
    }
    setIsRenamingTitle(false);
  };

  return (
    <div className="h-16 shrink-0 border-b border-border px-6 flex items-center justify-between gap-4 select-none">
      {/* Left: Editable Board Title */}
      <div className="flex items-center gap-2 min-w-0">
        {activeView === "board" && isRenamingTitle ? (
          <input
            type="text"
            autoFocus
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleRenameTitleSubmit();
              } else if (e.key === "Escape") {
                setIsRenamingTitle(false);
              }
            }}
            onBlur={handleRenameTitleSubmit}
            aria-label="Board title"
            className="h-9 rounded-lg border border-input bg-background px-3 text-lg font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
          />
        ) : (
          <h1 className="text-lg font-semibold tracking-tight text-foreground truncate">
            {activeView === "board" && activeBoard ? (
              <button
                type="button"
                onClick={() => {
                  setTitleInput(activeBoard.name);
                  setIsRenamingTitle(true);
                }}
                title="Click to rename board"
                className="h-9 px-2 -ml-2 rounded-lg hover:bg-muted/60 transition-colors inline-flex items-center"
              >
                {title}
              </button>
            ) : (
              title
            )}
          </h1>
        )}
      </div>

      {/* Right: Search, Command Palette trigger, Filter dropdown, and + Add card */}
      <div className="flex items-center gap-2.5">
        <div className="relative flex items-center">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search cards..."
            aria-label="Search cards"
            className="h-9 w-52 rounded-lg border border-input bg-background pl-3.5 pr-8 text-sm text-foreground shadow-[var(--shadow-control)] placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              title="Clear search"
              aria-label="Clear search"
              className="absolute right-1.5 size-6 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => setCommandPaletteOpen(true)}
          title="Open Command Palette (Ctrl+K)"
          className="h-9 px-3 text-xs font-normal text-muted-foreground"
        >
          <Command className="size-3.5" />
          <span>Ctrl+K</span>
        </Button>

        {/* Filter Popover Trigger & Panel */}
        <div ref={filterPopoverRef} className="relative">
          <Button
            type="button"
            variant={activeFilterCount > 0 ? "secondary" : "outline"}
            onClick={() => setIsFilterOpen((v) => !v)}
            className={cn(
              "h-9 px-3.5 text-xs font-normal",
              activeFilterCount > 0
                ? "text-foreground font-medium"
                : "text-muted-foreground"
            )}
          >
            <Filter className="size-3.5" />
            <span>
              {activeFilterCount > 0
                ? `Filter (${activeFilterCount})`
                : "Filter: labels, due"}
            </span>
          </Button>

          {isFilterOpen && (
            <div className="absolute right-0 top-11 z-40 w-64 rounded-xl border border-border bg-popover text-popover-foreground p-3.5 shadow-xl space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  Filter cards
                </span>
                {(activeFilterCount > 0 || searchQuery.trim()) && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="h-7 px-2.5 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  >
                    Reset all
                  </button>
                )}
              </div>

              {/* Due date filter */}
              <div className="space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
                  Due Date
                </div>
                <div className="space-y-0.5">
                  {DUE_FILTER_OPTIONS.map((opt) => {
                    const isSelected = filterDue === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setFilterDue(opt.value)}
                        className={cn(
                          "w-full h-8 px-2.5 rounded-lg text-xs flex items-center justify-between transition-colors",
                          isSelected
                            ? "bg-secondary text-foreground font-medium"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                        )}
                      >
                        <span>{opt.label}</span>
                        {isSelected && (
                          <Check className="size-3.5 text-emerald-500" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Labels filter */}
              <div className="space-y-1 border-t border-border pt-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
                  Labels
                </div>
                {labels.length === 0 ? (
                  <p className="text-xs text-muted-foreground px-1 py-1">
                    No labels on this board.
                  </p>
                ) : (
                  <div className="space-y-0.5 max-h-40 overflow-y-auto">
                    {labels.map((lbl) => {
                      const isChecked = filterLabelIds.includes(lbl.id);
                      return (
                        <button
                          key={lbl.id}
                          type="button"
                          onClick={() => toggleFilterLabel(lbl.id)}
                          className={cn(
                            "w-full h-8 px-2.5 rounded-lg text-xs flex items-center justify-between transition-colors",
                            isChecked
                              ? "bg-secondary text-foreground font-medium"
                              : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                          )}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span
                              className={cn(
                                "size-2.5 rounded-full shrink-0",
                                getLabelDotClass(lbl.color)
                              )}
                            />
                            <span className="truncate">{lbl.name}</span>
                          </span>
                          {isChecked && (
                            <Check className="size-3.5 text-emerald-500 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {activeView === "board" && (
          <Button
            type="button"
            onClick={openQuickAddOnFirstColumn}
            className="h-9 px-3.5 text-xs font-medium"
          >
            + Add card (N)
          </Button>
        )}
      </div>
    </div>
  );
}
