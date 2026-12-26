/**
 * Local performance baseline / after measurement.
 * Usage: BASE_URL=http://127.0.0.1:3003 OUT_PATH=docs/performance-baseline.json bun tests/performance/measure-performance.mjs
 * The local server must run with Supabase mirror variables disabled to avoid remote writes.
 */
import fs from "node:fs";
import { chromium } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3003").replace(/\/$/, "");
const OUT = process.env.OUT_PATH ?? "docs/performance-baseline.json";
const target = new URL(BASE);
if (!["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) || target.username || target.password ||
    !["http:", "https:"].includes(target.protocol)) throw new Error("Performance fixtures require a local server");
const refs = JSON.parse(fs.readFileSync("qa/references/rebuilt-curriculum.json", "utf8")).tasks;

function round(n) {
  return Number(Number(n).toFixed(1));
}

function stats(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const at = (p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
  return {
    samples: values.length,
    avgMs: round(values.reduce((a, b) => a + b, 0) / values.length),
    p50Ms: round(at(50)),
    p95Ms: round(at(95)),
    minMs: round(sorted[0]),
    maxMs: round(sorted[sorted.length - 1]),
  };
}

function cookieFrom(response) {
  const list = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [response.headers.get("set-cookie") ?? ""];
  return list
    .filter(Boolean)
    .map((item) => item.split(";")[0])
    .join("; ");
}

async function request(path, { method = "GET", cookie = "", body, headers = {} } = {}) {
  const started = performance.now();
  let status = 0;
  let json = null;
  let error = null;
  try {
    const response = await fetch(`${BASE}${path}`, {
      redirect: "error",
      method,
      headers: {
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    status = response.status;
    json = await response.json().catch(() => null);
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }
  return { ms: performance.now() - started, status, json, error };
}

async function measureEndpoint(path, options, samples = 14, warm = 2) {
  const values = [];
  let lastStatus = 0;
  let errors = 0;
  const first = [];
  for (let i = 0; i < warm; i += 1) await request(path, options);
  for (let i = 0; i < samples; i += 1) {
    const r = await request(path, options);
    values.push(r.ms);
    lastStatus = r.status;
    if (r.error || r.status >= 500 || r.status === 401) errors += 1;
    if (i === 0) first.push(round(r.ms));
  }
  const firstRun = await request(path, options);
  return { firstMs: round(firstRun.ms), status: firstRun.status || lastStatus, errors, ...stats(values) };
}

async function measurePost(path, buildOptions, samples = 6, warm = 1) {
  const values = [];
  let status = 0;
  let ok = 0;
  for (let i = 0; i < warm; i += 1) await request(path, buildOptions(i));
  for (let i = 0; i < samples; i += 1) {
    const r = await request(path, buildOptions(i));
    values.push(r.ms);
    status = r.status;
    if (r.status === 200) ok += 1;
  }
  return { status, ok, ...stats(values) };
}

async function register(email, name, ip) {
  const r = await request("/api/auth/register", {
    method: "POST",
    headers: { "x-forwarded-for": ip },
    body: { name, email, password: "TestPass12345" },
  });
  return r;
}

const stamp = Date.now();
const mainEmail = `perf.main.${stamp}@example.com`;
const reg = await fetch(`${BASE}/api/auth/register`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-forwarded-for": "10.77.0.1" },
  body: JSON.stringify({ name: "Perf Hunter", email: mainEmail, password: "TestPass12345" }),
});
const regStart = performance.now();
const reg2 = await fetch(`${BASE}/api/auth/register`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-forwarded-for": "10.77.0.2" },
  body: JSON.stringify({ name: "Perf Hunter Two", email: `perf.two.${stamp}@example.com`, password: "TestPass12345" }),
});
const reg2Ms = performance.now() - regStart;
const cookie = cookieFrom(reg);
if (!cookie || !reg.ok) {
  console.error("Could not register measurement account", reg.status, await reg.text());
  process.exit(1);
}

// Sign-in and sign-out timings.
const loginValues = [];
for (let i = 0; i < 4; i += 1) {
  const r = await request("/api/auth/login", {
    method: "POST",
    headers: { "x-forwarded-for": `10.77.1.${i + 1}` },
    body: { email: mainEmail, password: "TestPass12345" },
  });
  loginValues.push(r.ms);
}
const logoutValues = [];
for (let i = 0; i < 3; i += 1) {
  const l = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `10.77.2.${i + 1}` },
    body: JSON.stringify({ email: mainEmail, password: "TestPass12345" }),
  });
  const extraCookie = cookieFrom(l);
  const r = await request("/api/auth/logout", { method: "POST", cookie: extraCookie, body: {} });
  logoutValues.push(r.ms);
}

const api = {};
api.authSession = await measureEndpoint("/api/auth/session", { cookie });
api.me = await measureEndpoint("/api/me", { cookie });
api.progress = await measureEndpoint("/api/progress", { cookie });
api.customization = await measureEndpoint("/api/profile/customization", { cookie });
api.worldHunters = await measureEndpoint("/api/world-hunters", { cookie });
api.leaderboard = await measureEndpoint("/api/leaderboard", { cookie });
api.searchIndex = await measureEndpoint("/api/search-index", { cookie });
api.curriculumTask = await measureEndpoint("/api/curriculum/task?track=TS&n=1", { cookie });
api.rpgState = await measureEndpoint("/api/rpg/state", { cookie });

