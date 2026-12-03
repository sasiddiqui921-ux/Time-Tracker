import { ApiError } from "./ApiError.js";

/** Throws 400 unless every id exists in this workspace (prevents cross-workspace references). */
export async function assertInWorkspace(Model, ids, workspaceId, label) {
  const list = [...new Set((Array.isArray(ids) ? ids : [ids]).filter(Boolean).map(String))];
  if (!list.length) return;
  const count = await Model.countDocuments({ _id: { $in: list }, workspace: workspaceId });
  if (count !== list.length) throw ApiError.badRequest(`Unknown ${label}`);
}
