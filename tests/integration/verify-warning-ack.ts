/**
 * Verifies per-warning acknowledgment in the browser and against the real server.
 *
 * 1. WARNING_ACK_TEST_DB=<dir> bun tests/integration/warning-ack-seed.ts
 * 2. Start the production server with DATABASE_URL=pglite:<dir>, APP_URL and
 *    ZORA_ALLOWED_ORIGINS set, and empty Supabase keys.
 * 3. BASE_URL=http://127.0.0.1:3106 bun tests/integration/verify-warning-ack.ts
 */
import { chromium, type Browser, type Page } from "playwright";
import { hotp } from "@/backend/auth/mfa";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3106").replace(/\/$/, "");
const PASSWORD = "AckPass12345";
const WARNED = "ack-warned@zora.test";
const SUSPENDED = "ack-suspended@zora.test";
const ADMIN = "ack-admin@zora.test";
const SEED_REASON = "First warning from the seed. Review the warning history.";
const SECOND_REASON = "Second warning issued after acknowledgment.";

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail: unknown = "") {
  if (condition) {
    passed += 1;
    console.log(`PASS ${name}${detail === "" ? "" : ` — ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 240)}`}`);
  } else {
    failures.push(`${name}${detail === "" ? "" : ` — ${JSON.stringify(detail).slice(0, 500)}`}`);
    console.log(`FAIL ${name}${detail === "" ? "" : ` — ${JSON.stringify(detail).slice(0, 500)}`}`);
  }
}

type WarningRow = {
  id: string;
  strikeNumber: number;
  severity: string;
  reason: string;
  status: string;
  createdAt: string;
  acknowledgedAt: string | null;
};
type Standing = {
  signedIn: boolean;
  status: string;
  warningCount: number;
  maxWarnings: number;
  warnings: WarningRow[];
  suspension: { reason: string; startsAt: string } | null;
};

class ApiClient {
  cookie = "";
  async call(path: string, body?: unknown) {
    const response = await fetch(`${BASE}${path}`, {
      method: body !== undefined ? "POST" : "GET",
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36",
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(this.cookie ? { cookie: this.cookie } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const values = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [response.headers.get("set-cookie") ?? ""];
    for (const value of values) {
      const match = /zora_session=([^;]+)/.exec(value);
      if (match) this.cookie = `zora_session=${match[1]}`;
    }
    const text = await response.text();
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      /* HTML or empty */
    }
    return { status: response.status, data, text };
  }
  async login(email: string) {
    const reply = await this.call("/api/auth/login", { email, password: PASSWORD });
    if (reply.status !== 200) throw new Error(`login ${email} failed ${reply.status}: ${reply.text.slice(0, 160)}`);
    return reply;
  }
}

async function signIn(browser: Browser, email: string, path: string) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await page.waitForURL((url) => url.pathname === "/login", { timeout: 20000 });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => url.pathname === path, { timeout: 30000 });
  await page.locator("main").waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
  return { context, page };
}

async function loginAgain(page: Page, path: string) {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await page.waitForURL((url) => url.pathname === "/login", { timeout: 20000 });
  await page.locator("#email").fill(WARNED);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => url.pathname === path, { timeout: 30000 });
  await page.locator("main").waitFor({ timeout: 20000 });
  await page.waitForTimeout(600);
}

async function statusOf(page: Page): Promise<Standing> {
  return page.evaluate(async () => {
    const response = await fetch("/api/moderation/status", { cache: "no-store" });
    return response.json();
  });
}

async function bannerHidden(page: Page) {
  await page.waitForTimeout(500);
  const banner = page.locator(".moderation-notice");
  return (await banner.count()) === 0 || !(await banner.first().isVisible());
}

async function waitForHistory(page: Page) {
  await page.waitForFunction(
    () => {
      const text = document.querySelector("main")?.innerText.toLowerCase() ?? "";
      return text.includes("warning history") && !text.includes("loading account standing");
    },
    null,
    { timeout: 15000 },
  );
}

