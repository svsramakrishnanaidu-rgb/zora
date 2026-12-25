/**
 * Verifies the optional Redis REST rate limiter, cache, stampede protection
 * and outage fallback against a local mock endpoint.
 * Run: bun tests/unit/verify-shared-cache.ts
 */
import http from "node:http";
import { createHash } from "node:crypto";

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown) {
  if (condition) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail)}`);
}

const counters = new Map<string, number>();
const entries = new Map<string, string>();
const seenKeys: string[] = [];
const commandsSeen: string[] = [];
let commands = 0;
let fail = false;
let badAuth = 0;
let denyNextLock = false;
let delayedEntry: { key: string; value: string; ms: number } | null = null;

const server = http.createServer((req, res) => {
  if (req.headers.authorization !== "Bearer test-token") badAuth += 1;
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    if (fail) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "injected_failure" }));
      return;
    }
    commands += 1;
    try {
      const command = JSON.parse(body) as (string | number)[];
      const name = String(command[0]).toUpperCase();
      commandsSeen.push(name);
      let result: unknown = null;
      if (name === "EVAL") {
        const key = String(command[3]);
        seenKeys.push(key);
        const next = (counters.get(key) ?? 0) + 1;
        counters.set(key, next);
        result = next;
      } else if (name === "GET") {
        const key = String(command[1]);
        seenKeys.push(key);
        result = entries.get(key) ?? null;
      } else if (name === "SET") {
        const key = String(command[1]);
        seenKeys.push(key);
        const nx = command.includes("NX");
        if (nx && denyNextLock) {
          denyNextLock = false;
          result = null;
          if (delayedEntry && `zora:lock:${delayedEntry.key}` === key) {
            const pending = delayedEntry;
            delayedEntry = null;
            setTimeout(() => entries.set(pending.key, pending.value), pending.ms);
          }
        } else if (nx && entries.has(key)) {
          result = null;
        } else {
          entries.set(key, String(command[2]));
          result = "OK";
        }
      } else if (name === "DEL") {
        const key = String(command[1]);
        seenKeys.push(key);
        entries.delete(key);
        result = 1;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ result }));
    } catch (error) {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: error instanceof Error ? error.message : "bad_command" }));
    }
  });
});

function hashCacheKey(name: string) {
  return `zora:cache:${createHash("sha256").update(name).digest("hex").slice(0, 32)}`;
}

async function main() {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Mock server did not start.");
  const url = `http://127.0.0.1:${address.port}`;

  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.REDIS_REST_URL;
  delete process.env.REDIS_REST_TOKEN;

  const { rateLimit, rateLimitStats } = await import("@/backend/platform/rate-limit");
  const { cachedJson, resetSharedCacheForTests, sharedCacheStats } = await import("@/backend/platform/cache");
  const { redisCircuitSnapshot } = await import("@/backend/platform/redis");

  const local1 = await rateLimit("local:key", 2, 60_000);
  const local2 = await rateLimit("local:key", 2, 60_000);
  const local3 = await rateLimit("local:key", 2, 60_000);
  check("memory fallback enforces limit", local1.ok && local2.ok && !local3.ok, [local1.ok, local2.ok, local3.ok]);
  check("memory store reported without Redis", local1.store === "memory" && rateLimitStats().mode === "memory");

  process.env.UPSTASH_REDIS_REST_URL = url;
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";

  const redis1 = await rateLimit("login:alice@example.org", 2, 60_000);
  const redis2 = await rateLimit("login:alice@example.org", 2, 60_000);
  const redis3 = await rateLimit("login:alice@example.org", 2, 60_000);
  check("Redis store shares count and blocks over limit", redis1.ok && redis2.ok && !redis3.ok && redis3.store === "redis", [redis1.ok, redis2.ok, redis3.ok]);
  check("Redis rate limit used EVAL with bearer auth", commands >= 3 && badAuth === 0);
  check("Redis keys do not contain the email address", !seenKeys.some((key) => key.includes("alice")), seenKeys.slice(0, 3));

  resetSharedCacheForTests();
  let loads = 0;
  const loader = async () => ({ rows: [{ userId: "u1", xp: 10 }], loads: ++loads });
  const first = await cachedJson("leaderboard:global", 20, loader);
  const second = await cachedJson("leaderboard:global", 20, loader);
  check("cache loader runs once", loads === 1 && JSON.stringify(first) === JSON.stringify(second), { loads });
  check("Redis cache hit recorded", sharedCacheStats().redisHits >= 1, sharedCacheStats());
  check("cache used GET, SET NX lock and DEL", commandsSeen.includes("GET") && commandsSeen.includes("SET") && commandsSeen.includes("DEL"), commandsSeen.slice(0, 12));

  // Concurrent misses on one instance share one loader call.
  resetSharedCacheForTests();
  let concurrentLoads = 0;
  const slowLoader = async () => {
    concurrentLoads += 1;
    await new Promise((resolve) => setTimeout(resolve, 40));
    return { rows: ["v1"] };
  };
  const many = await Promise.all(Array.from({ length: 15 }, () => cachedJson("leaderboard:weekly", 20, slowLoader)));
  check("concurrent cache misses load once", concurrentLoads === 1 && many.every((value) => value.rows[0] === "v1"), { concurrentLoads });

  // Another instance holds the lock and publishes the value while this one waits.
  resetSharedCacheForTests();
  denyNextLock = true;
  let lockTestLoads = 0;
  const lockKey = hashCacheKey("lock:test");
  delayedEntry = { key: lockKey, value: JSON.stringify({ from: "other-instance" }), ms: 40 };
  const lockResult = await cachedJson("lock:test", 20, async () => {
    lockTestLoads += 1;
    return { from: "local-loader" };
  });
  check("waiting instance uses value published by lock holder", lockResult.from === "other-instance" && lockTestLoads === 0, { lockResult, lockTestLoads });
  check("lock wait counter recorded", sharedCacheStats().lockWaits >= 1, sharedCacheStats());

  // Lock held but no value appears: loader runs after bounded wait (fallback).
  resetSharedCacheForTests();
  process.env.ZORA_CACHE_LOCK_WAIT_MS = "120";
  denyNextLock = true;
  let timeoutLoads = 0;
  const timeoutResult = await cachedJson("lock:timeout", 20, async () => {
    timeoutLoads += 1;
    return { from: "my-loader" };
  });
  check("lock timeout falls back to local loader", timeoutResult.from === "my-loader" && timeoutLoads === 1, { timeoutResult, timeoutLoads });
  check("lock timeout counter recorded", sharedCacheStats().lockTimeouts >= 1, sharedCacheStats());
  delete process.env.ZORA_CACHE_LOCK_WAIT_MS;

  // Outage: limiter and cache fall back to memory, errors counted, breaker opens.
  fail = true;
  const outageLimit = await rateLimit("outage:key", 2, 60_000);
  check("rate limiter falls back to memory on Redis outage", outageLimit.ok && outageLimit.store === "memory", outageLimit);
  resetSharedCacheForTests();
  let outageLoads = 0;
  const outageValue = await cachedJson("leaderboard:outage", 20, async () => ({ loads: ++outageLoads }));
  check("cache loader still answers on Redis outage", outageValue.loads === 1);
  check("Redis errors recorded", rateLimitStats().redisErrors > 0 && sharedCacheStats().redisErrors > 0, {
    rate: rateLimitStats(),
    cache: sharedCacheStats(),
  });
  for (let i = 0; i < 6; i += 1) await rateLimit(`outage:key:${i}`, 5, 60_000);
  check("Redis circuit opens after repeated failures", redisCircuitSnapshot().state === "open", redisCircuitSnapshot());
  const circuitStart = Date.now();
  const fastFallback = await rateLimit("outage:fast", 2, 60_000);
  check("open Redis circuit fails fast to memory", fastFallback.store === "memory" && Date.now() - circuitStart < 100, Date.now() - circuitStart);

  await new Promise<void>((resolve) => server.close(() => resolve()));
  console.log(`verify-shared-cache: ${passed} checks passed, ${failures.length} failed`);
  for (const item of failures) console.error("FAIL " + item);
  if (failures.length > 0) process.exitCode = 1;
  else console.log("OK verify-shared-cache");
}

main().catch((error) => {
  console.error("verify-shared-cache crashed:", error);
  process.exitCode = 1;
});
