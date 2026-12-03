import "dotenv/config";

/** Names of required settings that are not set (checked by server.js and the API handler). */
export const missingEnv = [];

function required(name) {
  // Tolerate values pasted into a host dashboard with surrounding quotes or spaces.
  const v = process.env[name]?.trim().replace(/^(["'])(.*)\1$/, "$2").trim();
  if (!v) missingEnv.push(name);
  return v ?? "";
}

export const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || "development",
  mongoUri: required("MONGODB_URI"),
  jwtSecret: required("JWT_SECRET"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  // Public URL of the app (used in invite links) followed by any extra origins allowed to call the API.
  clientUrls: (process.env.CLIENT_URL || `http://localhost:${Number(process.env.PORT) || 3000}`).split(",").map((s) => s.trim()).filter(Boolean),
};

export const isProd = env.nodeEnv === "production";
