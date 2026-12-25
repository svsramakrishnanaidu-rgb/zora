/**
 * Verifies the optional Redis REST rate limiter and public read cache against
 * a local mock endpoint. Also checks local fallback on outage.
 * Run: bun scripts/verify-shared-cache.ts
 */
import http from "node:http";

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown) {
  if (condition) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail)}`);
}

const counters = new Map<string, number>();
const entries = new Map<string, string>();
const seenKeys: string[] = [];
let commands = 0;
let fail = false;
let badAuth = 0;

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
        entries.set(key, String(command[2]));
        result = "OK";
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ result }));
    } catch (error) {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: error instanceof Error ? error.message : "bad_command" }));
    }
  });
});

async function main() {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Mock server did not start.");
  const url = `http://127.0.0.1:${address.port}`;

  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.REDIS_REST_URL;
  delete process.env.REDIS_REST_TOKEN;

  const { rateLimit, rateLimitStats } = await import("../lib/rate-limit");
  const { cachedJson, sharedCacheStats } = await import("../lib/cache");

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

  let loads = 0;
  const loader = async () => ({ rows: [{ userId: "u1", xp: 10 }], loads: ++loads });
  const first = await cachedJson("leaderboard:global", 20, loader);
  const second = await cachedJson("leaderboard:global", 20, loader);
  check("cache loader runs once", loads === 1 && JSON.stringify(first) === JSON.stringify(second), { loads });
  check("Redis cache hit recorded", sharedCacheStats().redisHits >= 1, sharedCacheStats());
  check("cache used GET and SET", commands >= 6);

  fail = true;
  const outageLimit = await rateLimit("outage:key", 2, 60_000);
  check("rate limiter falls back to memory on Redis outage", outageLimit.ok && outageLimit.store === "memory", outageLimit);
  let outageLoads = 0;
  const outageValue = await cachedJson("leaderboard:weekly", 20, async () => ({ loads: ++outageLoads }));
  check("cache loader still answers on Redis outage", outageValue.loads === 1);
  check("Redis errors recorded", rateLimitStats().redisErrors > 0 && sharedCacheStats().redisErrors > 0, {
    rate: rateLimitStats(),
    cache: sharedCacheStats(),
  });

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
