import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User, Workspace } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";

export function signToken(user) {
  return jwt.sign({ sub: user.id, ws: user.workspace.toString() }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

/** Requires a valid `Authorization: Bearer <token>`; sets req.user and req.workspaceId. */
export async function requireAuth(req, _res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw ApiError.unauthorized();
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw ApiError.unauthorized("Invalid or expired token");
  }
  // Look up the user and their workspace at the same time (the token carries both ids).
  const [user, workspace] = await Promise.all([
    User.findById(payload.sub),
    payload.ws ? Workspace.findById(payload.ws) : null,
  ]);
  if (!user || !user.active || user.status !== "active") throw ApiError.unauthorized("Account is not active");
  if (!workspace || !workspace._id.equals(user.workspace)) throw ApiError.unauthorized("Workspace no longer exists");
  req.user = user;
  req.workspace = workspace;
  req.workspaceId = workspace._id;
  req.tz = workspace.settings?.timezone || "UTC";
  next();
}

const RANK = { User: 0, Manager: 1, Admin: 2, Owner: 3 };

/** Allow only users whose role is at least `minRole`. */
export function requireRole(minRole) {
  return (req, _res, next) => {
    if (RANK[req.user.role] < RANK[minRole]) throw ApiError.forbidden();
    next();
  };
}

export const isAdmin = (user) => RANK[user.role] >= RANK.Admin;
export const isManagerOrAbove = (user) => RANK[user.role] >= RANK.Manager;
export const roleRank = (role) => RANK[role];
