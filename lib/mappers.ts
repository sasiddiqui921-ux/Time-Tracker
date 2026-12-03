/** Converts between API documents and the shapes the pages work with. */
import type { Client, Member, Project, RunningTimer, Tag, Task, Team, TimeEntry, Workspace } from "./types";
import { fromISO, toISO } from "./utils";
import { clock } from "./api";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Doc = Record<string, any>;
const idOf = (v: any): string | null => (v == null ? null : typeof v === "string" ? v : v.id ?? v._id ?? null);
const minutesOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes();

// ---------- API -> UI ----------

export const toMember = (m: Doc): Member => ({
  id: m.id, name: m.name, email: m.email, role: m.role, color: m.color, title: m.title ?? "",
  rate: m.rate ?? 0, active: m.active, status: m.status,
});

export const toTeam = (t: Doc): Team => ({
  id: t.id, name: t.name, managerId: idOf(t.manager)!, memberIds: (t.members ?? []).map(idOf),
});

export const toClient = (c: Doc): Client => ({
  id: c.id, name: c.name, email: c.email ?? "", currency: c.currency, rate: c.rate ?? 0,
  trackedMin: c.trackedMin, billableAmount: c.billableAmount,
});

export const toProject = (p: Doc): Project => ({
  id: p.id, name: p.name, code: p.code ?? "", color: p.color, clientId: idOf(p.client), billable: p.billable,
  rate: p.rate ?? 0, budgetHours: p.budgetHours ?? 0, archived: p.archived, memberIds: (p.members ?? []).map(idOf),
  trackedMin: p.trackedMin,
});

export const toTag = (t: Doc): Tag => ({
  id: t.id, name: t.name, isWorkType: t.isWorkType, trackedMin: t.trackedMin, taskCount: t.taskCount,
});

export const toTask = (t: Doc): Task => ({
  id: t.id, key: t.key, title: t.title, projectId: idOf(t.project)!, assigneeId: idOf(t.assignee) ?? "",
  status: t.status, dueDate: t.dueDate ? toISO(new Date(t.dueDate)) : "", estimateMin: t.estimateMin ?? 0,
  tagIds: (t.tags ?? []).map(idOf), description: t.description ?? "", trackedMin: t.trackedMin,
});

/** Entries are shown in the browser's local time; one that runs past midnight is cut at 24:00. */
export function toEntry(e: Doc, autoLockBefore: Date | null): TimeEntry {
  const start = new Date(e.start);
  const end = e.end ? new Date(e.end) : new Date();
  const startMin = minutesOfDay(start);
  const endMin = Math.min(24 * 60, startMin + Math.max(1, Math.round((end.getTime() - start.getTime()) / 60000)));
  const midnight = new Date(start);
  midnight.setHours(0, 0, 0, 0);
  return {
    id: e.id,
    memberId: idOf(e.member)!,
    date: toISO(start),
    start: startMin,
    end: endMin,
    taskId: idOf(e.task),
    description: e.description ?? "",
    projectId: idOf(e.project),
    tagIds: (e.tags ?? []).map(idOf),
    billable: e.billable,
    isBreak: e.isBreak,
    locked: Boolean(e.locked) || (autoLockBefore !== null && start < autoLockBefore),
    activity: (e.activity ?? []).map((a: Doc) => ({
      start: Math.round((new Date(a.at).getTime() - midnight.getTime()) / 60000),
      level: a.level,
    })),
  };
}

export const toTimer = (e: Doc): RunningTimer => ({
  startedAt: clock.toLocal(new Date(e.start).getTime()),
  description: e.description ?? "",
  projectId: idOf(e.project),
  taskId: idOf(e.task),
  tagIds: (e.tags ?? []).map(idOf),
});

export const toWorkspace = (w: Doc): Workspace => ({
  name: w.name,
  currency: w.settings?.currency ?? "USD",
  weekStart: w.settings?.weekStart ?? "Monday",
  timeFormat: w.settings?.timeFormat ?? "24h",
  durationFormat: w.settings?.durationFormat ?? "h min",
  lockAfterDays: w.settings?.lockAfterDays ?? 7,
  requireProject: w.settings?.requireProject ?? false,
  trackActivity: w.settings?.trackActivity ?? true,
  timezone: w.settings?.timezone ?? "UTC",
});

// ---------- UI -> API (only the keys present in the patch are sent) ----------

function pick(src: Doc, map: Record<string, string | ((v: any) => [string, any])>) {
  const out: Doc = {};
  for (const [k, target] of Object.entries(map)) {
    if (!(k in src) || src[k] === undefined) continue;
    if (typeof target === "string") out[target] = src[k];
    else {
      const [key, val] = target(src[k]);
      out[key] = val;
    }
  }
  return out;
}

/** Local date + minutes-from-midnight -> ISO timestamp. */
export function localInstant(date: string, minutes: number) {
  const d = fromISO(date);
  d.setMinutes(minutes);
  return d.toISOString();
}

export const fromClient = (c: Partial<Client>) => pick(c, { name: "name", email: "email", currency: "currency", rate: "rate" });

export const fromProject = (p: Partial<Project>) => pick(p, {
  name: "name", code: "code", color: "color", clientId: "client", billable: "billable", rate: "rate",
  budgetHours: "budgetHours", archived: "archived", memberIds: "members",
});

export const fromMember = (m: Partial<Member>) => pick(m, { name: "name", email: "email", role: "role", color: "color", title: "title", rate: "rate", active: "active" });

export const fromTeam = (t: Partial<Team>) => pick(t, { name: "name", managerId: "manager", memberIds: "members" });

export const fromTag = (t: Partial<Tag>) => pick(t, { name: "name", isWorkType: "isWorkType" });

export const fromTask = (t: Partial<Task>) => pick(t, {
  title: "title", description: "description", projectId: "project",
  assigneeId: (v) => ["assignee", v || null],
  status: "status",
  dueDate: (v) => ["dueDate", v ? localInstant(v, 0) : null],
  estimateMin: "estimateMin", tagIds: "tags",
});

export function fromEntry(e: Partial<TimeEntry>, existing?: TimeEntry) {
  const out = pick(e, {
    description: "description", taskId: "task", projectId: "project", tagIds: "tags", billable: "billable",
    isBreak: "isBreak", locked: "locked",
  });
  const date = e.date ?? existing?.date;
  if (date && (e.start !== undefined || e.date !== undefined)) out.start = localInstant(date, e.start ?? existing!.start);
  if (date && (e.end !== undefined || e.date !== undefined)) out.end = localInstant(date, e.end ?? existing!.end);
  // only send `locked` when it actually changes (users may not unlock)
  if (existing && out.locked === existing.locked) delete out.locked;
  return out;
}

export const fromWorkspace = (w: Partial<Workspace>) => {
  const { name, ...settings } = w;
  return { ...(name !== undefined ? { name } : {}), ...(Object.keys(settings).length ? { settings } : {}) };
};
