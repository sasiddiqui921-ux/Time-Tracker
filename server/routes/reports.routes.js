import { Router } from "express";
import { z } from "zod";
import { validate, objectId, isoDate } from "../middleware/validate.js";
import { ApiError } from "../utils/ApiError.js";
import { amountOf, daysBetween, groupsOf, loadEntries } from "../utils/analytics.js";

const router = Router();

const query = z.object({
  from: isoDate,
  to: isoDate,
  groupBy: z.enum(["project", "client", "member", "task", "tag"]).default("project"),
  member: objectId.optional(),
  team: objectId.optional(),
  project: objectId.optional(),
  billable: z.enum(["true", "false"]).optional(),
});

function checkRange(q) {
  if (q.from > q.to) throw ApiError.badRequest("`from` must be on or before `to`");
  if (daysBetween(q.from, q.to).length > 366) throw ApiError.badRequest("Range can be at most one year");
}

const round = (n) => Math.round(n * 100) / 100;

/**
 * GET /api/reports/summary?from&to&groupBy&member&team&project&billable
 * Totals, per-group breakdown and per-day series (minutes), scoped to what the user may see.
 */
router.get("/summary", validate({ query }), async (req, res) => {
  const q = req.validatedQuery;
  checkRange(q);
  const entries = await loadEntries(req, { ...q, billableOnly: q.billable === "true" });

  const groups = new Map();
  const days = Object.fromEntries(daysBetween(q.from, q.to).map((d) => [d, {}]));
  let total = 0;
  let billable = 0;
  let amount = 0;

  for (const e of entries) {
    const amt = amountOf(e);
    total += e.minutes;
    if (e.billable) billable += e.minutes;
    amount += amt;
    for (const g of groupsOf(e, q.groupBy)) {
      const cur = groups.get(g.key) ?? { ...g, minutes: 0, billableMinutes: 0, amount: 0, entries: 0 };
      cur.minutes += e.minutes;
      if (e.billable) cur.billableMinutes += e.minutes;
      cur.amount += amt;
      cur.entries += 1;
      groups.set(g.key, cur);
      if (days[e.day]) days[e.day][g.key] = (days[e.day][g.key] ?? 0) + e.minutes;
    }
  }

  res.json({
    range: { from: q.from, to: q.to, timezone: req.tz },
    currency: req.workspace.settings.currency,
    totals: { minutes: Math.round(total), billableMinutes: Math.round(billable), amount: round(amount), entries: entries.length },
    groups: [...groups.values()]
      .sort((a, b) => b.minutes - a.minutes)
      .map((g) => ({ ...g, minutes: Math.round(g.minutes), billableMinutes: Math.round(g.billableMinutes), amount: round(g.amount), share: total ? round(g.minutes / total) : 0 })),
    daily: Object.entries(days).map(([date, byGroup]) => ({
      date,
      byGroup: Object.fromEntries(Object.entries(byGroup).map(([k, v]) => [k, Math.round(v)])),
    })),
  });
});

/** GET /api/reports/detailed?...&page=1&limit=100 — individual entries, newest first. */
router.get(
  "/detailed",
  validate({ query: query.extend({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(500).default(100) }) }),
  async (req, res) => {
    const q = req.validatedQuery;
    checkRange(q);
    const entries = (await loadEntries(req, { ...q, billableOnly: q.billable === "true" })).reverse();
    const page = entries.slice((q.page - 1) * q.limit, q.page * q.limit);
    res.json({
      page: q.page,
      limit: q.limit,
      total: entries.length,
      entries: page.map((e) => ({
        id: e._id,
        date: e.day,
        start: e.start,
        end: e.end,
        minutes: Math.round(e.minutes),
        description: e.description,
        member: { id: e.member._id, name: e.member.name, color: e.member.color },
        project: e.project ? { id: e.project._id, name: e.project.name, color: e.project.color } : null,
        task: e.task ? { id: e.task._id, key: e.task.key, title: e.task.title } : null,
        tags: (e.tags ?? []).map((t) => ({ id: t._id, name: t.name, isWorkType: t.isWorkType })),
        billable: e.billable,
        amount: round(amountOf(e)),
      })),
    });
  },
);

/** GET /api/reports/export.csv?... — CSV download of all matching entries. */
router.get("/export.csv", validate({ query }), async (req, res) => {
  const q = req.validatedQuery;
  checkRange(q);
  const entries = await loadEntries(req, { ...q, billableOnly: q.billable === "true" });
  const cell = (v) => {
    const s = String(v ?? "");
    // quote, and neutralize spreadsheet formula injection
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const time = (d) => (d ? new Intl.DateTimeFormat("en-GB", { timeZone: req.tz, hour: "2-digit", minute: "2-digit" }).format(d) : "");
  const lines = [["Date", "Member", "Client", "Project", "Task", "Description", "Tags", "Start", "End", "Hours", "Billable", "Amount"].map(cell).join(",")];
  for (const e of entries) {
    lines.push([
      e.day, e.member.name, e.project?.client?.name, e.project?.name, e.task?.key, e.description,
      (e.tags ?? []).map((t) => t.name).join("; "), time(e.start), time(e.end),
      (e.minutes / 60).toFixed(2), e.billable ? "yes" : "no", amountOf(e).toFixed(2),
    ].map(cell).join(","));
  }
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="report-${q.from}-to-${q.to}.csv"`);
  res.send("﻿" + lines.join("\r\n"));
});

export default router;
