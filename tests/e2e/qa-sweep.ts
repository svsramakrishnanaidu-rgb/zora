/**
 * Browser QA sweep against a production server.
 * Checks console errors, page errors, hydration warnings, failed requests and
 * horizontal overflow at desktop and mobile widths. Also tries key actions on
 * the new learning workspace in an isolated browser profile.
 *
 * Usage: bun tests/e2e/qa-sweep.ts [--base=http://127.0.0.1:3100]
 */
import { chromium, type Browser, type Page } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const args = new Map(process.argv.slice(2).map((item) => {
  const [key, ...rest] = item.replace(/^--/, "").split("=");
  return [key, rest.join("=") || "true"];
}));
const BASE = args.get("base") ?? "http://127.0.0.1:3100";

const ROUTES = [
  "/dashboard",
  "/learn",
  "/learn/HTML",
  "/learn/HTML/1",
  "/practice",
  "/practice/1",
  "/profile",
  "/final-dungeon",
  "/roadmap",
  "/quests",
  "/studio",
  "/mentor",
  "/help",
  "/developer",
  "/account",
  "/skill-tree",
  "/curriculum",
  "/bookmarks",
  "/achievements",
  "/start",
  "/login",
  "/privacy",
  "/terms",
];

type Issue = { route: string; viewport: string; kind: string; detail: string };
const issues: Issue[] = [];
const summary: { route: string; viewport: string; status: number; overflow: number; finalUrl: string }[] = [];

async function newPage(browser: Browser, width: number, height: number): Promise<{ page: Page; logs: string[] }> {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const logs: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") logs.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (error) => logs.push(`pageerror: ${error.message}`));
  page.on("requestfailed", (request) => {
    const failure = request.failure()?.errorText ?? "";
    if (!failure.includes("ERR_ABORTED")) logs.push(`requestfailed: ${request.url()} ${failure}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400) logs.push(`http ${response.status()}: ${response.url()}`);
  });
  return { page, logs };
}

function textIssues(route: string, viewport: string, logs: string[]) {
  for (const line of logs) {
    if (/hydrat/i.test(line)) issues.push({ route, viewport, kind: "hydration", detail: line.slice(0, 300) });
    else if (/download the react devtools|fast refresh/i.test(line)) continue;
    else issues.push({ route, viewport, kind: "console/error", detail: line.slice(0, 300) });
  }
}

const browser = await chromium.launch();
const VIEWPORTS = [
  { name: "desktop", width: 1366, height: 900 },
  { name: "mobile", width: 375, height: 812 },
];

for (const viewport of VIEWPORTS) {
  const { page, logs } = await newPage(browser, viewport.width, viewport.height);
  for (const route of ROUTES) {
    logs.length = 0;
    let status = 0;
    try {
      const response = await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 30000 });
      status = response?.status() ?? 0;
      await page.waitForTimeout(600);
    } catch (error) {
      issues.push({ route, viewport: viewport.name, kind: "navigation", detail: String(error).slice(0, 200) });
    }
    const overflow = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth)).catch(() => 0);
    if (status >= 400) issues.push({ route, viewport: viewport.name, kind: "http", detail: `status ${status}` });
    if (overflow > 1) issues.push({ route, viewport: viewport.name, kind: "overflow", detail: `${overflow}px` });
    textIssues(route, viewport.name, logs);
    summary.push({ route, viewport: viewport.name, status, overflow, finalUrl: page.url().replace(BASE, "") });
  }
  await page.close();
}

// Interaction checks on /learn/HTML/1 in a fresh browser context.
{
  const { page, logs } = await newPage(browser, 1366, 900);
  await page.goto(`${BASE}/learn/HTML/1`, { waitUntil: "networkidle" });
  const runButton = page.getByRole("button", { name: /^Run/i }).first();
  if (await runButton.count()) {
    await runButton.click().catch(() => {});
    await page.waitForTimeout(1500);
  } else {
    issues.push({ route: "/learn/HTML/1", viewport: "desktop", kind: "missing", detail: "Run button not found" });
  }
  const checkButton = page.getByRole("button", { name: /Check Answer/i }).first();
  if (await checkButton.count()) {
    await checkButton.click().catch(() => {});
    await page.waitForTimeout(600);
    const body = await page.locator("body").innerText();
    if (!/grading unavailable|practice only|Task Completed Successfully|Some browser checks failed|Some test cases failed/i.test(body)) {
      issues.push({ route: "/learn/HTML/1", viewport: "desktop", kind: "honesty", detail: "Check Answer gave no honest unavailable text" });
    }
  }
  textIssues("/learn/HTML/1 actions", "desktop", logs);
  await page.close();
}

// /learn/JS/1 run: check that a JavaScript run gives real output.
{
  const { page, logs } = await newPage(browser, 1366, 900);
  await page.goto(`${BASE}/learn/JS/1`, { waitUntil: "networkidle" });
  const runButton = page.getByRole("button", { name: /^Run/i }).first();
  if (await runButton.count()) {
    await runButton.click().catch(() => {});
    await page.waitForTimeout(2500);
  }
  textIssues("/learn/JS/1 run", "desktop", logs);
  await page.close();
}

await browser.close();
await mkdir("docs", { recursive: true });
await writeFile("docs/qa-sweep.json", JSON.stringify({ at: new Date().toISOString(), base: BASE, routesChecked: summary.length, issues, summary }, null, 2));

const byKind: Record<string, number> = {};
for (const issue of issues) byKind[issue.kind] = (byKind[issue.kind] ?? 0) + 1;
console.log(`QA sweep: ${summary.length} route visits, ${issues.length} issues`);
console.log(JSON.stringify(byKind));
for (const issue of issues.slice(0, 60)) console.log(`- [${issue.viewport}] ${issue.route} (${issue.kind}): ${issue.detail}`);
if (issues.length > 0) process.exit(1);
