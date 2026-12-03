import type { Client, Member, Project, Tag, Task, Team, TimeEntry, Workspace } from "./types";
import { SERIES, addDays, hashStr, seeded, todayISO, fromISO } from "./utils";

export const CURRENT_USER_ID = "m1";

export const clients: Client[] = [
  { id: "c1", name: "Northwind Studio", email: "billing@northwind.example", currency: "USD", rate: 60 },
  { id: "c2", name: "Bluepeak Labs", email: "accounts@bluepeak.example", currency: "USD", rate: 75 },
  { id: "c3", name: "Greenleaf Retail", email: "finance@greenleaf.example", currency: "EUR", rate: 55 },
  { id: "c4", name: "Internal", email: "ops@timetrack.example", currency: "USD", rate: 0 },
];

export const members: Member[] = [
  { id: "m1", name: "Alex Morgan", email: "alex@timetrack.example", role: "Owner", color: SERIES[0], title: "Lead Designer", rate: 55, active: true },
  { id: "m2", name: "Priya Shah", email: "priya@timetrack.example", role: "Admin", color: SERIES[1], title: "Frontend Engineer", rate: 60, active: true },
  { id: "m3", name: "Daniel Kim", email: "daniel@timetrack.example", role: "Manager", color: SERIES[2], title: "Project Manager", rate: 50, active: true },
  { id: "m4", name: "Sofia Rossi", email: "sofia@timetrack.example", role: "User", color: SERIES[4], title: "UI Designer", rate: 45, active: true },
  { id: "m5", name: "Marcus Lee", email: "marcus@timetrack.example", role: "User", color: SERIES[5], title: "Backend Engineer", rate: 60, active: true },
  { id: "m6", name: "Hannah Weber", email: "hannah@timetrack.example", role: "User", color: SERIES[6], title: "QA Engineer", rate: 40, active: true },
  { id: "m7", name: "Omar Haddad", email: "omar@timetrack.example", role: "User", color: SERIES[7], title: "Copywriter", rate: 35, active: true },
  { id: "m8", name: "Lena Novak", email: "lena@timetrack.example", role: "User", color: SERIES[3], title: "Marketing", rate: 35, active: false },
];

export const projects: Project[] = [
  { id: "p1", name: "Xenial Xerus", code: "XX", color: SERIES[0], clientId: "c1", billable: true, rate: 60, budgetHours: 320, archived: false, memberIds: ["m1", "m2", "m4", "m6"] },
  { id: "p2", name: "Disco Dingo", code: "DD", color: SERIES[1], clientId: "c2", billable: true, rate: 75, budgetHours: 240, archived: false, memberIds: ["m1", "m2", "m5", "m6"] },
  { id: "p3", name: "Bionic Beaver", code: "BB", color: SERIES[3], clientId: "c4", billable: false, rate: 0, budgetHours: 120, archived: false, memberIds: ["m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8"] },
  { id: "p4", name: "Cosmic Cuttlefish", code: "CC", color: SERIES[2], clientId: "c3", billable: true, rate: 55, budgetHours: 200, archived: false, memberIds: ["m3", "m5", "m7", "m8"] },
  { id: "p5", name: "Focal Fossa", code: "FF", color: SERIES[6], clientId: "c2", billable: true, rate: 75, budgetHours: 160, archived: false, memberIds: ["m2", "m4", "m5"] },
  { id: "p6", name: "Artful Aardvark", code: "AA", color: SERIES[7], clientId: "c1", billable: true, rate: 60, budgetHours: 80, archived: true, memberIds: ["m1", "m4"] },
];

export const teams: Team[] = [
  { id: "t1", name: "Design", managerId: "m1", memberIds: ["m1", "m4", "m7"] },
  { id: "t2", name: "Engineering", managerId: "m2", memberIds: ["m2", "m5", "m6"] },
  { id: "t3", name: "Delivery", managerId: "m3", memberIds: ["m3", "m8"] },
];

export const tags: Tag[] = [
  { id: "g1", name: "Design", isWorkType: true },
  { id: "g2", name: "Discussion", isWorkType: true },
  { id: "g3", name: "Development", isWorkType: true },
  { id: "g4", name: "Testing", isWorkType: true },
  { id: "g5", name: "Writing", isWorkType: true },
  { id: "g6", name: "Urgent", isWorkType: false },
  { id: "g7", name: "Bug", isWorkType: false },
  { id: "g8", name: "Research", isWorkType: false },
];

