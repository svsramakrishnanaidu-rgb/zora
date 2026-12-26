import { createHmac } from "node:crypto";
import { redisCommand, redisConfigured } from "@/backend/platform/redis";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
let lastSweep = Date.now();

type Stats = { redisCalls: number; redisErrors: number; memoryCalls: number };
const statsStore = globalThis as typeof globalThis & { __zoraRateLimitStats?: Stats };

function stats(): Stats {
  if (!statsStore.__zoraRateLimitStats) {
    statsStore.__zoraRateLimitStats = { redisCalls: 0, redisErrors: 0, memoryCalls: 0 };
  }
  return statsStore.__zoraRateLimitStats;
}

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** Per-process fixed window. Used alone without Redis, and as fallback on Redis errors. */
function localRateLimit(key: string, limit: number, windowMs: number) {
  stats().memoryCalls += 1;
  const now = Date.now();
  sweep(now);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterMs: 0 };
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return { ok: false, remaining: 0, retryAfterMs: bucket.resetAt - now };
  }
  return { ok: true, remaining: limit - bucket.count, retryAfterMs: 0 };
}

function redisKey(key: string): string {
  // Pseudonymize bucket identifiers with a shared server-side key.
  const secret = process.env.RATE_LIMIT_KEY_SECRET || process.env.UPSTASH_REDIS_REST_TOKEN || process.env.REDIS_REST_TOKEN;
  if (!secret) throw new Error("Missing Redis rate limit key");
  return `zora:rl:${createHmac("sha256", secret).update("zora-rate-limit\0").update(key).digest("hex").slice(0, 32)}`;
}

// INCR and first-window expiry happen in one atomic script.
const WINDOW_SCRIPT = [
  "local current = redis.call('INCR', KEYS[1])",
  "if current == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end",
  "return current",
].join("\n");

/**
 * Fixed-window limiter shared by every server instance when Redis REST is
 * configured. On a Redis error it falls back to the local window for that
 * request, so an outage does not disable protection on any one process.
 */
export async function rateLimit(key: string, limit: number, windowMs: number) {
  if (redisConfigured()) {
    try {
      stats().redisCalls += 1;
      const count = Number(
        await redisCommand(["EVAL", WINDOW_SCRIPT, "1", redisKey(key), String(Math.max(1, Math.round(windowMs)))]),
      );
      if (Number.isFinite(count)) {
        const ok = count <= limit;
        return {
          ok,
          remaining: ok ? Math.max(0, limit - count) : 0,
          retryAfterMs: ok ? 0 : windowMs,
          store: "redis" as const,
        };
      }
      stats().redisErrors += 1;
    } catch {
      stats().redisErrors += 1;
    }
  }
  return { ...localRateLimit(key, limit, windowMs), store: "memory" as const };
}

export function rateLimitStats() {
  return {
    mode: redisConfigured() ? "redis" : "memory",
    ...stats(),
  };
}

/** Prefer platform-set headers; fall back to the first forwarded address. */
export function clientIp(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const vercel = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercel) return vercel;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}

export function clientKey(request: Request, scope: string) {
  return `${scope}:${clientIp(request)}`;
}
