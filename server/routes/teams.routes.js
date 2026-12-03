import { Router } from "express";
import { z } from "zod";
import { Team, User } from "../models/index.js";
import { requireRole } from "../middleware/auth.js";
import { validate, objectId } from "../middleware/validate.js";
import { ApiError } from "../utils/ApiError.js";
import { assertInWorkspace } from "../utils/refs.js";

const router = Router();

const body = z.object({
  name: z.string().trim().min(1).max(80),
  manager: objectId,
  members: z.array(objectId).max(1000).default([]),
});

async function load(req) {
  const t = await Team.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!t) throw ApiError.notFound("Team not found");
  return t;
}

router.get("/", async (req, res) => {
  const teams = await Team.find({ workspace: req.workspaceId }).sort({ name: 1 })
    .populate("manager", "name color title").populate("members", "name color title active");
  res.json({ teams });
});

router.get("/:id", async (req, res) => {
  const team = await (await load(req)).populate([{ path: "manager", select: "name color title" }, { path: "members", select: "name color title active" }]);
  res.json({ team });
});

router.post("/", requireRole("Admin"), validate({ body }), async (req, res) => {
  const members = [...new Set([...req.body.members, req.body.manager])];
  await assertInWorkspace(User, members, req.workspaceId, "member");
  const team = await Team.create({ ...req.body, members, workspace: req.workspaceId });
  res.status(201).json({ team });
});

router.patch("/:id", requireRole("Admin"), validate({ body: body.partial() }), async (req, res) => {
  const team = await load(req);
  Object.assign(team, req.body);
  team.members = [...new Set([...team.members.map(String), team.manager.toString()])];
  await assertInWorkspace(User, team.members, req.workspaceId, "member");
  await team.save();
  res.json({ team });
});

router.delete("/:id", requireRole("Admin"), async (req, res) => {
  await (await load(req)).deleteOne();
  res.status(204).end();
});

export default router;
