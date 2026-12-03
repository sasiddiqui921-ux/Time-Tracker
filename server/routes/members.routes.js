import { Router } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { User, Team, Project, Task, TimeEntry } from "../models/index.js";
import { isAdmin, requireRole, roleRank } from "../middleware/auth.js";
import { validate, hexColor } from "../middleware/validate.js";
import { ApiError } from "../utils/ApiError.js";
import { publicUrl } from "../utils/publicUrl.js";

const router = Router();
const PALETTE = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function newInvite() {
  const token = crypto.randomBytes(32).toString("hex");
  return { token, hash: crypto.createHash("sha256").update(token).digest("hex"), expires: new Date(Date.now() + INVITE_TTL_MS) };
}
const inviteUrl = (req, token) => `${publicUrl(req)}/accept-invite?token=${token}`;

/** Hide cost rates from non-admins. */
function present(user, viewer) {
  const json = user.toJSON();
  if (!isAdmin(viewer) && json.id !== viewer.id) delete json.rate;
  return json;
}

async function loadMember(req) {
  const m = await User.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!m) throw ApiError.notFound("Member not found");
  return m;
}

router.get("/", async (req, res) => {
  const filter = { workspace: req.workspaceId };
  if (req.query.active === "true") filter.active = true;
  const members = await User.find(filter).sort({ name: 1 });
  const teams = await Team.find({ workspace: req.workspaceId }, "name members").lean();
  res.json({
    members: members.map((m) => ({
      ...present(m, req.user),
      teams: teams.filter((t) => t.members.some((x) => x.equals(m._id))).map((t) => ({ id: t._id, name: t.name })),
    })),
  });
});

router.get("/:id", async (req, res) => {
  res.json({ member: present(await loadMember(req), req.user) });
});

router.post(
  "/invite",
  requireRole("Admin"),
  validate({
    body: z.object({
      name: z.string().trim().min(1).max(120),
      email: z.string().trim().toLowerCase().email(),
      role: z.enum(["Admin", "Manager", "User"]).default("User"),
      title: z.string().trim().max(120).default(""),
      rate: z.number().min(0).default(0),
      color: hexColor.optional(),
    }),
  }),
  async (req, res) => {
    if (roleRank(req.body.role) > roleRank(req.user.role)) throw ApiError.forbidden("You can't grant a role higher than your own");
    if (await User.exists({ email: req.body.email })) throw ApiError.conflict("A user with this email already exists");
    const count = await User.countDocuments({ workspace: req.workspaceId });
    const inv = newInvite();
    const member = await User.create({
      ...req.body,
      color: req.body.color ?? PALETTE[count % PALETTE.length],
      workspace: req.workspaceId,
      status: "invited",
      inviteTokenHash: inv.hash,
      inviteExpires: inv.expires,
    });
    // No email service yet: return the link so the admin can share it.
    res.status(201).json({ member: present(member, req.user), inviteUrl: inviteUrl(req, inv.token), inviteExpires: inv.expires });
  },
);

router.post("/:id/resend-invite", requireRole("Admin"), async (req, res) => {
  const member = await loadMember(req);
  if (member.status !== "invited") throw ApiError.badRequest("Member has already joined");
  const inv = newInvite();
  member.inviteTokenHash = inv.hash;
  member.inviteExpires = inv.expires;
  await member.save();
  res.json({ inviteUrl: inviteUrl(req, inv.token), inviteExpires: inv.expires });
});

router.patch(
  "/:id",
  requireRole("Admin"),
  validate({
    body: z.object({
      name: z.string().trim().min(1).max(120).optional(),
      title: z.string().trim().max(120).optional(),
      role: z.enum(["Admin", "Manager", "User"]).optional(),
      rate: z.number().min(0).optional(),
      color: hexColor.optional(),
      active: z.boolean().optional(),
    }),
  }),
  async (req, res) => {
    const member = await loadMember(req);
    if (member.role === "Owner" && (req.body.role || req.body.active === false)) throw ApiError.forbidden("The owner's role and status can't be changed");
    if (roleRank(member.role) > roleRank(req.user.role)) throw ApiError.forbidden();
    if (req.body.role && roleRank(req.body.role) > roleRank(req.user.role)) throw ApiError.forbidden("You can't grant a role higher than your own");
    if (member.id === req.user.id && (req.body.role || req.body.active === false)) throw ApiError.forbidden("You can't change your own role or status");
    Object.assign(member, req.body);
    await member.save();
    if (req.body.active === false) await TimeEntry.updateMany({ member: member._id, end: null }, [{ $set: { end: "$$NOW", running: false } }]);
    res.json({ member: present(member, req.user) });
  },
);

/** Hard delete only members without tracked time; otherwise deactivate them instead. */
router.delete("/:id", requireRole("Admin"), async (req, res) => {
  const member = await loadMember(req);
  if (member.role === "Owner") throw ApiError.forbidden("The owner can't be removed");
  if (member.id === req.user.id) throw ApiError.forbidden("You can't remove yourself");
  if (roleRank(member.role) > roleRank(req.user.role)) throw ApiError.forbidden();
  if (await TimeEntry.exists({ member: member._id })) {
    throw ApiError.conflict("This member has tracked time. Deactivate them instead to keep their history.");
  }
  if (await Team.exists({ manager: member._id })) throw ApiError.conflict("Reassign the teams this member manages first");
  await Promise.all([
    Team.updateMany({ workspace: req.workspaceId }, { $pull: { members: member._id } }),
    Project.updateMany({ workspace: req.workspaceId }, { $pull: { members: member._id } }),
    Task.updateMany({ workspace: req.workspaceId, assignee: member._id }, { $set: { assignee: null } }),
  ]);
  await member.deleteOne();
  res.status(204).end();
});

export default router;
