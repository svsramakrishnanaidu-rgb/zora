/**
 * Runtime checks for the performance changes on a local production build.
 * Usage: BASE_URL=http://127.0.0.1:3003 OUT_PATH=docs/runtime-performance-verification.json bun tests/performance/verify-performance-runtime.mjs
 */
import fs from "node:fs";
import { chromium } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3003").replace(/\/$/, "");
const OUT = process.env.OUT_PATH ?? "docs/runtime-performance-verification.json";
const email = `perf.ui.${Date.now()}@example.com`;
const password = "TestPass12345";

const reg = await fetch(`${BASE}/api/auth/register`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-forwarded-for": "10.94.0.1" },
  body: JSON.stringify({ name: "Perf UI", email, password }),
});
if (!reg.ok) {
  console.error("register failed", reg.status);
  process.exit(1);
}
const cookieHeader = (reg.headers.getSetCookie?.() ?? [reg.headers.get("set-cookie")])
  .filter(Boolean)
  .map((c) => c.split(";")[0])
  .join("; ");

const checks = {};
const errors = [];
const browser = await chromium.launch({ headless: true });

// 1. Guest dashboard: one bootstrap request, no separate customization request.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const requests = [];
  const consoleErrors = [];
  page.on("request", (req) => {
    if (req.url().includes("/api/")) requests.push(new URL(req.url()).pathname);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text().slice(0, 160));
  });
  await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#hunter-profile-heading", { timeout: 15000 });
  await page.waitForTimeout(700);
  const footer = await page.locator("footer").first().innerText();
  checks.guest_dashboard_rendered = await page.locator("#hunter-profile-heading").isVisible();
  checks.guest_footer_local_text = footer.includes("Progress is saved in this browser");
  checks.guest_single_progress_request = requests.filter((p) => p === "/api/progress").length === 1;
  checks.guest_no_customization_request = !requests.includes("/api/profile/customization");
  checks.guest_no_console_errors = consoleErrors.length === 0;
  if (consoleErrors.length) errors.push(`guest console: ${consoleErrors.join(" | ")}`);
  await context.close();
}

// 2. Login UI, immediate feedback, account sync without reload, lazy overlays, preset save.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const requests = [];
  const consoleErrors = [];
  page.on("request", (req) => {
    const url = req.url();
    if (url.includes("/api/")) requests.push(`${req.method()} ${new URL(url).pathname}`);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text().slice(0, 160));
  });
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.evaluate(() => {
    window.__loginFeedbackMs = null;
    const button = document.querySelector('button[type="submit"]');
    const start = performance.now();
    const observer = new MutationObserver(() => {
      if (document.querySelector('button[type="submit"]')?.textContent?.includes("Signing in")) {
        window.__loginFeedbackMs = Math.round(performance.now() - start);
        observer.disconnect();
      }
    });
    if (button) observer.observe(button, { childList: true, subtree: true, characterData: true });
  });
  const clickAt = performance.now();
  await page.click('button[type="submit"]');
  await page.waitForFunction(() => window.__loginFeedbackMs !== null, null, { timeout: 2000 }).catch(() => undefined);
  const feedbackMs = await page.evaluate(() => window.__loginFeedbackMs);
  await page.waitForURL("**/account", { timeout: 15000 });
  await page.waitForSelector("h1", { timeout: 15000 });
  const loginMs = Math.round(performance.now() - clickAt);
  checks.login_button_feedback_under_100ms = feedbackMs !== null && feedbackMs < 100;
  checks.login_navigates_to_account = page.url().endsWith("/account");
  await page.waitForTimeout(800);
  const loginIndex = requests.indexOf("POST /api/auth/login");
  const afterLogin = loginIndex >= 0 ? requests.slice(loginIndex + 1) : requests;
  checks.login_bootstrap_single_progress = afterLogin.filter((r) => r === "GET /api/progress").length === 1;
  checks.login_no_customization_request = !afterLogin.includes("GET /api/profile/customization");

  // Client navigation to dashboard must show synced state without a page reload.
  await page.locator('a[href="/dashboard"]').first().click();
  await page.waitForURL("**/dashboard", { timeout: 15000 });
  await page.waitForSelector("#hunter-profile-heading", { timeout: 15000 });
  await page.waitForTimeout(700);
  const footer = await page.locator("footer").first().innerText();
  checks.account_sync_after_login_without_reload = footer.includes("Progress syncs to your account");

  // Lazy loaded Professor Zora chat.
  await page.locator('[aria-label="Open Professor Zora, the AI mentor"]').click();
  await page.waitForSelector('[role="dialog"]', { timeout: 10000 });
  const chatVisible = await page.locator('[role="dialog"]').first().isVisible();
  checks.lazy_chat_opens = chatVisible;
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);

  // Lazy loaded command palette.
  await page.keyboard.press("Control+k");
  await page.waitForSelector('input[placeholder*="Search tasks, labs"]', { timeout: 10000 });
  checks.lazy_command_palette_opens = true;
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);

  // Lazy loaded profile customizer and preset save.
  await page.locator('button[aria-label="Edit profile banner and avatar"]').click();
  await page.waitForSelector("text=Make it yours", { timeout: 10000 });
  checks.lazy_customizer_opens = true;
  await page.locator('button[role="tab"]:has-text("Profile banner")').click();
  await page.locator('button:has-text("Twilight")').first().click();
  const putBefore = requests.filter((r) => r === "PUT /api/profile/customization").length;
  const saveStart = performance.now();
  await page.locator('button:has-text("Save changes")').click();
  await page.waitForSelector('[role="dialog"][aria-label="Customize profile"]', { state: "hidden", timeout: 8000 }).catch(() => undefined);
  const saveMs = Math.round(performance.now() - saveStart);
  await page.waitForTimeout(400);
  const putAfter = requests.filter((r) => r === "PUT /api/profile/customization").length;
  checks.preset_save_single_put = putAfter - putBefore === 1;
  checks.preset_save_no_stuck_saving = !(await page.locator("body").innerText()).includes("Saving…");
  checks.preset_save_no_stuck_busy = saveMs < 8000;

  // Verify server persistence and reload preview.
  const serverCheck = await context.request.get(`${BASE}/api/profile/customization`);
  const serverJson = await serverCheck.json();
  checks.preset_persisted_to_database = serverJson?.config?.bannerSource === "twilight";
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#hunter-profile-heading", { timeout: 15000 });
  await page.waitForTimeout(600);
  const bannerSrc = await page.locator('img[alt="Hunter profile banner"]').first().getAttribute("src");
  checks.preset_banner_after_reload = Boolean(bannerSrc && bannerSrc.includes("twilight"));
  checks.no_console_errors = consoleErrors.length === 0;
  if (consoleErrors.length) errors.push(`logged-in console: ${consoleErrors.join(" | ")}`);
  if (!checks.login_button_feedback_under_100ms) errors.push(`login feedback was ${feedbackMs}ms`);
  if (!checks.account_sync_after_login_without_reload) errors.push("account sync text missing after login");
  if (!checks.preset_persisted_to_database) errors.push("preset persistence failed");

  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE,
    timings: { loginFeedbackMs: feedbackMs, loginToAccountMs: loginMs, presetSaveMs: saveMs },
    apiRequests: requests,
    checks,
    errors,
    passed: Object.values(checks).every(Boolean),
  };
  fs.writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  await context.close();
}

await browser.close();
process.exit(Object.values(checks).every(Boolean) ? 0 : 1);
