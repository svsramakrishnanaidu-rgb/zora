/**
 * Distributed load generator agent. Runs on a separate machine from the app
 * so client CPU and loopback sockets do not compete with the server.
 *
 * Usage: GENERATOR_PORT=3900 GENERATOR_TOKEN=secret node tests/performance/load-generator-worker.mjs
 * API:
 *   GET  /health
 *   POST /run  { url, headers, concurrency, requests, timeoutMs, rampMs }
 */
import http from "node:http";
import https from "node:https";
import crypto from "node:crypto";

const HOST = process.env.GENERATOR_HOST ?? "127.0.0.1";
const PORT = Number(process.env.GENERATOR_PORT ?? 3900);
const TOKEN = process.env.GENERATOR_TOKEN ?? "";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isConnectionError(error) {
  return ["ECONNREFUSED", "ECONNRESET", "EPIPE", "ETIMEDOUT", "EADDRNOTAVAIL"].includes(error?.code ?? "");
}

function get(url, headers, agent, timeoutMs) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https:") ? https : http;
    const req = client.get(url, { headers, agent }, (res) => {
      res.resume();
      res.on("end", () => resolve({ status: res.statusCode ?? 0 }));
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

function pct(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return Number(sorted[Math.max(0, index)].toFixed(1));
}

async function run(input) {
  const url = String(input.url ?? "");
  if (!url.startsWith("http://") && !url.startsWith("https://")) throw new Error("bad_url");
  const headers = input.headers && typeof input.headers === "object" ? input.headers : {};
  const concurrency = Math.max(1, Math.min(100000, Math.trunc(Number(input.concurrency ?? 1))));
  const requests = Math.max(1, Math.min(50000000, Math.trunc(Number(input.requests ?? concurrency))));
  const timeoutMs = Math.max(1000, Number(input.timeoutMs ?? 30000));
  const rampMs = Math.max(0, Number(input.rampMs ?? 1500));
  const maxSockets = Math.max(16, Math.min(4096, concurrency + 64));
  const agent = new http.Agent({ keepAlive: true, maxSockets, maxFreeSockets: maxSockets });
  const latencies = [];
  let errors = 0;
  let retries = 0;
  let issued = 0;
  const started = Date.now();
  try {
    await Promise.all(
      Array.from({ length: concurrency }, async (_, workerIndex) => {
        if (rampMs > 0 && workerIndex > 0) await sleep((workerIndex / concurrency) * rampMs);
        while (true) {
          const index = issued++;
          if (index >= requests) break;
          const t0 = performance.now();
          for (let attempt = 0; attempt <= 2; attempt += 1) {
            try {
              const response = await get(url, headers, agent, timeoutMs);
              latencies.push(performance.now() - t0);
              if (response.status < 200 || response.status >= 300) errors += 1;
              break;
            } catch (error) {
              if (attempt < 2 && isConnectionError(error)) {
                retries += 1;
                await sleep(40 * (attempt + 1) + Math.random() * 80);
                continue;
              }
              errors += 1;
              latencies.push(performance.now() - t0);
              break;
            }
          }
        }
      }),
    );
  } finally {
    agent.destroy();
  }
  const duration = Math.max(0.001, (Date.now() - started) / 1000);
  return {
    generator: `${HOST}:${PORT}`,
    requests,
    concurrency,
    durationSeconds: Number(duration.toFixed(2)),
    requestsPerSecond: Number((requests / duration).toFixed(1)),
    errors,
    connectionRetries: retries,
    errorRate: Number(((errors / requests) * 100).toFixed(3)),
    p50Ms: pct(latencies, 50),
    p95Ms: pct(latencies, 95),
    p99Ms: pct(latencies, 99),
    maxMs: latencies.length ? Number(Math.max(...latencies).toFixed(1)) : 0,
  };
}

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, generator: `${HOST}:${PORT}` }));
    return;
  }
  if (TOKEN && req.headers.authorization !== `Bearer ${TOKEN}`) {
    res.writeHead(401, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "unauthorized" }));
    return;
  }
  if (req.method !== "POST" || req.url !== "/run") {
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not_found" }));
    return;
  }
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
    if (body.length > 100_000) req.destroy();
  });
  req.on("end", async () => {
    try {
      const input = JSON.parse(body || "{}");
      const result = await run(input);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(result));
    } catch (error) {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: error instanceof Error ? error.message : "bad_request" }));
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(JSON.stringify({ generator: `${HOST}:${PORT}`, id: crypto.randomUUID().slice(0, 8), tokenRequired: Boolean(TOKEN) }));
});
