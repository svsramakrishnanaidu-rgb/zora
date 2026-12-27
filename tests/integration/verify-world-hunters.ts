/**
 * World Hunters QA: presence, privacy, live progress, search/filter/sort,
 * logout/offline and mobile responsiveness with two disposable accounts.
 * Usage: BASE_URL=http://127.0.0.1:3003 bun tests/integration/verify-world-hunters.ts
 */
import fs from "node:fs";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3003").replace(/\/$/, "");
const OUT = process.env.OUT_PATH ?? "docs/world-hunters-qa-local.json";
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} for the disposable World Hunters test accounts.`);
  return value;
}

const EMAIL_A = required("QA1_EMAIL");
const EMAIL_B = required("QA2_EMAIL");
const PASSWORD = required("QA_PASSWORD");
const NAME_A = process.env.QA1_NAME ?? "QA Local One";
const NAME_B = process.env.QA2_NAME ?? "QA Local Two";

type Result = {
  generatedAt: string;
  baseUrl: string;
  checks: Record<string, boolean | string | number>;
  failures: string[];
  passed: boolean;
};
const report: Result = { generatedAt: new Date().toISOString(), baseUrl: BASE, checks: {}, failures: [], passed: false };
const check = (name: string, condition: boolean, detail: string | number | boolean) => {
  report.checks[name] = condition ? detail : `FAILED: ${detail}`;
  if (!condition) report.failures.push(`${name}: ${detail}`);
  console.log(condition ? "PASS" : "FAIL", name, detail);
};

async function loginContext(browser: Browser, email: string, viewport = { width: 1360, height: 920 }) {
  const context = await browser.newContext({ viewport });
  const response = await context.request.post(`${BASE}/api/auth/login`, { data: { email, password: PASSWORD } });
  if (response.status() !== 200) throw new Error(`login failed for ${email}: HTTP ${response.status()}`);
  const baseUrl = new URL(BASE);
  const existing = await context.cookies(BASE);
  if (!existing.some((cookie) => cookie.name === "zora_session")) {
    const setCookie = response.headers()["set-cookie"] ?? "";
    const match = /zora_session=([^;]+)/.exec(setCookie);
    if (match) {
      await context.addCookies([
        {
          name: "zora_session",
          value: match[1],
          domain: baseUrl.hostname,
          path: "/",
          secure: baseUrl.protocol === "https:",
          sameSite: "Lax",
        },
      ]);
    }
  }
  return context;
}

async function cardText(page: Page, name: string): Promise<string> {
  return (await page.locator(`article[aria-label^="${name} hunter card"]`).innerText()).replace(/\s+/g, " ");
}

async function waitCard(page: Page, name: string, pattern: RegExp, timeout = 15000) {
  await page.waitForFunction(
    ({ name, source }) => {
      const card = document.querySelector(`article[aria-label^="${name} hunter card"]`);
      return Boolean(card && new RegExp(source, "i").test(card.textContent ?? ""));
    },
    { name, source: pattern.source },
    { timeout },
  );
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const errors: string[] = [];
  let contextA: BrowserContext | null = null;
  let contextB: BrowserContext | null = null;
  try {
    contextA = await loginContext(browser, EMAIL_A);
    const pageA = await contextA.newPage();
    pageA.on("pageerror", (error) => errors.push(`A: ${error.message}`));
    await pageA.goto(`${BASE}/world-hunters`, { waitUntil: "domcontentloaded" });
    await pageA.locator(`article[aria-label^="${NAME_A} hunter card"]`).waitFor({ timeout: 25000 });
    await waitCard(pageA, NAME_A, /Online/);
    check("self_online_card", true, "QA Local One shows Online");

    const cardBInitially = await cardText(pageA, NAME_B);
    check("registered_hunter_visible_offline", /Offline/i.test(cardBInitially), cardBInitially.slice(0, 180));

    contextB = await loginContext(browser, EMAIL_B);
    const pageB = await contextB.newPage();
    pageB.on("pageerror", (error) => errors.push(`B: ${error.message}`));
    await pageB.goto(`${BASE}/world-hunters`, { waitUntil: "domcontentloaded" });
    await pageB.locator(`article[aria-label^="${NAME_B} hunter card"]`).waitFor({ timeout: 25000 });
    await waitCard(pageA, NAME_B, /Online/);
    check("live_presence_online", true, "QA Local Two card became Online for QA Local One");

    const apiA = await contextA.request.get(`${BASE}/api/world-hunters?search=${encodeURIComponent(NAME_B)}`);
    const apiJson = (await apiA.json()) as { rows?: { displayName: string; status: string; completedLearn: number }[] };
    const rowB = apiJson.rows?.find((row) => row.displayName === NAME_B);
    check("api_presence_status", rowB?.status === "online", `status=${rowB?.status}`);

    // Privacy toggle: presence hidden broadcasts a directory refresh.
    const presenceToggle = pageB.getByLabel("Show online, idle and offline status");
    await presenceToggle.uncheck();
    await waitCard(pageA, NAME_B, /Status private/);
    check("privacy_hide_presence", true, "card shows Status private");
    await presenceToggle.check();
    await waitCard(pageA, NAME_B, /Online/);
    check("privacy_restore_presence", true, "card restored to Online");

    // Visibility toggle hides the card and returns it.
    const visibleToggle = pageB.getByLabel("Show me in World Hunters");
    await visibleToggle.uncheck();
    await pageA.waitForFunction(
      (name) => !document.querySelector(`article[aria-label^="${name} hunter card"]`),
      NAME_B,
      { timeout: 15000 },
    );
    check("privacy_hide_card", true, "card removed from directory");
    await visibleToggle.check();
    await pageA.locator(`article[aria-label^="${NAME_B} hunter card"]`).waitFor({ timeout: 15000 });
    check("privacy_restore_card", true, "card returned to directory");

    // Verified progress updates the public card without a reload.
    const pass = await contextB.request.post(`${BASE}/api/curriculum/check`, {
      data: { taskId: "TS-001", code: 'export function formatTicket(name: string): string { return "Ticket - " + name; }' },
    });
    check("progress_submission_passed", pass.status() === 200 && (await pass.json()).status === "passed", `HTTP ${pass.status()}`);
    await pageA.waitForFunction(
      (name) => {
        const card = document.querySelector(`article[aria-label^="${name} hunter card"]`);
        const dd = card?.querySelector("dl dd");
        return Boolean(dd && dd.textContent?.trim() === "1");
      },
      NAME_B,
      { timeout: 15000 },
    );
    check("live_progress_card_update", true, "Learn count became 1 on QA Local Two card");

    // Search, status filter, sort and pagination controls.
    const search = pageA.getByRole("searchbox");
    await search.fill(NAME_B);
    await pageA.waitForFunction(
      ({ a, b }) => {
        const cards = Array.from(document.querySelectorAll("article[aria-label$='hunter card']"));
        return cards.length > 0 && !cards.some((card) => card.getAttribute("aria-label")?.startsWith(`${a} `)) &&
          cards.some((card) => card.getAttribute("aria-label")?.startsWith(`${b} `));
      },
      { a: NAME_A, b: NAME_B },
      { timeout: 15000 },
    );
    check("search_filter", true, "search narrowed to QA Local Two");
    await pageA.getByRole("button", { name: /Clear filters/i }).first().click();
    await pageA.locator(`article[aria-label^="${NAME_A} hunter card"]`).waitFor({ timeout: 15000 });

    const sortSelect = pageA.locator("select").filter({ has: pageA.locator('option[value="online"]') }).first();
    const sortOptions = await sortSelect.locator("option").allTextContents();
    await sortSelect.selectOption({ label: "Level high to low" }).catch(() => undefined);
    await sortSelect.selectOption("online").catch(() => undefined);
    check("sort_control", sortOptions.some((text) => /Online first/i.test(text)), sortOptions.join(", "));

    const statusOnline = pageA.getByRole("button", { name: /^Online/i }).first();
    await statusOnline.click();
    await waitCard(pageA, NAME_A, /Online/);
    const onlineCardCount = await pageA.locator("article[aria-label$='hunter card']").count();
    check("status_filter", onlineCardCount >= 1, `${onlineCardCount} online cards`);
    await pageA.getByRole("button", { name: /Clear filters/i }).first().click().catch(() => undefined);
    await pageA.waitForTimeout(400);

    const page2Api = await contextA.request.get(`${BASE}/api/world-hunters?page=2`);
    const page2Json = (await page2Api.json()) as { rows?: unknown[]; page?: number; pageSize?: number; filteredTotal?: number };
    const total = page2Json.filteredTotal ?? 0;
    const pageSize = page2Json.pageSize ?? 0;
    const expectedPage = total > pageSize ? 2 : 1;
    const expectedRows = total > pageSize ? Math.min(pageSize, total - pageSize) : total;
    check("pagination_api_page_two", page2Api.status() === 200 && pageSize === 20 && page2Json.page === expectedPage && page2Json.rows?.length === expectedRows, `page=${page2Json.page}, rows=${page2Json.rows?.length}, total=${total}`);
    const clampApi = await contextA.request.get(`${BASE}/api/world-hunters?page=999`);
    const clampJson = (await clampApi.json()) as { rows?: unknown[]; page?: number; pageSize?: number; filteredTotal?: number };
    const lastPage = Math.max(1, Math.ceil(total / pageSize));
    check("pagination_api_clamps_high_page", clampApi.status() === 200 && clampJson.page === lastPage && (clampJson.rows?.length ?? 0) >= 1, `page=${clampJson.page}, last=${lastPage}, rows=${clampJson.rows?.length}`);

    // Mobile layout sanity while A is online.
    await pageA.setViewportSize({ width: 390, height: 844 });
    await pageA.waitForTimeout(300);
    const overflow = await pageA.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check("mobile_no_horizontal_overflow", overflow <= 2, `overflow=${overflow}px`);
    await pageA.setViewportSize({ width: 1360, height: 920 });

    // Closing the B tab must mark B offline for A without reload.
    await pageB.close();
    await waitCard(pageA, NAME_B, /Offline/, 20000);
    check("tab_close_marks_offline", true, "QA Local Two card became Offline after tab close");

    check("no_browser_errors", errors.length === 0, errors.length === 0 ? "none" : errors.slice(0, 3).join(" | "));
  } catch (error) {
    check("script_completed", false, error instanceof Error ? error.message : String(error));
  } finally {
    await contextA?.close().catch(() => undefined);
    await contextB?.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }
  report.passed = report.failures.length === 0;
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(`world hunters QA passed=${report.passed} failures=${report.failures.length}`);
  process.exit(report.passed ? 0 : 1);
}

void main();
