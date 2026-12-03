import { Router } from "express";
import { z } from "zod";
import { requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { isValidTimeZone } from "../utils/scope.js";

const router = Router();

router.get("/", (req, res) => res.json({ workspace: req.workspace }));

const settings = z.object({
  currency: z.string().length(3).toUpperCase().optional(),
  weekStart: z.enum(["Monday", "Sunday"]).optional(),
  timeFormat: z.enum(["24h", "12h"]).optional(),
  durationFormat: z.enum(["h min", "decimal"]).optional(),
  lockAfterDays: z.number().int().min(0).max(365).optional(),
  requireProject: z.boolean().optional(),
  trackActivity: z.boolean().optional(),
  timezone: z.string().refine(isValidTimeZone, "Unknown timezone").optional(),
});

router.patch(
  "/",
  requireRole("Admin"),
  validate({ body: z.object({ name: z.string().trim().min(1).max(120).optional(), taskKeyPrefix: z.string().trim().min(1).max(8).regex(/^[A-Za-z]+$/).optional(), settings: settings.optional() }) }),
  async (req, res) => {
    const ws = req.workspace;
    if (req.body.name) ws.name = req.body.name;
    if (req.body.taskKeyPrefix) ws.taskKeyPrefix = req.body.taskKeyPrefix;
    if (req.body.settings) ws.settings = { ...ws.settings.toObject(), ...req.body.settings };
    await ws.save();
    res.json({ workspace: ws });
  },
);

export default router;
