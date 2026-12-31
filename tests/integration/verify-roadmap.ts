/**
 * Roadmap redesign checks in a real browser.
 *
 * 1. Seed a fresh database:
 *      ROADMAP_TEST_DB=<dir> bun tests/integration/roadmap-seed.ts
 * 2. Start the production build with DATABASE_URL=pglite:<dir>.
 * 3. BASE_URL=http://127.0.0.1:3106 bun tests/integration/verify-roadmap.ts
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3106").replace(/\/$/, "");
const SHOTS = process.env.SHOTS_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const PASSWORD = "RoadmapPass12345";

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail: unknown = "") {
  if (condition) {
    passed += 1;
    console.log(`PASS ${name}${detail === "" ? "" : ` — ${String(detail)}`}`);
  } else {
    failures.push(`${name}${detail === "" ? "" : ` — ${JSON.stringify(detail)}`}`);
    console.log(`FAIL ${name}${detail === "" ? "" : ` — ${JSON.stringify(detail)}`}`);
  }
}

const normalize = (value: string) => value.replace(/\s+/g, " ").trim();

async function signIn(browser: Browser, email: string, viewport: { width: number; height: number }, mobile = false) {
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 20000 });
  await page.waitForTimeout(300);
  return { context, page };
}

async function dismissCookie(page: Page) {
  const button = page.getByRole("button", { name: "Only what is needed" });
  if (await button.count()) await button.first().click().catch(() => {});
}

async function openRoadmap(page: Page) {
  await page.goto(`${BASE}/roadmap`, { waitUntil: "domcontentloaded" });
  await page.locator("#current-stage-heading").waitFor({ timeout: 20000 });
  await dismissCookie(page);
  await page.waitForTimeout(300);
}

const milestone = (page: Page, id: string) => page.locator(`article[aria-labelledby="stage-${id}"]`);

async function heroData(page: Page) {
  const hero = page.locator('section[aria-labelledby="current-stage-heading"]');
  const link = hero.locator("a", { hasText: "Continue Learning" });
  return {
    text: normalize(await hero.innerText()),
    continueHref: await link.getAttribute("href"),
    continueCount: await link.count(),
  };
}

async function milestoneData(page: Page) {
  return page.evaluate(() => {
    const statuses = ["Completed", "In Progress", "Locked"];
    return Array.from(document.querySelectorAll('article[aria-labelledby^="stage-"]')).map((article) => {
      const badges = Array.from(article.querySelectorAll("span")).filter((span) =>
        statuses.includes((span.textContent ?? "").trim()),
      );
      const badge = badges[0] ?? null;
      const box = article.getBoundingClientRect();
      return {
        id: article.getAttribute("aria-labelledby") ?? "",
        title: (article.querySelector("h3")?.textContent ?? "").trim(),
        status: badge ? (badge.textContent ?? "").trim() : null,
        hasStatusIcon: Boolean(badge?.querySelector("svg")),
        text: (article.textContent ?? "").replace(/\s+/g, " ").trim(),
        links: Array.from(article.querySelectorAll("a")).map((link) => link.getAttribute("href") ?? ""),
        left: box.left,
        right: box.right,
        width: box.width,
        scrollWidth: article.scrollWidth,
        clientWidth: article.clientWidth,
      };
    });
  });
}

async function layoutData(page: Page) {
  return page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('article[aria-labelledby^="stage-"]')).map((card) => {
      const box = card.getBoundingClientRect();
      return {
        id: card.getAttribute("aria-labelledby") ?? "",
        left: box.left,
        right: box.right,
        top: box.top,
        width: box.width,
        scrollWidth: card.scrollWidth,
        clientWidth: card.clientWidth,
      };
    });
    const anchors = Array.from(
      document.querySelectorAll(
        'section[aria-labelledby="current-stage-heading"] a, section[aria-labelledby="path-heading"] a',
      ),
    ).map((link) => link.getAttribute("href") ?? "");
    return {
      viewport: window.innerWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      cards,
      anchors,
    };
  });
}

async function saveShot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.screenshot({ path: join(SHOTS, `${name}.jpg`), type: "jpeg", quality: 70 });
}

const browser = await chromium.launch();

/* ------------------------------------------------------------------ */
/* New account: current stage, empty state, statuses, links, filters  */
/* ------------------------------------------------------------------ */
{
  const { context, page } = await signIn(browser, "roadmap-new@zora.test", { width: 1366, height: 900 });
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  await openRoadmap(page);

  const hero = await heroData(page);
  check("new: current stage is C task 001", /current stage/i.test(hero.text) && hero.text.includes("C · Task 001"), hero.text.slice(0, 180));
  check("new: hero shows task title from curriculum", hero.text.includes("Your first greeting"), hero.text.slice(0, 260));
  check("new: hero shows next action reason", hero.text.includes("Next action: Continue with C. All 15 languages count equally."), hero.text.slice(0, 260));
  check("new: Continue Learning links to C task 001", hero.continueCount === 1 && hero.continueHref === "/learn/C/1", { count: hero.continueCount, href: hero.continueHref });

  const body = normalize(await page.locator("body").innerText());
  check("new: stats show zero real progress", body.includes("Learn tasks 0 / 1,500") && body.includes("Hunter level 0 / 100") && body.includes("XP earned 0") && body.includes("Badges 0"), body.slice(body.indexOf("Learn tasks"), body.indexOf("Learn tasks") + 220));
  check("new: empty-state note appears", body.includes("Your path is ready. No tasks are complete yet."), "");
  check("new: account sync label is correct", body.includes("Progress synced to your account."), "");

  const cards = await milestoneData(page);
  check("new: full path has 15 language milestones plus Practice and Final Dungeon", cards.length === 17, cards.length);
  const statusCounts = cards.reduce<Record<string, number>>((out, item) => {
    out[item.status ?? "missing"] = (out[item.status ?? "missing"] ?? 0) + 1;
    return out;
  }, {});
  check("new: status labels are Completed/In Progress/Locked", statusCounts["In Progress"] === 15 && statusCounts["Locked"] === 2 && (statusCounts["Completed"] ?? 0) === 0, statusCounts);
  check("new: every milestone status has an icon", cards.every((item) => item.status !== null && item.hasStatusIcon), cards.filter((item) => !item.hasStatusIcon).map((item) => item.id));
  const practice = cards.find((item) => item.id === "stage-practice")!;
  const final = cards.find((item) => item.id === "stage-final-dungeon")!;
  check("new: locked Practice says what unlocks it", practice.status === "Locked" && practice.text.includes("Unlocks after all 1,500 Learn tasks are complete. You have 0 of 1,500 done (1,500 left)."), practice.text.slice(0, 220));
  check("new: locked Final Dungeon says what unlocks it", final.status === "Locked" && final.text.includes("Unlocks at Level 100 and 500 verified labs. You have Level 0, 0 labs, and 0 of 1,500 Learn tasks."), final.text.slice(0, 240));
  check("new: locked stages have no broken links", practice.links.length === 0 && final.links.length === 0, { practice: practice.links, final: final.links });
  const htmlCard = cards.find((item) => item.id === "stage-HTML")!;
  const cCard = cards.find((item) => item.id === "stage-C")!;
  check("new: available milestone links start at task 001", cCard.links.includes("/learn/C/1") && htmlCard.links.includes("/learn/HTML/1") && htmlCard.text.includes("0 of 100 tasks complete"), { c: cCard.links, html: htmlCard.links });
  const layout = await layoutData(page);
  check("new desktop: no horizontal overflow", layout.docScrollWidth <= layout.viewport + 1 && layout.bodyScrollWidth <= layout.viewport + 1, { doc: layout.docScrollWidth, body: layout.bodyScrollWidth, viewport: layout.viewport });
  check("new desktop: no clipped cards", layout.cards.every((card) => card.scrollWidth <= card.clientWidth + 1 && card.left >= -1 && card.right <= layout.viewport + 1), layout.cards.filter((card) => card.scrollWidth > card.clientWidth + 1 || card.left < -1 || card.right > layout.viewport + 1));
  check("new desktop: all milestone links are valid internal paths", layout.anchors.length > 0 && layout.anchors.every((href) => href.startsWith("/learn/") || href === "/practice" || href === "/final-dungeon"), layout.anchors.filter((href) => !(href.startsWith("/learn/") || href === "/practice" || href === "/final-dungeon")));
  await saveShot(page, "new-desktop");

  await page.getByRole("button", { name: /^DSA/ }).click();
  await page.waitForTimeout(150);
  const dsaCount = await page.locator('article[aria-labelledby^="stage-"]').count();
  const dsaPressed = await page.getByRole("button", { name: /^DSA/ }).getAttribute("aria-pressed");
  await page.getByRole("button", { name: /^Full stack/ }).click();
  await page.waitForTimeout(150);
  const fsCount = await page.locator('article[aria-labelledby^="stage-"]').count();
  await page.getByRole("button", { name: /^All languages/ }).click();
  await page.waitForTimeout(150);
  const allCount = await page.locator('article[aria-labelledby^="stage-"]').count();
  check("filters: DSA shows 4 languages plus 2 locked stages", dsaCount === 6 && dsaPressed === "true", { dsaCount, dsaPressed });
  check("filters: Full stack shows 11 languages plus 2 locked stages", fsCount === 13, fsCount);
  check("filters: All languages restores all 17 milestones", allCount === 17, allCount);
  check("new: zero console errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await context.close();
}

/* ------------------------------------------------------------------ */
/* Partially progressed account: server progress, completed review,   */
/* current routing, locked stages                                     */
/* ------------------------------------------------------------------ */
{
  const { context, page } = await signIn(browser, "roadmap-partial@zora.test", { width: 1366, height: 900 });
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  await openRoadmap(page);
  const hero = await heroData(page);
  check("partial: current stage uses server progress", hero.text.includes("CSS · Task 003"), hero.text.slice(0, 200));
  check("partial: current task title comes from curriculum", hero.text.includes("ID selector border") && hero.text.includes("Unit 1: Selectors, colors and backgrounds"), hero.text.slice(0, 300));
  check("partial: next action names task 002 -> task 003", hero.text.includes("Next action: Task 002 is complete, so task 003 is next."), hero.text.slice(0, 260));
  check("partial: Continue Learning routes to CSS task 003", hero.continueCount === 1 && hero.continueHref === "/learn/CSS/3", { count: hero.continueCount, href: hero.continueHref });
  const body = normalize(await page.locator("body").innerText());
  check("partial: stats match saved progress", body.includes("Learn tasks 103 / 1,500") && body.includes("Hunter level 6 / 100") && body.includes("XP earned 1,030") && body.includes("Rank E"), body.slice(body.indexOf("Learn tasks"), body.indexOf("Learn tasks") + 240));
  check("partial: empty-state note is hidden after progress", !body.includes("No tasks are complete yet."), "");
  await saveShot(page, "partial-desktop");

  // The same saved progress and next task must show on Dashboard and Learn.
  await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: /Resume task/ }).waitFor({ timeout: 20000 });
  await dismissCookie(page);
  const dashboardBody = normalize(await page.locator("body").innerText());
  const dashboardHref = await page.getByRole("link", { name: /Resume task/ }).getAttribute("href");
  check(
    "parity: Dashboard shows the same saved progress",
    dashboardBody.includes("Learn tasks") && dashboardBody.includes("103 / 1,500") && dashboardBody.includes("1,030") && dashboardBody.includes("XP earned"),
    dashboardBody.slice(0, 260),
  );
  check("parity: Dashboard Continue learning targets CSS task 003", dashboardHref === "/learn/CSS/3", dashboardHref);
  await page.goto(`${BASE}/learn`, { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: /Continue learning/ }).waitFor({ timeout: 20000 });
  const learnBody = normalize(await page.locator("body").innerText());
  const learnHref = await page.getByRole("link", { name: /Continue learning/ }).getAttribute("href");
  check("parity: Learn shows the same saved progress", learnBody.includes("103 / 1,500 Learn tasks complete"), learnBody.slice(0, 260));
  check("parity: Learn Continue learning targets CSS task 003", learnHref === "/learn/CSS/3", learnHref);
  await openRoadmap(page);

  const cards = await milestoneData(page);
  const html = cards.find((item) => item.id === "stage-HTML")!;
  const css = cards.find((item) => item.id === "stage-CSS")!;
  const py = cards.find((item) => item.id === "stage-PY")!;
  const sql = cards.find((item) => item.id === "stage-SQL")!;
  const practice = cards.find((item) => item.id === "stage-practice")!;
  const final = cards.find((item) => item.id === "stage-final-dungeon")!;
  check("partial: completed HTML stage", html.status === "Completed" && html.text.includes("100 of 100 tasks complete · Track complete") && html.links.includes("/learn/HTML/1"), { status: html.status, links: html.links });
  check("partial: CSS stage is current and in progress", css.status === "In Progress" && css.text.includes("Current stage") && css.text.includes("2 of 100 tasks complete · Next: CSS-003") && css.links.includes("/learn/CSS/3"), { status: css.status, links: css.links, text: css.text.slice(0, 180) });
  check("partial: Python stage keeps its saved progress", py.status === "In Progress" && py.text.includes("1 of 100 tasks complete · Next: PY-002") && py.links.includes("/learn/PY/2"), { status: py.status, links: py.links });
  check("partial: untouched SQL stage opens at task 001", sql.status === "In Progress" && sql.text.includes("0 of 100 tasks complete · Next: SQL-001") && sql.links.includes("/learn/SQL/1"), { status: sql.status, links: sql.links });
  check("partial: Practice remains locked with exact remaining work", practice.status === "Locked" && practice.text.includes("Unlocks after all 1,500 Learn tasks are complete. You have 103 of 1,500 done (1,397 left).") && practice.text.includes("0 of 500 verified labs complete"), practice.text.slice(0, 260));
  check("partial: Final Dungeon remains locked with real current values", final.status === "Locked" && final.text.includes("Unlocks at Level 100 and 500 verified labs. You have Level 6, 0 labs, and 103 of 1,500 Learn tasks.") && final.links.length === 0, final.text.slice(0, 280));

  // Completed stage revisit link.
  await page.locator('article[aria-labelledby="stage-HTML"]').getByRole("link", { name: /Review HTML/ }).click();
  await page.waitForURL((url) => url.pathname === "/learn/HTML/1", { timeout: 15000 });
  await page.locator(".cm-editor").waitFor({ timeout: 30000 });
  await page.waitForTimeout(400);
  const htmlBody = normalize(await page.locator("body").innerText());
  check("review: completed stage opens HTML-001 in review", page.url().endsWith("/learn/HTML/1") && htmlBody.includes("Browser tab title") && htmlBody.includes("HTML-001"), htmlBody.slice(0, 260));

  // Continue Learning points to the next available task.
  await openRoadmap(page);
  await page.locator('section[aria-labelledby="current-stage-heading"]').getByRole("link", { name: "Continue Learning" }).click();
  await page.waitForURL((url) => url.pathname === "/learn/CSS/3", { timeout: 15000 });
  await page.locator(".cm-editor").waitFor({ timeout: 30000 });
  await page.waitForTimeout(400);
  const cssBody = normalize(await page.locator("body").innerText());
  check("routing: Continue Learning opens CSS-003", page.url().endsWith("/learn/CSS/3") && cssBody.includes("CSS-003") && cssBody.includes("ID selector border"), cssBody.slice(0, 260));
  check("partial: zero console errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await context.close();
}

