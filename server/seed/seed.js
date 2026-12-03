/**
 * Seeds a demo workspace ("Acme Workspace") with members, clients, projects, teams, tags,
 * tasks and ~4 weeks of time entries (with activity samples).
 * Re-running replaces only the demo workspace; other workspaces are untouched.
 *
 *   npm run seed
 */
import { connectDB, disconnectDB } from "../config/db.js";
import { Client, Project, Tag, Task, Team, TimeEntry, User, Workspace } from "../models/index.js";
import { addDays, startOfWeek } from "../utils/analytics.js";
import { localDay, zonedMidnight } from "../utils/scope.js";

export const DEMO_PASSWORD = "password123";
const OWNER_EMAIL = "alex@timetrack.example";
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const C = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];

function seeded(seed) {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

async function wipeDemo() {
  const owner = await User.findOne({ email: OWNER_EMAIL });
  if (!owner) return;
  const ws = owner.workspace;
  await Promise.all([Client, Project, Tag, Task, Team, TimeEntry, User].map((M) => M.deleteMany({ workspace: ws })));
  await Workspace.deleteOne({ _id: ws });
  console.log("[seed] Removed previous demo workspace");
}

async function run() {
  await connectDB();
  await wipeDemo();

  const ws = await Workspace.create({ name: "Acme Workspace", taskKeyPrefix: "TSAC", taskCounter: 1452, settings: { timezone: TZ } });

  const people = [
    ["Alex Morgan", "alex", "Owner", "Lead Designer", 55, C[0], true],
    ["Priya Shah", "priya", "Admin", "Frontend Engineer", 60, C[1], true],
    ["Daniel Kim", "daniel", "Manager", "Project Manager", 50, C[2], true],
    ["Sofia Rossi", "sofia", "User", "UI Designer", 45, C[4], true],
    ["Marcus Lee", "marcus", "User", "Backend Engineer", 60, C[5], true],
    ["Hannah Weber", "hannah", "User", "QA Engineer", 40, C[6], true],
    ["Omar Haddad", "omar", "User", "Copywriter", 35, C[7], true],
    ["Lena Novak", "lena", "User", "Marketing", 35, C[3], false],
  ];
  const users = [];
  for (const [name, handle, role, title, rate, color, active] of people) {
    const u = new User({ workspace: ws._id, name, email: `${handle}@timetrack.example`, role, title, rate, color, active, status: "active" });
    await u.setPassword(DEMO_PASSWORD);
    users.push(await u.save());
  }
  const [alex, priya, daniel, sofia, marcus, hannah, omar, lena] = users;
  ws.owner = alex._id;
  await ws.save();

  const [northwind, bluepeak, greenleaf, internal] = await Client.insertMany([
    { name: "Northwind Studio", email: "billing@northwind.example", currency: "USD", rate: 60 },
    { name: "Bluepeak Labs", email: "accounts@bluepeak.example", currency: "USD", rate: 75 },
    { name: "Greenleaf Retail", email: "finance@greenleaf.example", currency: "EUR", rate: 55 },
    { name: "Internal", email: "ops@timetrack.example", currency: "USD", rate: 0 },
  ].map((c) => ({ ...c, workspace: ws._id })));

  const ids = (...us) => us.map((u) => u._id);
  const [xx, dd, bb, cc, ff] = await Project.insertMany([
    { name: "Xenial Xerus", code: "XX", color: C[0], client: northwind._id, billable: true, rate: 60, budgetHours: 320, members: ids(alex, priya, sofia, hannah) },
    { name: "Disco Dingo", code: "DD", color: C[1], client: bluepeak._id, billable: true, rate: 75, budgetHours: 240, members: ids(alex, priya, marcus, hannah) },
    { name: "Bionic Beaver", code: "BB", color: C[3], client: internal._id, billable: false, rate: 0, budgetHours: 120, members: ids(...users) },
    { name: "Cosmic Cuttlefish", code: "CC", color: C[2], client: greenleaf._id, billable: true, rate: 55, budgetHours: 200, members: ids(daniel, marcus, omar, lena) },
    { name: "Focal Fossa", code: "FF", color: C[6], client: bluepeak._id, billable: true, rate: 75, budgetHours: 160, members: ids(priya, sofia, marcus) },
    { name: "Artful Aardvark", code: "AA", color: C[7], client: northwind._id, billable: true, rate: 60, budgetHours: 80, archived: true, members: ids(alex, sofia) },
  ].map((p) => ({ ...p, workspace: ws._id })));

  await Team.insertMany([
    { name: "Design", manager: alex._id, members: ids(alex, sofia, omar) },
    { name: "Engineering", manager: priya._id, members: ids(priya, marcus, hannah) },
    { name: "Delivery", manager: daniel._id, members: ids(daniel, lena) },
  ].map((t) => ({ ...t, workspace: ws._id })));

  const tagDocs = await Tag.insertMany([
    ["Design", true], ["Discussion", true], ["Development", true], ["Testing", true], ["Writing", true],
    ["Urgent", false], ["Bug", false], ["Research", false],
  ].map(([name, isWorkType]) => ({ name, isWorkType, workspace: ws._id })));
  const tag = Object.fromEntries(tagDocs.map((t) => [t.name, t._id]));

  const today = localDay(new Date(), TZ);
  const due = (n) => zonedMidnight(addDays(today, n), TZ);
  const taskSpecs = [
    [1440, "Brand Style Guide", xx, alex, "In Progress", 3, 960, ["Design"]],
    [1441, "Website Design", dd, alex, "In Progress", 7, 2400, ["Design"]],
    [1442, "Daily Team Meeting", bb, alex, "Open", 30, 600, ["Discussion"]],
    [1436, "Blog Banners Design", xx, alex, "Done", -1, 240, ["Design"]],
    [1443, "Checkout API refactor", dd, marcus, "In Progress", 5, 1200, ["Development"]],
    [1444, "Regression test suite", dd, hannah, "Open", 9, 900, ["Testing"]],
    [1445, "Product catalog UI", cc, priya, "In Progress", 4, 1500, ["Development"]],
    [1446, "Sprint planning", cc, daniel, "Open", 1, 180, ["Discussion"]],
    [1447, "Onboarding emails copy", ff, omar, "Open", 6, 420, ["Writing"]],
    [1448, "Mobile app icons", ff, sofia, "In Progress", 2, 360, ["Design"]],
    [1449, "Fix login redirect bug", xx, priya, "Done", -3, 120, ["Development", "Bug"]],
    [1450, "Payment provider research", cc, marcus, "Open", 12, 300, ["Research"]],
    [1451, "Campaign landing page", bb, lena, "Open", 10, 480, ["Writing"]],
    [1452, "Dashboard wireframes", dd, alex, "Open", 14, 720, ["Design", "Research"]],
  ];
  const tasks = await Task.insertMany(taskSpecs.map(([n, title, p, u, status, d, est, tg]) => ({
    workspace: ws._id, key: `TSAC-${n}`, title, project: p._id, assignee: u._id, status, dueDate: due(d),
    estimateMin: est, tags: tg.map((x) => tag[x]), createdBy: alex._id,
  })));
  const byKey = Object.fromEntries(tasks.map((t) => [t.key, t]));
  const projectById = Object.fromEntries([xx, dd, bb, cc, ff].map((p) => [p._id.toString(), p]));

  // ---------- time entries ----------
  const at = (day, min) => new Date(zonedMidnight(day, TZ).getTime() + min * 60000);
  const lockBefore = addDays(today, -7);
  const entries = [];
  const activity = (start, end, rnd) => {
    const out = [];
    for (let t = start.getTime(); t < end.getTime(); t += 600000) out.push({ at: new Date(t), level: Math.round(25 + rnd() * 70) });
    return out;
  };
  const add = (member, day, s, e, task, extra = {}, rnd = Math.random) => {
    const project = task ? projectById[task.project.toString()] : null;
    const start = at(day, s);
    const end = at(day, e);
    const isBreak = Boolean(extra.isBreak);
    entries.push({
      workspace: ws._id, member: member._id, start, end,
      task: task?._id ?? null, project: project?._id ?? null,
      description: isBreak ? "Break" : task?.title ?? "", tags: isBreak ? [] : task?.tags ?? [],
      billable: !isBreak && Boolean(project?.billable), isBreak, locked: day < lockBefore,
      source: "manual", running: false, activity: isBreak ? [] : activity(start, end, rnd), ...extra,
    });
  };

  // Alex's today mirrors the original design (only past part of the day, if run early)
  const todayPlan = [
    [9 * 60, 10 * 60 + 12, byKey["TSAC-1436"]],
    [10 * 60 + 12, 11 * 60 + 30, byKey["TSAC-1442"]],
    [11 * 60 + 30, 15 * 60 + 30, byKey["TSAC-1441"]],
    [15 * 60 + 30, 16 * 60, null, { isBreak: true }],
    [16 * 60, 18 * 60, byKey["TSAC-1440"], { locked: true }],
  ];
  const rndToday = seeded(42);
  for (const [s, e, t, extra] of todayPlan) if (at(today, e) <= new Date()) add(alex, today, s, e, t, extra, rndToday);

  for (const [i, m] of users.entries()) {
    const rnd = seeded(1000 + i * 77);
    const pool = tasks.filter((t) => t.assignee?.equals(m._id));
    const choices = pool.length ? pool : tasks.filter((t) => projectById[t.project.toString()]?.members.some((x) => x.equals(m._id)));
    for (let back = 1; back <= 28; back++) {
      const day = addDays(today, -back);
      const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
      if (dow === 0 || dow === 6) continue;
      if (!m.active && back < 10) continue;
      let t = 9 * 60 + Math.floor(rnd() * 4) * 15;
      const blocks = 3 + Math.floor(rnd() * 2);
      for (let b = 0; b < blocks; b++) {
        const len = 45 + Math.floor(rnd() * 8) * 15;
        add(m, day, t, t + len, choices[Math.floor(rnd() * choices.length)] ?? null, {}, rnd);
        t += len;
        if (b === 1) { add(m, day, t, t + 30, null, { isBreak: true }, rnd); t += 30; }
      }
    }
  }
  await TimeEntry.insertMany(entries);

  // A few teammates with running timers right now
  const now = new Date();
  for (const [m, key, minsAgo] of [[priya, "TSAC-1445", 50], [marcus, "TSAC-1443", 75], [sofia, "TSAC-1448", 20]]) {
    const t = byKey[key];
    await TimeEntry.create({
      workspace: ws._id, member: m._id, start: new Date(now - minsAgo * 60000), end: null, task: t._id, project: t.project,
      description: t.title, tags: t.tags, billable: Boolean(projectById[t.project.toString()]?.billable), source: "timer",
    });
  }

  console.log(`[seed] Workspace "${ws.name}" created (timezone ${TZ}, week of ${startOfWeek(today)})`);
  console.log(`[seed] ${users.length} members, ${tasks.length} tasks, ${entries.length + 3} time entries`);
  console.log(`[seed] Log in with any of these (password: ${DEMO_PASSWORD}):`);
  users.filter((u) => u.active).forEach((u) => console.log(`         ${u.role.padEnd(8)} ${u.email}`));
  await disconnectDB();
}

run().catch(async (err) => {
  console.error("[seed] Failed:", err);
  await disconnectDB();
  process.exit(1);
});
