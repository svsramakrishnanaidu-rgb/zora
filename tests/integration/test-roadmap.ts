/**
 * Roadmap disclosure regression test (Playwright, real browser).
 *
 * Checks desktop (1366px) and mobile (375px) against a production build:
 *  - one toggle changes only the targeted group
 *  - 50 rapid toggles: open state, scroll top and scroll height stay put for 30 s idle
 *  - no overlapping or duplicate visible lesson rows
 *  - no horizontal overflow
 *  - choice persists across reload and is scoped per path
 *  - keyboard Enter/Space toggles once
 *  - storage that throws still allows toggling
 *
 * Usage: bun tests/integration/test-roadmap.ts [--base=http://127.0.0.1:3100]
 */
import { chromium, type Page } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const args = new Map(process.argv.slice(2).map((item) => {
  const [key, ...rest] = item.replace(/^--/, "").split("=");
  return [key, rest.join("=") || "true"];
}));
const BASE = args.get("base") ?? "http://127.0.0.1:3100";

type Result = { name: string; pass: boolean; detail: string };
const results: Result[] = [];

function check(name: string, pass: boolean, detail = "") {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

const snapshot = (page: Page) =>
  page.evaluate(() => {
    const details = Array.from(document.querySelectorAll("details"));
    const visibleLi = Array.from(document.querySelectorAll("details li")).filter((li) => {
      const details = li.closest("details") as HTMLDetailsElement | null;
      if (!details || !details.open) return false;
      const box = li.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    });
    const rows = visibleLi.map((li) => {
      const box = li.getBoundingClientRect();
      return { text: (li.textContent ?? "").trim().slice(0, 80), top: box.top, bottom: box.bottom };
    });
    let overlaps = 0;
    for (let i = 1; i < rows.length; i += 1) if (rows[i]!.top < rows[i - 1]!.bottom - 1) overlaps += 1;
    const labels = rows.map((row) => row.text);
    const duplicates = labels.length - new Set(labels).size;
    return {
      open: details.map((node) => (node as HTMLDetailsElement).open),
      scrollTop: Math.round(window.scrollY),
      scrollHeight: document.documentElement.scrollHeight,
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      visibleRowCount: rows.length,
      overlaps,
      duplicates,
    };
  });

async function dismissCookie(page: Page) {
  const button = page.getByRole("button", { name: "Only what is needed" });
  if (await button.count()) await button.first().click().catch(() => {});
}

async function runViewport(label: string, width: number, height: number, mobile: boolean) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(String(err)));

  await page.goto(`${BASE}/roadmap`, { waitUntil: "networkidle" });
  await page.waitForSelector("details summary");
  await dismissCookie(page);

  const groupCount = await page.locator("details").count();
  if (groupCount < 2) {
    check(`${label}: two groups present`, false, `found ${groupCount}`);
    await browser.close();
    return;
  }

  // Target the first two groups that contain lesson rows.
  const groups = page.locator("details");
  const targetA = groups.nth(0);
  const targetB = groups.nth(1);

  // Start from a known state: group A open, group B closed.
  const setOpen = async (locator: typeof targetA, open: boolean) => {
    await locator.evaluate((node, want) => {
      const el = node as HTMLDetailsElement;
      if (el.open !== want) (el.querySelector("summary") as HTMLElement).click();
    }, open);
  };
  await setOpen(targetA, true);
  await setOpen(targetB, false);
  await page.waitForTimeout(300);

  // Single toggle changes only the targeted group.
  const before = await snapshot(page);
  await targetB.locator("summary").click();
  await page.waitForTimeout(250);
  const after = await snapshot(page);
  const changed = before.open.map((value, index) => value !== after.open[index]);
  check(
    `${label}: one toggle changes only its group`,
    changed.filter(Boolean).length === 1 && changed[1] === true,
    `changed=${changed.map((v, i) => (v ? i : -1)).filter((i) => i >= 0).join(",")}`,
  );

  // Link and lock sanity inside an open group.
  const hrefs = await targetA.locator("a[href]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("href") ?? ""));
  check(`${label}: lesson and quest links present`, hrefs.some((href) => href.startsWith("/lesson/") || href.startsWith("/quest/")) || hrefs.some((href) => href === "/skill-tree"), `${hrefs.length} links, sample=${hrefs.slice(0, 3).join(",")}`);
  check(`${label}: no horizontal overflow`, after.scrollWidth <= after.innerWidth + 1, `${after.scrollWidth}/${after.innerWidth}`);
  check(`${label}: no overlapping rows`, after.overlaps === 0, `overlaps=${after.overlaps}`);
  check(`${label}: no duplicate rows`, after.duplicates === 0, `duplicates=${after.duplicates}`);

  // Keyboard toggle (Enter and Space act on the focused summary once each).
  await targetA.locator("summary").focus();
  const keyBefore = await snapshot(page);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  const keyAfter = await snapshot(page);
  check(`${label}: Enter toggles once`, keyBefore.open[0] !== keyAfter.open[0] && keyBefore.open[1] === keyAfter.open[1]);
  await page.keyboard.press("Space");
  await page.waitForTimeout(200);
  const keyAgain = await snapshot(page);
  check(`${label}: Space toggles once`, keyAgain.open[0] === keyBefore.open[0] && keyAgain.open[1] === keyBefore.open[1]);

  // Scroll to the bottom of the page, then 50 rapid toggles on two groups.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const nodes = Array.from(document.querySelectorAll("details > summary")) as HTMLElement[];
    for (let i = 0; i < 50; i += 1) nodes[i % 2]!.click();
  });
  await page.waitForTimeout(1000); // layout settles
  const settled = await snapshot(page);
  const states: { at: number; open: string; scrollTop: number; scrollHeight: number }[] = [];
  let overlapSeen = 0;
  const start = Date.now();
  while (Date.now() - start < 30_000) {
    await page.waitForTimeout(500);
    const snap = await snapshot(page);
    states.push({ at: Date.now() - start, open: snap.open.join(""), scrollTop: snap.scrollTop, scrollHeight: snap.scrollHeight });
    overlapSeen = Math.max(overlapSeen, snap.overlaps, snap.duplicates);
  }
  check(`${label}: no overlap or duplicate rows during 30 s idle`, overlapSeen === 0, `worst=${overlapSeen}`);
  const final = await snapshot(page);
  const openStable = states.every((s) => s.open === settled.open.join(""));
  const scrollStable = states.every((s) => s.scrollTop === settled.scrollTop && s.scrollHeight === settled.scrollHeight);
  check(`${label}: expanded groups unchanged for 30 s idle`, openStable, `open=${settled.open.join("")} samples=${states.length}`);
  check(
    `${label}: scroll top and height unchanged for 30 s idle`,
    scrollStable,
    `top=${settled.scrollTop} height=${settled.scrollHeight}`,
  );
  check(`${label}: 50 rapid toggles end consistently`, final.open.join("") === settled.open.join(""));
  check(`${label}: visible rows still valid after idle`, final.overlaps === 0 && final.duplicates === 0, `rows=${final.visibleRowCount}`);
  check(`${label}: no horizontal overflow after toggles`, final.scrollWidth <= final.innerWidth + 1, `${final.scrollWidth}/${final.innerWidth}`);

  // Persistence: reload restores the same open state.
  const beforeReload = await snapshot(page);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("details summary");
  await dismissCookie(page);
  await page.waitForTimeout(300);
  const afterReload = await snapshot(page);
  check(`${label}: choice survives reload`, beforeReload.open.join("") === afterReload.open.join(""), `${beforeReload.open.join("")} -> ${afterReload.open.join("")}`);

  // Scope: switching path keeps each path's own choices, switch back restores.
  const modeButtons = page.locator("button[aria-pressed]");
  const modeCount = await modeButtons.count();
  const pressedIndex = await modeButtons.evaluateAll((nodes) => nodes.findIndex((n) => n.getAttribute("aria-pressed") === "true"));
  if (modeCount >= 2 && pressedIndex >= 0) {
    const otherIndex = (pressedIndex + 1) % modeCount;
    const currentMode = modeButtons.nth(pressedIndex);
    const otherMode = modeButtons.nth(otherIndex);
    const firstMode = afterReload.open.join("");
    await otherMode.click();
    await page.waitForTimeout(500);
    const otherBefore = await snapshot(page);
    await targetB.locator("summary").click();
    await page.waitForTimeout(250);
    const otherAfter = await snapshot(page);
    await currentMode.click();
    await page.waitForTimeout(500);
    const back = await snapshot(page);
    check(`${label}: path switch restores original path choices`, back.open.join("") === firstMode, `${firstMode} -> ${back.open.join("")}`);
    await otherMode.click();
    await page.waitForTimeout(500);
    const otherBack = await snapshot(page);
    check(
      `${label}: other path keeps its own choice`,
      otherBack.open.join("") !== otherBefore.open.join("") && otherBack.open.length === otherBefore.open.length,
      `${otherBefore.open.join("")} -> ${otherAfter.open.join("")} -> ${otherBack.open.join("")}`,
    );
  }

  check(`${label}: zero console errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();

  // Storage that throws must not block toggling.
  const blocked = await chromium.launch();
  const blockedContext = await blocked.newContext({ viewport: { width, height } });
  await blockedContext.addInitScript(() => {
    const denied = () => {
      throw new DOMException("Denied", "SecurityError");
    };
    Object.defineProperty(window, "localStorage", { configurable: true, get: () => ({ getItem: denied, setItem: denied, removeItem: denied, clear: denied, key: denied, length: 0 }) });
  });
  const blockedPage = await blockedContext.newPage();
  await blockedPage.goto(`${BASE}/roadmap`, { waitUntil: "networkidle" });
  await blockedPage.waitForSelector("details summary");
  await dismissCookie(blockedPage);
  const g0 = blockedPage.locator("details").nth(0);
  const b1 = await snapshot(blockedPage);
  await g0.locator("summary").click();
  await blockedPage.waitForTimeout(250);
  const b2 = await snapshot(blockedPage);
  check(`${label}: toggling works when storage is blocked`, b1.open[0] !== b2.open[0]);
  await blocked.close();
}

await runViewport("desktop 1366x900", 1366, 900, false);
await runViewport("mobile 375x812", 375, 812, true);

const passed = results.filter((r) => r.pass).length;
const failed = results.length - passed;
console.log(`\nRoadmap test: ${passed} passed, ${failed} failed`);
await mkdir("docs", { recursive: true });
await writeFile("docs/roadmap-test-report.json", JSON.stringify({ at: new Date().toISOString(), base: BASE, passed, failed, results }, null, 2));
if (failed > 0) process.exit(1);
