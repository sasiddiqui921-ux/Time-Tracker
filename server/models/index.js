import mongoose from "mongoose";
import { baseOptions } from "./plugins.js";
import Workspace from "./Workspace.js";
import User, { ROLES } from "./User.js";

const { ObjectId } = mongoose.Schema.Types;
const ws = { type: ObjectId, ref: "Workspace", required: true, index: true };

// ---------- Team ----------
const teamSchema = new mongoose.Schema(
  {
    workspace: ws,
    name: { type: String, required: true, trim: true, maxlength: 80 },
    manager: { type: ObjectId, ref: "User", required: true },
    members: [{ type: ObjectId, ref: "User" }],
  },
  baseOptions,
);
export const Team = mongoose.model("Team", teamSchema);

// ---------- Client ----------
const clientSchema = new mongoose.Schema(
  {
    workspace: ws,
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, default: "" },
    currency: { type: String, default: "USD" },
    rate: { type: Number, min: 0, default: 0 },
  },
  baseOptions,
);
export const Client = mongoose.model("Client", clientSchema);

// ---------- Project ----------
const projectSchema = new mongoose.Schema(
  {
    workspace: ws,
    name: { type: String, required: true, trim: true, maxlength: 120 },
    code: { type: String, trim: true, uppercase: true, maxlength: 4, default: "" },
    color: { type: String, default: "#257de0" },
    client: { type: ObjectId, ref: "Client", default: null },
    billable: { type: Boolean, default: true },
    rate: { type: Number, min: 0, default: 0 },
    budgetHours: { type: Number, min: 0, default: 0 },
    archived: { type: Boolean, default: false },
    members: [{ type: ObjectId, ref: "User" }],
  },
  baseOptions,
);
export const Project = mongoose.model("Project", projectSchema);

// ---------- Tag ----------
const tagSchema = new mongoose.Schema(
  {
    workspace: ws,
    name: { type: String, required: true, trim: true, maxlength: 60 },
    isWorkType: { type: Boolean, default: false },
  },
  baseOptions,
);
tagSchema.index({ workspace: 1, name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });
export const Tag = mongoose.model("Tag", tagSchema);

// ---------- Task ----------
export const TASK_STATUSES = ["Open", "In Progress", "Done"];
const taskSchema = new mongoose.Schema(
  {
    workspace: ws,
    key: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "", maxlength: 5000 },
    project: { type: ObjectId, ref: "Project", required: true },
    assignee: { type: ObjectId, ref: "User", default: null },
    status: { type: String, enum: TASK_STATUSES, default: "Open" },
    dueDate: { type: Date, default: null },
    estimateMin: { type: Number, min: 0, default: 0 },
    tags: [{ type: ObjectId, ref: "Tag" }],
    createdBy: { type: ObjectId, ref: "User" },
  },
  baseOptions,
);
taskSchema.index({ workspace: 1, key: 1 }, { unique: true });
taskSchema.index({ workspace: 1, assignee: 1, status: 1 });
export const Task = mongoose.model("Task", taskSchema);

// ---------- TimeEntry ----------
// A running timer is a TimeEntry with `end: null` (at most one per member).
const activitySample = new mongoose.Schema(
  { at: { type: Date, required: true }, level: { type: Number, min: 0, max: 100, required: true } },
  { _id: false },
);
const timeEntrySchema = new mongoose.Schema(
  {
    workspace: ws,
    member: { type: ObjectId, ref: "User", required: true },
    start: { type: Date, required: true },
    end: { type: Date, default: null },
    description: { type: String, trim: true, default: "", maxlength: 500 },
    task: { type: ObjectId, ref: "Task", default: null },
    project: { type: ObjectId, ref: "Project", default: null },
    tags: [{ type: ObjectId, ref: "Tag" }],
    billable: { type: Boolean, default: false },
    isBreak: { type: Boolean, default: false },
    locked: { type: Boolean, default: false },
    source: { type: String, enum: ["timer", "manual"], default: "manual" },
    running: { type: Boolean, default: false }, // true while the timer is on (end === null)
    activity: { type: [activitySample], default: [] },
  },
  baseOptions,
);
timeEntrySchema.pre("validate", function syncRunning(next) {
  this.running = this.end == null;
  next();
});
timeEntrySchema.index({ workspace: 1, member: 1, start: -1 });
timeEntrySchema.index({ workspace: 1, start: -1 });
timeEntrySchema.index(
  { member: 1 },
  { unique: true, partialFilterExpression: { running: true }, name: "one_running_timer_per_member" },
);
timeEntrySchema.virtual("durationMin").get(function durationMin() {
  const end = this.end ?? new Date();
  return Math.max(0, Math.round((end - this.start) / 60000));
});
export const TimeEntry = mongoose.model("TimeEntry", timeEntrySchema);

export { Workspace, User, ROLES };
