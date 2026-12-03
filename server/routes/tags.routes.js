import { Router } from "express";
import { z } from "zod";
import { Tag, Task, TimeEntry } from "../models/index.js";
import { requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { ApiError } from "../utils/ApiError.js";

const router = Router();
const body = z.object({ name: z.string().trim().min(1).max(60), isWorkType: z.boolean().default(false) });

async function load(req) {
  const t = await Tag.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!t) throw ApiError.notFound("Tag not found");
  return t;
}

/** Tags with usage: number of tasks and tracked minutes. */
router.get("/", async (req, res) => {
  const tags = await Tag.find({ workspace: req.workspaceId }).sort({ isWorkType: -1, name: 1 });
  const [mins, tasks] = await Promise.all([
    TimeEntry.aggregate([
      { $match: { workspace: req.workspaceId, end: { $ne: null } } },
      { $unwind: "$tags" },
      { $group: { _id: "$tags", ms: { $sum: { $subtract: ["$end", "$start"] } } } },
    ]),
    Task.aggregate([{ $match: { workspace: req.workspaceId } }, { $unwind: "$tags" }, { $group: { _id: "$tags", n: { $sum: 1 } } }]),
  ]);
  res.json({
    tags: tags.map((t) => ({
      ...t.toJSON(),
      trackedMin: Math.round((mins.find((m) => m._id.equals(t._id))?.ms ?? 0) / 60000),
      taskCount: tasks.find((x) => x._id.equals(t._id))?.n ?? 0,
    })),
  });
});

router.post("/", requireRole("Admin"), validate({ body }), async (req, res) => {
  const tag = await Tag.create({ ...req.body, workspace: req.workspaceId });
  res.status(201).json({ tag });
});

router.patch("/:id", requireRole("Admin"), validate({ body: body.partial() }), async (req, res) => {
  const tag = await load(req);
  Object.assign(tag, req.body);
  await tag.save();
  res.json({ tag });
});

router.delete("/:id", requireRole("Admin"), async (req, res) => {
  const tag = await load(req);
  await Promise.all([
    Task.updateMany({ workspace: req.workspaceId }, { $pull: { tags: tag._id } }),
    TimeEntry.updateMany({ workspace: req.workspaceId }, { $pull: { tags: tag._id } }),
  ]);
  await tag.deleteOne();
  res.status(204).end();
});

export default router;
