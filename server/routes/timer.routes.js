import { Router } from "express";
import { z } from "zod";
import { TimeEntry } from "../models/index.js";
import { validate, objectId, nullableId } from "../middleware/validate.js";
import { ApiError } from "../utils/ApiError.js";
import { POPULATE, normalize } from "./timeEntries.routes.js";

const router = Router();

const running = (req) => TimeEntry.findOne({ workspace: req.workspaceId, member: req.user._id, end: null });

/** Timers stopped within this many ms are treated as accidental clicks and not saved. */
export const MIN_TIMER_MS = 5000;

async function stop(entry) {
  entry.end = new Date();
  if (entry.end - entry.start < MIN_TIMER_MS) {
    await entry.deleteOne();
    return null;
  }
  await entry.save();
  return entry;
}

/** Current running timer (or null). */
router.get("/", async (req, res) => {
  const entry = await running(req);
  if (entry) await entry.populate(POPULATE);
  res.json({ timer: entry });
});

/** Start a timer; any running timer is stopped first. */
router.post(
  "/start",
  validate({ body: z.object({ description: z.string().trim().max(500).optional(), task: nullableId, project: nullableId, tags: z.array(objectId).max(50).optional() }) }),
  async (req, res) => {
    const current = await running(req);
    const stopped = current ? await stop(current) : null;
    const data = await normalize(req, { ...req.body });
    const entry = await TimeEntry.create({ ...data, member: req.user._id, workspace: req.workspaceId, start: new Date(), end: null, source: "timer" });
    await entry.populate(POPULATE);
    res.status(201).json({ timer: entry, stopped });
  },
);

router.post("/stop", async (req, res) => {
  const current = await running(req);
  if (!current) throw ApiError.badRequest("No timer is running");
  const entry = await stop(current);
  if (entry) await entry.populate(POPULATE);
  res.json({ entry, discarded: !entry });
});

/** Edit the running timer's details. */
router.patch(
  "/",
  validate({ body: z.object({ description: z.string().trim().max(500).optional(), task: nullableId, project: nullableId, tags: z.array(objectId).max(50).optional(), billable: z.boolean().optional() }) }),
  async (req, res) => {
    const current = await running(req);
    if (!current) throw ApiError.badRequest("No timer is running");
    Object.assign(current, await normalize(req, { ...req.body }, current));
    await current.save();
    await current.populate(POPULATE);
    res.json({ timer: current });
  },
);

export default router;
