import { env } from "../config/env.js";

const isLocal = (url) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?/i.test(url);

/**
 * Public address of the app, for links we hand out (invites).
 * Uses CLIENT_URL when it names a real domain; otherwise the address this request came in on
 * (e.g. https://your-app.vercel.app), so a missing or copied-over localhost CLIENT_URL can't leak into links.
 */
export function publicUrl(req) {
  const configured = process.env.CLIENT_URL ? env.clientUrls[0] : "";
  if (configured && !isLocal(configured)) return configured.replace(/\/+$/, "");
  return `${req.protocol}://${req.get("host")}`;
}