async function main() {
  // Admin API setup so the test can issue a real new warning through the app.
  const admin = new ApiClient();
  await admin.login(ADMIN);
  const setup = await admin.call("/api/auth/mfa", { action: "setup", password: PASSWORD });
  const secret = String(setup.data.secret ?? "");
  const enabled = await admin.call("/api/auth/mfa", { action: "enable", password: PASSWORD, code: hotp(secret, Math.floor(Date.now() / 30000)) });
  check("admin MFA enabled for warning issuance", setup.status === 200 && secret.length > 10 && enabled.status === 200 && enabled.data.enabled === true, enabled.data);
  const search = await admin.call(`/api/admin?section=moderation&search=${encodeURIComponent(WARNED)}`);
  const warnedUser = (search.data.users as { id: string; email: string; warningCount: number }[] | undefined)?.[0];
  check("admin can find the warned account", search.status === 200 && warnedUser?.email === WARNED && Boolean(warnedUser?.id), warnedUser);

  // Guest and invalid-id API behavior.
  const guest = await new ApiClient().call("/api/moderation/warnings/acknowledge", { warningId: "00000000-0000-4000-8000-000000000000" });
  check("guest cannot acknowledge a warning", guest.status === 401, guest.data);

  // Browser checks on an account with one active warning.
  const browser = await chromium.launch({ headless: true });
  try {
    const { context, page } = await signIn(browser, WARNED, "/learn");
    let standing = await statusOf(page);
    const firstWarning = standing.warnings[0];
    check("seed: account has one active unacknowledged warning", standing.status === "warned" && standing.warningCount === 1 && standing.warnings.length === 1 && standing.warnings[0].acknowledgedAt === null && standing.warnings[0].status === "active", standing.warnings);
    const banner = page.locator(".moderation-notice");
    await banner.waitFor({ state: "visible", timeout: 15000 });
    const initialText = await banner.innerText();
    check("banner: shows the warning count, reason, history link, and Got it button", initialText.includes("Account warning 1 of 3.") && initialText.includes(SEED_REASON) && initialText.includes("View warning history") && initialText.includes("Got it"), initialText);
    check("banner: Got it button is enabled", await banner.getByRole("button", { name: "Got it", exact: true }).isEnabled());

    const invalid = await page.evaluate(async () => {
      const response = await fetch("/api/moderation/warnings/acknowledge", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ warningId: "not-a-warning" }) });
      return { status: response.status, body: await response.json() };
    });
    check("acknowledgment API rejects a malformed warning id", invalid.status === 400 && invalid.body.error === "bad_warning", invalid);

    const [ackResponse] = await Promise.all([
      page.waitForResponse((response) => response.url().includes("/api/moderation/warnings/acknowledge") && response.request().method() === "POST"),
      banner.getByRole("button", { name: "Got it", exact: true }).click(),
    ]);
    const ackBody = (await ackResponse.json()) as { ok?: boolean; warningId?: string; acknowledgedAt?: string | null };
    await banner.waitFor({ state: "hidden", timeout: 10000 });
    check("acknowledge: server stores the acknowledgment for that warning", ackResponse.status() === 200 && ackBody.ok === true && ackBody.warningId === firstWarning.id && Boolean(ackBody.acknowledgedAt), ackBody);
    check("acknowledge: same banner hides after Got it", await bannerHidden(page));

    standing = await statusOf(page);
    check("acknowledge: warning stays active and strike count stays 1 of 3", standing.status === "warned" && standing.warningCount === 1 && standing.warnings.length === 1 && standing.warnings[0].status === "active" && standing.warnings[0].acknowledgedAt !== null, standing.warnings[0]);
    const repeat = await page.evaluate(async (warningId) => {
      const response = await fetch("/api/moderation/warnings/acknowledge", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ warningId }) });
      return { status: response.status, body: await response.json() };
    }, firstWarning.id);
    check("acknowledge: repeating the request is safe and keeps the same timestamp", repeat.status === 200 && repeat.body.acknowledgedAt === standing.warnings[0].acknowledgedAt, repeat);

    // Navigation without a full reload.
    await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Dashboard", exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/dashboard", { timeout: 15000 });
    check("navigation: acknowledged banner stays hidden on the Dashboard", await bannerHidden(page));

    // Refresh.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("main").waitFor({ timeout: 20000 });
    check("refresh: acknowledged banner stays hidden after reload", await bannerHidden(page));

    // Warning History still has the warning and count.
    await page.goto(`${BASE}/suspended`, { waitUntil: "domcontentloaded" });
    await page.locator("main").waitFor({ timeout: 20000 });
    await waitForHistory(page);
    const historyOne = await page.locator("main").innerText();
    check("history: warning remains in Warning History after acknowledgment", historyOne.toLowerCase().includes("warning history") && historyOne.includes(SEED_REASON) && historyOne.includes("Warning 1 of 3"), historyOne.slice(0, 500));
    check("history: active warning count remains 1 of 3", historyOne.includes("Active warnings: 1 of 3"), historyOne.match(/Active warnings:[^\n]*/)?.[0] ?? "");
    check("history: acknowledged banner stays hidden on the warning history page", await bannerHidden(page));

    // Re-login with a fresh session and cleared cookies.
    await context.clearCookies();
    await loginAgain(page, "/suspended");
    const reLoginStanding = await statusOf(page);
    check("re-login: server still returns the acknowledgment", reLoginStanding.warnings[0]?.acknowledgedAt === standing.warnings[0].acknowledgedAt && reLoginStanding.warningCount === 1, reLoginStanding.warnings[0]);
    check("re-login: acknowledged banner stays hidden after signing in again", await bannerHidden(page));
    const historyAfterLogin = await page.locator("main").innerText();
    check("re-login: warning history still lists the warning and count", historyAfterLogin.includes(SEED_REASON) && historyAfterLogin.includes("Active warnings: 1 of 3"), historyAfterLogin.slice(0, 400));

    // Issue a real new warning through the admin API.
    const warn = await admin.call("/api/admin", { action: "warn", userId: warnedUser!.id, reason: SECOND_REASON, severity: "warning", note: "New warning verification." });
    check("new warning: admin issues a second warning without suspension", warn.status === 200 && warn.data.strike === 2 && warn.data.suspended === false && warn.data.warningCount === 2, warn.data);
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.locator("main").waitFor({ timeout: 20000 });
    const newBanner = page.locator(".moderation-notice");
    await newBanner.waitFor({ state: "visible", timeout: 15000 });
    const newText = await newBanner.innerText();
    check("new warning: a new banner appears for the new warning", newText.includes("Account warning 2 of 3.") && newText.includes(SECOND_REASON) && !newText.includes(SEED_REASON) && newText.includes("Got it"), newText);
    const beforeSecondAck = await statusOf(page);
    check("new warning: previous acknowledgment stays and the new warning is unacknowledged", beforeSecondAck.warningCount === 2 && beforeSecondAck.warnings.find((item) => item.id === firstWarning.id)?.acknowledgedAt !== null && beforeSecondAck.warnings[0]?.reason === SECOND_REASON && beforeSecondAck.warnings[0]?.acknowledgedAt === null, beforeSecondAck.warnings);

    // Another user's warning cannot be acknowledged, and the failed call does not change it.
    const suspendedStatusBefore = await (async () => {
      const suspendedClient = new ApiClient();
      await suspendedClient.login(SUSPENDED);
      return (await suspendedClient.call("/api/moderation/status")).data as unknown as Standing;
    })();
    const suspendedWarning = suspendedStatusBefore.warnings[0];
    const crossUser = await page.evaluate(async (warningId) => {
      const response = await fetch("/api/moderation/warnings/acknowledge", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ warningId }) });
      return { status: response.status, body: await response.json() };
    }, suspendedWarning.id);
    check("security: a user cannot acknowledge another user's warning", crossUser.status === 404 && crossUser.body.error === "warning_not_found", crossUser);
    const suspendedStatusAfter = await (async () => {
      const suspendedClient = new ApiClient();
      await suspendedClient.login(SUSPENDED);
      return (await suspendedClient.call("/api/moderation/status")).data as unknown as Standing;
    })();
    check("security: rejected cross-user acknowledgment leaves the other warning unchanged", suspendedStatusAfter.warnings.find((item) => item.id === suspendedWarning.id)?.acknowledgedAt === suspendedWarning.acknowledgedAt, { before: suspendedWarning.acknowledgedAt, after: suspendedStatusAfter.warnings.find((item) => item.id === suspendedWarning.id)?.acknowledgedAt });

    const [secondResponse] = await Promise.all([
      page.waitForResponse((response) => response.url().includes("/api/moderation/warnings/acknowledge") && response.request().method() === "POST"),
      newBanner.getByRole("button", { name: "Got it", exact: true }).click(),
    ]);
    await newBanner.waitFor({ state: "hidden", timeout: 10000 });
    check("new warning: Got it saves the second acknowledgment and hides the new banner", secondResponse.status() === 200 && (await bannerHidden(page)), secondResponse.status());
    const afterSecondAck = await statusOf(page);
    check("new warning: strike count stays 2 and both warnings stay active", afterSecondAck.status === "warned" && afterSecondAck.warningCount === 2 && afterSecondAck.warnings.every((item) => item.status === "active" && item.acknowledgedAt !== null), afterSecondAck.warnings);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("main").waitFor({ timeout: 20000 });
    check("new warning: acknowledged second banner stays hidden after refresh", await bannerHidden(page));
    await page.goto(`${BASE}/suspended`, { waitUntil: "domcontentloaded" });
    await page.locator("main").waitFor({ timeout: 20000 });
    await waitForHistory(page);
    const historyTwo = await page.locator("main").innerText();
    check("new warning: Warning History lists both warnings with 2 of 3", historyTwo.includes(SEED_REASON) && historyTwo.includes(SECOND_REASON) && historyTwo.includes("Active warnings: 2 of 3") && historyTwo.includes("Serious warning 2 of 3"), historyTwo.slice(0, 600));

    await context.close();

    // Suspension notice stays visible even when its warning is acknowledged.
    const suspended = await signIn(browser, SUSPENDED, "/suspended");
    const sPage = suspended.page;
    const sStanding = await statusOf(sPage);
    check("suspension seed: active suspension with an acknowledged latest warning", sStanding.status === "suspended" && Boolean(sStanding.suspension) && sStanding.warnings[0]?.acknowledgedAt !== null, { status: sStanding.status, suspension: sStanding.suspension, latest: sStanding.warnings[0] });
    const suspensionBanner = sPage.locator(".moderation-notice");
    await suspensionBanner.waitFor({ state: "visible", timeout: 15000 });
    const suspensionText = await suspensionBanner.innerText();
    check("suspension: active suspension notice remains visible", suspensionText.includes("Account suspended.") && suspensionText.includes("Suspended by seed for a rules check.") && suspensionText.includes("View reason and appeal"), suspensionText);
    check("suspension: notice has no Got it button", (await suspensionBanner.getByRole("button", { name: "Got it", exact: true }).count()) === 0);
    await popupNavigate(sPage);
    check("suspension: notice remains visible after navigation", await suspensionBanner.isVisible());
    await sPage.reload({ waitUntil: "domcontentloaded" });
    await sPage.locator("main").waitFor({ timeout: 20000 });
    await sPage.waitForTimeout(500);
    check("suspension: notice remains visible after refresh", await suspensionBanner.isVisible() && (await suspensionBanner.innerText()).includes("Account suspended."));

    // Suspended user can still see full history with 3 strikes.
    await sPage.goto(`${BASE}/suspended`, { waitUntil: "domcontentloaded" });
    await sPage.locator("main").waitFor({ timeout: 20000 });
    await waitForHistory(sPage);
    const suspendedHistory = await sPage.locator("main").innerText();
    check("suspension: all three strikes remain in Warning History", suspendedHistory.includes("Active warnings: 3 of 3") && suspendedHistory.includes("Historic warning 1 kept in the history.") && suspendedHistory.includes("Historic warning 3 kept in the history."), suspendedHistory.slice(0, 500));
    await suspended.context.close();
  } finally {
    await browser.close();
  }

  console.log(`\n${passed}/${passed + failures.length} warning acknowledgment checks passed.`);
  for (const item of failures) console.error(`FAIL ${item}`);
  if (failures.length > 0) process.exit(1);
}

async function popupNavigate(page: Page) {
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Learn", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/learn", { timeout: 15000 });
  await page.waitForTimeout(400);
}

main().catch((error) => {
  console.error("verify-warning-ack crashed:", error);
  process.exit(1);
});
