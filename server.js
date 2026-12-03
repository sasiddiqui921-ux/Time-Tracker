/**
 * Single server for the whole app:
 *   /api/*        -> Express REST API (server/)
 *   everything    -> Next.js pages (app/)
 *
 *   npm run dev     development (hot reload for pages, restart on API changes)
 *   npm run build   then
 *   npm start       production
 */
import http from "node:http";

const prod = process.argv.includes("--prod");
process.env.NODE_ENV = prod ? "production" : "development";

// Imported after NODE_ENV is set, since these read it at load time.
const { default: express } = await import("express");
const { default: next } = await import("next");
const { env, missingEnv } = await import("./server/config/env.js");
if (missingEnv.length) {
  console.error(`
[config] Missing required environment variable(s): ${missingEnv.join(", ")}. Copy .env.example to .env and set them.
`);
  process.exit(1);
}
const { connectDB, disconnectDB } = await import("./server/config/db.js");
const { createApiRouter } = await import("./server/app.js");

async function main() {
  await connectDB();

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  const server = http.createServer(app);

  const nextApp = next({ dev: !prod, dir: import.meta.dirname, httpServer: server, port: env.port });
  await nextApp.prepare();
  const handle = nextApp.getRequestHandler();

  app.use("/api", createApiRouter());
  app.use((req, res) => handle(req, res));

  server.listen(env.port, () => {
    console.log(`[app] Ready on http://localhost:${env.port}  (${prod ? "production" : "development"})`);
    console.log(`[app] API at http://localhost:${env.port}/api`);
  });

  const shutdown = (signal) => {
    console.log(`[app] ${signal} received, shutting down`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("[app] Failed to start:", err.message);
  process.exit(1);
});
