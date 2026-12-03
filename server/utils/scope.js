import { Team } from "../models/index.js";
import { isAdmin } from "../middleware/auth.js";

/**
 * Member ids the current user may see time/reports for:
 *  - Owner/Admin: everyone in the workspace (returns null = no restriction)
 *  - Manager: themself + members of teams they manage
 *  - User: only themself
 */
export async function visibleMemberIds(user) {
  if (isAdmin(user)) return null;
  const ids = new Set([user.id]);
  if (user.role === "Manager") {
    const teams = await Team.find({ workspace: user.workspace, manager: user._id }, "members").lean();
    teams.forEach((t) => t.members.forEach((m) => ids.add(m.toString())));
  }
  return [...ids];
}

export async function canSeeMember(user, memberId) {
  const ids = await visibleMemberIds(user);
  return ids === null || ids.includes(memberId.toString());
}

/** Offset (ms) of an IANA timezone from UTC at a given instant. */
function tzOffsetMs(instant, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(instant);
  const p = Object.fromEntries(parts.map((x) => [x.type, Number(x.value)]));
  const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUTC - Math.floor(instant.getTime() / 1000) * 1000;
}

/** UTC instant of local midnight for YYYY-MM-DD in `timeZone`. */
export function zonedMidnight(isoDay, timeZone = "UTC") {
  const [y, m, d] = isoDay.split("-").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d));
  let t = guess.getTime() - tzOffsetMs(guess, timeZone);
  t = guess.getTime() - tzOffsetMs(new Date(t), timeZone); // second pass handles DST edges
  return new Date(t);
}

/** [start, end) instants covering whole days from..to (inclusive) in `timeZone`. */
export function dayRange(from, to, timeZone = "UTC") {
  const [y, m, d] = to.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return { start: zonedMidnight(from, timeZone), end: zonedMidnight(next, timeZone) };
}

/** YYYY-MM-DD of an instant in `timeZone`. */
export function localDay(instant, timeZone = "UTC") {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
}

export function isValidTimeZone(tz) {
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
}
