import mongoose from "mongoose";
import { baseOptions } from "./plugins.js";

const settingsSchema = new mongoose.Schema(
  {
    currency: { type: String, default: "USD" },
    weekStart: { type: String, enum: ["Monday", "Sunday"], default: "Monday" },
    timeFormat: { type: String, enum: ["24h", "12h"], default: "24h" },
    durationFormat: { type: String, enum: ["h min", "decimal"], default: "h min" },
    lockAfterDays: { type: Number, min: 0, default: 7 }, // 0 = never lock automatically
    requireProject: { type: Boolean, default: false },
    trackActivity: { type: Boolean, default: true },
    timezone: { type: String, default: "UTC" },
  },
  { _id: false },
);

const workspaceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    taskKeyPrefix: { type: String, default: "TASK", uppercase: true, trim: true, maxlength: 8 },
    taskCounter: { type: Number, default: 0 },
    settings: { type: settingsSchema, default: () => ({}) },
  },
  baseOptions,
);

export default mongoose.model("Workspace", workspaceSchema);
