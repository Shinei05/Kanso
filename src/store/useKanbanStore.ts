import { create } from "zustand";
import type { BoardItem, CardItem, ColumnItem, Label } from "@/types/kanban";

const NOW = "2026-11-30T12:00:00.000Z";

const SEED_BOARDS: BoardItem[] = [
  {
    id: "board-personal",
    name: "Personal projects",
    position: 1.0,
    archived_at: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: "board-side-app",
    name: "Side project: app",
    position: 2.0,
    archived_at: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: "board-rust",
    name: "Learning Rust",
    position: 3.0,
    archived_at: null,
    created_at: NOW,
    updated_at: NOW,
  },
];

const SEED_LABELS: Record<string, Label> = {
  backend: {
    id: "lbl-backend",
    board_id: "board-personal",
    name: "backend",
    color: "zinc",
  },
  setup: {
    id: "lbl-setup",
    board_id: "board-personal",
    name: "setup",
    color: "zinc",
  },
  design: {
    id: "lbl-design",
    board_id: "board-personal",
    name: "design",
    color: "zinc",
  },
  frontend: {
    id: "lbl-frontend",
    board_id: "board-personal",
    name: "frontend",
    color: "zinc",
  },
  ux: {
    id: "lbl-ux",
    board_id: "board-personal",
    name: "ux",
    color: "zinc",
  },
  planning: {
    id: "lbl-planning",
    board_id: "board-personal",
    name: "planning",
    color: "zinc",
  },
};

const SEED_COLUMNS: ColumnItem[] = [
  // Personal projects columns (exact wireframe match)
  {
    id: "col-todo",
    board_id: "board-personal",
    name: "To Do",
    position: 1.0,
    wip_limit: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: "col-in-progress",
    board_id: "board-personal",
    name: "In Progress",
    position: 2.0,
    wip_limit: 3,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: "col-review",
    board_id: "board-personal",
    name: "Review",
    position: 3.0,
    wip_limit: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: "col-done",
    board_id: "board-personal",
    name: "Done",
    position: 4.0,
    wip_limit: null,
    created_at: NOW,
    updated_at: NOW,
  },
  // Side project: app columns
  {
    id: "col-side-todo",
    board_id: "board-side-app",
    name: "To Do",
    position: 1.0,
    wip_limit: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: "col-side-doing",
    board_id: "board-side-app",
    name: "In Progress",
    position: 2.0,
    wip_limit: 2,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: "col-side-done",
    board_id: "board-side-app",
    name: "Done",
    position: 3.0,
    wip_limit: null,
    created_at: NOW,
    updated_at: NOW,
  },
  // Learning Rust columns
  {
    id: "col-rust-todo",
    board_id: "board-rust",
    name: "To Do",
    position: 1.0,
    wip_limit: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: "col-rust-doing",
    board_id: "board-rust",
    name: "In Progress",
    position: 2.0,
    wip_limit: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: "col-rust-done",
    board_id: "board-rust",
    name: "Done",
    position: 3.0,
    wip_limit: null,
    created_at: NOW,
    updated_at: NOW,
  },
];

