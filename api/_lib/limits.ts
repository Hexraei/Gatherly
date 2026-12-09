/**
 * Best-effort rate limiting for a serverless function instance.
 * A token bucket per client IP. Serverless instances are recycled, so this
 * caps bursts per warm instance rather than giving a global guarantee; the
 * per-request round cap in the orchestrator is the hard cost ceiling.
 */

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 10;
const hits = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(ip: string, now: number = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
  if (hits.size > 1000) {
    for (const [k, v] of hits) if (v.resetAt < now) hits.delete(k);
  }
  const rec = hits.get(ip);
  if (!rec || rec.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (rec.count >= MAX_REQUESTS) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((rec.resetAt - now) / 1000)) };
  }
  rec.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

/** Per-instance cache of completed plans, keyed by the exact input. Identical
 * requests (judges retrying the sample) skip the model entirely. */
const CACHE_TTL_MS = 30 * 60_000;
const CACHE_MAX = 50;
const cache = new Map<string, { at: number; body: string }>();

export function cacheGet(key: string, now: number = Date.now()): string | null {
  const rec = cache.get(key);
  if (!rec) return null;
  if (now - rec.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return rec.body;
}

export function cacheSet(key: string, body: string, now: number = Date.now()): void {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: now, body });
}
