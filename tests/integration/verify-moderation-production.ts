/**
 * Signed-in production browser QA for anti-cheat, moderation, admin MFA and
 * Supabase manual unsuspension.
 *
 * Uses only isolated QA accounts (never real users). Run from the project root:
 *   source /tmp/zora-qa.env
 *   QA_PHASE=main bun tests/integration/verify-moderation-production.ts
 *   (run Supabase zora_restore_user between phases)
 *   QA_PHASE=after-restore bun tests/integration/verify-moderation-production.ts
 */
import { chromium, type Browser, type Page } from "playwright";
import { hotp } from "@/backend/auth/mfa";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const BASE = (process.env.BASE_URL ?? "https://zora-snowy.vercel.app").replace(/\/$/, "");
const PHASE = process.env.QA_PHASE ?? "main";
const OUT_PATH = process.env.OUT_PATH ?? "docs/production-moderation-qa.json";
const EVIDENCE_DIR = process.env.EVIDENCE_DIR ?? "docs/qa-evidence";
const STATE_PATH = process.env.QA_STATE_PATH ?? path.join(os.tmpdir(), "zora-qa-admin-state.json");

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env ${name}`);
  return value;
}

const ADMIN_EMAIL = need("QA_ADMIN_EMAIL");
const ALPHA_EMAIL = need("QA_ALPHA_EMAIL");
const BRAVO_EMAIL = need("QA_BRAVO_EMAIL");
const ADMIN_NAME = need("QA_ADMIN_NAME");
const ALPHA_NAME = need("QA_ALPHA_NAME");
const BRAVO_NAME = need("QA_BRAVO_NAME");
const PASSWORD = need("QA_PASSWORD");
const JS001 = `const data = require("node:fs").readFileSync(0, "utf8").trim();\nconsole.log("Study desk - " + data);\n`;

const REPORT_TEXT = "QA production report 6309: learner claimed many quests quickly with no visible work.";
const REPORT_EVIDENCE = "Server logs show repeated rapid claims at 10:42 UTC.";
const warnings = [
  "QA warning 1: fast quest claims reviewed.",
  "QA warning 2: repeated suspicious claim pattern.",
  "QA warning 3: final warning after server review.",
  "QA warning 4: fourth confirmed violation. Account suspended.",
];
const manualReason = "QA manual suspension before Supabase restore check.";
const appeal1 = "First appeal 6309: I typed quickly during a short study sprint and did not use automation. Please review the server request logs.";
const appeal2 = "Second appeal 6309: Please re-check my device and IP records. I studied alone in one short session and typed quickly.";
const rejectNote = "QA appeal 1 rejected: server logs confirm automated claims.";
const approveNote = "QA appeal 2 approved after manual log review.";

type Check = { ok: boolean; detail?: string; at: string };
const checks: Record<string, Check> = {};
const failures: string[] = [];
let passed = 0;

function check(name: string, ok: boolean, detail?: unknown) {
  checks[name] = {
    ok,
    ...(detail === undefined ? {} : { detail: typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 500) }),
    at: new Date().toISOString(),
  };
  if (ok) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failures.push(name);
    console.log(`FAIL  ${name}${detail === undefined ? "" : ` — ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 400)}`}`);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function shot(page: Page, name: string) {
  await mkdir(EVIDENCE_DIR, { recursive: true });
  await page.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.jpg`), type: "jpeg", quality: 70 });
}

