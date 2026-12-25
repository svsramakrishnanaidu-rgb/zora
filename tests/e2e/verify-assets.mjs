import { chromium } from "playwright";
import { qaEmail, qaPassword } from "./qa-login.mjs";

const BASE = "http://127.0.0.1:3102";
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1586, height: 992 } });
const page = await context.newPage();
const assetResponses = new Map();
const failed = [];
page.on("response", (res) => {
  const url = res.url();
  if (url.includes("/assets/zora/")) assetResponses.set(url.split("/assets/zora/")[1].split("?")[0], res.status());
});
page.on("requestfailed", (req) => {
  if (req.url().includes("/assets/zora/")) failed.push(req.url());
});

await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.locator('input[type="email"], input[name="email"]').first().fill(qaEmail);
await page.locator('input[type="password"]').first().fill(qaPassword);
await page.locator('button[type="submit"]').first().click();
await page.waitForTimeout(1800);

const rendered = new Set();
const collect = async () => {
  const imgs = await page.evaluate(() =>
    [...document.querySelectorAll("img")].map((img) => ({ src: img.getAttribute("src") || "", ok: img.complete && img.naturalWidth > 0 })).filter((x) => x.src.includes("/assets/zora/")),
  );
  for (const img of imgs) {
    const name = img.src.split("/assets/zora/")[1].split("?")[0];
    if (img.ok && (assetResponses.get(name) ?? 200) < 400) rendered.add(name);
  }
};

await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
await page.waitForTimeout(1700);
await collect();
await page.setViewportSize({ width: 800, height: 992 });
await page.waitForTimeout(500);
await collect();
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(600);
await collect();
await page.setViewportSize({ width: 1586, height: 992 });

await page.goto(`${BASE}/rpg`, { waitUntil: "networkidle" });
await page.waitForTimeout(1400);
await collect();
await page.screenshot({ path: "docs/redesign-screens/character-all-ranks.png", fullPage: false });
await page.locator("section, main").first().evaluate((el) => el.scrollTo(0, 800)).catch(() => {});
await page.mouse.wheel(0, 750);
await page.waitForTimeout(500);
await collect();
await page.screenshot({ path: "docs/redesign-screens/character-ranks-lower.png", fullPage: false });

await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.getByLabel("Edit profile banner and avatar").click();
await page.waitForTimeout(500);
await collect();
await page.getByRole("tab", { name: /Profile banner/i }).click();
await page.waitForTimeout(400);
await collect();
await page.getByLabel("Close profile customization").click();
await page.waitForTimeout(300);
await page.evaluate(() => {
  window.dispatchEvent(new CustomEvent("zora:hunter-up", { detail: { previousLevel: 0, previousRank: "E", level: 10, rank: "D" } }));
});
await page.waitForTimeout(500);
await collect();
await page.getByRole("button", { name: "Skip animation" }).click().catch(() => {});
await page.waitForTimeout(200);

const expected = [
  "Brand/zora-logo.webp",
  "Brand/zora-mark.webp",
  "Banners/hunter-banner.webp",
  "Banners/twilight.webp",
  "Avatars/hunter-avatar.webp",
  "Mascot/professor-zora.webp",
  "Badges/Level-001-009-Rank-E.webp",
  "Badges/Level-010-019-Rank-D.webp",
  "Badges/Level-020-034-Rank-C.webp",
  "Badges/Level-035-049-Rank-B.webp",
  "Badges/Level-050-064-Rank-A.webp",
  "Badges/Level-065-079-Rank-S.webp",
  "Badges/080-089-Rank-SS.webp",
  "Badges/090-099-Rank-SSS.webp",
  "Badges/Level-100-Rank-MAX.webp",
  "Bonus/rank-a-crystal.webp",
];
const allAssets = [...assetResponses.keys()];
const missing = expected.filter((name) => !rendered.has(name) && !allAssets.some((a) => a.toLowerCase() === name.toLowerCase()));
const badStatus = [...assetResponses.entries()].filter(([, status]) => status >= 400);
console.log(JSON.stringify({ rendered: [...rendered].sort(), requested: allAssets.sort(), expected, missingFromExpectedList: missing, badStatus, failedRequests: failed.length }, null, 2));
await browser.close();