const today = todayISO();

export const tasks: Task[] = [
  { id: "k1", key: "TSAC-1440", title: "Brand Style Guide", projectId: "p1", assigneeId: "m1", status: "In Progress", dueDate: addDays(today, 3), estimateMin: 960, tagIds: ["g1"], description: "Collect colors, typography and components into a single style guide." },
  { id: "k2", key: "TSAC-1441", title: "Website Design", projectId: "p2", assigneeId: "m1", status: "In Progress", dueDate: addDays(today, 7), estimateMin: 2400, tagIds: ["g1"], description: "Landing page, pricing page and blog layouts." },
  { id: "k3", key: "TSAC-1442", title: "Daily Team Meeting", projectId: "p3", assigneeId: "m1", status: "Open", dueDate: addDays(today, 30), estimateMin: 600, tagIds: ["g2"], description: "Recurring stand-up." },
  { id: "k4", key: "TSAC-1436", title: "Blog Banners Design", projectId: "p1", assigneeId: "m1", status: "Done", dueDate: addDays(today, -1), estimateMin: 240, tagIds: ["g1"], description: "Banners for the December blog posts." },
  { id: "k5", key: "TSAC-1443", title: "Checkout API refactor", projectId: "p2", assigneeId: "m5", status: "In Progress", dueDate: addDays(today, 5), estimateMin: 1200, tagIds: ["g3"], description: "Split the checkout service into smaller handlers." },
  { id: "k6", key: "TSAC-1444", title: "Regression test suite", projectId: "p2", assigneeId: "m6", status: "Open", dueDate: addDays(today, 9), estimateMin: 900, tagIds: ["g4"], description: "Automate the release regression checklist." },
  { id: "k7", key: "TSAC-1445", title: "Product catalog UI", projectId: "p4", assigneeId: "m2", status: "In Progress", dueDate: addDays(today, 4), estimateMin: 1500, tagIds: ["g3"], description: "Grid and filters for the catalog page." },
  { id: "k8", key: "TSAC-1446", title: "Sprint planning", projectId: "p4", assigneeId: "m3", status: "Open", dueDate: addDays(today, 1), estimateMin: 180, tagIds: ["g2"], description: "Plan sprint 24." },
  { id: "k9", key: "TSAC-1447", title: "Onboarding emails copy", projectId: "p5", assigneeId: "m7", status: "Open", dueDate: addDays(today, 6), estimateMin: 420, tagIds: ["g5"], description: "Write the 5-email onboarding sequence." },
  { id: "k10", key: "TSAC-1448", title: "Mobile app icons", projectId: "p5", assigneeId: "m4", status: "In Progress", dueDate: addDays(today, 2), estimateMin: 360, tagIds: ["g1"], description: "Icon set for iOS and Android." },
  { id: "k11", key: "TSAC-1449", title: "Fix login redirect bug", projectId: "p1", assigneeId: "m2", status: "Done", dueDate: addDays(today, -3), estimateMin: 120, tagIds: ["g3", "g7"], description: "Users land on 404 after SSO login." },
  { id: "k12", key: "TSAC-1450", title: "Payment provider research", projectId: "p4", assigneeId: "m5", status: "Open", dueDate: addDays(today, 12), estimateMin: 300, tagIds: ["g8"], description: "Compare fees and APIs." },
  { id: "k13", key: "TSAC-1451", title: "Campaign landing page", projectId: "p3", assigneeId: "m8", status: "Open", dueDate: addDays(today, 10), estimateMin: 480, tagIds: ["g5"], description: "Holiday campaign page." },
  { id: "k14", key: "TSAC-1452", title: "Dashboard wireframes", projectId: "p2", assigneeId: "m1", status: "Open", dueDate: addDays(today, 14), estimateMin: 720, tagIds: ["g1", "g8"], description: "Low-fidelity wireframes for the analytics dashboard." },
];

export const workspace: Workspace = {
  name: "Acme Workspace",
  currency: "USD",
  weekStart: "Monday",
  timeFormat: "24h",
  durationFormat: "h min",
  lockAfterDays: 7,
  requireProject: false,
  trackActivity: true,
};

