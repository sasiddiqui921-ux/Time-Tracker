/** Small fetch wrapper for the /api routes (same origin). */

const TOKEN_KEY = "timetrack-token";

export const tokenStore = {
  get: () => (typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/**
 * How far this device's clock is ahead of the server's, in ms (negative = behind).
 * Measured from the X-Server-Time header; the sample with the shortest round trip wins,
 * since it is the most accurate. Used to show timers relative to the server's clock.
 */
let skewMs = 0;
let bestRtt = Infinity;
let bestAt = 0;
export const clock = {
  skew: () => skewMs,
  /** Server time "now", as best we know it. */
  serverNow: () => Date.now() - skewMs,
  /** Converts a server timestamp to this device's clock. */
  toLocal: (serverMs: number) => serverMs + skewMs,
};
function sampleClock(sentAt: number, res: Response) {
  const server = Number(res.headers.get("x-server-time"));
  if (!server) return;
  const now = Date.now();
  const rtt = now - sentAt;
  // re-measure from scratch every 10 minutes in case the device clock was corrected
  if (rtt <= bestRtt || now - bestAt > 10 * 60000) {
    bestRtt = rtt;
    bestAt = now;
    skewMs = Math.round(sentAt + rtt / 2 - server);
  }
}

export class ApiError extends Error {
  status: number;
  details?: { path: string; message: string }[];
  constructor(status: number, message: string, details?: { path: string; message: string }[]) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const token = tokenStore.get();
  const sentAt = Date.now();
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  sampleClock(sentAt, res);
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data?.error ?? {};
    const detail = err.details?.[0];
    const msg = detail ? `${err.message}: ${detail.path ? detail.path + " – " : ""}${detail.message}` : err.message;
    throw new ApiError(res.status, msg || `Request failed (${res.status})`, err.details);
  }
  return data as T;
}

/** Downloads a file from an authenticated endpoint. */
export async function download(path: string, filename: string) {
  const res = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${tokenStore.get()}` } });
  if (!res.ok) throw new ApiError(res.status, "Download failed");
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
