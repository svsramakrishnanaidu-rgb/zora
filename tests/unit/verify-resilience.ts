/**
 * Verifies the resilience primitives: circuit breaker states, retry backoff,
 * concurrency gate load shedding, and cache single-flight behavior.
 * Run: bun tests/unit/verify-resilience.ts
 */
import { CircuitBreaker, ConcurrencyGate, resetResilience, withRetry } from "@/backend/platform/resilience";

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail)}`);
}

async function main() {
  resetResilience();
  const breaker = new CircuitBreaker("test:breaker", { failureThreshold: 2, cooldownMs: 60, successThreshold: 2, windowMs: 500 });
  const fail = async () => {
    throw new Error("boom");
  };
  let rejected = false;
  await breaker.execute(fail).catch(() => undefined);
  check("closed breaker lets failures pass", breaker.snapshot().state === "closed");
  await breaker.execute(fail).catch(() => undefined);
  check("breaker opens at threshold", breaker.snapshot().state === "open", breaker.snapshot());
  try {
    await breaker.execute(async () => "never");
  } catch (error) {
    rejected = error instanceof Error && error.message.startsWith("circuit_open");
  }
  check("open breaker rejects fast", rejected && breaker.snapshot().rejections === 1, breaker.snapshot());
  await new Promise((resolve) => setTimeout(resolve, 80));
  const firstProbe = await breaker.execute(async () => "ok");
  check("half-open allows a probe after cooldown", firstProbe === "ok" && breaker.snapshot().state === "half_open", breaker.snapshot());
  await breaker.execute(async () => "ok");
  check("half-open closes after success threshold", breaker.snapshot().state === "closed", breaker.snapshot());

  let attempts = 0;
  const started = Date.now();
  // Retry delay uses full jitter, so pin the random source to make the wait assertion deterministic.
  const originalRandom = Math.random;
  Math.random = () => 0.99;
  let retried: string;
  try {
    retried = await withRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) throw new Error("transient");
        return "done";
      },
      { attempts: 4, baseDelayMs: 5, maxDelayMs: 20 },
    );
  } finally {
    Math.random = originalRandom;
  }
  const elapsed = Date.now() - started;
  check("retry succeeds after transient failures", retried === "done" && attempts === 3, { attempts });
  check("retry waits between attempts", elapsed >= 5, elapsed);

  let exhausted = 0;
  let finalError = "";
  try {
    await withRetry(
      async () => {
        exhausted += 1;
        throw new Error("still failing");
      },
      { attempts: 3, baseDelayMs: 1, maxDelayMs: 2 },
    );
  } catch (error) {
    finalError = error instanceof Error ? error.message : "";
  }
  check("retry stops after attempts", exhausted === 3 && finalError === "still failing", { exhausted, finalError });

  let stopRetry = 0;
  try {
    await withRetry(
      async () => {
        stopRetry += 1;
        throw new Error("permanent");
      },
      { attempts: 5, baseDelayMs: 1, retryOn: () => false },
    );
  } catch {
    /* expected */
  }
  check("retryOn false stops immediately", stopRetry === 1, stopRetry);

  const gate = new ConcurrencyGate("test:gate", 2, 2);
  let active = 0;
  let peak = 0;
  const results = await Promise.all(
    [1, 2, 3, 4].map(() =>
      gate.run(async () => {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise((resolve) => setTimeout(resolve, 20));
        active -= 1;
        return true;
      }),
    ),
  );
  check("gate bounds concurrent work", results.every(Boolean) && peak === 2, { peak, snapshot: gate.snapshot() });

  const small = new ConcurrencyGate("test:saturated", 1, 1);
  const firstRelease: { fn: (() => void) | null } = { fn: null };
  const first = small.acquire().then((release) => {
    firstRelease.fn = release;
  });
  const second = small.acquire().catch((error) => error);
  const third = small.acquire().then(
    () => "acquired",
    (error) => (error instanceof Error ? error.message : String(error)),
  );
  await new Promise((resolve) => setTimeout(resolve, 10));
  const thirdResult = await third;
  check("gate sheds load when queue is full", String(thirdResult).startsWith("gate_saturated") && small.snapshot().rejections === 1, { thirdResult, snapshot: small.snapshot() });
  firstRelease.fn?.();
  await first;
  const secondRelease = await second;
  if (typeof secondRelease === "function") secondRelease();

  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  const { cachedJson, resetSharedCacheForTests, sharedCacheStats } = await import("@/backend/platform/cache");
  resetSharedCacheForTests();
  let loads = 0;
  const loader = async () => {
    loads += 1;
    await new Promise((resolve) => setTimeout(resolve, 30));
    return { value: 42 };
  };
  const concurrent = await Promise.all(Array.from({ length: 20 }, () => cachedJson("stampede:key", 20, loader)));
  check("cache single-flight loads once for 20 concurrent misses", loads === 1 && concurrent.every((item) => item.value === 42), { loads });
  check("cache coalesced counter records joined callers", sharedCacheStats().coalesced >= 19, sharedCacheStats());

  console.log(`verify-resilience: ${passed} checks passed, ${failures.length} failed`);
  for (const item of failures) console.error("FAIL " + item);
  if (failures.length > 0) process.exitCode = 1;
  else console.log("OK verify-resilience");
}

main().catch((error) => {
  console.error("verify-resilience crashed:", error);
  process.exitCode = 1;
});
