const cookie = process.env.QA_COOKIE;
if (!cookie) throw new Error("Set QA_COOKIE to a disposable local test session before running this script.");
const url = "http://127.0.0.1:3001/api/me";
const levels = [10, 100, 500, 1000];
const requestsPerLevel = 500;

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, index)];
}

async function runLevel(concurrency) {
  const latencies = [];
  let errors = 0;
  let completed = 0;
  const start = Date.now();
  const workers = Array.from({ length: concurrency }, async () => {
    while (completed < requestsPerLevel) {
      const i = completed++;
      if (i >= requestsPerLevel) break;
      const t0 = performance.now();
      try {
        const response = await fetch(url, { headers: { Cookie: cookie }, redirect: "error" });
        const elapsed = performance.now() - t0;
        latencies.push(elapsed);
        if (!response.ok) errors += 1;
        await response.text();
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
    p50Ms: Number(percentile(latencies, 50).toFixed(1)),
    p95Ms: Number(percentile(latencies, 95).toFixed(1)),
    p99Ms: Number(percentile(latencies, 99).toFixed(1)),
    maxMs: Number(Math.max(...latencies).toFixed(1)),
  };
}

const results = [];
for (const level of levels) {
  const result = await runLevel(level);
  results.push(result);
  console.log(JSON.stringify(result));
  if (result.errorRate > 1 || result.p95Ms > 500) {
    console.log("Stopping: safety threshold exceeded.");
    break;
  }
}
console.log(JSON.stringify({ results }, null, 2));
