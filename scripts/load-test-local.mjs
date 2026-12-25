import fs from "node:fs";
import http from "node:http";
import https from "node:https";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3003").replace(/\/$/, "");
const OUT = process.env.OUT_PATH ?? "docs/load-test-results-local.json";
const cookie = process.env.QA_COOKIE ?? "";
const levels = (process.env.LEVELS ?? "1,10,25,50,100")
  .split(",")
  .map((value) => Number(value.trim()))
  .filter((value) => Number.isFinite(value) && value > 0);
const requestsPerLevel = Number(process.env.REQUESTS_PER_LEVEL ?? 300);
const stopOnThreshold = process.env.STOP_ON_THRESHOLD !== "false";
const requestTimeoutMs = Number(process.env.REQUEST_TIMEOUT_MS ?? 30000);
// Stagger first connections so one host does not open hundreds of sockets in
// the same millisecond (the usual cause of client-side ECONNREFUSED bursts).
const connectRampMs = Math.max(0, Number(process.env.CONNECT_RAMP_MS ?? 1500));

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isConnectionError(error) {
  return ["ECONNREFUSED", "ECONNRESET", "EPIPE", "ETIMEDOUT", "EADDRNOTAVAIL"].includes(error?.code ?? "");
}

// A fresh keep-alive pool per stage avoids stale sockets from the previous
// wave, which Node's global fetch dispatcher otherwise reports as errors.
function get(url, headers, agent) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https:") ? https : http;
    const req = client.get(url, { headers, agent }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        if (body.length < 4096) body += chunk;
      });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.setTimeout(requestTimeoutMs, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}
const endpointFilter = (process.env.ENDPOINTS ?? "/api/me,/api/world-hunters")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

function pct(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return Number(sorted[Math.max(0, index)].toFixed(1));
}

async function runLevel(url, headers, concurrency, agent) {
  const latencies = [];
  let errors = 0;
  let completed = 0;
  let connectionRetries = 0;
  const errorDetails = {};
  const errorSamples = [];
  const start = Date.now();
  const workers = Array.from({ length: concurrency }, async (_, workerIndex) => {
    if (connectRampMs > 0 && workerIndex > 0) {
      await sleep((workerIndex / concurrency) * connectRampMs);
    }
    while (true) {
      const i = completed++;
      if (i >= requestsPerLevel) break;
      const t0 = performance.now();
      for (let attempt = 0; attempt <= 2; attempt += 1) {
        try {
          const response = await get(url, headers, agent);
          latencies.push(performance.now() - t0);
          if (response.status < 200 || response.status >= 300) {
            errors += 1;
            const key = `http:${response.status}`;
            errorDetails[key] = (errorDetails[key] ?? 0) + 1;
            if (response.status < 500 && errorSamples.length < 3) errorSamples.push(response.body.slice(0, 180));
          }
          break;
        } catch (error) {
          // Retry only local connection failures; HTTP error replies are real results.
          if (attempt < 2 && isConnectionError(error)) {
            connectionRetries += 1;
            await sleep(40 * (attempt + 1) + Math.random() * 80);
            continue;
          }
          errors += 1;
          const key = `net:${error?.name ?? "error"}:${error?.code ?? ""}`;
          errorDetails[key] = (errorDetails[key] ?? 0) + 1;
          if (errorSamples.length < 3) errorSamples.push(String(error?.code ?? error?.message ?? error).slice(0, 180));
          latencies.push(performance.now() - t0);
          break;
        }
      }
    }
  });
  await Promise.all(workers);
  const duration = (Date.now() - start) / 1000;
  return {
    concurrency,
    requests: requestsPerLevel,
    durationSeconds: Number(duration.toFixed(2)),
    requestsPerSecond: Number((requestsPerLevel / duration).toFixed(1)),
    errors,
    connectionRetries,
    errorRate: Number(((errors / requestsPerLevel) * 100).toFixed(2)),
    ...(errors > 0 ? { errorDetails, errorSamples } : {}),
    p50Ms: pct(latencies, 50),
    p95Ms: pct(latencies, 95),
    p99Ms: pct(latencies, 99),
    maxMs: latencies.length ? Number(Math.max(...latencies).toFixed(1)) : 0,
  };
}

async function main() {
  const headers = cookie ? { Cookie: cookie } : {};
  const allEndpoints = [
    { name: "/api/me", url: `${BASE}/api/me` },
    { name: "/api/world-hunters", url: `${BASE}/api/world-hunters` },
    { name: "/api/leaderboard", url: `${BASE}/api/leaderboard?scope=global` },
    { name: "/learn", url: `${BASE}/learn` },
  ];
  const endpoints = allEndpoints.filter((endpoint) => endpointFilter.includes(endpoint.name));
  const results = [];
  const maxLevel = Math.max(...levels, 1);
  const maxSockets = Math.max(16, Number(process.env.MAX_SOCKETS ?? Math.min(maxLevel + 64, 1024)));
  const agent = new http.Agent({ keepAlive: true, maxSockets, maxFreeSockets: maxSockets });
  try {
    for (const endpoint of endpoints) {
      for (const level of levels) {
        const result = await runLevel(endpoint.url, headers, level, agent);
        results.push({ endpoint: endpoint.name, ...result });
        console.log(JSON.stringify({ endpoint: endpoint.name, ...result }));
        if (stopOnThreshold && (result.errorRate > 1 || result.p95Ms > 500)) {
          console.log(`Stopping ${endpoint.name}: safety threshold exceeded at concurrency ${level}.`);
          break;
        }
      }
    }
  } finally {
    agent.destroy();
  }
  const verified = results.filter((r) => r.errorRate <= 1 && r.p95Ms <= 500);
  const maxVerified = verified.length ? Math.max(...verified.map((r) => r.concurrency)) : 0;
  fs.writeFileSync(
    OUT,
    JSON.stringify(
      { generatedAt: new Date().toISOString(), baseUrl: BASE, levels, requestsPerLevel, stopOnThreshold, connectRampMs, maxSockets, results, maxVerifiedConcurrentUsers: maxVerified },
      null,
      2,
    ),
  );
  console.log(`maxVerifiedConcurrentUsers=${maxVerified}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
