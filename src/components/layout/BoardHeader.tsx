import { useKanbanStore } from "@/store/useKanbanStore";
import { Button } from "@/components/ui/button";

export function BoardHeader() {
  const boards = useKanbanStore((s) => s.boards);
  const activeBoardId = useKanbanStore((s) => s.activeBoardId);
  const activeView = useKanbanStore((s) => s.activeView);
  const searchQuery = useKanbanStore((s) => s.searchQuery);
  const setSearchQuery = useKanbanStore((s) => s.setSearchQuery);
  const openQuickAddOnFirstColumn = useKanbanStore(
    (s) => s.openQuickAddOnFirstColumn
  );

  const activeBoard = boards.find((b) => b.id === activeBoardId);

  const title =
    activeView === "due-this-week"
      ? "Due this week"
      : activeView === "archive"
      ? "Archive"
      : activeBoard?.name ?? "Board";

  return (
    <div className="h-14 shrink-0 border-b border-border px-5 flex items-center justify-between gap-4 select-none">
      <h1 className="text-base font-semibold tracking-tight text-foreground truncate">
        {title}
      </h1>

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search (Ctrl+K)"
          className="h-8 w-44 rounded-md border border-input bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring select-text"
        />

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 text-xs font-normal text-muted-foreground"
        >
          Filter: labels, due
        </Button>

        {activeView === "board" && (
          <Button
            type="button"
            size="sm"
            onClick={openQuickAddOnFirstColumn}
            className="h-8 text-xs font-medium"
          >
            + Add card (N)
          </Button>
        )}
      </div>
    </div>
  );
}
