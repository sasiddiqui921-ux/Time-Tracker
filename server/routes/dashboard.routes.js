import { Router } from "express";
import { z } from "zod";
import { Task, Team, TimeEntry, User } from "../models/index.js";
import { validate, objectId, isoDate } from "../middleware/validate.js";
import { ApiError } from "../utils/ApiError.js";
import { activityOf, addDays, daysBetween, loadEntries, startOfWeek } from "../utils/analytics.js";
import { canSeeMember, localDay, visibleMemberIds } from "../utils/scope.js";

const router = Router();
const today = (req) => localDay(new Date(), req.tz);
const sum = (list) => Math.round(list.reduce((s, e) => s + e.minutes, 0));

/** GET /api/dashboard/my-work — the current user's overview. */
router.get("/my-work", async (req, res) => {
  const t = today(req);
  const weekStart = startOfWeek(t, req.workspace.settings.weekStart);
  const weekDays = daysBetween(weekStart, addDays(weekStart, 6));
  const entries = await loadEntries(req, { from: addDays(weekStart, -7), to: weekDays[6], member: req.user.id });
  const week = entries.filter((e) => e.day >= weekStart);
  const lastWeek = entries.filter((e) => e.day < weekStart);

  const tasks = await Task.find({ workspace: req.workspaceId, assignee: req.user._id })
    .sort({ dueDate: 1 }).populate("project", "name color").populate("tags", "name isWorkType");
  const spent = await TimeEntry.aggregate([
    { $match: { task: { $in: tasks.map((x) => x._id) }, member: req.user._id, end: { $ne: null } } },
    { $group: { _id: "$task", ms: { $sum: { $subtract: ["$end", "$start"] } } } },
  ]);

  const byDay = weekDays.map((d) => {
    const rec = {};
    week.filter((e) => e.day === d).forEach((e) => {
      const k = e.project?._id.toString() ?? "none";
      rec[k] = Math.round((rec[k] ?? 0) + e.minutes);
    });
    return { date: d, byProject: rec };
  });
  const projects = {};
  week.forEach((e) => { if (e.project) projects[e.project._id] = { id: e.project._id, name: e.project.name, color: e.project.color }; });

  res.json({
    today: t,
    week: { from: weekStart, to: weekDays[6] },
    totals: {
      todayMin: sum(entries.filter((e) => e.day === t)),
      weekMin: sum(week),
      lastWeekMin: sum(lastWeek),
      weekBillableMin: sum(week.filter((e) => e.billable)),
      openTasks: tasks.filter((x) => x.status !== "Done").length,
      doneTasks: tasks.filter((x) => x.status === "Done").length,
    },
    byDay,
    projects: Object.values(projects),
    tasks: tasks.map((x) => ({ ...x.toJSON(), trackedMin: Math.round((spent.find((s) => s._id.equals(x._id))?.ms ?? 0) / 60000) })),
    deadlines: tasks.filter((x) => x.status !== "Done" && x.dueDate).slice(0, 5),
  });
});

