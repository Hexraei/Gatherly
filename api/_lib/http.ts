import { rateLimit } from "./limits.js";
import { z } from "zod";

export interface Req {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}
export interface Res {
  status: (code: number) => Res;
  setHeader: (name: string, value: string) => void;
  write?: (chunk: string) => void;
  end: (chunk?: string) => void;
}

const MAX_BODY_BYTES = 100_000;

export function clientIp(req: Req): string {
  const realIp = req.headers["x-real-ip"];
  const fwdIp = req.headers["x-vercel-forwarded-for"] ?? req.headers["x-forwarded-for"];
  return (
    (typeof realIp === "string" && realIp) ||
    (Array.isArray(fwdIp) ? fwdIp[0] : fwdIp)?.split(",")[0]?.trim() ||
    req.socket?.remoteAddress ||
    "unknown"
  );
}

function reject(res: Res, status: number, body: Record<string, unknown>, retryAfter?: number): null {
  res.status(status);
  if (retryAfter !== undefined) res.setHeader("retry-after", String(retryAfter));
  res.end(JSON.stringify(body));
  return null;
}

/** Shared POST guard: method, rate limit, body size, schema. Returns the
 * parsed body and client ip, or null after writing the error response. */
export function guardPost<S extends z.ZodTypeAny>(req: Req, res: Res, schema: S): { input: z.output<S>; ip: string } | null {
  if (req.method !== "POST") {
    res.setHeader("allow", "POST");
    return reject(res, 405, { error: "method_not_allowed" });
  }
  const ip = clientIp(req);
  const limit = rateLimit(ip);
  if (!limit.allowed)
    return reject(res, 429, { error: "rate_limited", retryAfterSeconds: limit.retryAfterSeconds }, limit.retryAfterSeconds);
  const declared = Number(req.headers["content-length"] ?? 0);
  // A spoofed low content-length must not bypass the cap: trust the larger number.
  const measured = JSON.stringify(req.body ?? "").length;
  const size = Math.max(Number.isFinite(declared) && declared > 0 ? declared : 0, measured);
  if (size > MAX_BODY_BYTES) return reject(res, 413, { error: "payload_too_large" });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return reject(res, 400, {
      error: "invalid_input",
      details: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  return { input: parsed.data, ip };
}

/** Canonical cache key: JSON with sorted top-level keys so field order does not matter. */
export function makeCacheKey(prefix: string, value: unknown): string {
  const sorted = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sorted)
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.entries(v as Record<string, unknown>)
              .sort(([a], [b]) => (a < b ? -1 : 1))
              .map(([k, x]) => [k, sorted(x)]),
          )
        : v;
  return prefix + JSON.stringify(sorted(value));
}
