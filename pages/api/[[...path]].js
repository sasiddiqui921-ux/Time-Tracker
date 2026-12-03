/**
 * Runs the Express API inside Next.js, so /api/* works however the app is started:
 * Vercel and other serverless hosts, `next start`, `next dev`, or our own server.js
 * (which answers /api itself before Next.js is reached).
 */
import express from "express";
import { createApiRouter } from "../../server/app.js";
import { connectDB } from "../../server/config/db.js";
import { missingEnv } from "../../server/config/env.js";
import { explainDbError } from "../../server/config/dbError.js";

// Express parses the body itself; tell Next.js not to, and not to warn about Express answering.
export const config = { api: { bodyParser: false, externalResolver: true } };

const cache = (globalThis.__timetrackApi ??= { app: null });

function getApp() {
  if (!cache.app) {
    const app = express();
    app.disable("x-powered-by");
    app.set("trust proxy", 1);
    app.use("/api", createApiRouter());
    cache.app = app;
  }
  return cache.app;
}

export default async function handler(req, res) {
  if (missingEnv.length) {
    res.status(500).json({ error: { message: `Server is missing environment variable(s): ${missingEnv.join(", ")}` } });
    return;
  }
  try {
    await connectDB();
  } catch (err) {
    console.error("[db] Connection failed:", err.name, err.message);
    res.status(503).json({ error: { message: explainDbError(err) } });
    return;
  }
  await new Promise((resolve) => {
    res.on("finish", resolve);
    res.on("close", resolve);
    getApp()(req, res);
  });
}
