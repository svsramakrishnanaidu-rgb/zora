/**
 * Automatic timer, auto progression, XP idempotency and draft checks.
 *
 * Usage: BASE_URL=http://127.0.0.1:3003 bun tests/unit/verify-timers.ts
 * Set OUT_PATH to choose the report path (default docs/timer-verification.json).
 */
import fs from "node:fs";
import { chromium } from "playwright";
import {
  attemptActiveMs,
  attemptRemainingMs,
  defaultV2,
  pauseAttempt,
  resumeAttempt,
  settleAttempt,
  startAttempt,
} from "@/packages/curriculum/v2/engine";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3003").replace(/\/$/, "");
const OUT = process.env.OUT_PATH ?? "docs/timer-verification.json";
const refs = JSON.parse(fs.readFileSync("qa/references/rebuilt-curriculum.json", "utf8")).tasks as Record<string, { code: string }>;

type Evidence = {
  generatedAt: string;
  baseUrl: string;
  runtime: string;
  browserChecks: Record<string, boolean | string | number>;
  engineChecks: Record<string, boolean | string | number>;
  failures: string[];
  passed: boolean;
};

const report: Evidence = {
  generatedAt: new Date().toISOString(),
  baseUrl: BASE,
  runtime: `node ${process.version}`,
  browserChecks: {},
  engineChecks: {},
  failures: [],
  passed: false,
};

function fail(message: string) {
  report.failures.push(message);
  console.log("FAIL", message);
}
function ok(name: string, detail: string | number | boolean) {
  report.browserChecks[name] = detail;
  console.log("PASS", name, detail);
}

