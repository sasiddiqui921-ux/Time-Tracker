import { Router } from "express";
import { z } from "zod";
import { Project, Tag, Task, Team, TimeEntry, User } from "../models/index.js";
import { isAdmin } from "../middleware/auth.js";
import { validate, objectId, nullableId, isoDate } from "../middleware/validate.js";
import { ApiError } from "../utils/ApiError.js";
import { assertInWorkspace } from "../utils/refs.js";
import { dayRange, visibleMemberIds } from "../utils/scope.js";

const router = Router();
const POPULATE = [
  { path: "task", select: "key title" },
  { path: "project", select: "name color billable" },
  { path: "tags", select: "name isWorkType" },
  { path: "member", select: "name color" },
];

const entryFields = {
  description: z.string().trim().max(500).optional(),
  task: nullableId,
  project: nullableId,
  tags: z.array(objectId).max(50).optional(),
  billable: z.boolean().optional(),
  isBreak: z.boolean().optional(),
};

/** Fill project/tags/billable from the task and project when not given; enforce workspace rules. */
async function normalize(req, data, existing) {
  if (data.task) {
    await assertInWorkspace(Task, data.task, req.workspaceId, "task");
    const task = await Task.findById(data.task, "project tags title").lean();
    if (data.project === undefined) data.project = task.project.toString();
    if (data.tags === undefined && !existing) data.tags = task.tags.map(String);
    if (!data.description && !existing) data.description = task.title;
  }
  if (data.project) await assertInWorkspace(Project, data.project, req.workspaceId, "project");
  if (data.tags?.length) await assertInWorkspace(Tag, data.tags, req.workspaceId, "tag");
  if (data.billable === undefined && data.project !== undefined && !existing) {
    data.billable = data.project ? Boolean((await Project.findById(data.project, "billable").lean())?.billable) : false;
  }
  const isBreak = data.isBreak ?? existing?.isBreak;
  if (isBreak) {
    Object.assign(data, { project: null, task: null, tags: [], billable: false, description: data.description || "Break" });
  } else if (req.workspace.settings.requireProject && !(data.project ?? existing?.project)) {
    throw ApiError.badRequest("A project is required for time entries in this workspace");
  }
  return data;
}

/** Locked entries (explicitly, or older than the workspace lock period) can only be changed by admins. */
function assertEditable(req, entry) {
  if (!entry.member.equals(req.user._id) && !isAdmin(req.user)) throw ApiError.forbidden("You can only edit your own time");
  if (isAdmin(req.user)) return;
  if (entry.locked) throw ApiError.forbidden("This entry is locked");
  const days = req.workspace.settings.lockAfterDays;
  if (days > 0 && entry.start < new Date(Date.now() - days * 86400000)) throw ApiError.forbidden(`Entries older than ${days} days are locked`);
}

async function load(req) {
  const e = await TimeEntry.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!e) throw ApiError.notFound("Time entry not found");
  return e;
}

/**
 * GET /api/time-entries?from=YYYY-MM-DD&to=YYYY-MM-DD&member=<id|me>&team=<id>&project=<id>
 * Defaults to the current user's entries for today.
 */
router.get(
  "/",
  validate({ query: z.object({ from: isoDate.optional(), to: isoDate.optional(), member: z.string().optional(), team: objectId.optional(), project: objectId.optional() }) }),
  async (req, res) => {
    const q = req.validatedQuery;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: req.tz }).format(new Date());
    const { start, end } = dayRange(q.from ?? today, q.to ?? q.from ?? today, req.tz);
    const visible = await visibleMemberIds(req.user);

    let members;
    if (q.team) {
      const team = await Team.findOne({ _id: q.team, workspace: req.workspaceId }, "members").lean();
      if (!team) throw ApiError.notFound("Team not found");
      members = team.members.map(String);
    } else if (q.member === "all") {
      members = visible; // null = everyone
    } else {
      members = [!q.member || q.member === "me" ? req.user.id : q.member];
    }
    if (visible && members) members = members.filter((m) => visible.includes(m));
    if (visible && !members) members = visible;
    if (members && !members.length) throw ApiError.forbidden("You can't view this member's time");

    const filter = { workspace: req.workspaceId, start: { $gte: start, $lt: end } };
    if (members) filter.member = { $in: members };
    if (q.project) filter.project = q.project;

    const entries = await TimeEntry.find(filter).sort({ start: -1 }).limit(5000).populate(POPULATE);
    const sum = (list) => list.reduce((s, e) => s + e.durationMin, 0);
    const work = entries.filter((e) => !e.isBreak);
    res.json({
      entries,
      summary: {
        totalMin: sum(work),
        breakMin: sum(entries.filter((e) => e.isBreak)),
        billableMin: sum(work.filter((e) => e.billable)),
      },
    });
  },
);

