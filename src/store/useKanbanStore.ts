import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { notify } from "@/lib/notify";
import type {
  AppSettings,
  BoardDetails,
  BoardItem,
  Card,
  CardItem,
  ChecklistItem,
  ColumnItem,
  DueFilter,
  DueStatus,
  Label,
  WorkspaceExport,
} from "@/types/kanban";

const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  default_columns: ["To Do", "In Progress", "Review", "Done"],
  last_board_id: null,
};

export interface ConfirmDialogConfig {
  title: string;
  description: string;
  confirmLabel: string;
  variant?: "destructive" | "warning";
  onConfirm: () => void | Promise<void>;
}

function formatErrorMessage(err: unknown): string {
  if (typeof err === "object" && err !== null && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  if (err instanceof Error) {
    return err.message;
  }
  return String(err);
}

/**
 * Parse a YYYY-MM-DD or ISO date string at local midnight and compute
 * its human-readable label ("Due Dec 2") and urgency ("overdue" | "due-soon" | "upcoming").
 */
function computeDueInfo(
  dueAt: string | null,
  completedAt: string | null
): {
  due_label: string | null;
  due_status: DueStatus;
} {
  if (!dueAt) {
    return { due_label: null, due_status: null };
  }

  // Parse YYYY-MM-DD safely in local timezone
  const datePart = dueAt.slice(0, 10);
  const [y, m, d] = datePart.split("-").map(Number);
  const dueDate =
    y && m && d ? new Date(y, m - 1, d) : new Date(dueAt);

  if (Number.isNaN(dueDate.getTime())) {
    return { due_label: `Due ${dueAt}`, due_status: null };
  }

  const formatted = dueDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

  if (completedAt) {
    return { due_label: `Due ${formatted}`, due_status: "upcoming" };
  }

  const now = new Date();
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const diffDays = Math.round(
    (dueDate.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays < 0) {
    return { due_label: `Overdue · ${formatted}`, due_status: "overdue" };
  }
  if (diffDays === 0) {
    return { due_label: `Due today · ${formatted}`, due_status: "due-soon" };
  }
  if (diffDays <= 2) {
    return { due_label: `Due ${formatted}`, due_status: "due-soon" };
  }
  return { due_label: `Due ${formatted}`, due_status: "upcoming" };
}

function enrichCard(card: Card): CardItem {
  const { due_label, due_status } = computeDueInfo(
    card.due_at,
    card.completed_at
  );
  return {
    ...card,
    checklist_items: card.checklist_items ?? [],
    due_label,
    due_status,
  };
}

export function isDueWithinDays(dueAt: string | null, maxDays: number): boolean {
  if (!dueAt) return false;
  const datePart = dueAt.slice(0, 10);
  const [y, m, d] = datePart.split("-").map(Number);
  const dueDate = y && m && d ? new Date(y, m - 1, d) : new Date(dueAt);
  if (Number.isNaN(dueDate.getTime())) return false;

  const now = new Date();
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const diffDays = Math.round(
    (dueDate.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
  );
  return diffDays <= maxDays;
}

export function cardMatchesBoardFilters(
  card: CardItem,
  opts: {
    searchQuery: string;
    searchMatchedCardIds: string[] | null;
    filterLabelIds: string[];
    filterDue: DueFilter;
  }
): boolean {
  const q = opts.searchQuery.trim().toLowerCase();
  if (q) {
    if (opts.searchMatchedCardIds !== null) {
      if (!opts.searchMatchedCardIds.includes(card.id)) return false;
    } else {
      const matchesText =
        card.title.toLowerCase().includes(q) ||
        card.description.toLowerCase().includes(q) ||
        card.labels.some((l) => l.name.toLowerCase().includes(q));
      if (!matchesText) return false;
    }
  }

  if (opts.filterLabelIds.length > 0) {
    const hasLabel = card.labels.some((l) =>
      opts.filterLabelIds.includes(l.id)
    );
    if (!hasLabel) return false;
  }

  switch (opts.filterDue) {
    case "overdue":
      if (card.completed_at || card.due_status !== "overdue") return false;
      break;
    case "due-soon":
      if (
        card.completed_at ||
        (card.due_status !== "due-soon" && card.due_status !== "overdue")
      )
        return false;
      break;
    case "due-this-week":
      if (!isDueWithinDays(card.due_at, 7)) return false;
      break;
    case "has-due":
      if (!card.due_at) return false;
      break;
    case "no-due":
      if (card.due_at !== null) return false;
      break;
    case "all":
    default:
      break;
  }

  return true;
}

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

const BROWSER_SEED_NOW = "2026-11-30T12:00:00.000Z";

function getBrowserSeedState(): {
  boards: BoardItem[];
  columns: ColumnItem[];
  cards: CardItem[];
  labels: Label[];
} {
  const boards: BoardItem[] = [
    {
      id: "board-personal",
      name: "Personal projects",
      position: 1,
      archived_at: null,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
    {
      id: "board-side-app",
      name: "Side project: app",
      position: 2,
      archived_at: null,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
    {
      id: "board-rust",
      name: "Learning Rust",
      position: 3,
      archived_at: null,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
  ];

  const labels: Label[] = [
    { id: "lbl-backend", board_id: "board-personal", name: "backend", color: "blue" },
    { id: "lbl-setup", board_id: "board-personal", name: "setup", color: "zinc" },
    { id: "lbl-design", board_id: "board-personal", name: "design", color: "violet" },
    { id: "lbl-frontend", board_id: "board-personal", name: "frontend", color: "emerald" },
    { id: "lbl-ux", board_id: "board-personal", name: "ux", color: "amber" },
    { id: "lbl-planning", board_id: "board-personal", name: "planning", color: "rose" },
  ];

  const columns: ColumnItem[] = [
    {
      id: "col-todo",
      board_id: "board-personal",
      name: "To Do",
      position: 1,
      wip_limit: null,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
    {
      id: "col-in-progress",
      board_id: "board-personal",
      name: "In Progress",
      position: 2,
      wip_limit: 3,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
    {
      id: "col-review",
      board_id: "board-personal",
      name: "Review",
      position: 3,
      wip_limit: null,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
    {
      id: "col-done",
      board_id: "board-personal",
      name: "Done",
      position: 4,
      wip_limit: null,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
  ];

  const rawCards: Card[] = [
    {
      id: "card-1",
      column_id: "col-todo",
      title: "Design the SQLite schema",
      description: "Define boards, columns, cards, labels, and checklist tables.",
      position: 1,
      due_at: "2026-12-02",
      completed_at: null,
      archived_at: null,
      labels: [labels[0]],
      checklist_items: [],
      checklist_done: 0,
      checklist_total: 0,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
    {
      id: "card-2",
      column_id: "col-todo",
      title: "Set up Tauri + React scaffold",
      description: "Initialize Tauri v2 with React, TypeScript, Tailwind, and shadcn/ui.",
      position: 2,
      due_at: null,
      completed_at: null,
      archived_at: null,
      labels: [labels[1]],
      checklist_items: [
        { id: "ci-1", card_id: "card-2", text: "Install Rust toolchain", done: false, position: 1 },
        { id: "ci-2", card_id: "card-2", text: "Scaffold Tauri v2 app", done: false, position: 2 },
        { id: "ci-3", card_id: "card-2", text: "Configure Tailwind CSS", done: false, position: 3 },
        { id: "ci-4", card_id: "card-2", text: "Add shadcn/ui components", done: false, position: 4 },
      ],
      checklist_done: 0,
      checklist_total: 4,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
    {
      id: "card-3",
      column_id: "col-todo",
      title: "Pick app name and icon",
      description: "Choose a clean desktop icon for Windows, macOS, and Linux.",
      position: 3,
      due_at: null,
      completed_at: null,
      archived_at: null,
      labels: [labels[2]],
      checklist_items: [],
      checklist_done: 0,
      checklist_total: 0,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
    {
      id: "card-4",
      column_id: "col-in-progress",
      title: "Drag-and-drop for cards",
      description: "Use **dnd-kit**. Reorder within a column and move across columns. Keep position math in Rust.",
      position: 1,
      due_at: null,
      completed_at: null,
      archived_at: null,
      labels: [labels[3]],
      checklist_items: [
        { id: "ci-5", card_id: "card-4", text: "Pointer sensor", done: true, position: 1 },
        { id: "ci-6", card_id: "card-4", text: "Sortable columns", done: true, position: 2 },
        { id: "ci-7", card_id: "card-4", text: "Cross-column move", done: false, position: 3 },
        { id: "ci-8", card_id: "card-4", text: "Keyboard support", done: false, position: 4 },
        { id: "ci-9", card_id: "card-4", text: "Persist via move_card command", done: false, position: 5 },
      ],
      checklist_done: 2,
      checklist_total: 5,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
    {
      id: "card-5",
      column_id: "col-in-progress",
      title: "Card detail modal",
      description: "Modal showing **markdown** description, checklist, labels, and GitHub link.",
      position: 2,
      due_at: "2026-12-05",
      completed_at: null,
      archived_at: null,
      labels: [labels[3]],
      checklist_items: [
        { id: "ci-10", card_id: "card-5", text: "Render markdown in preview", done: true, position: 1 },
        { id: "ci-11", card_id: "card-5", text: "Keyboard-friendly checklist", done: false, position: 2 },
      ],
      checklist_done: 1,
      checklist_total: 2,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
    {
      id: "card-6",
      column_id: "col-review",
      title: "Keyboard shortcuts",
      description: "Add N for new card, Esc to close, Ctrl+K for command palette.",
      position: 1,
      due_at: null,
      completed_at: null,
      archived_at: null,
      labels: [labels[4]],
      checklist_items: [],
      checklist_done: 0,
      checklist_total: 0,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
    {
      id: "card-7",
      column_id: "col-done",
      title: "Project scoping",
      description: "Write prompt.md and implementation-phases-path.md.",
      position: 1,
      due_at: null,
      completed_at: BROWSER_SEED_NOW,
      archived_at: null,
      labels: [labels[5]],
      checklist_items: [],
      checklist_done: 0,
      checklist_total: 0,
      created_at: BROWSER_SEED_NOW,
      updated_at: BROWSER_SEED_NOW,
    },
  ];

  return {
    boards,
    columns,
    cards: rawCards.map(enrichCard),
    labels,
  };
}

/**
 * Client-side optimistic position math (mirrors `repo::compute_insert_position` in Rust).
 */
function computeOptimisticPosition(
  neighbors: { position: number }[],
  toIndex: number
): {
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
  const gap = Math.abs(next - prev);
  return {
    position: (prev + next) / 2.0,
    needsRenumber: gap < 1e-6,
  };
}

function applyOptimisticCardMove(
  cards: CardItem[],
  cardId: string,
  toColumnId: string,
  toIndex: number
): CardItem[] {
  const movingCard = cards.find((c) => c.id === cardId);
  if (!movingCard) return cards;

  const now = new Date().toISOString();
  const targetCards = cards
    .filter(
      (c) => c.column_id === toColumnId && !c.archived_at && c.id !== cardId
    )
    .sort((a, b) => a.position - b.position);

  const clampedIndex = Math.max(0, Math.min(toIndex, targetCards.length));
  const { position, needsRenumber } = computeOptimisticPosition(
    targetCards,
    clampedIndex
  );

  if (!needsRenumber) {
    return cards.map((c) =>
      c.id === cardId
        ? {
            ...c,
            column_id: toColumnId,
            position,
            updated_at: now,
          }
        : c
    );
  }

  const reordered = [...targetCards];
  reordered.splice(clampedIndex, 0, {
    ...movingCard,
    column_id: toColumnId,
    updated_at: now,
  });

  const posById = new Map<string, number>();
  reordered.forEach((c, idx) => {
    posById.set(c.id, (idx + 1) * 1.0);
  });

  return cards.map((c) => {
    const newPos = posById.get(c.id);
    if (newPos !== undefined) {
      return {
        ...c,
        column_id: toColumnId,
        position: newPos,
        updated_at: c.id === cardId ? now : c.updated_at,
      };
    }
    return c;
  });
}

interface KanbanState {
  boards: BoardItem[];
  archivedBoards: BoardItem[];
  columns: ColumnItem[];
  cards: CardItem[];
  archivedCards: CardItem[];
  labels: Label[];
  activeBoardId: string;
  activeView: "board" | "due-this-week" | "archive";
  searchQuery: string;
  searchMatchedCardIds: string[] | null;
  filterLabelIds: string[];
  filterDue: DueFilter;
  activeQuickAddColumnId: string | null;
  selectedCardId: string | null;
  focusedCardId: string | null;
  isCommandPaletteOpen: boolean;
  isSettingsOpen: boolean;
  isShortcutsModalOpen: boolean;
  confirmDialog: ConfirmDialogConfig | null;
  settings: AppSettings;
  isLoading: boolean;
  dragSnapshotCards: CardItem[] | null;

  pushErrorToast: (err: unknown, title?: string) => void;
  requestConfirm: (config: ConfirmDialogConfig) => void;
  closeConfirm: () => void;

  initialize: () => Promise<void>;
  selectBoard: (boardId: string) => Promise<void>;
  setActiveView: (view: "board" | "due-this-week" | "archive") => void;
  setSearchQuery: (query: string) => void;
  toggleFilterLabel: (labelId: string) => void;
  setFilterDue: (due: DueFilter) => void;
  clearFilters: () => void;
  setActiveQuickAddColumnId: (columnId: string | null) => void;
  setSelectedCardId: (cardId: string | null) => void;
  setFocusedCardId: (cardId: string | null) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setShortcutsModalOpen: (open: boolean) => void;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  exportWorkspaceJson: () => Promise<string | null>;
  importWorkspaceJson: (jsonStr: string) => Promise<boolean>;
  backupDatabase: () => Promise<string | null>;
  moveCardFocus: (direction: "up" | "down" | "left" | "right") => void;
  openQuickAddOnFirstColumn: () => void;

  createBoard: (name: string) => Promise<void>;
  renameBoard: (boardId: string, name: string) => Promise<void>;
  archiveBoard: (boardId: string) => Promise<void>;
  restoreBoard: (boardId: string) => Promise<void>;
  deleteBoard: (boardId: string) => Promise<void>;

  createColumn: (name: string) => Promise<void>;
  renameColumn: (columnId: string, name: string) => Promise<void>;
  setWipLimit: (columnId: string, wipLimit: number | null) => Promise<void>;
  moveColumn: (columnId: string, newIndex: number) => Promise<void>;
  deleteColumn: (columnId: string) => Promise<void>;

  createCard: (columnId: string, title: string) => Promise<void>;
  updateCard: (
    cardId: string,
    payload: { title: string; description: string; due_at: string | null }
  ) => Promise<void>;
  toggleComplete: (cardId: string) => Promise<void>;
  beginCardDrag: () => void;
  previewMoveCard: (cardId: string, toColumnId: string, toIndex: number) => void;
  commitMoveCard: (
    cardId: string,
    toColumnId: string,
    toIndex: number
  ) => Promise<void>;
  archiveCard: (cardId: string) => Promise<void>;
  restoreCard: (cardId: string) => Promise<void>;
  deleteCard: (cardId: string) => Promise<void>;

  createLabel: (name: string, color: string) => Promise<Label | null>;
  deleteLabel: (labelId: string) => Promise<void>;
  setCardLabels: (cardId: string, labelIds: string[]) => Promise<void>;

  addChecklistItem: (cardId: string, text: string) => Promise<void>;
  toggleChecklistItem: (cardId: string, itemId: string) => Promise<void>;
  deleteChecklistItem: (cardId: string, itemId: string) => Promise<void>;
  moveChecklistItem: (
    cardId: string,
    itemId: string,
    toIndex: number
  ) => Promise<void>;
}

export const useKanbanStore = create<KanbanState>((set, get) => ({
  boards: [],
  archivedBoards: [],
  columns: [],
  cards: [],
  archivedCards: [],
  labels: [],
  activeBoardId: "",
  activeView: "board",
  searchQuery: "",
  searchMatchedCardIds: null,
  filterLabelIds: [],
  filterDue: "all",
  activeQuickAddColumnId: null,
  selectedCardId: null,
  focusedCardId: null,
  isCommandPaletteOpen: false,
  isSettingsOpen: false,
  isShortcutsModalOpen: false,
  confirmDialog: null,
  settings: DEFAULT_SETTINGS,
  isLoading: true,
  dragSnapshotCards: null,

  pushErrorToast: (err, title = "Action failed") => {
    notify.error(title, formatErrorMessage(err));
  },

  requestConfirm: (config) => set({ confirmDialog: config }),

  closeConfirm: () => set({ confirmDialog: null }),

  initialize: async () => {
    set({ isLoading: true });
    if (!isTauriRuntime()) {
      const seed = getBrowserSeedState();
      set({
        boards: seed.boards,
        archivedBoards: [],
        activeBoardId: seed.boards[0].id,
        columns: seed.columns,
        cards: seed.cards,
        archivedCards: [],
        labels: seed.labels,
        settings: DEFAULT_SETTINGS,
        isLoading: false,
      });
      return;
    }
    try {
      const [boards, archivedBoards, settings] = await Promise.all([
        invoke<BoardItem[]>("list_boards"),
        invoke<BoardItem[]>("list_archived_boards").catch(() => []),
        invoke<AppSettings>("get_settings").catch(() => DEFAULT_SETTINGS),
      ]);

      if (boards.length === 0) {
        set({
          boards: [],
          archivedBoards,
          columns: [],
          cards: [],
          archivedCards: [],
          labels: [],
          settings,
          isLoading: false,
        });
        return;
      }

      const rememberedBoard =
        settings.last_board_id &&
        boards.some((b) => b.id === settings.last_board_id)
          ? settings.last_board_id
          : boards[0].id;

      const details = await invoke<BoardDetails>("get_board", {
        boardId: rememberedBoard,
      });

      set({
        boards,
        archivedBoards,
        activeBoardId: rememberedBoard,
        columns: details.columns,
        cards: details.cards.map(enrichCard),
        archivedCards: (details.archived_cards ?? []).map(enrichCard),
        labels: details.labels,
        settings,
        isLoading: false,
      });
    } catch (err) {
      set({ isLoading: false });
      get().pushErrorToast(err);
    }
  },

  selectBoard: async (boardId) => {
    const nextSettings: AppSettings = {
      ...get().settings,
      last_board_id: boardId,
    };

    if (!isTauriRuntime()) {
      set({
        activeBoardId: boardId,
        activeView: "board",
        activeQuickAddColumnId: null,
        selectedCardId: null,
        focusedCardId: null,
        filterLabelIds: [],
        searchMatchedCardIds: null,
        settings: nextSettings,
      });
      return;
    }

    try {
      const [details] = await Promise.all([
        invoke<BoardDetails>("get_board", { boardId }),
        invoke<AppSettings>("save_settings", { settings: nextSettings }).catch(
          () => null
        ),
      ]);
      // Update activeBoardId and its columns/cards atomically in a single state commit so there is zero empty-board flash
      set({
        activeBoardId: boardId,
        activeView: "board",
        activeQuickAddColumnId: null,
        selectedCardId: null,
        focusedCardId: null,
        filterLabelIds: [],
        searchMatchedCardIds: null,
        settings: nextSettings,
        columns: details.columns,
        cards: details.cards.map(enrichCard),
        archivedCards: (details.archived_cards ?? []).map(enrichCard),
        labels: details.labels,
      });
    } catch (err) {
      get().pushErrorToast(err);
    }
  },

  setActiveView: (view) =>
    set({
      activeView: view,
      activeQuickAddColumnId: null,
    }),

  setSearchQuery: (query) => {
    set({ searchQuery: query });
    const trimmed = query.trim();
    if (!trimmed || !isTauriRuntime()) {
      set({ searchMatchedCardIds: null });
      return;
    }
    const boardId = get().activeBoardId;
    if (!boardId) return;
    void invoke<Card[]>("search_cards", { boardId, query: trimmed })
      .then((results) => {
        if (get().searchQuery.trim() === trimmed) {
          set({ searchMatchedCardIds: results.map((r) => r.id) });
        }
      })
      .catch(() => {
        set({ searchMatchedCardIds: null });
      });
  },

  toggleFilterLabel: (labelId) =>
    set((state) => ({
      filterLabelIds: state.filterLabelIds.includes(labelId)
        ? state.filterLabelIds.filter((id) => id !== labelId)
        : [...state.filterLabelIds, labelId],
    })),

  setFilterDue: (due) => set({ filterDue: due }),

  clearFilters: () =>
    set({
      filterLabelIds: [],
      filterDue: "all",
      searchQuery: "",
      searchMatchedCardIds: null,
    }),

  setActiveQuickAddColumnId: (columnId) =>
    set({ activeQuickAddColumnId: columnId }),

  setSelectedCardId: (cardId) => set({ selectedCardId: cardId }),

  setFocusedCardId: (cardId) => set({ focusedCardId: cardId }),

  setCommandPaletteOpen: (open) => set({ isCommandPaletteOpen: open }),

  setSettingsOpen: (open) => set({ isSettingsOpen: open }),

  setShortcutsModalOpen: (open) => set({ isShortcutsModalOpen: open }),

  updateSettings: async (partial) => {
    const prevSettings = get().settings;
    const nextSettings: AppSettings = {
      ...prevSettings,
      ...partial,
    };

    // No-op guard: do not save or fire toast if settings are unchanged
    const isUnchanged =
      nextSettings.theme === prevSettings.theme &&
      nextSettings.last_board_id === prevSettings.last_board_id &&
      JSON.stringify(nextSettings.default_columns) ===
        JSON.stringify(prevSettings.default_columns);
    if (isUnchanged) {
      return;
    }

    set({ settings: nextSettings });

    if (!isTauriRuntime()) {
      notify.success(
        "Settings saved",
        "Your workspace preferences have been updated."
      );
      return;
    }

    try {
      const saved = await invoke<AppSettings>("save_settings", {
        settings: nextSettings,
      });
      set({ settings: saved });
      notify.success(
        "Settings saved",
        "Your workspace preferences have been updated."
      );
    } catch (err) {
      set({ settings: prevSettings });
      get().pushErrorToast(err, "Failed to save settings");
    }
  },

  exportWorkspaceJson: async () => {
    if (!isTauriRuntime()) {
      const state = get();
      const payload: WorkspaceExport = {
        version: "1.0",
        exported_at: new Date().toISOString(),
        settings: state.settings,
        boards: state.boards,
        columns: state.columns,
        cards: [...state.cards, ...state.archivedCards],
        labels: state.labels,
      };
      return JSON.stringify(payload, null, 2);
    }

    try {
      return await invoke<string>("export_workspace_json");
    } catch (err) {
      get().pushErrorToast(err, "Export failed");
      return null;
    }
  },

  importWorkspaceJson: async (jsonStr) => {
    if (!isTauriRuntime()) {
      try {
        const parsed = JSON.parse(jsonStr) as WorkspaceExport;
        if (!parsed.boards || parsed.boards.length === 0) {
          throw new Error("Import file must contain at least one board");
        }
        const firstId = parsed.boards[0].id;
        set({
          boards: parsed.boards,
          activeBoardId: firstId,
          columns: parsed.columns ?? [],
          cards: (parsed.cards ?? [])
            .filter((c) => !c.archived_at)
            .map(enrichCard),
          archivedCards: (parsed.cards ?? [])
            .filter((c) => Boolean(c.archived_at))
            .map(enrichCard),
          labels: parsed.labels ?? [],
          settings: parsed.settings ?? DEFAULT_SETTINGS,
        });
        notify.success(
          "Workspace imported",
          `Restored ${parsed.boards.length} board(s) from JSON backup.`
        );
        return true;
      } catch (err) {
        get().pushErrorToast(err, "Import failed");
        return false;
      }
    }

    try {
      await invoke("import_workspace_json", { jsonStr });
      await get().initialize();
      notify.success(
        "Workspace imported",
        "Your boards, columns, and cards have been restored."
      );
      return true;
    } catch (err) {
      get().pushErrorToast(err, "Import failed");
      return false;
    }
  },

  backupDatabase: async () => {
    if (!isTauriRuntime()) {
      notify.info(
        "Desktop feature",
        "SQLite file backup runs in the native Tauri desktop app."
      );
      return null;
    }
    try {
      const backupPath = await invoke<string>("backup_database");
      notify.success(
        "Database backup created",
        `Saved SQLite snapshot to ${backupPath}`
      );
      return backupPath;
    } catch (err) {
      get().pushErrorToast(err, "Database backup failed");
      return null;
    }
  },

  moveCardFocus: (direction) => {
    const state = get();
    const boardCols = state.columns
      .filter((col) => col.board_id === state.activeBoardId)
      .sort((a, b) => a.position - b.position);

    const nonEmptyCols: CardItem[][] = [];
    for (const col of boardCols) {
      const colCards = state.cards
        .filter(
          (c) =>
            c.column_id === col.id &&
            c.archived_at === null &&
            cardMatchesBoardFilters(c, {
              searchQuery: state.searchQuery,
              searchMatchedCardIds: state.searchMatchedCardIds,
              filterLabelIds: state.filterLabelIds,
              filterDue: state.filterDue,
            })
        )
        .sort((a, b) => a.position - b.position);
      if (colCards.length > 0) {
        nonEmptyCols.push(colCards);
      }
    }

    if (nonEmptyCols.length === 0) {
      set({ focusedCardId: null });
      return;
    }

    let currentColIdx = -1;
    let currentCardIdx = -1;
    if (state.focusedCardId) {
      for (let ci = 0; ci < nonEmptyCols.length; ci++) {
        const idx = nonEmptyCols[ci].findIndex(
          (c) => c.id === state.focusedCardId
        );
        if (idx >= 0) {
          currentColIdx = ci;
          currentCardIdx = idx;
          break;
        }
      }
    }

    if (currentColIdx === -1) {
      set({ focusedCardId: nonEmptyCols[0][0].id });
      return;
    }

    if (direction === "up") {
      const nextRow = Math.max(0, currentCardIdx - 1);
      set({ focusedCardId: nonEmptyCols[currentColIdx][nextRow].id });
    } else if (direction === "down") {
      const colList = nonEmptyCols[currentColIdx];
      const nextRow = Math.min(colList.length - 1, currentCardIdx + 1);
      set({ focusedCardId: colList[nextRow].id });
    } else if (direction === "left") {
      const nextColIdx = Math.max(0, currentColIdx - 1);
      const targetCol = nonEmptyCols[nextColIdx];
      const clampedRow = Math.min(targetCol.length - 1, currentCardIdx);
      set({ focusedCardId: targetCol[clampedRow].id });
    } else if (direction === "right") {
      const nextColIdx = Math.min(nonEmptyCols.length - 1, currentColIdx + 1);
      const targetCol = nonEmptyCols[nextColIdx];
      const clampedRow = Math.min(targetCol.length - 1, currentCardIdx);
      set({ focusedCardId: targetCol[clampedRow].id });
    }
  },

  openQuickAddOnFirstColumn: () => {
    const { columns, activeBoardId } = get();
    const boardCols = columns
      .filter((c) => c.board_id === activeBoardId)
      .sort((a, b) => a.position - b.position);
    if (boardCols.length > 0) {
      set({ activeQuickAddColumnId: boardCols[0].id });
    }
  },

  createBoard: async (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    if (!isTauriRuntime()) {
      const now = new Date().toISOString();
      const boardId = crypto.randomUUID();
      const colNames =
        get().settings.default_columns.length > 0
          ? get().settings.default_columns
          : DEFAULT_SETTINGS.default_columns;
      const newCols: ColumnItem[] = colNames.map((colName, idx) => ({
        id: crypto.randomUUID(),
        board_id: boardId,
        name: colName,
        position: idx + 1,
        wip_limit: colName.toLowerCase() === "in progress" ? 3 : null,
        created_at: now,
        updated_at: now,
      }));
      set((state) => ({
        boards: [
          ...state.boards,
          {
            id: boardId,
            name: trimmed,
            position: state.boards.length + 1,
            archived_at: null,
            created_at: now,
            updated_at: now,
          },
        ],
        columns: [...state.columns, ...newCols],
        activeBoardId: boardId,
        activeView: "board",
      }));
      return;
    }

    try {
      const created = await invoke<BoardItem>("create_board", { name: trimmed });
      const details = await invoke<BoardDetails>("get_board", {
        boardId: created.id,
      });
      const nextSettings: AppSettings = {
        ...get().settings,
        last_board_id: created.id,
      };
      void invoke<AppSettings>("save_settings", {
        settings: nextSettings,
      }).catch(() => null);

      set((state) => ({
        boards: [...state.boards, created],
        activeBoardId: created.id,
        activeView: "board",
        columns: details.columns,
        cards: details.cards.map(enrichCard),
        archivedCards: (details.archived_cards ?? []).map(enrichCard),
        labels: details.labels,
        activeQuickAddColumnId: null,
        selectedCardId: null,
        settings: nextSettings,
      }));
      notify.success("Board created", `Switched to "${created.name}".`);
    } catch (err) {
      get().pushErrorToast(err, "Failed to create board");
    }
  },

  renameBoard: async (boardId, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const prevBoards = get().boards;
    const existing = prevBoards.find((b) => b.id === boardId);
    if (!existing || existing.name === trimmed) return;

    set((state) => ({
      boards: state.boards.map((b) =>
        b.id === boardId ? { ...b, name: trimmed } : b
      ),
    }));

    if (!isTauriRuntime()) return;
    try {
      const updated = await invoke<BoardItem>("rename_board", {
        boardId,
        name: trimmed,
      });
      set((state) => ({
        boards: state.boards.map((b) => (b.id === boardId ? updated : b)),
      }));
    } catch (err) {
      set({ boards: prevBoards });
      get().pushErrorToast(err);
    }
  },

  archiveBoard: async (boardId) => {
    const prevBoards = get().boards;
    const prevArchivedBoards = get().archivedBoards;
    const targetBoard = prevBoards.find((b) => b.id === boardId);
    const remaining = prevBoards.filter((b) => b.id !== boardId);
    const now = new Date().toISOString();

    set({
      boards: remaining,
      archivedBoards: targetBoard
        ? [
            { ...targetBoard, archived_at: now, updated_at: now },
            ...prevArchivedBoards.filter((b) => b.id !== boardId),
          ]
        : prevArchivedBoards,
    });

    if (targetBoard) {
      notify.info(
        "Board archived",
        `Archived board "${targetBoard.name}".`
      );
    }

    if (!isTauriRuntime()) {
      if (get().activeBoardId === boardId && remaining.length > 0) {
        await get().selectBoard(remaining[0].id);
      }
      return;
    }
    try {
      await invoke("archive_board", { boardId });
      if (get().activeBoardId === boardId && remaining.length > 0) {
        await get().selectBoard(remaining[0].id);
      }
    } catch (err) {
      set({ boards: prevBoards, archivedBoards: prevArchivedBoards });
      get().pushErrorToast(err, "Failed to archive board");
    }
  },

  restoreBoard: async (boardId) => {
    const prevBoards = get().boards;
    const prevArchivedBoards = get().archivedBoards;
    const target = prevArchivedBoards.find((b) => b.id === boardId);
    if (!target) return;

    const now = new Date().toISOString();
    const restoredOptimistic: BoardItem = {
      ...target,
      archived_at: null,
      position: prevBoards.length + 1,
      updated_at: now,
    };

    set({
      boards: [...prevBoards, restoredOptimistic],
      archivedBoards: prevArchivedBoards.filter((b) => b.id !== boardId),
    });

    if (!isTauriRuntime()) {
      notify.success("Board restored", `Restored board "${target.name}".`);
      return;
    }

    try {
      const restored = await invoke<BoardItem>("restore_board", { boardId });
      set((state) => ({
        boards: state.boards.map((b) => (b.id === boardId ? restored : b)),
      }));
      notify.success("Board restored", `Restored board "${restored.name}".`);
    } catch (err) {
      set({ boards: prevBoards, archivedBoards: prevArchivedBoards });
      get().pushErrorToast(err, "Failed to restore board");
    }
  },

  deleteBoard: async (boardId) => {
    const prevArchivedBoards = get().archivedBoards;
    const target = prevArchivedBoards.find((b) => b.id === boardId);
    if (!target) return;

    set({
      archivedBoards: prevArchivedBoards.filter((b) => b.id !== boardId),
    });

    if (!isTauriRuntime()) {
      notify.success(
        "Board deleted",
        `Permanently deleted "${target.name}".`
      );
      return;
    }

    try {
      await invoke("delete_board", { boardId });
      notify.success(
        "Board deleted",
        `Permanently deleted "${target.name}".`
      );
    } catch (err) {
      set({ archivedBoards: prevArchivedBoards });
      get().pushErrorToast(err, "Failed to delete board");
    }
  },

  createColumn: async (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const { activeBoardId, columns: prevColumns } = get();
    if (!activeBoardId) return;

    const now = new Date().toISOString();
    const tempId = `temp-col-${crypto.randomUUID()}`;
    const maxPos =
      prevColumns.length > 0
        ? Math.max(...prevColumns.map((c) => c.position))
        : 0;

    const optimisticCol: ColumnItem = {
      id: tempId,
      board_id: activeBoardId,
      name: trimmed,
      position: maxPos + 1.0,
      wip_limit: null,
      created_at: now,
      updated_at: now,
    };

    set((state) => ({
      columns: [...state.columns, optimisticCol],
    }));

    if (!isTauriRuntime()) return;
    try {
      const created = await invoke<ColumnItem>("create_column", {
        boardId: activeBoardId,
        name: trimmed,
      });
      set((state) => ({
        columns: state.columns.map((c) => (c.id === tempId ? created : c)),
      }));
    } catch (err) {
      set({ columns: prevColumns });
      get().pushErrorToast(err);
    }
  },

  renameColumn: async (columnId, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const prevColumns = get().columns;
    const existing = prevColumns.find((col) => col.id === columnId);
    if (!existing || existing.name === trimmed) return;

    set((state) => ({
      columns: state.columns.map((col) =>
        col.id === columnId ? { ...col, name: trimmed } : col
      ),
    }));

    if (!isTauriRuntime()) return;
    try {
      const updated = await invoke<ColumnItem>("rename_column", {
        columnId,
        name: trimmed,
      });
      set((state) => ({
        columns: state.columns.map((col) =>
          col.id === columnId ? updated : col
        ),
      }));
    } catch (err) {
      set({ columns: prevColumns });
      get().pushErrorToast(err);
    }
  },

  setWipLimit: async (columnId, wipLimit) => {
    const prevColumns = get().columns;
    const existing = prevColumns.find((col) => col.id === columnId);
    if (!existing || existing.wip_limit === wipLimit) return;
    set((state) => ({
      columns: state.columns.map((col) =>
        col.id === columnId ? { ...col, wip_limit: wipLimit } : col
      ),
    }));

    if (!isTauriRuntime()) return;
    try {
      const updated = await invoke<ColumnItem>("set_wip_limit", {
        columnId,
        wipLimit,
      });
      set((state) => ({
        columns: state.columns.map((col) =>
          col.id === columnId ? updated : col
        ),
      }));
    } catch (err) {
      set({ columns: prevColumns });
      get().pushErrorToast(err);
    }
  },

  moveColumn: async (columnId, newIndex) => {
    const prevColumns = get().columns;
    if (!isTauriRuntime()) return;
    try {
      const updatedCols = await invoke<ColumnItem[]>("move_column", {
        columnId,
        newIndex,
      });
      set({ columns: updatedCols });
    } catch (err) {
      set({ columns: prevColumns });
      get().pushErrorToast(err);
    }
  },

  deleteColumn: async (columnId) => {
    const prevColumns = get().columns;
    const prevCards = get().cards;
    const targetCol = prevColumns.find((col) => col.id === columnId);

    set((state) => ({
      columns: state.columns.filter((col) => col.id !== columnId),
      cards: state.cards.filter((card) => card.column_id !== columnId),
      activeQuickAddColumnId:
        state.activeQuickAddColumnId === columnId
          ? null
          : state.activeQuickAddColumnId,
    }));

    if (targetCol) {
      notify.info(
        "Column deleted",
        `Removed "${targetCol.name}" and its cards.`
      );
    }

    if (!isTauriRuntime()) return;
    try {
      await invoke("delete_column", { columnId });
    } catch (err) {
      set({ columns: prevColumns, cards: prevCards });
      get().pushErrorToast(err, "Failed to delete column");
    }
  },

  createCard: async (columnId, title) => {
    const trimmed = title.trim();
    if (!trimmed) return;

    const prevCards = get().cards;
    const now = new Date().toISOString();
    const tempId = `temp-card-${crypto.randomUUID()}`;

    const colCards = prevCards
      .filter((c) => c.column_id === columnId && !c.archived_at)
      .sort((a, b) => a.position - b.position);
    const { position } = computeOptimisticPosition(colCards, colCards.length);

    const optimisticCard: CardItem = {
      id: tempId,
      column_id: columnId,
      title: trimmed,
      description: "",
      position,
      due_at: null,
      due_label: null,
      due_status: null,
      completed_at: null,
      archived_at: null,
      labels: [],
      checklist_items: [],
      checklist_done: 0,
      checklist_total: 0,
      github_link: null,
      created_at: now,
      updated_at: now,
    };

    set((state) => ({
      cards: [...state.cards, optimisticCard],
    }));

    const newCount = colCards.length + 1;
    const targetCol = get().columns.find((col) => col.id === columnId);
    if (
      targetCol &&
      targetCol.wip_limit !== null &&
      newCount > targetCol.wip_limit
    ) {
      notify.warning(
        "WIP limit exceeded",
        `"${targetCol.name}" now has ${newCount} of ${targetCol.wip_limit} allowed cards.`
      );
    }

    if (!isTauriRuntime()) return;
    try {
      const created = await invoke<Card>("create_card", {
        columnId,
        title: trimmed,
      });
      const enriched = enrichCard(created);
      set((state) => ({
        cards: state.cards.map((c) => (c.id === tempId ? enriched : c)),
      }));
    } catch (err) {
      set({ cards: prevCards });
      get().pushErrorToast(err, "Failed to create card");
    }
  },

  updateCard: async (cardId, payload) => {
    const prevCards = get().cards;
    const prevArchived = get().archivedCards;
    const now = new Date().toISOString();

    const applyUpdate = (c: CardItem): CardItem => {
      if (c.id !== cardId) return c;
      const { due_label, due_status } = computeDueInfo(
        payload.due_at,
        c.completed_at
      );
      return {
        ...c,
        title: payload.title,
        description: payload.description,
        due_at: payload.due_at,
        due_label,
        due_status,
        updated_at: now,
      };
    };

    set((state) => ({
      cards: state.cards.map(applyUpdate),
      archivedCards: state.archivedCards.map(applyUpdate),
    }));

    if (!isTauriRuntime()) return;
    try {
      const updated = await invoke<Card>("update_card", {
        cardId,
        title: payload.title,
        description: payload.description,
        dueAt: payload.due_at,
      });
      const enriched = enrichCard(updated);
      set((state) => ({
        cards: state.cards.map((c) => (c.id === cardId ? enriched : c)),
        archivedCards: state.archivedCards.map((c) =>
          c.id === cardId ? enriched : c
        ),
      }));
    } catch (err) {
      set({ cards: prevCards, archivedCards: prevArchived });
      get().pushErrorToast(err);
    }
  },

  toggleComplete: async (cardId) => {
    const prevCards = get().cards;
    const prevArchived = get().archivedCards;
    const now = new Date().toISOString();

    const applyToggle = (c: CardItem): CardItem => {
      if (c.id !== cardId) return c;
      const nextCompleted = c.completed_at ? null : now;
      const { due_label, due_status } = computeDueInfo(c.due_at, nextCompleted);
      return {
        ...c,
        completed_at: nextCompleted,
        due_label,
        due_status,
        updated_at: now,
      };
    };

    set((state) => ({
      cards: state.cards.map(applyToggle),
      archivedCards: state.archivedCards.map(applyToggle),
    }));

    if (!isTauriRuntime()) return;
    try {
      const updated = await invoke<Card>("toggle_complete", { cardId });
      const enriched = enrichCard(updated);
      set((state) => ({
        cards: state.cards.map((c) => (c.id === cardId ? enriched : c)),
        archivedCards: state.archivedCards.map((c) =>
          c.id === cardId ? enriched : c
        ),
      }));
    } catch (err) {
      set({ cards: prevCards, archivedCards: prevArchived });
      get().pushErrorToast(err);
    }
  },

  beginCardDrag: () => {
    set((state) => ({
      dragSnapshotCards: state.cards,
    }));
  },

  previewMoveCard: (cardId, toColumnId, toIndex) => {
    set((state) => ({
      cards: applyOptimisticCardMove(state.cards, cardId, toColumnId, toIndex),
    }));
  },

  commitMoveCard: async (cardId, toColumnId, toIndex) => {
    const snapshot = get().dragSnapshotCards ?? get().cards;

    set((state) => ({
      cards: applyOptimisticCardMove(state.cards, cardId, toColumnId, toIndex),
      dragSnapshotCards: null,
    }));

      const newCount = get().cards.filter(
        (c) => c.column_id === toColumnId && !c.archived_at
      ).length;
      const targetCol = get().columns.find((col) => col.id === toColumnId);
      if (
        targetCol &&
        targetCol.wip_limit !== null &&
        newCount > targetCol.wip_limit
      ) {
        notify.warning(
          "WIP limit exceeded",
          `"${targetCol.name}" now has ${newCount} of ${targetCol.wip_limit} allowed cards.`
        );
      }

      if (!isTauriRuntime()) return;
      try {
        await invoke("move_card", {
          cardId,
          toColumnId,
          toIndex,
        });

      const activeBoardId = get().activeBoardId;
      if (activeBoardId) {
        const details = await invoke<BoardDetails>("get_board", {
          boardId: activeBoardId,
        });
        set({
          columns: details.columns,
          cards: details.cards.map(enrichCard),
          archivedCards: (details.archived_cards ?? []).map(enrichCard),
        });
      }
    } catch (err) {
      set({ cards: snapshot, dragSnapshotCards: null });
      get().pushErrorToast(err);
    }
  },

  archiveCard: async (cardId) => {
    const prevCards = get().cards;
    const prevArchived = get().archivedCards;
    const now = new Date().toISOString();
    const target = prevCards.find((c) => c.id === cardId);

    set((state) => ({
      cards: state.cards.filter((c) => c.id !== cardId),
      archivedCards: target
        ? [{ ...target, archived_at: now, updated_at: now }, ...state.archivedCards]
        : state.archivedCards,
      selectedCardId:
        state.selectedCardId === cardId ? null : state.selectedCardId,
    }));

    if (target) {
      notify.info("Card archived", `Moved "${target.title}" to the archive.`);
    }

    if (!isTauriRuntime()) return;
    try {
      const archived = await invoke<Card>("archive_card", { cardId });
      const enriched = enrichCard(archived);
      set((state) => ({
        archivedCards: state.archivedCards.map((c) =>
          c.id === cardId ? enriched : c
        ),
      }));
    } catch (err) {
      set({ cards: prevCards, archivedCards: prevArchived });
      get().pushErrorToast(err, "Failed to archive card");
    }
  },

  restoreCard: async (cardId) => {
    const prevCards = get().cards;
    const prevArchived = get().archivedCards;
    const now = new Date().toISOString();
    const target = prevArchived.find((c) => c.id === cardId);

    set((state) => ({
      archivedCards: state.archivedCards.filter((c) => c.id !== cardId),
      cards: target
        ? [...state.cards, { ...target, archived_at: null, updated_at: now }]
        : state.cards,
    }));

    if (target) {
      notify.success("Card restored", `Restored "${target.title}" to the board.`);
    }

    if (!isTauriRuntime()) return;
    try {
      const restored = await invoke<Card>("restore_card", { cardId });
      const enriched = enrichCard(restored);
      set((state) => ({
        cards: state.cards.map((c) => (c.id === cardId ? enriched : c)),
      }));
    } catch (err) {
      set({ cards: prevCards, archivedCards: prevArchived });
      get().pushErrorToast(err, "Failed to restore card");
    }
  },

  deleteCard: async (cardId) => {
    const prevCards = get().cards;
    const prevArchived = get().archivedCards;
    const target =
      prevCards.find((c) => c.id === cardId) ??
      prevArchived.find((c) => c.id === cardId);

    set((state) => ({
      cards: state.cards.filter((c) => c.id !== cardId),
      archivedCards: state.archivedCards.filter((c) => c.id !== cardId),
      selectedCardId:
        state.selectedCardId === cardId ? null : state.selectedCardId,
    }));

    if (target) {
      notify.info(
        "Card permanently deleted",
        `Removed "${target.title}" from the database.`
      );
    }

    if (!isTauriRuntime()) return;
    try {
      await invoke("delete_card", { cardId });
    } catch (err) {
      set({ cards: prevCards, archivedCards: prevArchived });
      get().pushErrorToast(err, "Failed to delete card");
    }
  },

  createLabel: async (name, color) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const { activeBoardId } = get();
    if (!activeBoardId) return null;

    if (!isTauriRuntime()) {
      const created: Label = {
        id: crypto.randomUUID(),
        board_id: activeBoardId,
        name: trimmed,
        color,
      };
      set((state) => ({
        labels: [...state.labels, created].sort((a, b) =>
          a.name.localeCompare(b.name)
        ),
      }));
      return created;
    }

    try {
      const created = await invoke<Label>("create_label", {
        boardId: activeBoardId,
        name: trimmed,
        color,
      });
      set((state) => ({
        labels: [...state.labels, created].sort((a, b) =>
          a.name.localeCompare(b.name)
        ),
      }));
      return created;
    } catch (err) {
      get().pushErrorToast(err);
      return null;
    }
  },

  deleteLabel: async (labelId) => {
    const prevLabels = get().labels;
    const prevCards = get().cards;
    const prevArchived = get().archivedCards;

    set((state) => ({
      labels: state.labels.filter((l) => l.id !== labelId),
      cards: state.cards.map((c) => ({
        ...c,
        labels: c.labels.filter((l) => l.id !== labelId),
      })),
      archivedCards: state.archivedCards.map((c) => ({
        ...c,
        labels: c.labels.filter((l) => l.id !== labelId),
      })),
    }));

    if (!isTauriRuntime()) return;
    try {
      await invoke("delete_label", { labelId });
    } catch (err) {
      set({
        labels: prevLabels,
        cards: prevCards,
        archivedCards: prevArchived,
      });
      get().pushErrorToast(err);
    }
  },

  setCardLabels: async (cardId, labelIds) => {
    const prevCards = get().cards;
    const prevArchived = get().archivedCards;
    const allLabels = get().labels;
    const assigned = allLabels.filter((l) => labelIds.includes(l.id));

    const applyLabels = (c: CardItem): CardItem =>
      c.id === cardId ? { ...c, labels: assigned } : c;

    set((state) => ({
      cards: state.cards.map(applyLabels),
      archivedCards: state.archivedCards.map(applyLabels),
    }));

    if (!isTauriRuntime()) return;
    try {
      const updated = await invoke<Card>("set_card_labels", {
        cardId,
        labelIds,
      });
      const enriched = enrichCard(updated);
      set((state) => ({
        cards: state.cards.map((c) => (c.id === cardId ? enriched : c)),
        archivedCards: state.archivedCards.map((c) =>
          c.id === cardId ? enriched : c
        ),
      }));
    } catch (err) {
      set({ cards: prevCards, archivedCards: prevArchived });
      get().pushErrorToast(err);
    }
  },

  addChecklistItem: async (cardId, text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const prevCards = get().cards;
    const prevArchived = get().archivedCards;
    const tempId = `temp-item-${crypto.randomUUID()}`;

    const applyAdd = (c: CardItem): CardItem => {
      if (c.id !== cardId) return c;
      const { position } = computeOptimisticPosition(
        c.checklist_items,
        c.checklist_items.length
      );
      const nextItems: ChecklistItem[] = [
        ...c.checklist_items,
        {
          id: tempId,
          card_id: cardId,
          text: trimmed,
          done: false,
          position,
        },
      ];
      return {
        ...c,
        checklist_items: nextItems,
        checklist_total: nextItems.length,
        checklist_done: nextItems.filter((i) => i.done).length,
      };
    };

    set((state) => ({
      cards: state.cards.map(applyAdd),
      archivedCards: state.archivedCards.map(applyAdd),
    }));

    if (!isTauriRuntime()) return;
    try {
      const created = await invoke<ChecklistItem>("add_item", {
        cardId,
        text: trimmed,
      });
      const replaceTemp = (c: CardItem): CardItem => {
        if (c.id !== cardId) return c;
        const nextItems = c.checklist_items.map((i) =>
          i.id === tempId ? created : i
        );
        return {
          ...c,
          checklist_items: nextItems,
          checklist_total: nextItems.length,
          checklist_done: nextItems.filter((i) => i.done).length,
        };
      };
      set((state) => ({
        cards: state.cards.map(replaceTemp),
        archivedCards: state.archivedCards.map(replaceTemp),
      }));
    } catch (err) {
      set({ cards: prevCards, archivedCards: prevArchived });
      get().pushErrorToast(err);
    }
  },

  toggleChecklistItem: async (cardId, itemId) => {
    const prevCards = get().cards;
    const prevArchived = get().archivedCards;

    const applyToggle = (c: CardItem): CardItem => {
      if (c.id !== cardId) return c;
      const nextItems = c.checklist_items.map((i) =>
        i.id === itemId ? { ...i, done: !i.done } : i
      );
      return {
        ...c,
        checklist_items: nextItems,
        checklist_total: nextItems.length,
        checklist_done: nextItems.filter((i) => i.done).length,
      };
    };

    set((state) => ({
      cards: state.cards.map(applyToggle),
      archivedCards: state.archivedCards.map(applyToggle),
    }));

    if (!isTauriRuntime()) return;
    try {
      const updated = await invoke<ChecklistItem>("toggle_item", { itemId });
      const syncItem = (c: CardItem): CardItem => {
        if (c.id !== cardId) return c;
        const nextItems = c.checklist_items.map((i) =>
          i.id === itemId ? updated : i
        );
        return {
          ...c,
          checklist_items: nextItems,
          checklist_total: nextItems.length,
          checklist_done: nextItems.filter((i) => i.done).length,
        };
      };
      set((state) => ({
        cards: state.cards.map(syncItem),
        archivedCards: state.archivedCards.map(syncItem),
      }));
    } catch (err) {
      set({ cards: prevCards, archivedCards: prevArchived });
      get().pushErrorToast(err);
    }
  },

  deleteChecklistItem: async (cardId, itemId) => {
    const prevCards = get().cards;
    const prevArchived = get().archivedCards;

    const applyDelete = (c: CardItem): CardItem => {
      if (c.id !== cardId) return c;
      const nextItems = c.checklist_items.filter((i) => i.id !== itemId);
      return {
        ...c,
        checklist_items: nextItems,
        checklist_total: nextItems.length,
        checklist_done: nextItems.filter((i) => i.done).length,
      };
    };

    set((state) => ({
      cards: state.cards.map(applyDelete),
      archivedCards: state.archivedCards.map(applyDelete),
    }));

    if (!isTauriRuntime()) return;
    try {
      await invoke("delete_item", { itemId });
    } catch (err) {
      set({ cards: prevCards, archivedCards: prevArchived });
      get().pushErrorToast(err);
    }
  },

  moveChecklistItem: async (cardId, itemId, toIndex) => {
    const prevCards = get().cards;
    const prevArchived = get().archivedCards;

    const applyMove = (c: CardItem): CardItem => {
      if (c.id !== cardId) return c;
      const moving = c.checklist_items.find((i) => i.id === itemId);
      if (!moving) return c;
      const remaining = c.checklist_items.filter((i) => i.id !== itemId);
      const clamped = Math.max(0, Math.min(toIndex, remaining.length));
      const reordered = [...remaining];
      reordered.splice(clamped, 0, moving);
      const withPositions = reordered.map((item, idx) => ({
        ...item,
        position: idx + 1,
      }));
      return {
        ...c,
        checklist_items: withPositions,
      };
    };

    set((state) => ({
      cards: state.cards.map(applyMove),
      archivedCards: state.archivedCards.map(applyMove),
    }));

    if (!isTauriRuntime()) return;
    try {
      const updatedItems = await invoke<ChecklistItem[]>("move_item", {
        itemId,
        toIndex,
      });
      const syncItems = (c: CardItem): CardItem =>
        c.id === cardId
          ? {
              ...c,
              checklist_items: updatedItems,
              checklist_total: updatedItems.length,
              checklist_done: updatedItems.filter((i) => i.done).length,
            }
          : c;
      set((state) => ({
        cards: state.cards.map(syncItems),
        archivedCards: state.archivedCards.map(syncItems),
      }));
    } catch (err) {
      set({ cards: prevCards, archivedCards: prevArchived });
      get().pushErrorToast(err);
    }
  },
}));