/* ------------------------------------------------------------------ */
/* Desktop loading state and error/retry state                        */
/* ------------------------------------------------------------------ */
{
  const { context, page } = await signIn(browser, "roadmap-partial@zora.test", { width: 1366, height: 900 });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/progress", async (route) => {
    if (route.request().method() === "GET") await gate;
    await route.continue();
  });
  const navigation = page.goto(`${BASE}/roadmap`, { waitUntil: "domcontentloaded" });
  await page.getByText("Loading your learning path…").waitFor({ timeout: 15000 });
  const loadingText = normalize(await page.locator("body").innerText());
  const busy = await page.locator('[aria-busy="true"]').count();
  check("loading: shows loading state before server progress arrives", busy > 0 && loadingText.includes("Loading your learning path…") && loadingText.includes("Waiting for your saved progress"), loadingText.slice(0, 180));
  check("loading: hides stats and milestones until progress loads", !loadingText.includes("Full learning path") && !loadingText.includes("Hunter level") && (await page.locator("#current-stage-heading").count()) === 0, "");
  release();
  await navigation;
  await page.locator("#current-stage-heading").waitFor({ timeout: 20000 });
  await page.unroute("**/api/progress");
  check("loading: resolves to real server progress", normalize(await page.locator("body").innerText()).includes("Learn tasks 103 / 1,500"), "");
  await context.close();
}
{
  const { context, page } = await signIn(browser, "roadmap-partial@zora.test", { width: 1366, height: 900 });
  let fail = true;
  await page.route("**/api/progress", async (route) => {
    if (route.request().method() === "GET" && fail) return route.abort();
    await route.continue();
  });
  await page.goto(`${BASE}/roadmap`, { waitUntil: "domcontentloaded" });
  await page.getByText("Your saved progress could not load").waitFor({ timeout: 15000 });
  const errorText = normalize(await page.locator("body").innerText());
  check("error: shows an error state without wrong progress", errorText.includes("Your saved progress could not load") && errorText.includes("Nothing was changed") && !errorText.includes("Full learning path") && !errorText.includes("Hunter level"), errorText.slice(errorText.indexOf("Your saved progress"), errorText.indexOf("Your saved progress") + 220));
  check("error: no misleading current stage or progress links", (await page.locator("#current-stage-heading").count()) === 0 && (await page.locator('article[aria-labelledby^="stage-"]').count()) === 0, "");
  fail = false;
  await page.getByRole("button", { name: /Try again/ }).click();
  await page.locator("#current-stage-heading").waitFor({ timeout: 20000 });
  await page.waitForTimeout(300);
  check("error: Try again recovers saved progress", normalize(await page.locator("body").innerText()).includes("Learn tasks 103 / 1,500") && (await page.getByText("Your saved progress could not load").count()) === 0, "");
  await context.close();
}

