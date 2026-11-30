export interface Label {
  id: string;
  board_id: string;
  name: string;
  color: string;
}

export interface GithubLinkChip {
  text: string;
  state: "open" | "merged" | "closed";
}

export interface CardItem {
  id: string;
  column_id: string;
  title: string;
  description: string;
  position: number;
  due_at: string | null;
  due_label?: string | null;
  completed_at: string | null;
  archived_at: string | null;
  labels: Label[];
  checklist_done: number;
  checklist_total: number;
  github_link?: GithubLinkChip | null;
  created_at: string;
  updated_at: string;
}

export interface ColumnItem {
  id: string;
  board_id: string;
  name: string;
  position: number;
  wip_limit: number | null;
  created_at: string;
  updated_at: string;
}

export interface BoardItem {
  id: string;
  name: string;
  position: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}