/** Members currently running a timer (shown on the Team page). */
export const teamLiveStatus: Record<string, { taskId: string; sinceMin: number } | undefined> = {
  m2: { taskId: "k7", sinceMin: 14 * 60 + 10 },
  m5: { taskId: "k5", sinceMin: 13 * 60 + 45 },
  m4: { taskId: "k10", sinceMin: 15 * 60 + 5 },
};

function e(
  id: string, memberId: string, date: string, start: number, end: number,
  taskId: string | null, extra: Partial<TimeEntry> = {},
): TimeEntry {
  const task = taskId ? tasks.find((t) => t.id === taskId) : undefined;
  const project = task ? projects.find((p) => p.id === task.projectId) : undefined;
  return {
    id, memberId, date, start, end, taskId,
    description: task?.title ?? "",
    projectId: task?.projectId ?? null,
    tagIds: task?.tagIds ?? [],
    billable: project?.billable ?? false,
    isBreak: false,
    locked: false,
    ...extra,
  };
}

/** Builds ~4 weeks of entries for every active member, plus a hand-made "today" for the current user. */
export function buildEntries(): TimeEntry[] {
  const out: TimeEntry[] = [];
  // Current user's today — mirrors the reference screenshot
  out.push(
    e("e_t1", "m1", today, 9 * 60, 10 * 60 + 12, "k4"),
    e("e_t2", "m1", today, 10 * 60 + 12, 11 * 60 + 30, "k3"),
    e("e_t3", "m1", today, 11 * 60 + 30, 15 * 60 + 30, "k2"),
    e("e_t4", "m1", today, 15 * 60 + 30, 16 * 60, null, { isBreak: true, description: "Break", billable: false }),
    e("e_t5", "m1", today, 16 * 60, 18 * 60, "k1", { locked: true }),
  );

  for (const m of members) {
    const rnd = seeded(hashStr(m.id));
    const myTasks = tasks.filter((t) => t.assigneeId === m.id);
    const pool = myTasks.length ? myTasks : tasks.filter((t) => projects.find((p) => p.id === t.projectId)?.memberIds.includes(m.id));
    for (let back = 1; back <= 28; back++) {
      const date = addDays(today, -back);
      const dow = fromISO(date).getDay();
      if (dow === 0 || dow === 6) continue;
      if (!m.active && back < 10) continue;
      let t = 9 * 60 + Math.floor(rnd() * 4) * 15;
      const blocks = 3 + Math.floor(rnd() * 2);
      for (let b = 0; b < blocks; b++) {
        const len = 45 + Math.floor(rnd() * 8) * 15;
        const task = pool[Math.floor(rnd() * pool.length)] ?? null;
        out.push(e(`e_${m.id}_${back}_${b}`, m.id, date, t, t + len, task?.id ?? null, { locked: back > 7 }));
        t += len;
        if (b === 1) {
          out.push(e(`e_${m.id}_${back}_br`, m.id, date, t, t + 30, null, { isBreak: true, description: "Break", billable: false, locked: back > 7 }));
          t += 30;
        }
      }
    }
    // Teammates' today, up to early afternoon
    if (m.id !== CURRENT_USER_ID && m.active) {
      let t = 9 * 60;
      for (let b = 0; b < 2; b++) {
        const len = 90 + Math.floor(rnd() * 4) * 15;
        const task = pool[Math.floor(rnd() * pool.length)] ?? null;
        out.push(e(`e_${m.id}_today_${b}`, m.id, today, t, t + len, task?.id ?? null));
        t += len;
      }
    }
  }
  return out;
}

/** Activity level (0-100) per 10-minute slot, derived deterministically from the entry. */
export function activitySlots(entry: TimeEntry): { start: number; level: number }[] {
  if (entry.isBreak) return [];
  const rnd = seeded(hashStr(entry.id));
  const slots: { start: number; level: number }[] = [];
  for (let s = entry.start; s < entry.end; s += 10) {
    slots.push({ start: s, level: Math.round(25 + rnd() * 70) });
  }
  return slots;
}

export const appUsage = [
  { name: "Figma", category: "Design", share: 38 },
  { name: "Google Chrome", category: "Browser", share: 22 },
  { name: "Slack", category: "Communication", share: 14 },
  { name: "Zoom", category: "Communication", share: 10 },
  { name: "VS Code", category: "Development", share: 9 },
  { name: "Notion", category: "Docs", share: 7 },
];
