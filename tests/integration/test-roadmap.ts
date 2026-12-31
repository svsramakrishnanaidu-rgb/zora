/**
 * Roadmap layout smoke test (Playwright, real browser).
 *
 * Seed accounts first: ROADMAP_TEST_DB=<dir> bun tests/integration/roadmap-seed.ts
 * Checks desktop (1366px) and mobile (375px) against a production build:
 *  - current stage, stats and full path render for a signed-in learner
 *  - all 17 milestones show name, progress, status label and icon
 *  - locked milestones state what unlocks them and have no links
 *  - filters, completed/available links, no broken hash links
 *  - mobile has no horizontal scrolling or clipped cards
 *
 * Usage: bun tests/integration/test-roadmap.ts [--base=http://127.0.0.1:3100]
 * Override the seeded account with ROADMAP_EMAIL and ROADMAP_PASSWORD.
 */
import { chromium, type Page } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const args = new Map(process.argv.slice(2).map((item) => {
  const [key, ...rest] = item.replace(/^--/, "").split("=");
  return [key, rest.join("=") || "true"];
}));
const BASE = args.get("base") ?? "http://127.0.0.1:3100";
const EMAIL = process.env.ROADMAP_EMAIL ?? "roadmap-partial@zora.test";
const PASSWORD = process.env.ROADMAP_PASSWORD ?? "RoadmapPass12345";

type Result = { name: string; pass: boolean; detail: string };
const results: Result[] = [];

function check(name: string, pass: boolean, detail = "") {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function dismissCookie(page: Page) {
  const button = page.getByRole("button", { name: "Only what is needed" });
  if (await button.count()) await button.first().click().catch(() => {});
}

async function inspectViewport(label: string, width: number, height: number, mobile: boolean) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.locator("#email").fill(EMAIL);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 20000 });

  // Listen after the public sign-in page, which can probe /api/progress with 401.
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));

  await page.goto(`${BASE}/roadmap`, { waitUntil: "domcontentloaded" });
  await page.locator("#current-stage-heading").waitFor({ timeout: 20000 });
  await dismissCookie(page);
  await page.waitForTimeout(400);

  const data = await page.evaluate(() => {
    const normalizeText = (value: string) => value.replace(/\s+/g, " ").trim();
    const statuses = ["Completed", "In Progress", "Locked"];
    const cards = Array.from(document.querySelectorAll('article[aria-labelledby^="stage-"]')).map((article) => {
      const badge = Array.from(article.querySelectorAll("span")).find((span) =>
        statuses.includes((span.textContent ?? "").trim()),
      );
      const box = article.getBoundingClientRect();
      return {
        title: (article.querySelector("h3")?.textContent ?? "").trim(),
        status: badge ? (badge.textContent ?? "").trim() : null,
        hasIcon: Boolean(badge?.querySelector("svg")),
        text: normalizeText(article.textContent ?? ""),
        links: Array.from(article.querySelectorAll("a")).map((link) => link.getAttribute("href") ?? ""),
        left: box.left,
        right: box.right,
        top: box.top,
        scrollWidth: article.scrollWidth,
        clientWidth: article.clientWidth,
      };
    });
    const anchors = Array.from(
      document.querySelectorAll(
        'section[aria-labelledby="current-stage-heading"] a, section[aria-labelledby="path-heading"] a',
      ),
    ).map((link) => link.getAttribute("href") ?? "");
    return {
      cards,
      anchors,
      hero: normalizeText(
        document.querySelector('section[aria-labelledby="current-stage-heading"]')?.textContent ?? "",
      ),
      viewport: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });

  check(`${label}: current stage renders`, data.hero.includes("Next action:") && data.hero.includes("Continue Learning"), data.hero.slice(0, 120));
  check(`${label}: 17 milestones render`, data.cards.length === 17, String(data.cards.length));
  check(`${label}: every milestone has a status label and icon`, data.cards.every((card) => card.status && card.hasIcon), data.cards.filter((card) => !card.status || !card.hasIcon).map((card) => card.title).join(","));
  const locked = data.cards.filter((card) => card.status === "Locked");
  check(`${label}: locked stages state what unlocks them`, locked.length === 2 && locked.every((card) => card.text.includes("Unlocks") && card.links.length === 0), locked.map((card) => card.title).join(","));
  check(`${label}: all links are valid internal routes`, data.anchors.length > 0 && data.anchors.every((href) => href.startsWith("/learn/") || href === "/practice" || href === "/final-dungeon"), data.anchors.filter((href) => !(href.startsWith("/learn/") || href === "/practice" || href === "/final-dungeon")).join(","));
  check(`${label}: no horizontal overflow`, data.scrollWidth <= data.viewport + 1, `${data.scrollWidth}/${data.viewport}`);
  const clipped = data.cards.filter((card) => card.scrollWidth > card.clientWidth + 1 || card.left < -1 || card.right > data.viewport + 1);
  check(`${label}: no clipped cards`, clipped.length === 0, clipped.map((card) => card.title).join(","));
  if (mobile) {
    const ordered = data.cards.every((card, index) => index === 0 || card.top > data.cards[index - 1]!.top);
    check(`${label}: milestones stack vertically`, ordered, "");
  }

  await page.getByRole("button", { name: /^DSA/ }).click();
  await page.waitForTimeout(120);
  check(`${label}: DSA filter shows 6 milestones`, (await page.locator('article[aria-labelledby^="stage-"]').count()) === 6, "");
  await page.getByRole("button", { name: /^All languages/ }).click();
  await page.waitForTimeout(120);
  check(`${label}: All languages restores 17 milestones`, (await page.locator('article[aria-labelledby^="stage-"]').count()) === 17, "");
  check(`${label}: zero console errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();
}

await inspectViewport("desktop 1366x900", 1366, 900, false);
await inspectViewport("mobile 375x812", 375, 812, true);

const passed = results.filter((r) => r.pass).length;
const failed = results.length - passed;
console.log(`\nRoadmap test: ${passed} passed, ${failed} failed`);
await mkdir("docs", { recursive: true });
await writeFile("docs/roadmap-test-report.json", JSON.stringify({ at: new Date().toISOString(), base: BASE, passed, failed, results }, null, 2));
if (failed > 0) process.exit(1);