/** GET /api/dashboard/team?team=<id> — who is working now, today/week totals per member. */
router.get("/team", validate({ query: z.object({ team: objectId.optional() }) }), async (req, res) => {
  const t = today(req);
  const weekStart = startOfWeek(t, req.workspace.settings.weekStart);
  const weekDays = daysBetween(weekStart, addDays(weekStart, 6));
  const visible = await visibleMemberIds(req.user);

  const filter = { workspace: req.workspaceId, active: true, status: "active" };
  if (req.validatedQuery.team) {
    const team = await Team.findOne({ _id: req.validatedQuery.team, workspace: req.workspaceId }, "members").lean();
    if (!team) throw ApiError.notFound("Team not found");
    filter._id = { $in: team.members };
  }
  let members = await User.find(filter).sort({ name: 1 });
  if (visible) members = members.filter((m) => visible.includes(m.id));

  const entries = await loadEntries(req, { from: weekStart, to: weekDays[6] });
  const running = await TimeEntry.find({ workspace: req.workspaceId, end: null, member: { $in: members.map((m) => m._id) } })
    .populate("task", "key title").populate("project", "name color").lean();

  const rows = members.map((m) => {
    const mine = entries.filter((e) => e.member._id.equals(m._id));
    const todays = mine.filter((e) => e.day === t);
    const live = running.find((r) => r.member.equals(m._id));
    const last = [...todays].filter((e) => e.end).sort((a, b) => b.end - a.end)[0];
    return {
      member: { id: m.id, name: m.name, color: m.color, title: m.title, role: m.role },
      status: live ? "working" : todays.length ? "idle" : "offline",
      current: live ? { description: live.description, task: live.task, project: live.project, since: live.start } : null,
      last: !live && last ? { description: last.description, task: last.task, end: last.end } : null,
      todayMin: sum(todays),
      weekMin: sum(mine),
      perDay: weekDays.map((d) => ({ date: d, minutes: sum(mine.filter((e) => e.day === d)) })),
    };
  });

  res.json({
    totals: {
      members: rows.length,
      working: rows.filter((r) => r.status === "working").length,
      todayMin: rows.reduce((s, r) => s + r.todayMin, 0),
      weekMin: rows.reduce((s, r) => s + r.weekMin, 0),
    },
    members: rows,
  });
});

/**
 * GET /api/dashboard/activity?member=<id>&date=YYYY-MM-DD
 * Day activity (samples, hourly averages) for one member + a weekly team heatmap.
 */
router.get(
  "/activity",
  validate({ query: z.object({ member: objectId.optional(), date: isoDate.optional() }) }),
  async (req, res) => {
    const q = req.validatedQuery;
    const memberId = q.member ?? req.user.id;
    if (!(await canSeeMember(req.user, memberId))) throw ApiError.forbidden("You can't view this member's activity");
    const date = q.date ?? today(req);
    const weekStart = startOfWeek(date, req.workspace.settings.weekStart);
    const weekDays = daysBetween(weekStart, addDays(weekStart, 6));

    const day = await loadEntries(req, { from: date, to: date, member: memberId, includeBreaks: true });
    const samples = day.flatMap(activityOf);
    const avg = (list) => (list.length ? Math.round(list.reduce((s, x) => s + x.level, 0) / list.length) : null);
    const hourOf = (d) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: req.tz, hour: "2-digit", hourCycle: "h23" }).format(d));

    const hourly = Array.from({ length: 24 }, (_, h) => {
      const hs = samples.filter((s) => hourOf(s.at) === h);
      return { hour: h, average: avg(hs), samples: hs.length };
    });

    const week = await loadEntries(req, { from: weekStart, to: weekDays[6] });
    const heat = {};
    week.forEach((e) => {
      const k = e.member._id.toString();
      heat[k] ??= { member: { id: k, name: e.member.name, color: e.member.color }, days: {} };
      (heat[k].days[e.day] ??= []).push(...activityOf(e));
    });

    const work = day.filter((e) => !e.isBreak);
    res.json({
      date,
      member: memberId,
      summary: {
        averageActivity: avg(samples), // null when no samples were recorded
        trackedMin: sum(work),
        activeMin: Math.round(samples.reduce((s, x) => s + (x.level / 100) * 10, 0)),
        entries: work.length,
      },
      entries: day.map((e) => ({
        id: e._id, start: e.start, end: e.end, isBreak: e.isBreak, description: e.description,
        task: e.task, project: e.project ? { id: e.project._id, name: e.project.name, color: e.project.color } : null,
        activity: activityOf(e),
      })),
      hourly,
      weekHeatmap: Object.values(heat).map((h) => ({
        member: h.member,
        days: weekDays.map((d) => ({ date: d, average: avg(h.days[d] ?? []) })),
      })),
    });
  },
);

export default router;