const SEED_CARDS: CardItem[] = [
  // To Do (3 cards)
  {
    id: "card-1",
    column_id: "col-todo",
    title: "Design the SQLite schema",
    description: "Define boards, columns, cards, labels, and checklist tables.",
    position: 1.0,
    due_at: "2026-12-02",
    due_label: "Due Dec 2",
    completed_at: null,
    archived_at: null,
    labels: [SEED_LABELS.backend],
    checklist_done: 0,
    checklist_total: 0,
    github_link: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: "card-2",
    column_id: "col-todo",
    title: "Set up Tauri + React scaffold",
    description: "Initialize Tauri v2 with React, TypeScript, Tailwind, and shadcn/ui.",
    position: 2.0,
    due_at: null,
    due_label: null,
    completed_at: null,
    archived_at: null,
    labels: [SEED_LABELS.setup],
    checklist_done: 0,
    checklist_total: 4,
    github_link: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: "card-3",
    column_id: "col-todo",
    title: "Pick app name and icon",
    description: "Choose a clean desktop icon for Windows, macOS, and Linux.",
    position: 3.0,
    due_at: null,
    due_label: null,
    completed_at: null,
    archived_at: null,
    labels: [SEED_LABELS.design],
    checklist_done: 0,
    checklist_total: 0,
    github_link: null,
    created_at: NOW,
    updated_at: NOW,
  },
  // In Progress (2 cards)
  {
    id: "card-4",
    column_id: "col-in-progress",
    title: "Drag-and-drop for cards",
    description:
      "Use dnd-kit. Reorder within a column and move across columns. Keep position math in Rust.",
    position: 1.0,
    due_at: null,
    due_label: null,
    completed_at: null,
    archived_at: null,
    labels: [SEED_LABELS.frontend],
    checklist_done: 2,
    checklist_total: 5,
    github_link: { text: "GitHub #12", state: "open" },
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: "card-5",
    column_id: "col-in-progress",
    title: "Card detail modal",
    description: "Modal showing markdown description, checklist, labels, and GitHub link.",
    position: 2.0,
    due_at: "2026-12-05",
    due_label: "Due Dec 5",
    completed_at: null,
    archived_at: null,
    labels: [SEED_LABELS.frontend],
    checklist_done: 0,
    checklist_total: 0,
    github_link: null,
    created_at: NOW,
    updated_at: NOW,
  },
  // Review (1 card)
  {
    id: "card-6",
    column_id: "col-review",
    title: "Keyboard shortcuts",
    description: "Add N for new card, Esc to close, Ctrl+K for command palette.",
    position: 1.0,
    due_at: null,
    due_label: null,
    completed_at: null,
    archived_at: null,
    labels: [SEED_LABELS.ux],
    checklist_done: 0,
    checklist_total: 0,
    github_link: { text: "PR #18 open", state: "open" },
    created_at: NOW,
    updated_at: NOW,
  },
  // Done (2 cards)
  {
    id: "card-7",
    column_id: "col-done",
    title: "Project scoping",
    description: "Write prompt.md and implementation-phases-path.md.",
    position: 1.0,
    due_at: null,
    due_label: null,
    completed_at: NOW,
    archived_at: null,
    labels: [SEED_LABELS.planning],
    checklist_done: 0,
    checklist_total: 0,
    github_link: null,
    created_at: NOW,
    updated_at: NOW,
  },
  {
    id: "card-8",
    column_id: "col-done",
    title: "Choose UI library",
    description: "Selected Tailwind CSS + shadcn/ui + lucide-react.",
    position: 2.0,
    due_at: null,
    due_label: null,
    completed_at: null,
    archived_at: null,
    labels: [SEED_LABELS.design],
    checklist_done: 0,
    checklist_total: 0,
    github_link: { text: "PR #9 merged", state: "merged" },
    created_at: NOW,
    updated_at: NOW,
  },
  // Side project seed card
  {
    id: "card-9",
    column_id: "col-side-todo",
    title: "Draft landing page wireframe",
    description: "",
    position: 1.0,
    due_at: null,
    due_label: null,
    completed_at: null,
    archived_at: null,
    labels: [],
    checklist_done: 0,
    checklist_total: 0,
    github_link: null,
    created_at: NOW,
    updated_at: NOW,
  },
  // Learning Rust seed card
  {
    id: "card-10",
    column_id: "col-rust-doing",
    title: "Read chapters on Ownership and Borrowing",
    description: "",
    position: 1.0,
    due_at: null,
    due_label: null,
    completed_at: null,
    archived_at: null,
    labels: [],
    checklist_done: 1,
    checklist_total: 3,
    github_link: null,
    created_at: NOW,
    updated_at: NOW,
  },
];

/**
 * Compute new REAL position for inserting at `toIndex` among sorted `neighbors`.
 * Mirrors the exact midpoint/top/bottom strategy we will implement in Rust in Phase 2.
 */
function computeInsertPosition(neighbors: { position: number }[], toIndex: number): {
  position: number;
  needsRenumber: boolean;
} {
  if (neighbors.length === 0) {
    return { position: 1.0, needsRenumber: false };
  }
  if (toIndex <= 0) {
    return { position: neighbors[0].position - 1.0, needsRenumber: false };
  }
  if (toIndex >= neighbors.length) {
    return {
      position: neighbors[neighbors.length - 1].position + 1.0,
      needsRenumber: false,
    };
  }
  const prev = neighbors[toIndex - 1].position;
  const next = neighbors[toIndex].position;
  const gap = next - prev;
  return {
    position: (prev + next) / 2.0,
    needsRenumber: Math.abs(gap) < 1e-6,
  };
}

interface KanbanState {
  boards: BoardItem[];
  columns: ColumnItem[];
  cards: CardItem[];
  activeBoardId: string;
  activeView: "board" | "due-this-week" | "archive";
  searchQuery: string;
  activeQuickAddColumnId: string | null;

  selectBoard: (boardId: string) => void;
  setActiveView: (view: "board" | "due-this-week" | "archive") => void;
  setSearchQuery: (query: string) => void;
  setActiveQuickAddColumnId: (columnId: string | null) => void;
  openQuickAddOnFirstColumn: () => void;

  createBoard: (name: string) => void;
  createColumn: (name: string) => void;
  renameColumn: (columnId: string, name: string) => void;
  deleteColumn: (columnId: string) => void;

  createCard: (columnId: string, title: string) => void;
  moveCard: (cardId: string, toColumnId: string, toIndex: number) => void;
}

