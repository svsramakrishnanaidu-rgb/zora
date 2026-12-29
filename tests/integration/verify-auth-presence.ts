/**
 * Verifies mandatory sign-in, server-side session checks and site-wide World
 * Hunters presence with two signed-in accounts and one signed-out browser.
 *
 * 1. Seed a fresh PGlite database: PRESENCE_TEST_DB=<dir> bun tests/integration/presence-seed.ts
 * 2. Start the app with DATABASE_URL=pglite:<dir> and no Supabase keys
 * 3. BASE_URL=http://127.0.0.1:3105 bun tests/integration/verify-auth-presence.ts
 */
import fs from "node:fs";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3105").replace(/\/$/, "");
const OUT = process.env.OUT_PATH ?? "docs/auth-presence-qa-local.json";
const PASSWORD = "PresencePass12345";
const stamp = String(Date.now()).slice(-6);
const EMAIL_A = `presence-alpha-${stamp}@zora.test`;
const EMAIL_B = `presence-bravo-${stamp}@zora.test`;
const NAME_A = `Alpha ${stamp}`;
const NAME_B = `Bravo ${stamp}`;
const FORBIDDEN_FIELDS = ["email", "userId", "user_id", "passwordHash", "password_hash", "settings", "appUserId"];

type Check = { name: string; ok: boolean; detail: string };
const checks: Check[] = [];
const timings: Record<string, number | string> = {};
function check(name: string, ok: boolean, detail: string | number | boolean = "") {
  const text = String(detail);
  checks.push({ name, ok, detail: text });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${text ? ` — ${text}` : ""}`);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function registerAccount(browser: Browser, email: string, name: string) {
  const context = await browser.newContext();
  const response = await context.request.post(`${BASE}/api/auth/register`, {
    data: { email, password: PASSWORD, name },
  });
  const status = response.status();
  const body = (await response.json().catch(() => ({}))) as { message?: string };
  await context.close();
  if (status !== 201 && status !== 200) throw new Error(`register ${email} failed: ${status} ${body.message ?? ""}`);
}

async function signedInContext(browser: Browser, email: string, startPath: string): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport: { width: 1360, height: 920 } });
  const page = await context.newPage();
  await page.goto(`${BASE}${startPath}`, { waitUntil: "domcontentloaded" });
  await page.waitForURL((url) => url.pathname === "/login", { timeout: 15000 });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => url.pathname === startPath.split("?")[0], { timeout: 20000 });
  return { context, page };
}

async function waitCardStatus(page: Page, name: string, pattern: RegExp, timeout = 15000): Promise<number> {
  const started = Date.now();
  await page.waitForFunction(
    ({ name, source }) => {
      const card = document.querySelector(`article[aria-label^="${name} hunter card"]`);
      return Boolean(card && new RegExp(source, "i").test(card.textContent ?? ""));
    },
    { name, source: pattern.source },
    { timeout, polling: 100 },
  );
  return Date.now() - started;
}

async function cardStatus(page: Page, name: string): Promise<string> {
  return page.evaluate((target) => {
    const card = document.querySelector(`article[aria-label^="${target} hunter card"]`);
    return (card?.textContent ?? "").replace(/\s+/g, " ").trim();
  }, name);
}

async function directoryStatus(context: BrowserContext, name: string): Promise<{ status: string; row: Record<string, unknown> | undefined; raw: Record<string, unknown> }> {
  const response = await context.request.get(`${BASE}/api/world-hunters?search=${encodeURIComponent(name)}`);
  const raw = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  const rows = (raw.rows ?? raw.users ?? []) as Record<string, unknown>[];
  const row = rows.find((item) => item.displayName === name);
  return { status: row ? String(row.status) : "missing", row, raw };
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const contexts: BrowserContext[] = [];
  try {
    await registerAccount(browser, EMAIL_A, NAME_A);
    await registerAccount(browser, EMAIL_B, NAME_B);
    check("two synthetic accounts registered", true, `${EMAIL_A}, ${EMAIL_B}`);

    // Signed-out browser: protected pages, protected APIs, auth pages and forged cookie.
    const guest = await browser.newContext();
    contexts.push(guest);
    const guestPage = await guest.newPage();
    await guestPage.goto(`${BASE}/world-hunters`, { waitUntil: "domcontentloaded" });
    check("guest redirected from /world-hunters", guestPage.url().includes("/login?next=%2Fworld-hunters"), guestPage.url());
    await guestPage.goto(`${BASE}/account`, { waitUntil: "domcontentloaded" });
    check("guest redirected from /account", guestPage.url().includes("/login?next=%2Faccount"), guestPage.url());
    await guestPage.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    check("guest redirected from /dashboard", guestPage.url().includes("/login?next=%2Fdashboard"), guestPage.url());

    const guestApi = await guest.request.get(`${BASE}/api/world-hunters`);
    check("guest gets 401 from /api/world-hunters", guestApi.status() === 401, guestApi.status());
    const guestEvents = await guest.request.get(`${BASE}/api/world-hunters/events`);
    check("guest gets 401 from presence stream", guestEvents.status() === 401, guestEvents.status());
    const guestPresence = await guest.request.post(`${BASE}/api/world-hunters/presence`, {
      data: { connectionId: "guest:fake", status: "online" },
    });
    check("guest cannot publish presence", guestPresence.status() === 401, guestPresence.status());
    const guestProgress = await guest.request.get(`${BASE}/api/progress`);
    check("guest gets 401 from protected progress API", guestProgress.status() === 401, guestProgress.status());
    const guestCheck = await guest.request.post(`${BASE}/api/curriculum/check`, {
      data: { taskId: "JS-001", code: "console.log('x')" },
    });
    check("guest cannot submit a task check", guestCheck.status() === 401, guestCheck.status());

    for (const path of ["/login", "/register", "/reset", "/auth/callback"]) {
      const reply = await guest.request.get(`${BASE}${path}`);
      check(`auth page ${path} stays accessible`, reply.status() === 200, reply.status());
    }

    const forged = await browser.newContext();
    contexts.push(forged);
    await forged.addCookies([{ name: "zora_session", value: "forged-token", domain: new URL(BASE).hostname, path: "/" }]);
    const forgedPage = await forged.newPage();
    await forgedPage.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    check("forged cookie is verified on the server and redirected", forgedPage.url().includes("/login?next=%2Fdashboard"), forgedPage.url());
    const forgedApi = await forged.request.get(`${BASE}/api/world-hunters`);
    check("forged cookie gets 401 from protected API", forgedApi.status() === 401, forgedApi.status());

    // B signs in through the UI and opens World Hunters while A is still signed out.
    const { context: contextB, page: pageB } = await signedInContext(browser, EMAIL_B, "/world-hunters");
    contexts.push(contextB);
    await pageB.getByText("Live presence connected").waitFor({ timeout: 20000 });
    await waitCardStatus(pageB, NAME_A, /Offline/i, 20000);
    check("B sees A card as Offline before A signs in", true);

    // A signs in from a protected URL; login must return to the requested page with its query.
    const contextA = await browser.newContext({ viewport: { width: 1360, height: 920 } });
    contexts.push(contextA);
    const pageA = await contextA.newPage();
    await pageA.goto(`${BASE}/dashboard?welcome=1`, { waitUntil: "domcontentloaded" });
    check("signed-out user redirected to sign-in with return path", pageA.url().includes("/login?next=%2Fdashboard%3Fwelcome%3D1"), pageA.url());
    await pageA.locator("#email").fill(EMAIL_A);
    await pageA.locator("#password").fill(PASSWORD);
    const signedInAt = Date.now();
    await pageA.getByRole("button", { name: "Sign in", exact: true }).click();
    await pageA.waitForURL((url) => url.pathname === "/dashboard" && url.searchParams.get("welcome") === "1", { timeout: 20000 });
    check("login returns to requested page", true, pageA.url());

    const onlineMs = await waitCardStatus(pageB, NAME_A, /Online/i, 20000);
    timings.a_online_seen_by_b_ms = Date.now() - signedInAt;
    timings.a_online_after_dashboard_load_ms = onlineMs;
    check("A appears Online in real time from /dashboard without refresh", true, `${timings.a_online_seen_by_b_ms}ms after sign-in`);
    const apiOnline = await directoryStatus(contextB, NAME_A);
    check("directory API reports A Online", apiOnline.status === "online", apiOnline.status);

    const forbidden = FORBIDDEN_FIELDS.filter((field) => apiOnline.row && field in apiOnline.row);
    check("directory exposes only approved hunter fields", forbidden.length === 0, forbidden.join(",") || "none");
    check("directory rows do not expose account email", !JSON.stringify(apiOnline.raw).includes(EMAIL_A), "no email in payload");

    // Client-side navigation between app pages keeps A Online.
    await pageA.locator('a[href="/learn"]').first().click();
    await pageA.waitForURL((url) => url.pathname === "/learn", { timeout: 20000 });
    await sleep(1000);
    const afterLearn = await directoryStatus(contextB, NAME_A);
    check("A stays Online after navigating to /learn", afterLearn.status === "online", afterLearn.status);
    await waitCardStatus(pageB, NAME_A, /Online/i, 15000);

    // Two tabs in the same session: closing one keeps the hunter Online.
    const pageA2 = await contextA.newPage();
    await pageA2.goto(`${BASE}/practice`, { waitUntil: "domcontentloaded" });
    await pageA2.waitForLoadState("domcontentloaded");
    await sleep(1500);
    const twoTabs = await directoryStatus(contextB, NAME_A);
    check("two tabs keep A Online", twoTabs.status === "online", twoTabs.status);
    const closeOneAt = Date.now();
    await pageA2.close();
    await sleep(2500);
    const afterOneClose = await directoryStatus(contextB, NAME_A);
    timings.after_one_of_two_tabs_closed_ms = Date.now() - closeOneAt;
    check("closing one of two tabs leaves A Online", afterOneClose.status === "online", afterOneClose.status);
    await waitCardStatus(pageB, NAME_A, /Online/i, 10000);

    // Closing the last tab marks A Offline without any unload handler.
    const closeLastAt = Date.now();
    await pageA.close();
    const offlineAfterCloseMs = await waitCardStatus(pageB, NAME_A, /Offline/i, 15000);
    timings.last_tab_close_to_offline_ms = Date.now() - closeLastAt;
    timings.last_tab_close_card_poll_ms = offlineAfterCloseMs;
    const afterLastClose = await directoryStatus(contextB, NAME_A);
    check("closing the last tab marks A Offline live", afterLastClose.status === "offline", `status=${afterLastClose.status}, ${timings.last_tab_close_to_offline_ms}ms`);

    // Reopen A on /learn: the first signed-in tab publishes presence from that page too.
    const pageA3 = await contextA.newPage();
    const reopenAt = Date.now();
    await pageA3.goto(`${BASE}/learn`, { waitUntil: "domcontentloaded" });
    const onlineAgainMs = await waitCardStatus(pageB, NAME_A, /Online/i, 20000);
    timings.learn_first_tab_online_ms = Date.now() - reopenAt;
    const afterLearnFirst = await directoryStatus(contextB, NAME_A);
    check("first tab on /learn makes A Online", afterLearnFirst.status === "online", `status=${afterLearnFirst.status}, ${timings.learn_first_tab_online_ms}ms, poll=${onlineAgainMs}ms`);

    // Heartbeat timeout: block client heartbeats while the SSE stream stays open.
    await pageA3.route("**/api/world-hunters/presence", (route) => route.abort());
    const heartbeatLostAt = Date.now();
    const offlineAfterTimeoutMs = await waitCardStatus(pageB, NAME_A, /Offline/i, 45000);
    timings.heartbeat_loss_to_offline_ms = Date.now() - heartbeatLostAt;
    timings.heartbeat_loss_card_poll_ms = offlineAfterTimeoutMs;
    const afterHeartbeatLoss = await directoryStatus(contextB, NAME_A);
    check("missing heartbeats mark A Offline after the timeout", afterHeartbeatLoss.status === "offline", `status=${afterHeartbeatLoss.status}, ${timings.heartbeat_loss_to_offline_ms}ms`);
    await pageA3.unroute("**/api/world-hunters/presence");
    const heartbeatBackAt = Date.now();
    const onlineAfterHeartbeat = await waitCardStatus(pageB, NAME_A, /Online/i, 30000);
    timings.heartbeat_restore_to_online_ms = Date.now() - heartbeatBackAt;
    const afterHeartbeatBack = await directoryStatus(contextB, NAME_A);
    check("heartbeat resumes and A returns Online", afterHeartbeatBack.status === "online", `status=${afterHeartbeatBack.status}, ${timings.heartbeat_restore_to_online_ms}ms, poll=${onlineAfterHeartbeat}ms`);

    // Network loss and automatic reconnect.
    const networkLostAt = Date.now();
    await contextA.setOffline(true);
    const offlineAfterNetworkMs = await waitCardStatus(pageB, NAME_A, /Offline/i, 45000);
    timings.network_loss_to_offline_ms = Date.now() - networkLostAt;
    timings.network_loss_card_poll_ms = offlineAfterNetworkMs;
    const afterNetworkLoss = await directoryStatus(contextB, NAME_A);
    check("network loss marks A Offline", afterNetworkLoss.status === "offline", `status=${afterNetworkLoss.status}, ${timings.network_loss_to_offline_ms}ms`);
    const networkBackAt = Date.now();
    await contextA.setOffline(false);
    const onlineAfterNetwork = await waitCardStatus(pageB, NAME_A, /Online/i, 25000);
    timings.network_restore_to_online_ms = Date.now() - networkBackAt;
    const afterNetworkBack = await directoryStatus(contextB, NAME_A);
    check("network return reconnects A automatically", afterNetworkBack.status === "online", `status=${afterNetworkBack.status}, ${timings.network_restore_to_online_ms}ms, poll=${onlineAfterNetwork}ms`);

    // Privacy: hiding presence removes A from live presence and shows Status private.
    const hideResponse = await contextA.request.put(`${BASE}/api/world-hunters/preferences`, { data: { showPresence: false } });
    check("privacy preference can hide presence", hideResponse.status() === 200, hideResponse.status());
    await waitCardStatus(pageB, NAME_A, /Status private/i, 15000);
    const hiddenApi = await directoryStatus(contextB, NAME_A);
    const hiddenStatuses = (hiddenApi.raw.statuses ?? {}) as Record<string, { status?: string }>;
    check("hidden hunter is not Online in presence data", !hiddenStatuses[String(hiddenApi.row?.hunterKey)], JSON.stringify(hiddenStatuses));
    check("hidden hunter card shows privacy state", hiddenApi.row?.presenceHidden === true && hiddenApi.row?.status === "offline", `${hiddenApi.row?.presenceHidden}/${hiddenApi.row?.status}`);
    const showResponse = await contextA.request.put(`${BASE}/api/world-hunters/preferences`, { data: { showPresence: true } });
    check("privacy preference can restore presence", showResponse.status() === 200, showResponse.status());
    await waitCardStatus(pageB, NAME_A, /Online/i, 15000);
    const shownApi = await directoryStatus(contextB, NAME_A);
    check("restored hunter is Online again", shownApi.status === "online", shownApi.status);

    // Two devices (separate sessions): sign-out of one keeps A Online; last sign-out makes A Offline.
    const { context: device2, page: devicePage } = await signedInContext(browser, EMAIL_A, "/account");
    contexts.push(device2);
    await waitCardStatus(pageB, NAME_A, /Online/i, 15000);
    check("second device shows A Online", true);

    // Sign out device 1 through the account page UI.
    await pageA3.goto(`${BASE}/account`, { waitUntil: "domcontentloaded" });
    await pageA3.getByRole("button", { name: "Sign out", exact: true }).first().waitFor({ timeout: 15000 });
    await pageA3.getByRole("button", { name: "Sign out", exact: true }).first().click();
    await pageA3.waitForURL((url) => url.pathname === "/login", { timeout: 15000 });
    await sleep(1500);
    const afterOneSignOut = await directoryStatus(contextB, NAME_A);
    check("sign-out of one session keeps A Online while another session remains", afterOneSignOut.status === "online", afterOneSignOut.status);
    await waitCardStatus(pageB, NAME_A, /Online/i, 10000);

    // Sign out the last active session.
    await devicePage.getByRole("button", { name: "Sign out", exact: true }).first().waitFor({ timeout: 15000 });
    const signOutAt = Date.now();
    await devicePage.getByRole("button", { name: "Sign out", exact: true }).first().click();
    await devicePage.waitForURL((url) => url.pathname === "/login", { timeout: 15000 });
    const offlineAfterSignOut = await waitCardStatus(pageB, NAME_A, /Offline/i, 15000);
    timings.last_sign_out_to_offline_ms = Date.now() - signOutAt;
    timings.last_sign_out_card_poll_ms = offlineAfterSignOut;
    const afterLastSignOut = await directoryStatus(contextB, NAME_A);
    check("sign-out of the last session marks A Offline", afterLastSignOut.status === "offline", `status=${afterLastSignOut.status}, ${timings.last_sign_out_to_offline_ms}ms`);

    // A signed-out browser still cannot read or publish.
    const guestAfter = await guest.request.get(`${BASE}/api/world-hunters`);
    check("signed-out browser still blocked after sign-out", guestAfter.status() === 401, guestAfter.status());
    const guestPresenceAfter = await guest.request.post(`${BASE}/api/world-hunters/presence`, {
      data: { connectionId: "guest:still-fake", status: "online" },
    });
    check("signed-out browser still cannot publish presence", guestPresenceAfter.status() === 401, guestPresenceAfter.status());

    check("B remained Online during all checks", (await directoryStatus(contextB, NAME_B)).status === "online");
  } catch (error) {
    check("script completed", false, error instanceof Error ? error.message : String(error));
  } finally {
    for (const context of contexts) await context.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }

  const failures = checks.filter((item) => !item.ok);
  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE,
    configuredOfflineTimeoutMs: 30000,
    heartbeatIntervalMs: 10000,
    timings,
    passed: failures.length === 0,
    checkCount: checks.length,
    passedCount: checks.length - failures.length,
    checks,
    failures: failures.map((item) => `${item.name}: ${item.detail}`),
  };
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(`\n${report.passedCount}/${report.checkCount} auth/presence checks passed. Report: ${OUT}`);
  process.exit(report.passed ? 0 : 1);
}

void main();
