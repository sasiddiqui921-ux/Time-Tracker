import querystring from "node:querystring";
import { errorHandler } from "../middleware/error.js";

/**
 * Runs several GET requests through `router` inside one HTTP request, so the app can load
 * everything it needs after login in a single round trip instead of one per resource.
 * Each sub-request inherits the parent's authenticated user (req.user, req.workspaceId, ...)
 * and goes through the exact same route handlers, validation and permission checks.
 */
export function runGet(router, parent, path) {
  return new Promise((resolve) => {
    let status = 200;
    const req = Object.create(parent);
    req.method = "GET";
    req.url = path;
    req.originalUrl = `${parent.baseUrl}${path}`;
    req.baseUrl = "";
    req.params = {};
    req.body = undefined;
    // Each sub-request needs its own query. Without this it would inherit the parent's – and when the
    // API runs inside Next.js, Next sets req.query on the parent itself, which would hide ?from=&to=&member=.
    const qs = path.includes("?") ? path.slice(path.indexOf("?") + 1) : "";
    Object.defineProperty(req, "query", { value: { ...querystring.parse(qs) }, writable: true, configurable: true, enumerable: true });

    const res = Object.create(parent.res);
    res.status = (s) => { status = s; return res; };
    res.json = (body) => { resolve({ status, body }); return res; };
    res.set = res.header = res.setHeader = res.type = () => res;
    req.res = res;
    res.req = req;

    router(req, res, (err) => {
      if (err) errorHandler(err, req, res, () => {});
      else resolve({ status: 404, body: { error: { message: `Route GET ${path} not found` } } });
    });
  });
}
