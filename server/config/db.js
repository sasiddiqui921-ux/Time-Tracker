import mongoose from "mongoose";
import { env } from "./env.js";

mongoose.set("strictQuery", true);

// Reused across hot reloads and serverless invocations so we never open more than one connection.
const cache = (globalThis.__timetrackDb ??= { promise: null });

export async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!cache.promise) {
    cache.promise = mongoose
      .connect(env.mongoUri, { serverSelectionTimeoutMS: 10000 })
      .then((m) => {
        console.log(`[db] Connected to MongoDB (${m.connection.name})`);
        return m.connection;
      })
      .catch((err) => {
        cache.promise = null; // allow a retry on the next request
        throw err;
      });
  }
  return cache.promise;
}

export async function disconnectDB() {
  cache.promise = null;
  await mongoose.disconnect();
}
