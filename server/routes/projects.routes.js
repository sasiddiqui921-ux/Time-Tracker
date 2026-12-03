import { Router } from "express";
import { z } from "zod";
import { Client, Project, Task, TimeEntry, User } from "../models/index.js";
import { isManagerOrAbove, requireRole } from "../middleware/auth.js";
import { validate, objectId, nullableId, hexColor } from "../middleware/validate.js";
import { ApiError } from "../utils/ApiError.js";
import { assertInWorkspace } from "../utils/refs.js";

const router = Router();

const body = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().max(4).optional(),
  color: hexColor.default("#257de0"),
  client: nullableId,
  billable: z.boolean().default(true),
  rate: z.number().min(0).default(0),
  budgetHours: z.number().min(0).default(0),
  archived: z.boolean().default(false),
  members: z.array(objectId).max(1000).default([]),
});

const autoCode = (name) => name.split(/\s+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase();

async function load(req) {
  const p = await Project.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!p) throw ApiError.notFound("Project not found");
  return p;
}

async function checkRefs(req, data) {
  if (data.client) await assertInWorkspace(Client, data.client, req.workspaceId, "client");
  if (data.members) await assertInWorkspace(User, data.members, req.workspaceId, "member");
}

/**
 * Lists projects with tracked minutes and task counts.
 * Regular users only see projects they're a member of. ?archived=true|false|all (default false)
 */
router.get("/", async (req, res) => {
  const filter = { workspace: req.workspaceId };
  const archived = req.query.archived ?? "false";
  if (archived !== "all") filter.archived = archived === "true";
  if (!isManagerOrAbove(req.user)) filter.members = req.user._id;

  const projects = await Project.find(filter).sort({ name: 1 }).populate("client", "name").populate("members", "name color");
  const ids = projects.map((p) => p._id);
  const [spent, taskCounts] = await Promise.all([
    TimeEntry.aggregate([
      { $match: { workspace: req.workspaceId, project: { $in: ids }, isBreak: false, end: { $ne: null } } },
      { $group: { _id: "$project", ms: { $sum: { $subtract: ["$end", "$start"] } } } },
    ]),
    Task.aggregate([{ $match: { workspace: req.workspaceId, project: { $in: ids } } }, { $group: { _id: "$project", n: { $sum: 1 } } }]),
  ]);
  res.json({
    projects: projects.map((p) => ({
      ...p.toJSON(),
      trackedMin: Math.round((spent.find((s) => s._id.equals(p._id))?.ms ?? 0) / 60000),
      taskCount: taskCounts.find((t) => t._id.equals(p._id))?.n ?? 0,
    })),
  });
});

router.get("/:id", async (req, res) => {
  const p = await (await load(req)).populate([{ path: "client", select: "name" }, { path: "members", select: "name color" }]);
  res.json({ project: p });
});

router.post("/", requireRole("Admin"), validate({ body }), async (req, res) => {
  await checkRefs(req, req.body);
  const project = await Project.create({ ...req.body, code: req.body.code || autoCode(req.body.name), workspace: req.workspaceId });
  res.status(201).json({ project });
});

router.patch("/:id", requireRole("Admin"), validate({ body: body.partial() }), async (req, res) => {
  const project = await load(req);
  await checkRefs(req, req.body);
  Object.assign(project, req.body);
  await project.save();
  res.json({ project });
});

router.delete("/:id", requireRole("Admin"), async (req, res) => {
  const project = await load(req);
  if (await TimeEntry.exists({ project: project._id })) {
    throw ApiError.conflict("This project has tracked time. Archive it instead to keep reports intact.");
  }
  await Task.deleteMany({ project: project._id });
  await project.deleteOne();
  res.status(204).end();
});

export default router;
