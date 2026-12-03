import { Router } from "express";
import { z } from "zod";
import { Client, Project, TimeEntry } from "../models/index.js";
import { requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { ApiError } from "../utils/ApiError.js";

const router = Router();

const body = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.union([z.string().trim().toLowerCase().email(), z.literal("")]).default(""),
  currency: z.string().length(3).toUpperCase().default("USD"),
  rate: z.number().min(0).default(0),
});

async function load(req) {
  const c = await Client.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!c) throw ApiError.notFound("Client not found");
  return c;
}

/** Lists clients with their projects, tracked minutes and billable amount (all time). */
router.get("/", async (req, res) => {
  const [clients, projects] = await Promise.all([
    Client.find({ workspace: req.workspaceId }).sort({ name: 1 }),
    Project.find({ workspace: req.workspaceId, client: { $ne: null } }, "name color client rate billable archived").lean(),
  ]);
  const totals = await TimeEntry.aggregate([
    { $match: { workspace: req.workspaceId, isBreak: false, end: { $ne: null }, project: { $in: projects.map((p) => p._id) } } },
    { $group: { _id: { project: "$project", billable: "$billable" }, ms: { $sum: { $subtract: ["$end", "$start"] } } } },
  ]);
  res.json({
    clients: clients.map((c) => {
      const ps = projects.filter((p) => p.client.equals(c._id));
      let minutes = 0;
      let amount = 0;
      totals.forEach((t) => {
        const p = ps.find((x) => x._id.equals(t._id.project));
        if (!p) return;
        const min = t.ms / 60000;
        minutes += min;
        if (t._id.billable) amount += (min / 60) * p.rate;
      });
      return {
        ...c.toJSON(),
        projects: ps.map((p) => ({ id: p._id, name: p.name, color: p.color, archived: p.archived })),
        trackedMin: Math.round(minutes),
        billableAmount: Math.round(amount * 100) / 100,
      };
    }),
  });
});

router.get("/:id", async (req, res) => res.json({ client: await load(req) }));

router.post("/", requireRole("Admin"), validate({ body }), async (req, res) => {
  const client = await Client.create({ ...req.body, workspace: req.workspaceId });
  res.status(201).json({ client });
});

router.patch("/:id", requireRole("Admin"), validate({ body: body.partial() }), async (req, res) => {
  const client = await load(req);
  Object.assign(client, req.body);
  await client.save();
  res.json({ client });
});

router.delete("/:id", requireRole("Admin"), async (req, res) => {
  const client = await load(req);
  if (await Project.exists({ client: client._id })) throw ApiError.conflict("This client still has projects. Move or delete them first.");
  await client.deleteOne();
  res.status(204).end();
});

export default router;
