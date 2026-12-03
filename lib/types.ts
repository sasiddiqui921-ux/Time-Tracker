export type Role = "Owner" | "Admin" | "Manager" | "User";
export type TaskStatus = "Open" | "In Progress" | "Done";

export interface Client {
  id: string;
  name: string;
  email: string;
  currency: string;
  rate: number;
}

export interface Project {
  id: string;
  name: string;
  code: string;
  color: string;
  clientId: string | null;
  billable: boolean;
  rate: number;
  budgetHours: number;
  archived: boolean;
  memberIds: string[];
}

export interface Member {
  id: string;
  name: string;
  email: string;
  role: Role;
  color: string;
  title: string;
  rate: number;
  active: boolean;
}

export interface Team {
  id: string;
  name: string;
  managerId: string;
  memberIds: string[];
}

export interface Tag {
  id: string;
  name: string;
  isWorkType: boolean;
}

export interface Task {
  id: string;
  key: string;
  title: string;
  projectId: string;
  assigneeId: string;
  status: TaskStatus;
  dueDate: string; // YYYY-MM-DD
  estimateMin: number;
  tagIds: string[];
  description: string;
}

export interface TimeEntry {
  id: string;
  memberId: string;
  date: string; // YYYY-MM-DD
  start: number; // minutes from midnight
  end: number;
  taskId: string | null;
  description: string;
  projectId: string | null;
  tagIds: string[];
  billable: boolean;
  isBreak: boolean;
  locked: boolean;
}

export interface RunningTimer {
  startedAt: number; // epoch ms
  description: string;
  projectId: string | null;
  taskId: string | null;
  tagIds: string[];
}

export interface Workspace {
  name: string;
  currency: string;
  weekStart: "Monday" | "Sunday";
  timeFormat: "24h" | "12h";
  durationFormat: "h min" | "decimal";
  lockAfterDays: number;
  requireProject: boolean;
  trackActivity: boolean;
}