const createBody = z.object({
  ...entryFields,
  start: z.coerce.date(),
  end: z.coerce.date(),
  member: objectId.optional(), // admins can add time for others
});

router.post("/", validate({ body: createBody }), async (req, res) => {
  const data = { ...req.body };
  if (data.end <= data.start) throw ApiError.badRequest("End must be after start");
  if (data.member && data.member !== req.user.id) {
    if (!isAdmin(req.user)) throw ApiError.forbidden("Only admins can add time for other members");
    await assertInWorkspace(User, data.member, req.workspaceId, "member");
  }
  await normalize(req, data);
  const entry = await TimeEntry.create({ ...data, member: data.member ?? req.user._id, workspace: req.workspaceId, source: "manual" });
  await entry.populate(POPULATE);
  res.status(201).json({ entry });
});

const patchBody = z.object({ ...entryFields, start: z.coerce.date().optional(), end: z.coerce.date().optional(), locked: z.boolean().optional() });

router.patch("/:id", validate({ body: patchBody }), async (req, res) => {
  const entry = await load(req);
  assertEditable(req, entry);
  if ("locked" in req.body && !isAdmin(req.user) && req.body.locked === false) throw ApiError.forbidden("Only admins can unlock entries");
  if (entry.end === null && "end" in req.body) throw ApiError.badRequest("Stop the timer to set an end time");
  const data = await normalize(req, { ...req.body }, entry);
  Object.assign(entry, data);
  if (entry.end && entry.end <= entry.start) throw ApiError.badRequest("End must be after start");
  await entry.save();
  await entry.populate(POPULATE);
  res.json({ entry });
});

router.delete("/:id", async (req, res) => {
  const entry = await load(req);
  assertEditable(req, entry);
  await entry.deleteOne();
  res.status(204).end();
});

/** Bulk change project / tags / work type / billable / locked for several entries. */
router.post(
  "/bulk",
  validate({
    body: z.object({
      ids: z.array(objectId).min(1).max(500),
      action: z.enum(["update", "delete", "addTag", "setWorkType"]),
      patch: z.object({ project: nullableId, billable: z.boolean().optional(), locked: z.boolean().optional() }).optional(),
      tag: objectId.optional(),
    }),
  }),
  async (req, res) => {
    const { ids, action, patch, tag } = req.body;
    const entries = await TimeEntry.find({ _id: { $in: ids }, workspace: req.workspaceId });
    if (entries.length !== ids.length) throw ApiError.notFound("Some entries were not found");
    entries.forEach((e) => assertEditable(req, e));

    if (action === "delete") {
      await TimeEntry.deleteMany({ _id: { $in: ids } });
      return res.json({ deleted: ids.length });
    }
    let tagDoc;
    if (tag) {
      tagDoc = await Tag.findOne({ _id: tag, workspace: req.workspaceId });
      if (!tagDoc) throw ApiError.badRequest("Unknown tag");
    }
    if (patch?.project) await assertInWorkspace(Project, patch.project, req.workspaceId, "project");
    if (patch?.locked === false && !isAdmin(req.user)) throw ApiError.forbidden("Only admins can unlock entries");
    const workTypeIds = action === "setWorkType"
      ? (await Tag.find({ workspace: req.workspaceId, isWorkType: true }, "_id").lean()).map((t) => t._id.toString())
      : [];

    for (const e of entries) {
      if (e.isBreak) continue;
      if (action === "update" && patch) Object.assign(e, patch);
      if (action === "addTag" && tagDoc && !e.tags.some((t) => t.equals(tagDoc._id))) e.tags.push(tagDoc._id);
      if (action === "setWorkType" && tagDoc) e.tags = [...e.tags.filter((t) => !workTypeIds.includes(t.toString())), tagDoc._id];
      await e.save();
    }
    res.json({ updated: entries.length });
  },
);

/** Activity samples (0-100 per interval), e.g. from a desktop tracker. Own entries only. */
router.post(
  "/:id/activity",
  validate({ body: z.object({ samples: z.array(z.object({ at: z.coerce.date(), level: z.number().min(0).max(100) })).min(1).max(1000) }) }),
  async (req, res) => {
    const entry = await load(req);
    if (!entry.member.equals(req.user._id)) throw ApiError.forbidden();
    if (!req.workspace.settings.trackActivity) throw ApiError.badRequest("Activity tracking is disabled for this workspace");
    entry.activity.push(...req.body.samples);
    await entry.save();
    res.json({ count: entry.activity.length });
  },
);

export { POPULATE, normalize };
export default router;
