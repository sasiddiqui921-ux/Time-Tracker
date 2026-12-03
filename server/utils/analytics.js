import { Project, Team, TimeEntry } from "../models/index.js";
import { ApiError } from "./ApiError.js";
import { dayRange, localDay, visibleMemberIds } from "./scope.js";

export const minutesOf = (e, now = new Date()) => Math.max(0, ((e.end ?? now) - e.start) / 60000);

/** List of YYYY-MM-DD strings from..to inclusive. */
export function daysBetween(from, to) {
  const out = [];
  const d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (d <= end && out.length < 400) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function startOfWeek(iso, weekStart = "Monday") {
  const d = new Date(`${iso}T00:00:00Z`);
  const dow = d.getUTCDay(); // 0 = Sunday
  const back = weekStart === "Monday" ? (dow + 6) % 7 : dow;
  return addDays(iso, -back);
}

/**
 * Loads entries visible to `user` for [from, to] with optional filters, as plain objects with
 * populated project (incl. rate/client), task, member and tags, plus a `day` (local YYYY-MM-DD).
 */
export async function loadEntries(req, { from, to, member, team, project, billableOnly, includeBreaks = false }) {
  const { start, end } = dayRange(from, to, req.tz);
  const visible = await visibleMemberIds(req.user);
  let members = null;
  if (team) {
    const t = await Team.findOne({ _id: team, workspace: req.workspaceId }, "members").lean();
    if (!t) throw ApiError.notFound("Team not found");
    members = t.members.map(String);
  }
  if (member) members = members ? members.filter((m) => m === member) : [member];
  if (visible) members = (members ?? visible).filter((m) => visible.includes(m));

  const filter = { workspace: req.workspaceId, start: { $gte: start, $lt: end } };
  if (members) filter.member = { $in: members };
  if (project) filter.project = project;
  if (billableOnly) filter.billable = true;
  if (!includeBreaks) filter.isBreak = false;

  const entries = await TimeEntry.find(filter)
    .sort({ start: 1 })
    .limit(20000)
    .populate({ path: "project", select: "name color rate billable client", populate: { path: "client", select: "name" } })
    .populate("task", "key title")
    .populate("member", "name color")
    .populate("tags", "name isWorkType")
    .lean();
  const now = new Date();
  return entries.map((e) => ({ ...e, minutes: minutesOf(e, now), day: localDay(e.start, req.tz) }));
}

export const amountOf = (e) => (e.billable && e.project ? (e.minutes / 60) * (e.project.rate || 0) : 0);

/** Returns [{ key, name, color }] group descriptors for an entry under `groupBy`. */
export function groupsOf(e, groupBy) {
  switch (groupBy) {
    case "client": {
      const c = e.project?.client;
      return [c ? { key: c._id.toString(), name: c.name, color: null } : { key: "none", name: "No client", color: null }];
    }
    case "member":
      return [{ key: e.member._id.toString(), name: e.member.name, color: e.member.color }];
    case "task":
      return [e.task ? { key: e.task._id.toString(), name: `${e.task.key} ${e.task.title}`, color: null } : { key: "none", name: "No task", color: null }];
    case "tag":
      return e.tags?.length ? e.tags.map((t) => ({ key: t._id.toString(), name: t.name, color: null })) : [{ key: "none", name: "Untagged", color: null }];
    case "project":
    default:
      return [e.project ? { key: e.project._id.toString(), name: e.project.name, color: e.project.color } : { key: "none", name: "No project", color: null }];
  }
}

export async function projectIdsOf(user) {
  return (await Project.find({ workspace: user.workspace, members: user._id }, "_id").lean()).map((p) => p._id);
}

/** Recorded activity samples of an entry (empty when none were sent). */
export function activityOf(e) {
  return e.isBreak ? [] : (e.activity ?? []).map((a) => ({ at: a.at, level: a.level }));
}
