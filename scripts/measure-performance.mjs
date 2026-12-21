/**
 * Measures public and authenticated request latency for ZORA.
 * Usage:
 *   BASE_URL=https://zora-snowy.vercel.app OUT_PATH=docs/perf-snapshot-prod-before.json \
 *   QA_EMAIL=... QA_PASSWORD=... node scripts/measure-performance.mjs
 */
import fs from "node:fs";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3003").replace(/\/$/, "");
const OUT = process.env.OUT_PATH ?? "docs/perf-snapshot.json";
const QA_EMAIL = process.env.QA_EMAIL ?? "";
const QA_PASSWORD = process.env.QA_PASSWORD ?? "";
const SCALE = Number(process.env.SAMPLE_SCALE ?? 1);
const scaled = (n) => Math.max(1, Math.round(n * SCALE));
const refs = JSON.parse(fs.readFileSync("qa/references/rebuilt-curriculum.json", "utf8")).tasks;

function pct(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return Number(sorted[Math.max(0, index)].toFixed(1));
}

function summarize(values, errors = []) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    samples: values.length,
    errors: errors.length,
    errorMessages: errors.slice(0, 3),
    avgMs: Number((values.reduce((a, b) => a + b, 0) / Math.max(1, values.length)).toFixed(1)),
    p50Ms: pct(values, 50),
    p95Ms: pct(values, 95),
    p99Ms: pct(values, 99),
    minMs: Number((sorted[0] ?? 0).toFixed(1)),
    maxMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(1)),
  };
}

async function timedFetch(url, init) {
  const start = performance.now();
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(30000) });
    const text = await response.text();
    return { ms: performance.now() - start, status: response.status, text, headers: response.headers };
  } catch (error) {
    return { ms: performance.now() - start, status: 0, text: String(error), headers: new Headers() };
  }
}

async function measureSequential(url, init, warm, runs) {
  for (let i = 0; i < warm; i++) await timedFetch(url, init);
  const values = [];
  const errors = [];
  let first = null;
  let lastStatus = 0;
  for (let i = 0; i < runs; i++) {
    const result = await timedFetch(url, init);
    if (first === null) first = Number(result.ms.toFixed(1));
    values.push(result.ms);
    lastStatus = result.status;
    if (result.status === 0 || result.status >= 500) errors.push(`HTTP ${result.status}: ${result.text.slice(0, 120)}`);
  }
  return { firstMs: first, lastStatus, ...summarize(values, errors) };
}

async function main() {
  let cookie = process.env.QA_COOKIE ?? "";
  let login = cookie ? { status: 200, ms: 0, authenticated: true, source: "QA_COOKIE" } : null;
  if (!cookie && QA_EMAIL && QA_PASSWORD) {
    const result = await timedFetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: QA_EMAIL, password: QA_PASSWORD }),
    });
    const setCookie = result.headers.get("set-cookie");
    cookie = setCookie ? setCookie.split(";")[0] : "";
    login = { status: result.status, ms: Number(result.ms.toFixed(1)), authenticated: result.status === 200 && cookie.length > 0 };
  }
  const authHeaders = cookie ? { Cookie: cookie } : {};

  const snapshot = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE,
    runtime: `node ${process.version}`,
    authenticatedProbe: login,
    html: {
      learn: await measureSequential(`${BASE}/learn`, { headers: authHeaders }, 1, scaled(12)),
    },
    api: {},
    runCode: {},
    checkAnswer: {},
  };

  if (cookie) {
    snapshot.api.me = await measureSequential(`${BASE}/api/me`, { headers: authHeaders }, 1, scaled(25));
    console.log("measured /api/me");
    snapshot.api.worldHunters = await measureSequential(`${BASE}/api/world-hunters`, { headers: authHeaders }, 0, scaled(12));
    console.log("measured /api/world-hunters");
    snapshot.api.worldHuntersPreferences = await measureSequential(`${BASE}/api/world-hunters/preferences`, { headers: authHeaders }, 0, scaled(12));
    console.log("measured preferences");
  } else {
    snapshot.api.me = { skipped: "No QA_EMAIL/QA_PASSWORD supplied" };
  }

  for (const id of ["TS-001", "SQL-001", "HTML-001", "CSS-001"]) {
    const code = refs[id]?.code;
    if (!code) continue;
    const stdin = id === "TS-001" ? 'formatTicket("Dev")' : id === "SQL-001" ? "A" : "";
    const init = {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ taskId: id, code, stdin }),
    };
    const result = await measureSequential(`${BASE}/api/curriculum/run`, init, 0, scaled(id === "TS-001" ? 8 : 3));
    snapshot.runCode[id] = {
      ...result,
      coldishFirstMs: result.firstMs,
      coldishStatus: result.lastStatus,
    };
    console.log(`measured run ${id} p95=${result.p95Ms}ms status=${result.lastStatus}`);
  }

  for (const id of ["TS-001", "TS-076", "SQL-001", "HTML-001", "CSS-001"]) {
    const code = refs[id]?.code;
    if (!code) continue;
    const init = {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ taskId: id, code }),
    };
    snapshot.checkAnswer[id] = await measureSequential(`${BASE}/api/curriculum/check`, init, SCALE >= 1 ? 1 : 0, scaled(5));
    console.log(`measured check ${id} p95=${snapshot.checkAnswer[id].p95Ms}ms status=${snapshot.checkAnswer[id].lastStatus}`);
  }

  fs.writeFileSync(OUT, JSON.stringify(snapshot, null, 2));
  console.log(JSON.stringify(snapshot, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
