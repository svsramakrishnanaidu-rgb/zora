import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "http://127.0.0.1:3102";
const out = "docs/redesign-screens";
const result = { checks: {}, consoleErrors: [] };
const check = (name, ok, detail) => {
  result.checks[name] = { ok: Boolean(ok), ...(detail !== undefined ? { detail } : {}) };
};

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1586, height: 992 } });
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(`${page.url()} :: ${msg.text()}`);
});
page.on("pageerror", (err) => errors.push(`${page.url()} :: ${err.message}`));

await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.locator('input[type="email"], input[name="email"]').first().fill("qa-learner-1797686192@example.com");
await page.locator('input[type="password"]').first().fill("ZoraPass2026!");
await page.locator('button[type="submit"]').first().click();
await page.waitForTimeout(1800);
await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
await page.waitForTimeout(1700);
await page.getByRole("button", { name: "That is fine" }).click().catch(() => {});

// Notifications dropdown shows real account items.
await page.locator('button[aria-label^="Notifications"]').click();
await page.waitForTimeout(250);
const notifText = await page.locator('header div.absolute.z-50').first().innerText().catch(() => "");
check("notifications dropdown opens", /Notifications/i.test(notifText) && !/No notifications yet/i.test(notifText), notifText.slice(0, 300));
const notifCount = await page.locator('header div.absolute.z-50 li').count();
result.notificationsCount = notifCount;
await page.screenshot({ path: `${out}/notifications-dropdown.png` });
await page.locator('button[aria-label^="Notifications"]').click();

// Account menu has profile, settings, logout.
await page.locator('button[aria-label="Open account menu"]').click();
await page.waitForTimeout(200);
const menuText = await page.locator('header div.absolute.z-50').first().innerText().catch(() => "");
check("account dropdown actions", /Profile/.test(menuText) && /Settings/.test(menuText) && /Log out/.test(menuText), menuText.replace(/\n/g, " | "));
await page.screenshot({ path: `${out}/account-dropdown.png` });
await page.locator('button[aria-label="Open account menu"]').click();

// Global search with Ctrl+K.
await page.keyboard.press("Control+k");
await page.waitForTimeout(400);
const searchInput = page.getByPlaceholder(/Search tasks, labs, languages, pages and quests/i);
check("Ctrl+K opens global search", (await searchInput.count()) > 0 && (await searchInput.first().isVisible()));
await searchInput.first().fill("Rust");
await page.waitForTimeout(700);
const searchText = await page.locator('[role="listbox"]').innerText().catch(() => "");
check("global search finds Rust", /Rust/i.test(searchText), searchText.slice(0, 300));
await page.screenshot({ path: `${out}/command-palette.png` });
await page.keyboard.press("Escape");
await page.waitForTimeout(250);
check("command palette closes", (await searchInput.count()) === 0 || !(await searchInput.first().isVisible()));

// Sidebar collapse and expand.
const aside = page.locator("aside").first();
const widthBefore = (await aside.boundingBox())?.width ?? 0;
await page.getByLabel("Collapse sidebar").click();
await page.waitForTimeout(400);
const widthCollapsed = (await aside.boundingBox())?.width ?? 0;
check("sidebar collapses to 76px", Math.abs(widthCollapsed - 76) <= 2 && widthBefore > 240, { widthBefore, widthCollapsed });
await page.screenshot({ path: `${out}/sidebar-collapsed.png` });
await page.getByLabel("Expand sidebar").click();
await page.waitForTimeout(400);
const widthRestored = (await aside.boundingBox())?.width ?? 0;
check("sidebar expands to 255px", Math.abs(widthRestored - 255) <= 2, { widthRestored });