function parseTimer(text: string): number | null {
  const match = /(\d{2}):(\d{2})/.exec(text);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

async function readTimer(page: import("playwright").Page): Promise<string> {
  const el = page.locator('[data-testid="attempt-timer"]');
  await el.waitFor({ state: "visible", timeout: 20000 });
  return (await el.innerText()).trim();
}

async function waitHeading(page: import("playwright").Page, taskId: string) {
  await page.waitForFunction(
    (id) => document.body.innerText.includes(id) && document.querySelector("h1") !== null,
    taskId,
    { timeout: 20000 },
  );
}

async function main() {
  // Pure engine checks: accurate clock, persistence semantics and no duplicate overtime.
  const t0 = 1_700_000_000_000;
  let st = defaultV2();
  st = startAttempt(st, "TS-001", 15, t0);
  const a0 = st.attempts["TS-001"];
  const remainingAtStart = attemptRemainingMs(a0, t0);
  const remainingAfter5s = attemptRemainingMs(a0, t0 + 5000);
  st = pauseAttempt(st, "TS-001", t0 + 5000);
  const paused = st.attempts["TS-001"];
  const pausedActive = attemptActiveMs(paused, t0 + 60000);
  st = resumeAttempt(st, "TS-001", t0 + 60000);
  const resumedRemaining = attemptRemainingMs(st.attempts["TS-001"], t0 + 60000);
  report.engineChecks.remainingAtStartMs = remainingAtStart;
  report.engineChecks.remainingAfter5sMs = remainingAfter5s;
  report.engineChecks.pausedActiveMs = pausedActive;
  report.engineChecks.remainingAfterPauseResumeMs = resumedRemaining;
  report.engineChecks.clockAccurateWithinOneSecond =
    remainingAtStart === 15 * 60_000 && remainingAfter5s === 15 * 60_000 - 5000 && pausedActive === 5000 && resumedRemaining === remainingAfter5s;
  if (!report.engineChecks.clockAccurateWithinOneSecond) fail("engine clock precision");

  const overtimeStart = t0 + 60 * 60_000;
  const seeded = {
    ...defaultV2(),
    ledger: {
      "win:SEED": { id: "win:SEED", at: "2026-12-21T00:00:00.000Z", taskId: "TS-001", kind: "win" as const, amount: 100, note: "Verification seed" },
    },
  };
  const ostate = startAttempt(seeded, "TS-002", 15, overtimeStart);
  const afterOvertime = settleAttempt(ostate, "TS-002", overtimeStart + 17.5 * 60_000, "2026-12-21T00:00:00.000Z");
  const overtimeEntries = Object.keys(afterOvertime.state.ledger).filter((key) => key.startsWith("time:TS-002:"));
  const repeatSettle = settleAttempt(afterOvertime.state, "TS-002", overtimeStart + 17.5 * 60_000, "2026-12-21T00:00:01.000Z");
  report.engineChecks.overtimeCharged = afterOvertime.charged;
  report.engineChecks.overtimeEntries = overtimeEntries.length;
  report.engineChecks.duplicateOvertimeCharged = repeatSettle.charged;
  report.engineChecks.overtimeIdempotent = afterOvertime.charged === 2 && overtimeEntries.length === 2 && repeatSettle.charged === 0;
  if (!report.engineChecks.overtimeIdempotent) fail("overtime idempotency");

  const otherTask = startAttempt(ostate, "TS-003", 15, overtimeStart + 1000);
  report.engineChecks.singleRunningAttempt = otherTask.attempts["TS-002"].lastTickAt === null && otherTask.attempts["TS-003"].lastTickAt !== null;
  if (!report.engineChecks.singleRunningAttempt) fail("single running attempt");

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const page = await context.newPage();
  const consoleErrors: string[] = [];
  page.on("pageerror", (error) => consoleErrors.push(error.message));

  try {
    await page.goto(`${BASE}/learn/TS/1`, { waitUntil: "domcontentloaded" });
    await waitHeading(page, "TS-001");

    const startButtonCount = await page.getByRole("button", { name: /Start task/i }).count();
    ok("no_manual_start_task_button", startButtonCount === 0 ? "absent" : `found ${startButtonCount}`);
    if (startButtonCount !== 0) fail("manual Start task button is still present");

    const timer0 = parseTimer(await readTimer(page));
    await page.waitForTimeout(2600);
    const timer1 = parseTimer(await readTimer(page));
    ok("auto_start_opened_task", `t0=${timer0}s, t1=${timer1}s`);
    if (timer0 === null || timer1 === null || timer0 > 15 * 60 || timer1 >= timer0) fail(`timer did not start automatically: ${timer0} -> ${timer1}`);

    // Draft persistence through real editor input and reload.
    const editor = page.locator(".cm-content").first();
    await editor.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.insertText("// timer-draft-marker");
    await page.waitForTimeout(1400);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitHeading(page, "TS-001");
    const persistedDraft = await page.locator(".cm-content").first().innerText();
    ok("draft_persisted_after_reload", persistedDraft.includes("timer-draft-marker"));
    if (!persistedDraft.includes("timer-draft-marker")) fail("draft did not persist after reload");

    const beforeRefresh = parseTimer(await readTimer(page));
    await page.waitForTimeout(1100);
    const afterRefresh = parseTimer(await readTimer(page));
    ok("timer_resumes_after_refresh", `remaining ${beforeRefresh}s -> ${afterRefresh}s`);
    if (beforeRefresh === null || afterRefresh === null || afterRefresh >= beforeRefresh || beforeRefresh > 14 * 60 + 58 || beforeRefresh < 14 * 60 + 30) {
      fail(`timer reset or stopped after refresh: ${beforeRefresh} -> ${afterRefresh}`);
    }

    // Multiple tabs: same attempt, no duplicate countdown start.
    const storedBefore = await page.evaluate(() => {
      const raw = localStorage.getItem("zora.progress.v1");
      return raw ? (JSON.parse(raw) as { v2?: { attempts?: Record<string, { startedAt: number }> } }).v2?.attempts?.["TS-001"]?.startedAt ?? null : null;
    });
    const page2 = await context.newPage();
    await page2.goto(`${BASE}/learn/TS/1`, { waitUntil: "domcontentloaded" });
    await waitHeading(page2, "TS-001");
    const tab2TimerStart = parseTimer(await readTimer(page2));
    await page.waitForTimeout(2200);
    const tab1Timer = parseTimer(await readTimer(page));
    const tab2Timer = parseTimer(await readTimer(page2));
    const storedAfter = await page.evaluate(() => {
      const raw = localStorage.getItem("zora.progress.v1");
      return raw ? (JSON.parse(raw) as { v2?: { attempts?: Record<string, { startedAt: number }> } }).v2?.attempts?.["TS-001"]?.startedAt ?? null : null;
    });
    const multiTabOk =
      storedBefore !== null &&
      storedBefore === storedAfter &&
      tab1Timer !== null &&
      tab2Timer !== null &&
      tab2TimerStart !== null &&
      Math.abs(tab1Timer - tab2Timer) <= 2 &&
      tab1Timer < tab2TimerStart;
    ok("multiple_tabs_single_timer", `tab1=${tab1Timer}s, tab2=${tab2Timer}s, startedAt=${storedAfter}`);
    if (!multiTabOk) fail(`multi-tab timer mismatch: tab1=${tab1Timer}, tab2=${tab2Timer}, start2=${tab2TimerStart}, stored=${storedBefore}/${storedAfter}`);
    await page2.close();

    // Load the reference code as the draft and complete through the real UI button.
    await page.evaluate((code) => {
      const raw = localStorage.getItem("zora.progress.v1");
      if (!raw) return;
      const progress = JSON.parse(raw) as { v2: { drafts: Record<string, string> } };
      progress.v2.drafts["TS-001"] = code;
      localStorage.setItem("zora.progress.v1", JSON.stringify(progress));
    }, refs["TS-001"].code);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitHeading(page, "TS-001");
    await readTimer(page);
    const checkButton = page.getByRole("button", { name: /Check Answer/i });
    await checkButton.waitFor({ state: "visible", timeout: 10000 });
    const completedAt = Date.now();
    await checkButton.click();
    await page.waitForFunction(
      () => location.pathname.endsWith("/learn/TS/2") || document.body.innerText.includes("Task Completed Successfully"),
      null,
      { timeout: 90000 },
    );
    const rewardSeen = await page.locator("body").innerText();
    const timerStopped = (await page.locator('[data-testid="attempt-timer"]').count()) === 0;
    const progressAfterPass = await page.evaluate(() => {
      const raw = localStorage.getItem("zora.progress.v1");
      const p = raw ? (JSON.parse(raw) as { v2?: { completions?: Record<string, unknown>; ledger?: Record<string, { amount?: number }>; attempts?: Record<string, { lastTickAt: number | null }> } }) : null;
      return {
        completed: Boolean(p?.v2?.completions?.["TS-001"]),
        winEntries: Object.keys(p?.v2?.ledger ?? {}).filter((key) => key === "win:TS-001").length,
        winAmount: p?.v2?.ledger?.["win:TS-001"]?.amount ?? 0,
        oldTimerStopped: p?.v2?.attempts?.["TS-001"]?.lastTickAt === null,
      };
    });
    ok("timer_stops_on_completion", rewardSeen.includes("Task Completed Successfully") && timerStopped && progressAfterPass.oldTimerStopped);
    ok("xp_awarded_once", `entries=${progressAfterPass.winEntries}, amount=${progressAfterPass.winAmount}`);
    if (!(rewardSeen.includes("Task Completed Successfully") && timerStopped && progressAfterPass.oldTimerStopped)) fail("timer did not stop on completion");
    if (progressAfterPass.winEntries !== 1 || progressAfterPass.winAmount !== 10) fail("XP ledger is not exactly one 10 XP entry");

    await page.waitForURL("**/learn/TS/2", { timeout: 12000 });
    const advanceMs = Date.now() - completedAt;
    await waitHeading(page, "TS-002");
    const nextTimer0 = parseTimer(await readTimer(page));
    await page.waitForTimeout(2400);
    const nextTimer1 = parseTimer(await readTimer(page));
    const nextAttempt = await page.evaluate(() => {
      const raw = localStorage.getItem("zora.progress.v1");
      const p = raw ? (JSON.parse(raw) as { v2?: { attempts?: Record<string, { lastTickAt: number | null }> } }) : null;
      return Boolean(p?.v2?.attempts?.["TS-002"] && p.v2.attempts["TS-002"].lastTickAt !== null);
    });
    ok("auto_advance_next_task", `url=/learn/TS/2 after ${advanceMs}ms`);
    ok("auto_start_next_task_timer", `t0=${nextTimer0}s, t1=${nextTimer1}s, storedRunning=${nextAttempt}`);
    if (nextTimer0 === null || nextTimer1 === null || nextTimer1 >= nextTimer0 || !nextAttempt) fail("next task timer did not start automatically");

    // Completed task opens in review mode and must not restart a timer.
    await page.goto(`${BASE}/learn/TS/1`, { waitUntil: "domcontentloaded" });
    await waitHeading(page, "TS-001");
    await page.waitForTimeout(800);
    const reviewText = await page.locator("body").innerText();
    const reviewTimerCount = await page.locator('[data-testid="attempt-timer"]').count();
    const reviewState = await page.evaluate(() => {
      const raw = localStorage.getItem("zora.progress.v1");
      const p = raw ? (JSON.parse(raw) as { v2?: { attempts?: Record<string, { lastTickAt: number | null; activeMs: number }> } }) : null;
      return {
        exists: Boolean(p?.v2?.attempts?.["TS-001"]),
        lastTickAt: p?.v2?.attempts?.["TS-001"]?.lastTickAt ?? null,
      };
    });
    ok("review_task_does_not_start_timer", `reviewBadge=${reviewText.includes("Review")}, timerElements=${reviewTimerCount}, lastTickAt=${reviewState.lastTickAt}`);
    if (reviewTimerCount !== 0 || reviewState.lastTickAt !== null || !reviewText.includes("Review")) fail("review task started a timer");

    // Locked task in a fresh guest context must not create an attempt.
    const lockedContext = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const lockedPage = await lockedContext.newPage();
    await lockedPage.goto(`${BASE}/learn/TS/5`, { waitUntil: "domcontentloaded" });
    await lockedPage.waitForFunction(() => /Finish TS-004|Locked/i.test(document.body.innerText), null, { timeout: 20000 });
    await lockedPage.waitForTimeout(1000);
    const lockedText = await lockedPage.locator("body").innerText();
    const lockedAttempt = await lockedPage.evaluate(() => {
      const raw = localStorage.getItem("zora.progress.v1");
      const p = raw ? (JSON.parse(raw) as { v2?: { attempts?: Record<string, unknown> } }) : null;
      return Boolean(p?.v2?.attempts?.["TS-005"]);
    });
    const lockedTimerCount = await lockedPage.locator('[data-testid="attempt-timer"]').count();
    ok("locked_task_no_timer", `lockedText=${lockedText.includes("Locked")}, attempt=${lockedAttempt}, timerElements=${lockedTimerCount}`);
    if (lockedAttempt || lockedTimerCount !== 0) fail("locked task started a timer");
    await lockedContext.close();

    ok("no_browser_console_errors", consoleErrors.length === 0 ? "none" : consoleErrors.slice(0, 3).join(" | "));
    if (consoleErrors.length > 0) fail(`browser errors: ${consoleErrors.slice(0, 2).join(" | ")}`);
  } catch (error) {
    fail(error instanceof Error ? error.stack ?? error.message : String(error));
  } finally {
    await context.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
  }

  report.passed = report.failures.length === 0;
  fs.mkdirSync("docs", { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(`timer verification passed=${report.passed} failures=${report.failures.length}`);
  process.exit(report.passed ? 0 : 1);
}

void main();
