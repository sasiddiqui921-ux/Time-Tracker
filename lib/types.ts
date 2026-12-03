export type Role = "Owner" | "Admin" | "Manager" | "User";
export type TaskStatus = "Open" | "In Progress" | "Done";

export interface Client {
  id: string;
  name: string;
  email: string;
  currency: string;
  rate: number;
  trackedMin?: number; // all time, from the API
  billableAmount?: number;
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
  trackedMin?: number;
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
  status?: "invited" | "active";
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
  trackedMin?: number;
  taskCount?: number;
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
  trackedMin?: number;
}

export interface ActivitySample {
  start: number; // minutes from local midnight
  level: number; // 0-100
}

export interface TimeEntry {
  id: string;
  memberId: string;
  date: string; // YYYY-MM-DD (local)
  start: number; // minutes from local midnight
  end: number;
  taskId: string | null;
  description: string;
  projectId: string | null;
  tagIds: string[];
  billable: boolean;
  isBreak: boolean;
  locked: boolean;
  activity?: ActivitySample[];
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
  timezone: string;
}