/* ------------------------------------------------------------------ */
/* Complete a real task on a new account, refresh and verify update   */
/* ------------------------------------------------------------------ */
{
  const { context, page } = await signIn(browser, "roadmap-new@zora.test", { width: 1366, height: 900 });
  await openRoadmap(page);
  await page.locator('article[aria-labelledby="stage-HTML"]').getByRole("link", { name: /Start HTML/ }).click();
  await page.waitForURL((url) => url.pathname === "/learn/HTML/1", { timeout: 15000 });
  await page.locator(".cm-editor").waitFor({ timeout: 30000 });
  await page.locator(".cm-content").waitFor({ timeout: 10000 });
  await page.waitForTimeout(400);
  const solution = [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '  <meta charset="utf-8">',
    "  <title>Study log</title>",
    "</head>",
    "<body>",
    "  <main>",
    "    <p>Seven notes from this week.</p>",
    "  </main>",
    "</body>",
    "</html>",
  ].join("\n");
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText(solution);
  await page.waitForTimeout(300);
  const checkResponse = page.waitForResponse((response) => response.url().includes("/api/curriculum/check"), { timeout: 60000 });
  await page.getByRole("button", { name: "Check Answer", exact: true }).first().click();
  const response = await checkResponse;
  const result = (await response.json()) as { status?: string; message?: string };
  check("task: real HTML-001 Check Answer passes", response.ok() && result.status === "passed", result);
  await page.getByText("Task Completed Successfully").waitFor({ timeout: 15000 });
  await page.waitForURL((url) => url.pathname === "/learn/HTML/2", { timeout: 15000 });

  // Wait for the browser sync to store both the completion and the active track.
  let serverState: { v2?: { completions?: Record<string, { verified?: boolean }>; activeTrack?: string | null; ledger?: Record<string, { amount?: number }>; hints?: unknown }; signedIn?: boolean } | null = null;
  for (let attempt = 0; attempt < 48; attempt += 1) {
    const stateResponse = await context.request.get(`${BASE}/api/progress`);
    serverState = stateResponse.ok() ? await stateResponse.json() : null;
    const completions = serverState?.v2?.completions ?? {};
    if (Object.keys(completions).length === 1 && stateResponse.ok()) break;
    await page.waitForTimeout(250);
  }
  const completionIds = Object.keys(serverState?.v2?.completions ?? {});
  check("task: server saved exactly one verified completion", completionIds.length === 1 && completionIds[0] === "HTML-001" && Boolean(serverState?.v2?.completions?.["HTML-001"]?.verified), completionIds);
  check("task: server XP ledger has one 10 XP win", Object.keys(serverState?.v2?.ledger ?? {}).length === 1 && serverState?.v2?.ledger?.["win:HTML-001"]?.amount === 10, serverState?.v2?.ledger);
  check("task: server active track is HTML", serverState?.v2?.activeTrack === "HTML", serverState?.v2?.activeTrack);

  await openRoadmap(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#current-stage-heading").waitFor({ timeout: 20000 });
  await page.waitForTimeout(300);
  const hero = await heroData(page);
  check("task: after refresh current stage moves to HTML-002", hero.text.includes("HTML · Task 002") && hero.text.includes("Task 001 is complete, so task 002 is next."), hero.text.slice(0, 260));
  check("task: after refresh Continue Learning routes to HTML-002", hero.continueHref === "/learn/HTML/2", hero.continueHref);
  const bodyText = normalize(await page.locator("body").innerText());
  check("task: after refresh stats show 1 task and 10 XP", bodyText.includes("Learn tasks 1 / 1,500") && bodyText.includes("XP earned 10"), bodyText.slice(bodyText.indexOf("Learn tasks"), bodyText.indexOf("Learn tasks") + 180));
  const cards = await milestoneData(page);
  const html = cards.find((item) => item.id === "stage-HTML")!;
  check("task: after refresh HTML milestone shows 1/100 and next task", html.status === "In Progress" && html.text.includes("1 of 100 tasks complete · Next: HTML-002") && html.links.includes("/learn/HTML/2"), { status: html.status, links: html.links, text: html.text.slice(0, 180) });
  check("task: after refresh empty-state note is gone", !bodyText.includes("No tasks are complete yet."), "");
  await page.locator('section[aria-labelledby="current-stage-heading"]').getByRole("link", { name: "Continue Learning" }).click();
  await page.waitForURL((url) => url.pathname === "/learn/HTML/2", { timeout: 15000 });
  await page.locator(".cm-editor").waitFor({ timeout: 30000 });
  check("task: Continue Learning opens the next available task HTML-002", page.url().endsWith("/learn/HTML/2"), page.url());
  await context.close();
}

/* ------------------------------------------------------------------ */
/* Mobile layout: vertical stack, no overflow, no clipped cards       */
/* ------------------------------------------------------------------ */
{
  const { context, page } = await signIn(browser, "roadmap-partial@zora.test", { width: 375, height: 812 }, true);
  await openRoadmap(page);
  const hero = await heroData(page);
  check("mobile: current stage and Continue Learning stay visible", hero.text.includes("CSS · Task 003") && hero.continueHref === "/learn/CSS/3", { href: hero.continueHref });
  const layout = await layoutData(page);
  check("mobile: no horizontal page overflow", layout.docScrollWidth <= layout.viewport + 1 && layout.bodyScrollWidth <= layout.viewport + 1, { doc: layout.docScrollWidth, body: layout.bodyScrollWidth, viewport: layout.viewport });
  const clipped = layout.cards.filter((card) => card.scrollWidth > card.clientWidth + 1 || card.left < -1 || card.right > layout.viewport + 1);
  check("mobile: every milestone card fits inside the viewport without clipping", layout.cards.length === 17 && clipped.length === 0, clipped);
  const tops = layout.cards.map((card) => card.top);
  const stacked = layout.cards.every((card, index) => index === 0 || card.top >= layout.cards[index - 1]!.top + layout.cards[index - 1]!.width * 0 + 40 || card.top > layout.cards[index - 1]!.top);
  check("mobile: milestones stack vertically in path order", stacked && new Set(tops).size > 10, { tops: tops.slice(0, 5), unique: new Set(tops).size });
  const cards = await milestoneData(page);
  check("mobile: status labels remain readable", cards.some((item) => item.status === "Completed") && cards.some((item) => item.status === "In Progress") && cards.some((item) => item.status === "Locked"), cards.map((item) => item.id + ":" + item.status));
  const statusVisible = await page.locator('article[aria-labelledby="stage-CSS"]').getByText("In Progress", { exact: true }).isVisible();
  const lockedVisible = await page.locator('article[aria-labelledby="stage-practice"]').getByText("Locked", { exact: true }).isVisible();
  check("mobile: status text is visibly rendered", statusVisible && lockedVisible, { statusVisible, lockedVisible });
  await saveShot(page, "partial-mobile-top");
  await page.locator('article[aria-labelledby="stage-HTML"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await saveShot(page, "partial-mobile-path");
  await context.close();
}

/* ------------------------------------------------------------------ */
/* Desktop screenshot of the path below the fold                      */
/* ------------------------------------------------------------------ */
{
  const { context, page } = await signIn(browser, "roadmap-partial@zora.test", { width: 1366, height: 900 });
  await openRoadmap(page);
  await page.locator('article[aria-labelledby="stage-HTML"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await saveShot(page, "partial-desktop-path");
  await page.locator('article[aria-labelledby="stage-practice"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await saveShot(page, "partial-desktop-locked");
  await context.close();
}

await browser.close();
console.log(`\nRoadmap verification: ${passed} passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.error("FAIL " + failure);
  process.exit(1);
}
