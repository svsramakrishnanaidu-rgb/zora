import fs from "node:fs";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3003").replace(/\/$/, "");
const OUT = process.env.OUT_PATH ?? "docs/load-test-results-local.json";
const cookie = process.env.QA_COOKIE ?? "";
const levels = [1, 10, 25, 50, 100];
const requestsPerLevel = 300;

function pct(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return Number(sorted[Math.max(0, index)].toFixed(1));
}

async function runLevel(url, headers, concurrency) {
  const latencies = [];
  let errors = 0;
  let completed = 0;
  const start = Date.now();
  const workers = Array.from({ length: concurrency }, async () => {
    while (true) {
      const i = completed++;
      if (i >= requestsPerLevel) break;
      const t0 = performance.now();
      try {
        const response = await fetch(url, { headers });
        await response.text();
        latencies.push(performance.now() - t0);
        if (!response.ok) errors += 1;
      } catch {
        errors += 1;
        latencies.push(performance.now() - t0);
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
    errorRate: Number(((errors / requestsPerLevel) * 100).toFixed(2)),
    p50Ms: pct(latencies, 50),
    p95Ms: pct(latencies, 95),
    p99Ms: pct(latencies, 99),
    maxMs: Number(Math.max(...latencies).toFixed(1)),
  };
}

async function main() {
  const headers = cookie ? { Cookie: cookie } : {};
  const endpoints = [
    { name: "/api/me", url: `${BASE}/api/me` },
    { name: "/api/world-hunters", url: `${BASE}/api/world-hunters` },
  ];
  const results = [];
  for (const endpoint of endpoints) {
    for (const level of levels) {
      const result = await runLevel(endpoint.url, headers, level);
      results.push({ endpoint: endpoint.name, ...result });
      console.log(JSON.stringify({ endpoint: endpoint.name, ...result }));
      if (result.errorRate > 1 || result.p95Ms > 500) {
        console.log(`Stopping ${endpoint.name}: safety threshold exceeded at concurrency ${level}.`);
        break;
      }
    }
  }
  const maxVerified = Math.max(...results.filter((r) => r.errorRate <= 1 && r.p95Ms <= 500).map((r) => r.concurrency));
  fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), baseUrl: BASE, levels, requestsPerLevel, results, maxVerifiedConcurrentUsers: maxVerified }, null, 2));
  console.log(`maxVerifiedConcurrentUsers=${maxVerified}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
