import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import { env, isProd } from "./config/env.js";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { ApiError } from "./utils/ApiError.js";
import authRoutes from "./routes/auth.routes.js";
import workspaceRoutes from "./routes/workspace.routes.js";
import membersRoutes from "./routes/members.routes.js";
import teamsRoutes from "./routes/teams.routes.js";
import clientsRoutes from "./routes/clients.routes.js";
import projectsRoutes from "./routes/projects.routes.js";
import tagsRoutes from "./routes/tags.routes.js";
import tasksRoutes from "./routes/tasks.routes.js";
import timeEntriesRoutes from "./routes/timeEntries.routes.js";
import timerRoutes from "./routes/timer.routes.js";
import reportsRoutes from "./routes/reports.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";

/**
 * The REST API as a self-contained router, mounted at /api by ../server.js.
 * Security headers, CORS, body parsing and rate limiting apply to the API only,
 * so they don't interfere with the Next.js pages served by the same process.
 */
export function createApiRouter() {
  const api = express.Router();

  api.use(helmet());
  // Same-origin requests (the Next.js app) are always allowed; extra origins come from CLIENT_URL.
  api.use(cors((req, cb) => {
    const origin = req.header("Origin");
    const self = `${req.protocol}://${req.get("host")}`;
    const allowed = !origin || origin === self || env.clientUrls.includes(origin);
    cb(allowed ? null : ApiError.forbidden(`Origin ${origin} is not allowed`), { origin: allowed, credentials: true });
  }));
  api.use(express.json({ limit: "1mb" }));
  api.use(morgan(isProd ? "combined" : "dev"));
  api.use(rateLimit({
    windowMs: 60 * 1000, limit: 300, standardHeaders: "draft-7", legacyHeaders: false,
    message: { error: { message: "Too many requests. Please slow down and try again in a minute." } },
  }));

  api.get("/health", (_req, res) => {
    res.json({ status: "ok", db: mongoose.connection.readyState === 1 ? "connected" : "disconnected", time: new Date().toISOString() });
  });

  api.use("/auth", authRoutes);

  // Everything below requires a logged-in user
  const secured = express.Router();
  secured.use(requireAuth);
  secured.use("/workspace", workspaceRoutes);
  secured.use("/members", membersRoutes);
  secured.use("/teams", teamsRoutes);
  secured.use("/clients", clientsRoutes);
  secured.use("/projects", projectsRoutes);
  secured.use("/tags", tagsRoutes);
  secured.use("/tasks", tasksRoutes);
  secured.use("/time-entries", timeEntriesRoutes);
  secured.use("/timer", timerRoutes);
  secured.use("/reports", reportsRoutes);
  secured.use("/dashboard", dashboardRoutes);
  api.use(secured);

  api.use(notFound);
  api.use(errorHandler);
  return api;
}
