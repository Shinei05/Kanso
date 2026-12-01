import type {
  AppError,
  AppSettings,
  Board,
  BoardDetails,
  Card,
  ChecklistItem,
  Column,
  Label,
  WorkspaceExport,
} from "./generated";

export type {
  AppError,
  AppSettings,
  Board,
  BoardDetails,
  Card,
  ChecklistItem,
  Column,
  Label,
  WorkspaceExport,
};

export type ThemeMode = "system" | "light" | "dark";

export interface GithubLinkChip {
  text: string;
  state: "open" | "merged" | "closed";
}

export type DueStatus = "overdue" | "due-soon" | "upcoming" | null;

export type DueFilter =
  | "all"
  | "overdue"
  | "due-soon"
  | "due-this-week"
  | "has-due"
  | "no-due";

export type BoardItem = Board;
export type ColumnItem = Column;

export interface CardItem extends Card {
  due_label?: string | null;
  due_status?: DueStatus;
  github_link?: GithubLinkChip | null;
}

export const LABEL_COLORS = [
  { id: "zinc", label: "Gray" },
  { id: "blue", label: "Blue" },
  { id: "emerald", label: "Green" },
  { id: "amber", label: "Amber" },
  { id: "rose", label: "Red" },
  { id: "violet", label: "Purple" },
] as const;

export type LabelColorId = (typeof LABEL_COLORS)[number]["id"];

export function getLabelColorClasses(color: string): string {
  switch (color) {
    case "blue":
      return "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300";
    case "emerald":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
    case "amber":
      return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
    case "rose":
      return "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300";
    case "violet":
      return "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300";
    default:
      return "border-border bg-muted/50 text-muted-foreground";
  }
}

export function getLabelDotClass(color: string): string {
  switch (color) {
    case "blue":
      return "bg-blue-500";
    case "emerald":
      return "bg-emerald-500";
    case "amber":
      return "bg-amber-500";
    case "rose":
      return "bg-rose-500";
    case "violet":
      return "bg-violet-500";
    default:
      return "bg-zinc-500";
  }
}
