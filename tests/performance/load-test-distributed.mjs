/**
 * Progressive stage load test with multiple generator agents and stage gates.
 * Stages: 10 -> 100 -> 500 -> 1000 -> 5000 -> 10000 -> 100000 -> 1000000 -> 10000000.
 *
 * A stage passes only when error rate < STAGE_ERROR_RATE (default 0.1%) and
 * p95 < STAGE_P95_MS (default 200 ms). The run stops at the first failed stage.
 * Each generator needs tests/performance/load-generator-worker.mjs running on its host.
 *
 * Example:
 *   LOAD_GENERATORS=http://10.0.0.11:3900,http://10.0.0.12:3900 \
 *   BASE_URL=http://staging.internal:3000 ENDPOINTS=/learn,/api/leaderboard?scope=global \
 *   node tests/performance/load-test-distributed.mjs
 *
 * Safety: non-loopback targets need ALLOW_REMOTE_LOAD_TEST=true. The live
 * production host also needs ALLOW_PRODUCTION_LOAD_TEST=true.
 */
import fs from "node:fs";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3003").replace(/\/$/, "");
const ENDPOINTS = (process.env.ENDPOINTS ?? "/learn,/api/leaderboard?scope=global")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const STAGES = (process.env.STAGES ?? "10,100,500,1000,5000,10000,100000,1000000,10000000")
  .split(",")
  .map((value) => Number(value.trim()))
  .filter((value) => Number.isFinite(value) && value > 0);
const GENERATORS = (process.env.LOAD_GENERATORS ?? "")
  .split(",")
  .map((value) => value.trim().replace(/\/$/, ""))
  .filter(Boolean);
const P95_LIMIT_MS = Number(process.env.STAGE_P95_MS ?? 200);
const ERROR_LIMIT_PCT = Number(process.env.STAGE_ERROR_RATE ?? 0.1);
const REQUESTS_MIN = Number(process.env.REQUESTS_MIN ?? 100);
const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS ?? 30000);
const RAMP_MS = Number(process.env.CONNECT_RAMP_MS ?? 1500);
const COOKIE = process.env.QA_COOKIE ?? "";
const OUT = process.env.OUT_PATH ?? "docs/load-test-distributed.json";

function isLoopback(url) {
  try {
    const host = new URL(url).hostname;
    return host === "127.0.0.1" || host === "localhost" || host === "::1";
  } catch {
    return false;
  }
}

function guardTarget() {
  const production = /zora-snowy\.vercel\.app/i.test(BASE);
  if (production && process.env.ALLOW_PRODUCTION_LOAD_TEST !== "true") {
    throw new Error("Refusing to load test the live production site without ALLOW_PRODUCTION_LOAD_TEST=true.");
  }
  if (!isLoopback(BASE) && process.env.ALLOW_REMOTE_LOAD_TEST !== "true") {
    throw new Error("Refusing to load test a remote target without ALLOW_REMOTE_LOAD_TEST=true. Use isolated staging infrastructure.");
  }
}

async function generatorCall(generator, payload) {
  const headers = { "content-type": "application/json" };
  if (process.env.GENERATOR_TOKEN) headers.authorization = `Bearer ${process.env.GENERATOR_TOKEN}`;
  const response = await fetch(`${generator}/run`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(600_000),
  });
  if (!response.ok) throw new Error(`generator ${generator} failed: HTTP ${response.status}`);
  return response.json();
}

