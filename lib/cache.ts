/**
 * Short-lived server cache for public read results. Uses Redis REST when
 * configured so every instance sees the same cached value; otherwise uses
 * a bounded in-process map. Never use this for private learner data.
 */
import { createHash } from "node:crypto";
import { redisCommand, redisConfigured } from "./redis";

type Entry = { value: unknown; expiresAt: number };
type Stats = { memoryHits: number; redisHits: number; misses: number; redisErrors: number };

const store = globalThis as typeof globalThis & {
  __zoraSharedCache?: Map<string, Entry>;
  __zoraSharedCacheStats?: Stats;
};

function stats(): Stats {
  if (!store.__zoraSharedCacheStats) {
    store.__zoraSharedCacheStats = { memoryHits: 0, redisHits: 0, misses: 0, redisErrors: 0 };
  }
  return store.__zoraSharedCacheStats;
}

function memory(): Map<string, Entry> {
  if (!store.__zoraSharedCache) store.__zoraSharedCache = new Map();
  return store.__zoraSharedCache;
}

function maxEntries(): number {
  const raw = Number(process.env.ZORA_MEMORY_CACHE_ENTRIES ?? 500);
  return Number.isFinite(raw) && raw > 0 ? Math.min(10_000, Math.trunc(raw)) : 500;
}

function keyFor(name: string): string {
  return `zora:cache:${createHash("sha256").update(name).digest("hex").slice(0, 32)}`;
}

function memoryGet<T>(hashed: string): T | undefined {
  const entry = memory().get(hashed);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    memory().delete(hashed);
    return undefined;
  }
  return entry.value as T;
}

function memorySet(hashed: string, value: unknown, ttlSeconds: number) {
  const map = memory();
  if (map.size >= maxEntries()) {
    const now = Date.now();
    for (const [key, entry] of map) {
      if (entry.expiresAt <= now) map.delete(key);
    }
    if (map.size >= maxEntries()) {
      const oldest = map.keys().next().value;
      if (oldest !== undefined) map.delete(oldest);
    }
  }
  map.set(hashed, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

/** Returns the cached JSON value or runs the loader, then caches the result. */
export async function cachedJson<T>(name: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
  const hashed = keyFor(name);
  if (redisConfigured()) {
    try {
      const raw = await redisCommand(["GET", hashed]);
      if (typeof raw === "string") {
        try {
          stats().redisHits += 1;
          return JSON.parse(raw) as T;
        } catch {
          /* corrupted entry: rebuild below */
        }
      }
    } catch {
      stats().redisErrors += 1;
    }
  }
  const local = memoryGet<T>(hashed);
  if (local !== undefined) {
    stats().memoryHits += 1;
    return local;
  }
  stats().misses += 1;
  const value = await loader();
  memorySet(hashed, value, ttlSeconds);
  if (redisConfigured()) {
    try {
      await redisCommand(["SET", hashed, JSON.stringify(value), "EX", String(Math.max(1, Math.round(ttlSeconds)))]);
    } catch {
      stats().redisErrors += 1;
    }
  }
  return value;
}

export function sharedCacheStats() {
  return { mode: redisConfigured() ? "redis" : "memory", ...stats() };
}