export const useKanbanStore = create<KanbanState>((set, get) => ({
  boards: SEED_BOARDS,
  columns: SEED_COLUMNS,
  cards: SEED_CARDS,
  activeBoardId: "board-personal",
  activeView: "board",
  searchQuery: "",
  activeQuickAddColumnId: null,

  selectBoard: (boardId) =>
    set({
      activeBoardId: boardId,
      activeView: "board",
      activeQuickAddColumnId: null,
    }),

  setActiveView: (view) =>
    set({
      activeView: view,
      activeQuickAddColumnId: null,
    }),

  setSearchQuery: (query) => set({ searchQuery: query }),

  setActiveQuickAddColumnId: (columnId) =>
    set({ activeQuickAddColumnId: columnId }),

  openQuickAddOnFirstColumn: () => {
    const { columns, activeBoardId } = get();
    const boardCols = columns
      .filter((c) => c.board_id === activeBoardId)
      .sort((a, b) => a.position - b.position);
    if (boardCols.length > 0) {
      set({ activeQuickAddColumnId: boardCols[0].id });
    }
  },

  createBoard: (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    const boardId = crypto.randomUUID();

    set((state) => {
      const maxPos =
        state.boards.length > 0
          ? Math.max(...state.boards.map((b) => b.position))
          : 0;
      const newBoard: BoardItem = {
        id: boardId,
        name: trimmed,
        position: maxPos + 1.0,
        archived_at: null,
        created_at: now,
        updated_at: now,
      };

      const defaultColNames = ["To Do", "In Progress", "Review", "Done"];
      const newCols: ColumnItem[] = defaultColNames.map((colName, idx) => ({
        id: crypto.randomUUID(),
        board_id: boardId,
        name: colName,
        position: idx + 1.0,
        wip_limit: colName === "In Progress" ? 3 : null,
        created_at: now,
        updated_at: now,
      }));

      return {
        boards: [...state.boards, newBoard],
        columns: [...state.columns, ...newCols],
        activeBoardId: boardId,
        activeView: "board",
      };
    });
  },

  createColumn: (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();

    set((state) => {
      const boardCols = state.columns.filter(
        (c) => c.board_id === state.activeBoardId
      );
      const maxPos =
        boardCols.length > 0
          ? Math.max(...boardCols.map((c) => c.position))
          : 0;
      const newCol: ColumnItem = {
        id: crypto.randomUUID(),
        board_id: state.activeBoardId,
        name: trimmed,
        position: maxPos + 1.0,
        wip_limit: null,
        created_at: now,
        updated_at: now,
      };
      return { columns: [...state.columns, newCol] };
    });
  },

  renameColumn: (columnId, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    set((state) => ({
      columns: state.columns.map((col) =>
        col.id === columnId ? { ...col, name: trimmed, updated_at: now } : col
      ),
    }));
  },

  deleteColumn: (columnId) => {
    set((state) => ({
      columns: state.columns.filter((col) => col.id !== columnId),
      cards: state.cards.filter((card) => card.column_id !== columnId),
      activeQuickAddColumnId:
        state.activeQuickAddColumnId === columnId
          ? null
          : state.activeQuickAddColumnId,
    }));
  },

  createCard: (columnId, title) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();

    set((state) => {
      const colCards = state.cards
        .filter((c) => c.column_id === columnId && !c.archived_at)
        .sort((a, b) => a.position - b.position);
      const { position } = computeInsertPosition(colCards, colCards.length);

      const newCard: CardItem = {
        id: crypto.randomUUID(),
        column_id: columnId,
        title: trimmed,
        description: "",
        position,
        due_at: null,
        due_label: null,
        completed_at: null,
        archived_at: null,
        labels: [],
        checklist_done: 0,
        checklist_total: 0,
        github_link: null,
        created_at: now,
        updated_at: now,
      };

      return {
        cards: [...state.cards, newCard],
      };
    });
  },

  moveCard: (cardId, toColumnId, toIndex) => {
    const now = new Date().toISOString();

    set((state) => {
      const movingCard = state.cards.find((c) => c.id === cardId);
      if (!movingCard) return state;

      // Remaining cards in target column excluding the card being moved
      const targetCards = state.cards
        .filter(
          (c) => c.column_id === toColumnId && !c.archived_at && c.id !== cardId
        )
        .sort((a, b) => a.position - b.position);

      const clampedIndex = Math.max(0, Math.min(toIndex, targetCards.length));
      const { position, needsRenumber } = computeInsertPosition(
        targetCards,
        clampedIndex
      );

      if (!needsRenumber) {
        return {
          cards: state.cards.map((c) =>
            c.id === cardId
              ? {
                  ...c,
                  column_id: toColumnId,
                  position,
                  updated_at: now,
                }
              : c
          ),
        };
      }

      // Renumber target column if gap fell below 1e-6
      const reordered = [...targetCards];
      reordered.splice(clampedIndex, 0, {
        ...movingCard,
        column_id: toColumnId,
        updated_at: now,
      });
      const positionById = new Map<string, number>();
      reordered.forEach((c, idx) => {
        positionById.set(c.id, (idx + 1) * 1.0);
      });

      return {
        cards: state.cards.map((c) => {
          const newPos = positionById.get(c.id);
          if (newPos !== undefined) {
            return {
              ...c,
              column_id: toColumnId,
              position: newPos,
              updated_at: c.id === cardId ? now : c.updated_at,
            };
          }
          return c;
        }),
      };
    });
  },
}));