async function runInline(payload) {
  const http = await import("node:http");
  const https = await import("node:https");
  const headers = payload.headers ?? {};
  const url = payload.url;
  const agent = new http.Agent({ keepAlive: true, maxSockets: Math.min(1024, payload.concurrency + 64) });
  const latencies = [];
  let errors = 0;
  let issued = 0;
  const started = Date.now();
  const get = (target) =>
    new Promise((resolve, reject) => {
      const client = target.startsWith("https:") ? https : http;
      const req = client.get(target, { headers, agent }, (res) => {
        res.resume();
        res.on("end", () => resolve(res.statusCode ?? 0));
      });
      req.setTimeout(payload.timeoutMs, () => req.destroy(new Error("timeout")));
      req.on("error", reject);
    });
  try {
    await Promise.all(
      Array.from({ length: payload.concurrency }, async (_, workerIndex) => {
        if (payload.rampMs > 0 && workerIndex > 0) {
          await new Promise((resolve) => setTimeout(resolve, (workerIndex / payload.concurrency) * payload.rampMs));
        }
        while (true) {
          const index = issued++;
          if (index >= payload.requests) break;
          const t0 = performance.now();
          try {
            const status = await get(url);
            latencies.push(performance.now() - t0);
            if (status < 200 || status >= 300) errors += 1;
          } catch (error) {
            // Retry local connection failures once per request.
            let done = false;
            for (let retry = 0; retry < 2 && ["ECONNREFUSED", "ECONNRESET", "EPIPE"].includes(error?.code ?? ""); retry += 1) {
              try {
                await new Promise((resolve) => setTimeout(resolve, 60 + retry * 80));
                const status = await get(url);
                latencies.push(performance.now() - t0);
                if (status < 200 || status >= 300) errors += 1;
                done = true;
                break;
              } catch {
                /* try again */
              }
            }
            if (!done) {
              errors += 1;
              latencies.push(performance.now() - t0);
            }
          }
        }
      }),
    );
  } finally {
    agent.destroy();
  }
  const sorted = [...latencies].sort((a, b) => a - b);
  const pct = (p) => Number((sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)] ?? 0).toFixed(1));
  const duration = Math.max(0.001, (Date.now() - started) / 1000);
  return {
    generator: "inline",
    requests: payload.requests,
    errors,
    errorRate: Number(((errors / payload.requests) * 100).toFixed(3)),
    requestsPerSecond: Number((payload.requests / duration).toFixed(1)),
    p50Ms: pct(50),
    p95Ms: pct(95),
    p99Ms: pct(99),
    maxMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(1)),
  };
}

function aggregate(results) {
  const requests = results.reduce((sum, item) => sum + item.requests, 0);
  const errors = results.reduce((sum, item) => sum + item.errors, 0);
  return {
    requests,
    errors,
    errorRate: Number(((errors / requests) * 100).toFixed(3)),
    requestsPerSecond: Number(results.reduce((sum, item) => sum + item.requestsPerSecond, 0).toFixed(1)),
    // p95 across generators is reported as the worst generator p95 (conservative).
    p95Ms: Math.max(...results.map((item) => item.p95Ms)),
    p99Ms: Math.max(...results.map((item) => item.p99Ms)),
    maxMs: Math.max(...results.map((item) => item.maxMs)),
  };
}

async function main() {
  guardTarget();
  const headers = COOKIE ? { cookie: COOKIE } : {};
  const agents = GENERATORS.length > 0 ? GENERATORS : ["inline"];
  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE,
    generators: agents,
    endpoints: ENDPOINTS,
    stages: STAGES,
    gates: { p95LimitMs: P95_LIMIT_MS, errorLimitPct: ERROR_LIMIT_PCT },
    results: [],
    passedStages: [],
    firstFailedStage: null,
    maxPassedConcurrency: 0,
    note: "Stage gates stop the run at the first failing stage. Figures from a single host are not production capacity.",
  };

  outer: for (const stage of STAGES) {
    for (const endpoint of ENDPOINTS) {
      const requests = Math.max(REQUESTS_MIN, stage * 2);
      const perGeneratorConcurrency = Math.max(1, Math.ceil(stage / agents.length));
      const perGeneratorRequests = Math.max(1, Math.ceil(requests / agents.length));
      const payload = {
        url: `${BASE}${endpoint}`,
        headers,
        concurrency: perGeneratorConcurrency,
        requests: perGeneratorRequests,
        timeoutMs: REQUEST_TIMEOUT_MS,
        rampMs: RAMP_MS,
      };
      console.log(JSON.stringify({ stage, endpoint, generators: agents, concurrencyPerGenerator: perGeneratorConcurrency }));
      const results = await Promise.all(
        agents.map((agent) => (agent === "inline" ? runInline(payload) : generatorCall(agent, payload))),
      );
      const summary = aggregate(results);
      const passed = summary.errorRate < ERROR_LIMIT_PCT && summary.p95Ms < P95_LIMIT_MS;
      const entry = { concurrency: stage, endpoint, passed, ...summary, generators: results };
      report.results.push(entry);
      console.log(JSON.stringify({ concurrency: stage, endpoint, passed, ...summary }));
      if (passed) {
        if (!report.passedStages.includes(stage)) report.passedStages.push(stage);
        report.maxPassedConcurrency = Math.max(report.maxPassedConcurrency, stage);
      } else {
        report.firstFailedStage = { concurrency: stage, endpoint, errorRate: summary.errorRate, p95Ms: summary.p95Ms };
        break outer;
      }
    }
  }

  fs.mkdirSync("docs", { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ maxPassedConcurrency: report.maxPassedConcurrency, firstFailedStage: report.firstFailedStage }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
