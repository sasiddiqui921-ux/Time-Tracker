import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { baseOptions } from "./plugins.js";

export const ROLES = ["Owner", "Admin", "Manager", "User"];

const userSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, select: false },
    role: { type: String, enum: ROLES, default: "User" },
    title: { type: String, trim: true, default: "" },
    color: { type: String, default: "#257de0" },
    rate: { type: Number, min: 0, default: 0 }, // hourly cost rate
    active: { type: Boolean, default: true },
    status: { type: String, enum: ["invited", "active"], default: "active" },
    inviteTokenHash: { type: String, select: false },
    inviteExpires: { type: Date, select: false },
    lastLoginAt: Date,
  },
  baseOptions,
);

userSchema.methods.setPassword = async function setPassword(plain) {
  this.passwordHash = await bcrypt.hash(plain, 12);
};

userSchema.methods.checkPassword = function checkPassword(plain) {
  if (!this.passwordHash) return false;
  return bcrypt.compare(plain, this.passwordHash);
};

export default mongoose.model("User", userSchema);
