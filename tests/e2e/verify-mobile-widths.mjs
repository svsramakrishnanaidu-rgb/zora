/**
 * Mobile and responsive overflow audit on a local production build.
 * Usage: BASE_URL=http://127.0.0.1:3003 OUT_PATH=docs/mobile-verification.json bun tests/e2e/verify-mobile-widths.mjs
 */
import fs from "node:fs";
import { chromium } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3003").replace(/\/$/, "");
const OUT = process.env.OUT_PATH ?? "docs/mobile-verification.json";
const widths = [320, 360, 375, 390, 412, 430, 768, 1024, 1366, 1440, 1920];
const pages = [
  { path: "/dashboard", wait: "#hunter-profile-heading" },
  { path: "/learn/TS/1", wait: ".cm-content" },
  { path: "/world-hunters", wait: "article[aria-label$='hunter card']" },
  { path: "/practice", wait: "main h1" },
  { path: "/rpg", wait: "main h1" },
  { path: "/community", wait: "main h1" },
];

const email = `perf.mobile.${Date.now()}@example.com`;
const reg = await fetch(`${BASE}/api/auth/register`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-forwarded-for": "10.95.0.1" },
  body: JSON.stringify({ name: "Perf Mobile", email, password: "TestPass12345" }),
});
if (!reg.ok) {
  console.error("register failed", reg.status);
  process.exit(1);
}
const cookie = (reg.headers.getSetCookie?.() ?? [reg.headers.get("set-cookie")])
  .filter(Boolean)
  .map((c) => c.split(";")[0]);
const [cookieName, cookieValue] = cookie[0].split("=");

const browser = await chromium.launch({ headless: true });
const results = [];
const failures = [];
for (const width of widths) {
  const context = await browser.newContext({ viewport: { width, height: width < 768 ? 800 : 900 } });
  await context.addCookies([{ name: cookieName, value: cookieValue, url: BASE }]);
  for (const def of pages) {
    const page = await context.newPage();
    const errors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text().slice(0, 120));
    });
    let status = 0;
    let waitPassed = true;
    try {
      const response = await page.goto(`${BASE}${def.path}`, { waitUntil: "domcontentloaded", timeout: 30000 });
      status = response?.status() ?? 0;
      await page.waitForSelector(def.wait, { timeout: 12000 });
    } catch {
      waitPassed = false;
    }
    await page.waitForTimeout(350);
    const metrics = await page.evaluate(() => {
      const doc = document.documentElement;
      const body = document.body;
      const overflowX = Math.max(doc.scrollWidth, body.scrollWidth) - doc.clientWidth;
      return { overflowX, scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth };
    });
    const overflow = Math.max(0, Number(metrics.overflowX) || 0);
    const ok = status === 200 && waitPassed && overflow <= 1 && errors.length === 0;
    const row = { width, path: def.path, status, waitPassed, overflowPx: overflow, consoleErrors: errors.length, ok };
    results.push(row);
    if (!ok) failures.push(row);
    await page.close();
  }
  await context.close();
}
await browser.close();

const report = {
  generatedAt: new Date().toISOString(),
  baseUrl: BASE,
  viewport: "Chromium headless, desktop and mobile widths",
  testedWidths: widths,
  pages: pages.map((p) => p.path),
  totalChecks: results.length,
  passed: results.length - failures.length,
  failures,
  maxOverflowPx: results.reduce((max, row) => Math.max(max, row.overflowPx), 0),
  results,
  notes: "Checks horizontal page overflow, route status, primary content visibility and browser console errors. Android Chrome and iOS Safari device testing was not available.",
};
fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ out: OUT, totalChecks: report.totalChecks, passed: report.passed, maxOverflowPx: report.maxOverflowPx, failures: failures.slice(0, 8) }, null, 2));
process.exit(failures.length === 0 ? 0 : 1);
