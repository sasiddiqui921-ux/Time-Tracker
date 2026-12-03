import { Router } from "express";
import crypto from "node:crypto";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { User, Workspace, Tag } from "../models/index.js";
import { requireAuth, signToken } from "../middleware/auth.js";
import { validate, hexColor } from "../middleware/validate.js";
import { ApiError } from "../utils/ApiError.js";

const router = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false,
  message: { error: { message: "Too many attempts. Please wait 15 minutes and try again." } },
});

const password = z.string().min(8, "Password must be at least 8 characters").max(128);
const email = z.string().trim().toLowerCase().email();

export const DEFAULT_TAGS = [
  { name: "Design", isWorkType: true },
  { name: "Development", isWorkType: true },
  { name: "Discussion", isWorkType: true },
  { name: "Testing", isWorkType: true },
  { name: "Bug", isWorkType: false },
  { name: "Urgent", isWorkType: false },
];

function session(user, workspace) {
  return { token: signToken(user), user, workspace };
}

/** Create a new workspace with its Owner account. */
router.post(
  "/register",
  authLimiter,
  validate({ body: z.object({ workspaceName: z.string().trim().min(1).max(120), name: z.string().trim().min(1).max(120), email, password }) }),
  async (req, res) => {
    const { workspaceName, name, email: mail, password: pw } = req.body;
    if (await User.exists({ email: mail })) throw ApiError.conflict("An account with this email already exists");

    const workspace = await Workspace.create({ name: workspaceName });
    try {
      const user = new User({ workspace: workspace._id, name, email: mail, role: "Owner", status: "active" });
      await user.setPassword(pw);
      await user.save();
      workspace.owner = user._id;
      await workspace.save();
      await Tag.insertMany(DEFAULT_TAGS.map((t) => ({ ...t, workspace: workspace._id })));
      res.status(201).json(session(user, workspace));
    } catch (err) {
      await Workspace.deleteOne({ _id: workspace._id });
      throw err;
    }
  },
);

router.post("/login", authLimiter, validate({ body: z.object({ email, password: z.string().min(1) }) }), async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select("+passwordHash");
  const ok = user && (await user.checkPassword(req.body.password));
  if (!ok) throw ApiError.unauthorized("Invalid email or password");
  if (!user.active || user.status !== "active") throw ApiError.forbidden("This account is deactivated");
  user.lastLoginAt = new Date();
  // Hashes made with the older, slower cost (12) are upgraded so later logins are faster.
  if (!user.passwordHash.startsWith("$2b$10$") && !user.passwordHash.startsWith("$2a$10$")) await user.setPassword(req.body.password);
  const [, workspace] = await Promise.all([user.save(), Workspace.findById(user.workspace)]);
  res.json(session(user, workspace));
});

/** Invited members set their password with the token they were given. */
router.post(
  "/accept-invite",
  authLimiter,
  validate({ body: z.object({ token: z.string().min(20), password, name: z.string().trim().min(1).max(120).optional() }) }),
  async (req, res) => {
    const hash = crypto.createHash("sha256").update(req.body.token).digest("hex");
    const user = await User.findOne({ inviteTokenHash: hash, inviteExpires: { $gt: new Date() } }).select("+inviteTokenHash +inviteExpires");
    if (!user) throw ApiError.badRequest("Invite link is invalid or has expired");
    await user.setPassword(req.body.password);
    if (req.body.name) user.name = req.body.name;
    user.status = "active";
    user.inviteTokenHash = undefined;
    user.inviteExpires = undefined;
    user.lastLoginAt = new Date();
    await user.save();
    const workspace = await Workspace.findById(user.workspace);
    res.json(session(user, workspace));
  },
);

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user, workspace: req.workspace });
});

router.patch(
  "/me",
  requireAuth,
  validate({ body: z.object({ name: z.string().trim().min(1).max(120).optional(), title: z.string().trim().max(120).optional(), color: hexColor.optional(), email: email.optional() }) }),
  async (req, res) => {
    if (req.body.email && req.body.email !== req.user.email && (await User.exists({ email: req.body.email }))) {
      throw ApiError.conflict("Email already in use");
    }
    Object.assign(req.user, req.body);
    await req.user.save();
    res.json({ user: req.user });
  },
);

router.post(
  "/change-password",
  requireAuth,
  validate({ body: z.object({ currentPassword: z.string().min(1), newPassword: password }) }),
  async (req, res) => {
    const user = await User.findById(req.user._id).select("+passwordHash");
    if (!(await user.checkPassword(req.body.currentPassword))) throw ApiError.badRequest("Current password is incorrect");
    await user.setPassword(req.body.newPassword);
    await user.save();
    res.json({ ok: true });
  },
);

export default router;
