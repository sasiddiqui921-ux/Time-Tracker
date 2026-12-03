import { Router } from "express";
import { z } from "zod";
import { Project, Tag, Task, TimeEntry, User, Workspace, TASK_STATUSES } from "../models/index.js";
import { isManagerOrAbove, requireRole } from "../middleware/auth.js";
import { validate, objectId, nullableId } from "../middleware/validate.js";
import { ApiError } from "../utils/ApiError.js";
import { assertInWorkspace } from "../utils/refs.js";

const router = Router();

const body = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).default(""),
  project: objectId,
  assignee: nullableId,
  status: z.enum(TASK_STATUSES).default("Open"),
  dueDate: z.coerce.date().nullable().optional(),
  estimateMin: z.number().int().min(0).default(0),
  tags: z.array(objectId).max(50).default([]),
});

async function load(req) {
  const t = await Task.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!t) throw ApiError.notFound("Task not found");
  return t;
}

async function checkRefs(req, data) {
  if (data.project) await assertInWorkspace(Project, data.project, req.workspaceId, "project");
  if (data.assignee) await assertInWorkspace(User, data.assignee, req.workspaceId, "assignee");
  if (data.tags) await assertInWorkspace(Tag, data.tags, req.workspaceId, "tag");
}

async function myProjectIds(user) {
  return (await Project.find({ workspace: user.workspace, members: user._id }, "_id").lean()).map((p) => p._id);
}

/** Users can work with tasks assigned to them or in projects they belong to. */
async function assertCanTouch(req, task) {
  if (isManagerOrAbove(req.user)) return;
  if (task.assignee?.equals(req.user._id)) return;
  const ids = await myProjectIds(req.user);
  if (!ids.some((id) => id.equals(task.project))) throw ApiError.forbidden();
}

/** Query: project, assignee (id or "me"), status, q (search key/title). */
router.get("/", async (req, res) => {
  const filter = { workspace: req.workspaceId };
  const { project, assignee, status, q } = req.query;
  if (project) filter.project = project;
  if (assignee) filter.assignee = assignee === "me" ? req.user._id : assignee;
  if (status) filter.status = status;
  if (q) {
    const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ title: rx }, { key: rx }];
  }
  if (!isManagerOrAbove(req.user)) {
    const own = { $or: [{ assignee: req.user._id }, { project: { $in: await myProjectIds(req.user) } }] };
    Object.assign(filter, filter.$or ? { $and: [{ $or: filter.$or }, own] } : own);
    if (filter.$and) delete filter.$or;
  }

  const tasks = await Task.find(filter).sort({ status: 1, dueDate: 1, createdAt: -1 })
    .populate("project", "name color").populate("assignee", "name color").populate("tags", "name isWorkType");
  const spent = await TimeEntry.aggregate([
    { $match: { workspace: req.workspaceId, task: { $in: tasks.map((t) => t._id) }, end: { $ne: null } } },
    { $group: { _id: "$task", ms: { $sum: { $subtract: ["$end", "$start"] } } } },
  ]);
  res.json({
    tasks: tasks.map((t) => ({ ...t.toJSON(), trackedMin: Math.round((spent.find((s) => s._id.equals(t._id))?.ms ?? 0) / 60000) })),
  });
});

router.get("/:id", async (req, res) => {
  const task = await load(req);
  await assertCanTouch(req, task);
  await task.populate([{ path: "project", select: "name color" }, { path: "assignee", select: "name color" }, { path: "tags", select: "name isWorkType" }]);
  res.json({ task });
});

router.post("/", validate({ body }), async (req, res) => {
  await checkRefs(req, req.body);
  if (!isManagerOrAbove(req.user)) {
    const ids = await myProjectIds(req.user);
    if (!ids.some((id) => id.equals(req.body.project))) throw ApiError.forbidden("You can only create tasks in your projects");
    req.body.assignee = req.user.id; // regular users create tasks for themselves
  }
  const ws = await Workspace.findByIdAndUpdate(req.workspaceId, { $inc: { taskCounter: 1 } }, { new: true });
  const task = await Task.create({
    ...req.body,
    key: `${ws.taskKeyPrefix}-${ws.taskCounter}`,
    workspace: req.workspaceId,
    createdBy: req.user._id,
  });
  res.status(201).json({ task });
});

router.patch("/:id", validate({ body: body.partial() }), async (req, res) => {
  const task = await load(req);
  await assertCanTouch(req, task);
  if (!isManagerOrAbove(req.user)) {
    // Regular users may update status/description/estimate/tags only.
    const blocked = ["project", "assignee", "title", "dueDate"].filter((k) => k in req.body);
    if (blocked.length) throw ApiError.forbidden(`Only managers can change ${blocked.join(", ")}`);
  }
  await checkRefs(req, req.body);
  Object.assign(task, req.body);
  await task.save();
  res.json({ task });
});

router.delete("/:id", requireRole("Manager"), async (req, res) => {
  const task = await load(req);
  await TimeEntry.updateMany({ task: task._id }, { $set: { task: null } });
  await task.deleteOne();
  res.status(204).end();
});

export default router;