// LevelUp / RankUp overlay event (UI effect only; rank comes from server state).
await page.evaluate(() => {
  window.dispatchEvent(new CustomEvent("zora:hunter-up", { detail: { previousLevel: 0, previousRank: "E", level: 10, rank: "D" } }));
});
await page.waitForTimeout(450);
const overlayText = await page.locator('[role="status"]').innerText().catch(() => "");
check("RankUp overlay renders new badge and title", /RANK UP/i.test(overlayText) && /Rank D/i.test(overlayText) && /Rising Hunter/i.test(overlayText), overlayText.replace(/\n/g, " | "));
await page.screenshot({ path: `${out}/rankup-overlay.png` });
await page.getByRole("button", { name: "Skip animation" }).click();
await page.waitForTimeout(350);
check("overlay skip dismisses", (await page.locator('[role="status"]').count()) === 0);

// Professor Zora launcher drag, persistence and chat open.
const launcher = page.locator('button[aria-label="Open Professor Zora, the AI mentor"]');
const box = await launcher.boundingBox();
check("Zora launcher visible", Boolean(box && box.width > 50), box);
if (box) {
  const sx = box.x + box.width * 0.7;
  const sy = box.y + box.height * 0.5;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx - 260, sy - 140, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const stored = await page.evaluate(() => window.localStorage.getItem("zora.zeo.pos"));
  const movedBox = await launcher.boundingBox();
  check("Zora mascot drag saves position", Boolean(stored) && Math.abs((movedBox?.x ?? 0) - box.x) > 100, { stored, from: box.x, to: movedBox?.x });
  await page.screenshot({ path: `${out}/zora-dragged.png` });
}
await launcher.click();
await page.waitForTimeout(1000);
const chat = page.locator('[role="dialog"][aria-label="Professor Zora chat"]');
check("Professor Zora chat opens", (await chat.count()) > 0 && (await chat.first().isVisible()));
await page.screenshot({ path: `${out}/zora-chat-open.png` });
await page.getByLabel("Close Professor Zora").click().catch(() => {});
await page.evaluate(() => window.localStorage.removeItem("zora.zeo.pos"));

// Coding workspace desktop and mobile.
await page.goto(`${BASE}/learn/C/1`, { waitUntil: "networkidle" });
await page.waitForTimeout(1800);
const wsText = await page.locator("body").innerText();
check("workspace has Run Code and Check Answer", /Run Code/i.test(wsText) && /Check Answer/i.test(wsText));
check("workspace editor rendered", (await page.locator(".cm-editor").count()) > 0);
await page.screenshot({ path: `${out}/workspace-desktop.png` });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
const wsOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
check("workspace mobile no horizontal overflow", !wsOverflow, wsOverflow);
await page.screenshot({ path: `${out}/workspace-mobile.png` });

// Logout and login again restores the same account progress.
await page.setViewportSize({ width: 1586, height: 992 });
const completionsBefore = await page.evaluate(async () => {
  const data = await (await fetch("/api/progress", { cache: "no-store" })).json();
  return Object.keys(data.progress?.v2?.completions ?? data.v2?.completions ?? {}).length;
});
await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
await page.waitForTimeout(1400);
await page.locator('button[aria-label="Open account menu"]').click();
await page.getByRole("button", { name: "Log out" }).click();
await page.waitForTimeout(1800);
check("logout returns to login page", new URL(page.url()).pathname === "/login", page.url());
await page.locator('input[type="email"], input[name="email"]').first().fill("qa-learner-1797686192@example.com");
await page.locator('input[type="password"]').first().fill("ZoraPass2026!");
await page.locator('button[type="submit"]').first().click();
await page.waitForTimeout(2200);
const completionsAfter = await page.evaluate(async () => {
  const data = await (await fetch("/api/progress", { cache: "no-store" })).json();
  return Object.keys(data.progress?.v2?.completions ?? data.v2?.completions ?? {}).length;
});
check("login restores account progress", completionsBefore > 0 && completionsAfter === completionsBefore, { completionsBefore, completionsAfter });

result.consoleErrors = [...new Set(errors)].slice(0, 20);
const failed = Object.entries(result.checks).filter(([, v]) => !v.ok);
console.log(JSON.stringify(result, null, 2));
fs.writeFileSync(`${out}/interaction-results.json`, JSON.stringify(result, null, 2));
console.log(failed.length ? `FAILED ${failed.map(([k]) => k).join(", ")}` : "ALL INTERACTION CHECKS PASSED");
await browser.close();
