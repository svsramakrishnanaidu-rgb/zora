import { chromium } from "playwright";
import { qaEmail, qaPassword } from "./qa-login.mjs";
import fs from "node:fs";

const out = "docs/redesign-screens";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1586, height: 992 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push(msg.text());
});
page.on("pageerror", (err) => consoleErrors.push(err.message));

await page.goto("http://127.0.0.1:3102/login", { waitUntil: "networkidle" });
const email = page.locator('input[type="email"], input[name="email"]').first();
if (await email.count()) {
  await email.fill(qaEmail);
  await page.locator('input[type="password"]').first().fill(qaPassword);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForTimeout(2500);
}
await page.goto("http://127.0.0.1:3102/dashboard", { waitUntil: "networkidle" });
await page.waitForTimeout(2600);
await page.getByRole("button", { name: "That is fine" }).click().catch(() => {});
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/dashboard-desktop.png`, fullPage: false });
await page.screenshot({ path: `${out}/dashboard-desktop-full.png`, fullPage: true });

for (const [name, path] of [
  ["learn", "/learn"],
  ["practice", "/practice"],
  ["character", "/rpg"],
  ["profile", "/profile"],
  ["roadmap", "/roadmap"],
  ["quests", "/quests"],
  ["arena", "/arena"],
  ["achievements", "/achievements"],
  ["playground", "/studio"],
  ["final-dungeon", "/final-dungeon"],
  ["settings", "/settings"],
]) {
  await page.goto(`http://127.0.0.1:3102${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/${name}-desktop.png`, fullPage: false });
}

await page.goto("http://127.0.0.1:3102/dashboard", { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.locator('button[aria-label="Open account menu"]').click().catch(() => {});
await page.waitForTimeout(300);
await page.getByRole("button", { name: /Customize profile/i }).click().catch(() => {});
await page.waitForTimeout(700);
await page.screenshot({ path: `${out}/customizer-desktop.png`, fullPage: false });

const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, storageState: await context.storageState() });
const mp = await mobile.newPage();
await mp.goto("http://127.0.0.1:3102/dashboard", { waitUntil: "networkidle" });
await mp.waitForTimeout(2600);
await mp.getByRole("button", { name: "That is fine" }).click().catch(() => {});
await mp.waitForTimeout(300);
await mp.screenshot({ path: `${out}/dashboard-mobile.png`, fullPage: false });
await mp.locator('button[aria-label="Open navigation menu"]').click().catch(() => {});
await mp.waitForTimeout(400);
await mp.screenshot({ path: `${out}/mobile-drawer.png`, fullPage: false });
await mobile.close();

console.log("screenshots done", consoleErrors.length ? `consoleErrors=${JSON.stringify(consoleErrors.slice(0, 8))}` : "consoleErrors=0");
await browser.close();