const current = await request("/api/profile/customization", { cookie });
const baseConfig = current.json?.config ?? {};
const profileSaveChanged = await measurePost(
  "/api/profile/customization",
  (i) => ({
    method: "PUT",
    cookie,
    body: { ...baseConfig, bannerSource: i % 2 === 0 ? "twilight" : "hunter", avatarSource: i % 2 === 0 ? "mascot" : "default" },
  }),
  8,
  0,
);
const unchanged = { ...baseConfig, bannerSource: baseConfig.bannerSource ?? "hunter" };
const profileSaveUnchanged = await measurePost(
  "/api/profile/customization",
  () => ({ method: "PUT", cookie, body: unchanged }),
  6,
  0,
);

const runCode = {};
for (const id of ["TS-001", "SQL-001"]) {
  const code = refs[id]?.code ?? "";
  runCode[id] = await measurePost(
    "/api/curriculum/run",
    () => ({ method: "POST", cookie, body: { taskId: id, code, stdin: "" } }),
    5,
    1,
  );
}

const checkAnswer = {};
for (const id of ["TS-001", "SQL-001", "HTML-001", "CSS-001"]) {
  const code = refs[id]?.code ?? "";
  checkAnswer[id] = await measurePost(
    "/api/curriculum/check",
    () => ({ method: "POST", cookie, body: { taskId: id, code } }),
    4,
    1,
  );
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const [name, value] = cookie.split("=");
await context.addCookies([{ name, value, url: BASE }]);
await context.addInitScript(() => {
  window.__perfObs = { lcp: 0, cls: 0 };
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__perfObs.lcp = Math.max(window.__perfObs.lcp, entry.startTime);
    }).observe({ type: "largest-contentful-paint", buffered: true });
  } catch {}
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__perfObs.cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  } catch {}
});

const pageDefs = [
  { name: "dashboard", path: "/dashboard", wait: "#hunter-profile-heading" },
  { name: "learnTask", path: "/learn/TS/1", wait: ".cm-content" },
  { name: "worldHunters", path: "/world-hunters", wait: "article[aria-label$='hunter card']" },
  { name: "practice", path: "/practice", wait: "main h1" },
  { name: "rpg", path: "/rpg", wait: "main h1" },
  { name: "playground", path: "/playground", wait: "main h1" },
];

const pages = {};
for (const def of pageDefs) {
  const runs = [];
  for (let run = 0; run < 2; run += 1) {
    const page = await context.newPage();
    const failures = [];
    page.on("requestfailed", (req) => failures.push(req.url()));
    const start = performance.now();
    await page.goto(`${BASE}${def.path}`, { waitUntil: "domcontentloaded", timeout: 30000 });
    const dclMs = performance.now() - start;
    let visible = true;
    try {
      await page.waitForSelector(def.wait, { timeout: 15000 });
    } catch {
      visible = false;
    }
    const visibleMs = performance.now() - start;
    await page.waitForTimeout(700);
    const metrics = await page.evaluate(() => {
      const resources = performance.getEntriesByType("resource");
      const nav = performance.getEntriesByType("navigation")[0];
      const sum = (list) => list.reduce((total, item) => total + (item.transferSize || item.encodedBodySize || 0), 0);
      return {
        lcpMs: Math.round(window.__perfObs?.lcp ?? 0),
        cls: Number((window.__perfObs?.cls ?? 0).toFixed(3)),
        jsBytes: sum(resources.filter((r) => r.initiatorType === "script" || /\.js(\?|$)/.test(r.name))),
        totalResourceBytes: sum(resources),
        resourceCount: resources.length,
        domNodes: document.querySelectorAll("*").length,
        domContentLoadedMs: Math.round(nav?.domContentLoadedEventEnd ?? 0),
        loadEventMs: Math.round(nav?.loadEventEnd ?? 0),
      };
    });
    runs.push({
      run: run === 0 ? "cold" : "warm",
      dclMs: round(dclMs),
      waitSelector: def.wait,
      contentVisibleMs: round(visibleMs),
      waitPassed: visible,
      failedRequests: failures.length,
      ...metrics,
    });
    await page.close();
  }
  pages[def.name] = { cold: runs[0], warm: runs[1] };
}
await browser.close();

const report = {
  generatedAt: new Date().toISOString(),
  baseUrl: BASE,
  environment: "Local production build (Next.js start), PGlite local database, Supabase mirror disabled",
  account: { emailDomain: "example.com", registrationStatus: reg.status },
  auth: {
    registerFirstMs: round(reg2Ms),
    registerStatus: reg2.status,
    login: stats(loginValues),
    logout: stats(logoutValues),
  },
  api,
  profileSave: { changed: profileSaveChanged, unchanged: profileSaveUnchanged },
  runCode,
  checkAnswer,
  pages,
};
const temp = OUT + "." + process.pid + ".tmp";
fs.writeFileSync(temp, `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600, flag: "wx" });
fs.renameSync(temp, OUT);
console.log(JSON.stringify({ out: OUT, auth: report.auth, api: Object.fromEntries(Object.entries(api).map(([k, v]) => [k, { p50: v.p50Ms, p95: v.p95Ms, first: v.firstMs, status: v.status }])), profileSave: report.profileSave, runCode, checkAnswer, pages: Object.fromEntries(Object.entries(pages).map(([k, v]) => [k, { cold: v.cold.contentVisibleMs, warm: v.warm.contentVisibleMs, coldJs: v.cold.jsBytes, coldLcp: v.cold.lcpMs }])) }, null, 2));
