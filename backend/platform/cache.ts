/**
 * Short-lived server cache for public read results. Uses Redis REST when
 * configured so every instance sees the same cached value; otherwise uses
 * a bounded in-process map. Never use this for private learner data.
 *
 * Cache stampede protection has two layers:
 *  - one in-process in-flight promise per key, so concurrent misses share a load;
 *  - a short Redis lock (SET NX PX) so other instances wait for the first
 *    loader's value instead of all querying the database at once.
 */
import { createHash } from "node:crypto";
import { redisCommand, redisConfigured } from "@/backend/platform/redis";

type Entry = { value: unknown; expiresAt: number };
type Stats = {
  memoryHits: number;
  redisHits: number;
  misses: number;
  coalesced: number;
  lockWaits: number;
  lockTimeouts: number;
  redisErrors: number;
};

const store = globalThis as typeof globalThis & {
  __zoraSharedCache?: Map<string, Entry>;
  __zoraSharedCacheStats?: Stats;
  __zoraSharedCacheInflight?: Map<string, Promise<unknown>>;
};

function stats(): Stats {
  if (!store.__zoraSharedCacheStats) {
    store.__zoraSharedCacheStats = {
      memoryHits: 0,
      redisHits: 0,
      misses: 0,
      coalesced: 0,
      lockWaits: 0,
      lockTimeouts: 0,
      redisErrors: 0,
    };
  }
  return store.__zoraSharedCacheStats;
}

function memory(): Map<string, Entry> {
  if (!store.__zoraSharedCache) store.__zoraSharedCache = new Map();
  return store.__zoraSharedCache;
}

function inflight(): Map<string, Promise<unknown>> {
  if (!store.__zoraSharedCacheInflight) store.__zoraSharedCacheInflight = new Map();
  return store.__zoraSharedCacheInflight;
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readRedis<T>(hashed: string): Promise<{ hit: boolean; value?: T; failed: boolean }> {
  if (!redisConfigured()) return { hit: false, failed: false };
  try {
    const raw = await redisCommand(["GET", hashed]);
    if (typeof raw === "string") {
      try {
        stats().redisHits += 1;
        return { hit: true, value: JSON.parse(raw) as T, failed: false };
      } catch {
        /* corrupted entry: rebuild below */
      }
    }
  } catch {
    stats().redisErrors += 1;
    return { hit: false, failed: true };
  }
  return { hit: false, failed: false };
}

async function loadAndStore<T>(hashed: string, ttlSeconds: number, loader: () => Promise<T>, lockHeld: boolean): Promise<T> {
  stats().misses += 1;
  const value = await loader();
  memorySet(hashed, value, ttlSeconds);
  if (redisConfigured()) {
    try {
      await redisCommand(["SET", hashed, JSON.stringify(value), "EX", String(Math.max(1, Math.round(ttlSeconds)))]);
    } catch {
      stats().redisErrors += 1;
    }
    if (lockHeld) {
      try {
        await redisCommand(["DEL", `zora:lock:${hashed}`]);
      } catch {
        stats().redisErrors += 1;
      }
    }
  }
  return value;
}

/** Returns the cached JSON value or runs the loader, then caches the result. */
export async function cachedJson<T>(name: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
  const hashed = keyFor(name);
  const pending = inflight().get(hashed) as Promise<T> | undefined;
  if (pending) {
    stats().coalesced += 1;
    return pending;
  }

  const fromRedis = await readRedis<T>(hashed);
  if (fromRedis.hit) return fromRedis.value as T;

  const local = memoryGet<T>(hashed);
  if (local !== undefined) {
    stats().memoryHits += 1;
    return local;
  }

  // Another request may have started a load while the Redis read was in flight.
  const started = inflight().get(hashed) as Promise<T> | undefined;
  if (started) {
    stats().coalesced += 1;
    return started;
  }

  const task = (async () => {
    let lockHeld = false;
    if (redisConfigured()) {
      try {
        const lock = await redisCommand([
          "SET",
          `zora:lock:${hashed}`,
          "1",
          "NX",
          "PX",
          String(Math.max(500, Number(process.env.ZORA_CACHE_LOCK_MS ?? 3000))),
        ]);
        lockHeld = lock === "OK" || lock === true || lock === 1;
      } catch {
        stats().redisErrors += 1;
      }
      if (!lockHeld) {
        // Another instance is loading the same key. Wait briefly for its value.
        stats().lockWaits += 1;
        const waitMs = Math.max(0, Number(process.env.ZORA_CACHE_LOCK_WAIT_MS ?? 750));
        const deadline = Date.now() + waitMs;
        while (Date.now() < deadline) {
          await sleep(30 + Math.floor(Math.random() * 25));
          const waited = await readRedis<T>(hashed);
          if (waited.hit) return waited.value as T;
          // If Redis itself is failing, stop waiting and load locally.
          if (waited.failed) break;
        }
        stats().lockTimeouts += 1;
      }
    }
    return loadAndStore(hashed, ttlSeconds, loader, lockHeld);
  })();

  inflight().set(hashed, task);
  try {
    return await task;
  } finally {
    if (inflight().get(hashed) === task) inflight().delete(hashed);
  }
}

export function sharedCacheStats() {
  return { mode: redisConfigured() ? "redis" : "memory", ...stats() };
}

/** Test helper: clears the in-process cache and counters. Never called by app code. */
export function resetSharedCacheForTests() {
  memory().clear();
  inflight().clear();
  delete store.__zoraSharedCacheStats;
}