async function callApi(page: Page, method: string, url: string, body?: unknown): Promise<{ status: number; data: any }> {
  return page.evaluate(
    async ({ method, url, body }) => {
      const response = await fetch(url, {
        method,
        cache: "no-store",
        headers: body === undefined ? undefined : { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      let data: unknown = text;
      try {
        data = JSON.parse(text);
      } catch {
        /* keep text */
      }
      return { status: response.status, data };
    },
    { method, url, body },
  );
}

async function waitSignedIn(page: Page, email: string) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try {
      if (page.url().startsWith(BASE)) {
        const response = await page.request.get(`${BASE}/api/auth/session`);
        if (response.ok()) {
          const data = (await response.json()) as { user?: { email?: string } | null };
          if (data.user?.email === email) return;
        }
      }
    } catch {
      /* keep polling */
    }
    await sleep(300);
  }
  throw new Error(`Sign-in timeout for ${email}`);
}

async function submitLogin(page: Page, email: string, password: string) {
  await page.locator("#email").waitFor({ state: "visible", timeout: 30000 });
  // Wait for the client form to hydrate before typing and submitting.
  await page.waitForLoadState("networkidle").catch(() => null);
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function dismissCookieBanner(page: Page) {
  const close = page.getByRole("button", { name: "Close cookie notice" });
  if ((await close.count()) > 0) {
    await close.first().click({ timeout: 5000 }).catch(() => undefined);
  }
}

async function login(page: Page, email: string, password: string, next?: string) {
  const target = `${BASE}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  await page.goto(target, { waitUntil: "domcontentloaded" });
  await submitLogin(page, email, password);
  await waitSignedIn(page, email);
  await dismissCookieBanner(page);
  if (next) await page.goto(`${BASE}${next}`, { waitUntil: "domcontentloaded" });
}

async function adminCenter(page: Page) {
  const response = await page.request.get(`${BASE}/api/admin?section=moderation&search=${encodeURIComponent(BRAVO_EMAIL)}`);
  if (!response.ok()) return null;
  return (await response.json()) as any;
}

async function waitAdmin(
  page: Page,
  predicate: (data: any) => boolean,
  label: string,
  timeoutMs = 30000,
): Promise<any> {
  const deadline = Date.now() + timeoutMs;
  let last: any = null;
  while (Date.now() < deadline) {
    last = await adminCenter(page);
    if (last && predicate(last)) return last;
    await sleep(350);
  }
  throw new Error(`Admin wait timeout: ${label}; last=${JSON.stringify(last)?.slice(0, 300)}`);
}

async function adminSearchBravo(page: Page) {
  const input = page.locator('input[placeholder="learner@example.com"]');
  await input.waitFor({ state: "visible", timeout: 30000 });
  await input.fill(BRAVO_EMAIL);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await waitAdmin(page, (data) => Array.isArray(data.users) && data.users.some((u: any) => u.email === BRAVO_EMAIL), "search bravo");
}

async function fillReason(page: Page, text: string) {
  await page.locator('input[placeholder="Evidence reviewed with admin"]').fill(text);
}

async function waitNotice(page: Page, text: string) {
  await page.getByText(text, { exact: true }).first().waitFor({ state: "visible", timeout: 20000 });
}

async function bravoStanding(page: Page): Promise<any> {
  const reply = await callApi(page, "GET", "/api/moderation/status");
  return reply.data;
}

async function waitBravoStanding(page: Page, predicate: (data: any) => boolean, label: string, timeoutMs = 30000): Promise<any> {
  const deadline = Date.now() + timeoutMs;
  let last: any = null;
  while (Date.now() < deadline) {
    last = await bravoStanding(page);
    if (last && predicate(last)) return last;
    await sleep(350);
  }
  throw new Error(`Standing wait timeout: ${label}; last=${JSON.stringify(last)?.slice(0, 300)}`);
}

async function openStanding(page: Page) {
  await page.goto(`${BASE}/suspended`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Warnings, suspension and appeals" }).waitFor({ state: "visible", timeout: 30000 });
  // Wait for the standing panel itself, not only the top banner.
  await page.locator("text=/Active warnings: \\d+ of \\d+|Sign in to see your standing/").first().waitFor({ state: "visible", timeout: 30000 });
  await sleep(250);
}

async function saveReport(extra: Record<string, unknown>) {
  await writeFile(
    OUT_PATH,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        baseUrl: BASE,
        phase: PHASE,
        accounts: {
          admin: { email: ADMIN_EMAIL, name: ADMIN_NAME },
          reporter: { email: ALPHA_EMAIL, name: ALPHA_NAME },
          target: { email: BRAVO_EMAIL, name: BRAVO_NAME },
        },
        passed,
        failures,
        checks,
        ...extra,
      },
      null,
      2,
    ),
    "utf8",
  );
}

async function main() {
  const browser: Browser = await chromium.launch({ headless: true });
  const contexts: Array<{ close: () => Promise<void> }> = [];
  try {
    if (PHASE === "main") {
      const adminCtx = await browser.newContext({ viewport: { width: 1360, height: 920 } });
      contexts.push(adminCtx);
      const admin = await adminCtx.newPage();
      admin.setDefaultTimeout(30000);
      admin.on("framenavigated", (frame) => {
        if (frame === admin.mainFrame()) console.log("ADMIN_NAV", frame.url());
      });

      // 1. Admin blocked before MFA, with the server message shown in the UI.
      await login(admin, ADMIN_EMAIL, PASSWORD, "/admin");
      await admin.getByText("Access is closed").waitFor({ state: "visible", timeout: 30000 });
      const gateText = await admin.locator("body").innerText();
      check(
        "admin_mfa_required_gate_ui",
        gateText.includes("Turn on two-step verification in your account before using admin tools.") &&
          !gateText.includes("does not have the admin role"),
        gateText.slice(0, 260),
      );
      await shot(admin, "prod-01-admin-mfa-required");

      // 2. Enable MFA through the /account MFA panel UI.
      await admin.goto(`${BASE}/account`, { waitUntil: "domcontentloaded" });
      await admin.getByRole("button", { name: "Set up two-step verification" }).waitFor({ state: "visible", timeout: 30000 });
      await admin.getByRole("button", { name: "Set up two-step verification" }).click();
      await admin.locator("#mfa-enable-code").waitFor({ state: "visible", timeout: 20000 });
      let secret = (await admin.locator("p.font-mono.break-all").first().innerText()).trim();
      if (!/^[A-Z2-7]{16,}$/.test(secret)) {
        const pageText = await admin.locator("body").innerText();
        const match = /secret=([A-Z2-7]+)/.exec(pageText);
        secret = match?.[1] ?? "";
      }
      if (!/^[A-Z2-7]{16,}$/.test(secret)) throw new Error("Could not read MFA setup secret from page");
      const enableCode = hotp(secret, Math.floor(Date.now() / 30000));
      await admin.fill("#mfa-enable-code", enableCode);
      await admin.fill("#mfa-enable-password", PASSWORD);
      await admin.getByRole("button", { name: "Turn on", exact: true }).click();
      await admin.getByText("Save these recovery codes now. They are shown only once.").waitFor({ state: "visible", timeout: 20000 });
      await admin.goto(`${BASE}/account`, { waitUntil: "domcontentloaded" });
      await admin.getByText("Two-step verification", { exact: true }).first().waitFor({ state: "visible", timeout: 30000 });
      await admin.getByRole("button", { name: "Turn off two-step verification" }).waitFor({ state: "visible", timeout: 20000 });
      check("admin_mfa_enabled_via_ui", true, "MFA enabled with TOTP code from /account panel; recovery codes shown");
      await shot(admin, "prod-02-admin-mfa-enabled");

      // 3. Fresh browser sign-in with MFA challenge (new TOTP window for replay protection).
      const waitMs = 30500 - (Date.now() % 30000);
      await sleep(waitMs);
      const mfaCtx = await browser.newContext({ viewport: { width: 1360, height: 920 } });
      contexts.push(mfaCtx);
      const mfaPage = await mfaCtx.newPage();
      await mfaPage.goto(`${BASE}/login?next=%2Fadmin`, { waitUntil: "domcontentloaded" });
      await submitLogin(mfaPage, ADMIN_EMAIL, PASSWORD);
      await mfaPage.locator("#mfa-code").waitFor({ state: "visible", timeout: 30000 });
      await mfaPage.fill("#mfa-code", hotp(secret, Math.floor(Date.now() / 30000)));
      await mfaPage.getByRole("button", { name: "Verify and sign in" }).click();
      await waitSignedIn(mfaPage, ADMIN_EMAIL);
      await dismissCookieBanner(mfaPage);
      await mfaPage.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
      await mfaPage.getByRole("heading", { name: "System control" }).waitFor({ state: "visible", timeout: 30000 });
      await mfaPage.getByRole("button", { name: "Moderation", exact: true }).click();
      await mfaPage.getByText("Moderation controls").waitFor({ state: "visible", timeout: 30000 });
      const mfaAdminText = await mfaPage.locator("body").innerText();
      check(
        "admin_mfa_login_challenge_ui",
        !mfaAdminText.includes("Access is closed") && /moderation controls/i.test(mfaAdminText),
        "password + TOTP code screen accepted; admin panel loaded",
      );
      await mfaCtx.close();

      // 4. Admin moderation panel in the original session.
      await admin.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
      await admin.getByRole("heading", { name: "System control" }).waitFor({ state: "visible", timeout: 30000 });
      await admin.getByRole("button", { name: "Moderation", exact: true }).click();
      await admin.getByText("Moderation controls").waitFor({ state: "visible", timeout: 30000 });
      await adminSearchBravo(admin);
      check("admin_panel_moderation_tab_after_mfa", true, "search by email returned the target row");
      await shot(admin, "prod-03-admin-moderation");

      // 5. Alpha and Bravo signed-in browser sessions.
      const alphaCtx = await browser.newContext({ viewport: { width: 1360, height: 920 } });
      contexts.push(alphaCtx);
      const alpha = await alphaCtx.newPage();
      await login(alpha, ALPHA_EMAIL, PASSWORD);
      const alphaSession = await callApi(alpha, "GET", "/api/auth/session");
      check("alpha_signed_in_browser", alphaSession.data?.user?.email === ALPHA_EMAIL, "session email matches");

      const bravoCtx = await browser.newContext({ viewport: { width: 1360, height: 920 } });
      contexts.push(bravoCtx);
      const bravo = await bravoCtx.newPage();
      await login(bravo, BRAVO_EMAIL, PASSWORD);
      const bravoSession = await callApi(bravo, "GET", "/api/auth/session");
      check("bravo_signed_in_browser", bravoSession.data?.user?.email === BRAVO_EMAIL, "session email matches");

      // Existing pages still load in the signed-in browser.
      const pageChecks: Record<string, number> = {};
      for (const route of ["/dashboard", "/learn", "/leaderboard", "/world-hunters"]) {
        const response = await alpha.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
        pageChecks[route] = response?.status() ?? 0;
        await alpha.locator("main, h1").first().waitFor({ state: "visible", timeout: 30000 }).catch(() => null);
      }
      const learnText = await alpha.goto(`${BASE}/learn`, { waitUntil: "domcontentloaded" }).then(() => alpha.locator("body").innerText());
      check(
        "existing_pages_load_signed_in",
        Object.values(pageChecks).every((status) => status === 200) && learnText.length > 200,
        pageChecks,
      );

      // 6. Alpha reports Bravo from the World Hunters card.
      await alpha.goto(`${BASE}/world-hunters`, { waitUntil: "domcontentloaded" });
      const bravoCard = alpha.locator("article").filter({ hasText: BRAVO_NAME }).first();
      await bravoCard.waitFor({ state: "visible", timeout: 30000 });
      await bravoCard.getByRole("button", { name: "Report user" }).click();
      await alpha.getByText(`Report ${BRAVO_NAME}`).first().waitFor({ state: "visible", timeout: 20000 });
      await alpha.getByLabel("Report category").selectOption("xp_farming");
      await alpha.getByLabel("Report description").fill(REPORT_TEXT);
      await alpha.getByLabel("Optional evidence").fill(REPORT_EVIDENCE);
      await shot(alpha, "prod-04-report-modal");
      await alpha.getByRole("button", { name: "Send report" }).click();
      await alpha.locator('[role="status"]').filter({ hasText: /sent/i }).first().waitFor({ state: "visible", timeout: 20000 });
      check("report_submitted_from_profile_ui", true, "World Hunters card -> Report user -> category/description/evidence -> sent");
      await shot(alpha, "prod-05-report-sent");

      // 7. Reporter identity and report details stay confidential from the target.
      await openStanding(bravo);
      let bravoText = await bravo.locator("body").innerText();
      check(
        "report_reporter_confidential",
        !bravoText.includes(ALPHA_EMAIL) && !bravoText.includes(ALPHA_NAME) && !bravoText.includes("QA production report 6309") && bravoText.includes("Active warnings: 0 of 3"),
        "target standing page shows zero warnings and no reporter details",
      );

      // 8. Admin sees report + evidence, marks under review, dismisses; no automatic warning.
      if ((await admin.getByRole("button", { name: "Search", exact: true }).count()) === 0) {
        console.error("ADMIN_DEBUG_URL", admin.url());
        console.error("ADMIN_DEBUG_TEXT", (await admin.locator("body").innerText()).slice(0, 600).replace(/\n/g, " | "));
      }
      await admin.getByRole("button", { name: "Search", exact: true }).click({ timeout: 10000 });
      await waitAdmin(admin, (data) => data.reports?.some((report: any) => report.description === REPORT_TEXT), "report visible in admin panel");
      const reportLi = admin.locator("li").filter({ hasText: "QA production report 6309" }).first();
      await reportLi.waitFor({ state: "visible", timeout: 30000 });
      const reportText = await reportLi.innerText();
      check(
        "admin_sees_report_details_and_evidence",
        reportText.includes("Report " + BRAVO_NAME) || reportText.includes(BRAVO_EMAIL),
        reportText.slice(0, 300),
      );
      check(
        "admin_sees_confidential_reporter",
        reportText.includes("Reporter (confidential):") && reportText.includes(ALPHA_EMAIL),
        "reporter shown as confidential to admin",
      );
      check(
        "admin_sees_report_evidence",
        reportText.includes("xp_farming") && reportText.includes("repeated rapid claims"),
        "category and evidence JSON visible",
      );
      await shot(admin, "prod-06-report-admin");
      await fillReason(admin, "Report reviewed; no server proof of cheating.");
      await reportLi.getByRole("button", { name: "Under review" }).click();
      await waitNotice(admin, "Report marked under review.");
      await waitAdmin(admin, (data) => data.reports?.some((r: any) => r.status === "under_review"), "report under review");
      await fillReason(admin, "Dismissing report as invalid after review.");
      await reportLi.getByRole("button", { name: "Dismiss" }).click();
      await waitNotice(admin, "Report dismissed as invalid.");
      const afterDismiss = await waitAdmin(admin, (data) => data.reports?.some((r: any) => r.status === "dismissed"), "report dismissed");
      const targetAfterReport = afterDismiss.users.find((u: any) => u.email === BRAVO_EMAIL);
      check(
        "report_review_dismiss_no_auto_warning",
        targetAfterReport?.moderationStatus === "active" && targetAfterReport?.warningCount === 0,
        { status: targetAfterReport?.moderationStatus, warnings: targetAfterReport?.warningCount },
      );

      // 9. Warnings 1, 2, 3 through the admin UI, each delivered in the user UI.
      const warningLabels = ["Warning 1 of 3", "Serious warning 2 of 3", "Final warning 3 of 3"];
      await admin.locator("select").last().selectOption("warning").catch(() => undefined);
      for (let index = 0; index < 3; index += 1) {
        const n = index + 1;
        await fillReason(admin, warnings[index]);
        const row = admin.locator("tr").filter({ hasText: BRAVO_EMAIL }).first();
        await row.getByRole("button", { name: "Warn", exact: true }).click();
        await waitAdmin(
          admin,
          (data) => {
            const user = data.users?.find((u: any) => u.email === BRAVO_EMAIL);
            return user?.warningCount === n && user?.moderationStatus === "warned";
          },
          `warning ${n} stored`,
        );
        await waitNotice(admin, `Warning issued to ${BRAVO_EMAIL}.`);

        const standing = await waitBravoStanding(bravo, (data) => data.warningCount === n && data.status === "warned", `bravo standing warning ${n}`);
        check(`warning_${n}_api_state`, Array.isArray(standing.warnings) && standing.warnings[0]?.strikeNumber === n, {
          status: standing.status,
          warningCount: standing.warningCount,
          strike: standing.warnings?.[0]?.strikeNumber,
        });

        await openStanding(bravo);
        bravoText = await bravo.locator("body").innerText();
        check(
          `warning_${n}_standing_page_ui`,
          bravoText.includes(`Active warnings: ${n} of 3`) &&
            bravoText.includes(warningLabels[index]) &&
            bravoText.includes(warnings[index]),
          `standing page shows Active warnings: ${n} of 3 and ${warningLabels[index]}`,
        );

        await bravo.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
        const banner = bravo.locator('[role="alert"]').filter({ hasText: `Account warning ${n} of 3.` }).first();
        await banner.waitFor({ state: "visible", timeout: 20000 });
        check(`warning_${n}_banner_ui`, (await banner.innerText()).includes(warnings[index]), `dashboard banner shows warning ${n} and reason`);
        const notifications = await callApi(bravo, "GET", "/api/notifications");
        const items = (notifications.data?.items ?? []) as Array<{ kind?: string; body?: string }>;
        check(
          `warning_${n}_notification`,
          items.some((item) => item.kind === "moderation" && /warning/i.test(item.body ?? "")),
          items.filter((item) => item.kind === "moderation").map((item) => item.body).slice(0, 4),
        );
        if (n === 3) await shot(bravo, "prod-07-warning-3-standing");
      }

      // 10. Fourth strike: suspension + old session revoked.
      await fillReason(admin, warnings[3]);
      const rowBeforeStrike4 = admin.locator("tr").filter({ hasText: BRAVO_EMAIL }).first();
      await rowBeforeStrike4.getByRole("button", { name: "Warn", exact: true }).click();
      const afterStrike4 = await waitAdmin(
        admin,
        (data) => data.users?.find((u: any) => u.email === BRAVO_EMAIL)?.moderationStatus === "suspended",
        "fourth strike suspended",
      );
      await waitNotice(admin, `Warning issued to ${BRAVO_EMAIL}.`);
      const suspendedRow = afterStrike4.users.find((u: any) => u.email === BRAVO_EMAIL);
      check(
        "fourth_strike_suspends_account_admin_ui",
        suspendedRow?.moderationStatus === "suspended" && suspendedRow?.suspensionReason === warnings[3] && suspendedRow?.warningCount === 4,
        { status: suspendedRow?.moderationStatus, warnings: suspendedRow?.warningCount, reason: suspendedRow?.suspensionReason },
      );
      await shot(admin, "prod-08-admin-suspended");

      const oldSession = await callApi(bravo, "GET", "/api/auth/session");
      const oldClaim = await callApi(bravo, "POST", "/api/rpg/claim", { kind: "quest", code: "D01" });
      check(
        "fourth_strike_revokes_old_session",
        oldSession.data?.user === null && oldClaim.status === 401,
        { sessionUser: oldSession.data?.user ?? null, claimStatus: oldClaim.status },
      );

      await login(bravo, BRAVO_EMAIL, PASSWORD);
      await openStanding(bravo);
      bravoText = await bravo.locator("body").innerText();
      check(
        "suspended_standing_page_ui",
        bravoText.includes("Account suspended") &&
          bravoText.includes(warnings[3]) &&
          bravoText.includes("Suspended on") &&
          bravoText.includes("Active warnings: 3 of 3") &&
          bravoText.includes("Suspension notice") &&
          bravoText.includes("Final warning 3 of 3"),
        "suspension block, reason, date and warning history rendered",
      );
      await shot(bravo, "prod-09-suspended-standing");

      await bravo.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
      const suspendedBanner = bravo.locator('[role="alert"]').filter({ hasText: "Account suspended." }).first();
      await suspendedBanner.waitFor({ state: "visible", timeout: 20000 });
      check("suspension_banner_ui", (await suspendedBanner.innerText()).includes(warnings[3]), "dashboard alert shows suspension reason");

      // 11. Suspended API restrictions through the signed-in browser session.
      await openStanding(bravo);
      const blockedCalls: Array<{ name: string; method: string; path: string; body: unknown; read?: boolean }> = [
        { name: "suspended_blocks_server_xp_claim", method: "POST", path: "/api/rpg/claim", body: { kind: "quest", code: "D01" } },
        { name: "suspended_blocks_task_submission", method: "POST", path: "/api/curriculum/check", body: { taskId: "JS-001", code: JS001 } },
        { name: "suspended_blocks_progress_sync", method: "POST", path: "/api/progress", body: { v2: { version: 2 } } },
        { name: "suspended_blocks_multiplayer_room", method: "POST", path: "/api/mp/rooms", body: { mode: "duel", difficulty: "easy", language: "javascript" } },
        { name: "suspended_blocks_profile_change", method: "PATCH", path: "/api/me", body: { displayName: "Changed" } },
      ];
      for (const item of blockedCalls) {
        const reply = await callApi(bravo, item.method, item.path, item.body);
        check(item.name, reply.status === 403 && reply.data?.error === "account_suspended", { status: reply.status, error: reply.data?.error });
      }
      const suspendedStatus = await callApi(bravo, "GET", "/api/moderation/status");
      const suspendedProgressRead = await callApi(bravo, "GET", "/api/progress");
      check(
        "suspended_allows_standing_and_read_progress",
        suspendedStatus.status === 200 &&
          suspendedStatus.data?.status === "suspended" &&
          suspendedStatus.data?.suspension?.reason === warnings[3] &&
          typeof suspendedStatus.data?.suspension?.startsAt === "string" &&
          suspendedProgressRead.status === 200,
        { status: suspendedStatus.status, standing: suspendedStatus.data?.status, progressRead: suspendedProgressRead.status },
      );
      const suspendedNotifications = await callApi(bravo, "GET", "/api/notifications");
      check(
        "suspension_notification_stored",
        ((suspendedNotifications.data?.items ?? []) as Array<{ body?: string }>).some((item) => (item.body ?? "").includes("Your account is suspended")),
        "suspension notification present",
      );

      // 12. Appeal 1 via /suspended UI; duplicate appeal blocked; admin rejects.
      await bravo.locator("#appeal-explanation").fill(appeal1);
      await bravo.locator("#appeal-evidence").fill("No scripts used.");
      await bravo.getByRole("button", { name: "Submit appeal" }).click();
      await bravo.locator('[role="status"]').filter({ hasText: /appeal/i }).first().waitFor({ state: "visible", timeout: 20000 });
      await bravo.getByText("Pending", { exact: true }).first().waitFor({ state: "visible", timeout: 20000 });
      const standingWithAppeal = await bravoStanding(bravo);
      check(
        "appeal_submitted_ui",
        standingWithAppeal?.appeal?.status === "pending" && standingWithAppeal?.appeal?.explanation === appeal1 && (await bravo.locator("#appeal-explanation").count()) === 0,
        { status: standingWithAppeal?.appeal?.status },
      );
      await shot(bravo, "prod-10-appeal-pending");
      const duplicateAppeal = await callApi(bravo, "POST", "/api/moderation/appeals", { explanation: "Second open appeal attempt 6309 should be blocked by the server." });
      check("duplicate_open_appeal_blocked", duplicateAppeal.status === 409 && duplicateAppeal.data?.error === "appeal_pending", {
        status: duplicateAppeal.status,
        error: duplicateAppeal.data?.error,
      });

      await admin.getByRole("button", { name: "Search", exact: true }).click();
      const appeal1Li = admin.locator("li").filter({ hasText: "First appeal 6309" }).first();
      await appeal1Li.waitFor({ state: "visible", timeout: 20000 });
      check("admin_sees_appeal", (await appeal1Li.innerText()).includes("QA warning 4: fourth confirmed violation"), "appeal shows suspension reason");
      await fillReason(admin, rejectNote);
      await appeal1Li.getByRole("button", { name: "Under review" }).click();
      await waitNotice(admin, "Appeal marked under review.");
      await waitAdmin(admin, (data) => data.appeals?.some((a: any) => a.status === "under_review"), "appeal under review");
      await fillReason(admin, rejectNote);
      await appeal1Li.getByRole("button", { name: "Reject" }).click();
      await waitNotice(admin, "Appeal rejected.");
      await waitAdmin(admin, (data) => data.appeals?.some((a: any) => a.status === "rejected" && a.decisionNote === rejectNote), "appeal rejected");
      check("appeal_reviewed_and_rejected_admin_ui", true, "Under review -> Reject with note");

      await openStanding(bravo);
      bravoText = await bravo.locator("body").innerText();
      const rejectedStanding = await bravoStanding(bravo);
      check(
        "appeal_rejected_seen_by_user_ui",
        bravoText.includes("Rejected") &&
          bravoText.includes(`Decision note: ${rejectNote}`) &&
          bravoText.includes("Account suspended") &&
          rejectedStanding?.status === "suspended" &&
          (await bravo.locator("#appeal-explanation").count()) === 1,
        "rejected badge, decision note, still suspended, new appeal form available",
      );
      const rejectedNotif = await callApi(bravo, "GET", "/api/notifications");
      check(
        "appeal_rejected_notification",
        ((rejectedNotif.data?.items ?? []) as Array<{ body?: string }>).some((item) => (item.body ?? "").includes("Your appeal was rejected")),
        "rejection notification present",
      );
      await shot(bravo, "prod-11-appeal-rejected");

      // 13. Appeal 2 via UI; admin approves; account and APIs restored.
      await bravo.locator("#appeal-explanation").fill(appeal2);
      await bravo.getByRole("button", { name: "Submit appeal" }).click();
      await bravo.getByText("Pending", { exact: true }).first().waitFor({ state: "visible", timeout: 20000 });
      const standingAppeal2 = await waitBravoStanding(bravo, (data) => data.appeal?.status === "pending" && data.appeal?.explanation === appeal2, "appeal 2 pending");
      check("second_appeal_submitted_ui", standingAppeal2?.appeal?.status === "pending", "appeal 2 pending");

      await admin.getByRole("button", { name: "Search", exact: true }).click();
      const appeal2Li = admin.locator("li").filter({ hasText: "Second appeal 6309" }).first();
      await appeal2Li.waitFor({ state: "visible", timeout: 20000 });
      await fillReason(admin, approveNote);
      await appeal2Li.getByRole("button", { name: "Under review" }).click();
      await waitNotice(admin, "Appeal marked under review.");
      await waitAdmin(admin, (data) => data.appeals?.some((a: any) => a.explanation === appeal2 && a.status === "under_review"), "appeal 2 under review");
      await fillReason(admin, approveNote);
      await appeal2Li.getByRole("button", { name: "Approve" }).click();
      await waitNotice(admin, "Appeal approved and account restored.");
      const approvedCenter = await waitAdmin(
        admin,
        (data) =>
          data.appeals?.some((a: any) => a.explanation === appeal2 && a.status === "approved" && a.decisionNote === approveNote) &&
          data.users?.find((u: any) => u.email === BRAVO_EMAIL)?.moderationStatus === "warned",
        "appeal 2 approved",
      );
      check(
        "appeal_approved_admin_ui",
        approvedCenter.users.find((u: any) => u.email === BRAVO_EMAIL)?.warningCount === 4,
        "Approved; warnings kept in history",
      );

      await openStanding(bravo);
      bravoText = await bravo.locator("body").innerText();
      const restoredStanding = await bravoStanding(bravo);
      const restoredClaim = await callApi(bravo, "POST", "/api/rpg/claim", { kind: "quest", code: "D01" });
      check(
        "appeal_approved_restores_account_and_apis",
        !bravoText.includes("Suspended on") &&
          bravoText.includes("Active warnings: 3 of 3") &&
          restoredStanding?.status === "warned" &&
          restoredStanding?.suspension === null &&
          restoredStanding?.warningCount === 4 &&
          restoredClaim.status === 200 &&
          restoredClaim.data?.ok === true,
        {
          status: restoredStanding?.status,
          suspension: restoredStanding?.suspension,
          warnings: restoredStanding?.warningCount,
          claimStatus: restoredClaim.status,
          claimOk: restoredClaim.data?.ok,
        },
      );
      await shot(bravo, "prod-12-appeal-approved");
      const approvedNotif = await callApi(bravo, "GET", "/api/notifications");
      check(
        "appeal_approved_notification",
        ((approvedNotif.data?.items ?? []) as Array<{ body?: string }>).some((item) => (item.body ?? "").includes("Your appeal was approved")),
        "approval notification present",
      );

      // 14. Admin manual suspension via UI.
      await admin.getByRole("button", { name: "Search", exact: true }).click();
      const rowForSuspend = admin.locator("tr").filter({ hasText: BRAVO_EMAIL }).first();
      await rowForSuspend.getByRole("button", { name: "Suspend", exact: true }).waitFor({ state: "visible", timeout: 20000 });
      await fillReason(admin, manualReason);
      await rowForSuspend.getByRole("button", { name: "Suspend", exact: true }).click();
      await waitNotice(admin, `${BRAVO_EMAIL} was suspended.`);
      const manualCenter = await waitAdmin(
        admin,
        (data) => {
          const user = data.users?.find((u: any) => u.email === BRAVO_EMAIL);
          return user?.moderationStatus === "suspended" && user?.suspensionReason === manualReason;
        },
        "manual suspend stored",
      );
      const manualUser = manualCenter.users.find((u: any) => u.email === BRAVO_EMAIL);
      check("admin_manual_suspend_ui", manualUser?.moderationStatus === "suspended", { reason: manualUser?.suspensionReason });

      const revokedAfterManual = await callApi(bravo, "GET", "/api/auth/session");
      check("manual_suspend_revokes_session", revokedAfterManual.data?.user === null, "old session is signed out");
      await login(bravo, BRAVO_EMAIL, PASSWORD);
      await openStanding(bravo);
      bravoText = await bravo.locator("body").innerText();
      const claimWhileManual = await callApi(bravo, "POST", "/api/rpg/claim", { kind: "quest", code: "D02" });
      check(
        "manual_suspend_seen_by_user_ui",
        bravoText.includes("Account suspended") && bravoText.includes(manualReason) && claimWhileManual.status === 403 && claimWhileManual.data?.error === "account_suspended",
        { claimStatus: claimWhileManual.status, error: claimWhileManual.data?.error },
      );
      await shot(bravo, "prod-13-manual-suspend");

      await adminCtx.storageState({ path: STATE_PATH });
      await saveReport({
        phaseNote: "Main production moderation flow complete. Next: Supabase manual zora_restore_user, then QA_PHASE=after-restore.",
        evidenceDir: EVIDENCE_DIR,
        targetUserId: process.env.QA_BRAVO_ID ?? null,
        adminUserId: process.env.QA_ADMIN_ID ?? null,
      });
    } else if (PHASE === "after-restore") {
      const existing = JSON.parse(await readFile(OUT_PATH, "utf8").catch(() => "{}"));
      if (existing.checks) {
        for (const [name, value] of Object.entries(existing.checks as Record<string, Check>)) checks[name] = value;
        passed = Object.values(checks).filter((item) => item.ok).length;
        failures.length = 0;
        for (const [name, item] of Object.entries(checks)) if (!item.ok) failures.push(name);
      }

      const adminCtx = await browser.newContext({ viewport: { width: 1360, height: 920 }, storageState: STATE_PATH });
      contexts.push(adminCtx);
      const admin = await adminCtx.newPage();
      await admin.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
      await admin.getByRole("heading", { name: "System control" }).waitFor({ state: "visible", timeout: 30000 });
      await admin.getByRole("button", { name: "Moderation", exact: true }).click();
      await admin.getByText("Moderation controls").waitFor({ state: "visible", timeout: 30000 });
      await adminSearchBravo(admin);
      check("admin_mfa_session_persists", !(await admin.locator("body").innerText()).includes("Access is closed"), "existing MFA-enabled admin session still loads moderation");

      const bravoCtx = await browser.newContext({ viewport: { width: 1360, height: 920 } });
      contexts.push(bravoCtx);
      const bravo = await bravoCtx.newPage();
      await login(bravo, BRAVO_EMAIL, PASSWORD);
      await openStanding(bravo);
      await sleep(400);
      const bodyText = await bravo.locator("body").innerText();
      const standing = await bravoStanding(bravo);
      check(
        "supabase_manual_unsuspension_restores_account_ui",
        !bodyText.includes("Suspended on") &&
          bodyText.includes("Active warnings: 3 of 3") &&
          standing?.status === "warned" &&
          standing?.suspension === null &&
          standing?.warningCount === 4,
        { status: standing?.status, suspension: standing?.suspension, warningCount: standing?.warningCount },
      );
      const claimAfter = await callApi(bravo, "POST", "/api/rpg/claim", { kind: "quest", code: "D02" });
      const checkAfter = await callApi(bravo, "POST", "/api/curriculum/check", { taskId: "JS-001", code: JS001 });
      check(
        "restored_user_apis_allowed",
        claimAfter.status === 200 && claimAfter.data?.ok === true && checkAfter.status === 200,
        { claimStatus: claimAfter.status, claimOk: claimAfter.data?.ok, checkStatus: checkAfter.status },
      );
      const notifications = await callApi(bravo, "GET", "/api/notifications");
      check(
        "suspension_lifted_notification",
        ((notifications.data?.items ?? []) as Array<{ body?: string }>).some((item) => (item.body ?? "").includes("suspension was lifted")),
        "suspension lifted notification present",
      );
      await shot(bravo, "prod-14-restored-after-supabase");
      await saveReport({
        phaseNote: "After Supabase zora_restore_user manual unsuspension.",
        evidenceDir: EVIDENCE_DIR,
        targetUserId: process.env.QA_BRAVO_ID ?? null,
        adminUserId: process.env.QA_ADMIN_ID ?? null,
      });
      await rm(STATE_PATH, { force: true });
    } else {
      throw new Error(`Unknown QA_PHASE ${PHASE}`);
    }
  } finally {
    for (const context of contexts) await context.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }

  const failed = Object.entries(checks).filter(([, value]) => !value.ok).map(([name]) => name);
  console.log(`production moderation QA (${PHASE}) passed=${passed} failed=${failed.length}${failed.length ? ` failures=${failed.join(",")}` : ""}`);
  if (failed.length) process.exitCode = 1;
}

main().catch(async (error) => {
  console.error("FATAL", error);
  try {
    await writeFile(
      OUT_PATH,
      JSON.stringify(
        { generatedAt: new Date().toISOString(), baseUrl: BASE, phase: PHASE, passed, failures, checks, fatal: String(error) },
        null,
        2,
      ),
      "utf8",
    );
  } catch {
    /* ignore */
  }
  process.exit(1);
});
