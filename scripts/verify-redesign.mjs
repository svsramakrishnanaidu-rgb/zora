import { chromium } from "playwright";
import { qaEmail, qaPassword } from "./qa-login.mjs";
import fs from "node:fs";
import path from "node:path";

const BASE = "http://127.0.0.1:3102";
const outDir = "docs/redesign-screens";
fs.mkdirSync(outDir, { recursive: true });

const results = { routes: [], customization: {}, consoleErrors: [], overflow: {} };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1586, height: 992 } });
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(`${page.url()} :: ${msg.text()}`);
});
page.on("pageerror", (err) => errors.push(`${page.url()} :: ${err.message}`));

await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.locator('input[type="email"], input[name="email"]').first().fill(qaEmail);
await page.locator('input[type="password"]').first().fill(qaPassword);
await page.locator('button[type="submit"]').first().click();
await page.waitForTimeout(2000);
await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
await page.waitForTimeout(1800);

// 1. Nav links from the rendered sidebar.
const hrefs = await page.locator('aside a[href^="/"]').evaluateAll((links) =>
  [...new Set(links.map((link) => link.getAttribute("href")))].filter((href) => href && !href.startsWith("/learn/") && !href.startsWith("/practice/")),
);
for (const href of hrefs) {
  const response = await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded" }).catch(() => null);
  await page.waitForTimeout(350);
  results.routes.push({ href, status: response?.status() ?? 0, finalUrl: page.url().replace(BASE, "") });
}

// 2. Profile customization: preset banner save, custom avatar upload, persistence, invalid upload, restore.
await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await page.getByLabel("Edit profile banner and avatar").click();
await page.waitForTimeout(400);
await page.getByRole("tab", { name: /Profile banner/i }).click();
await page.waitForTimeout(300);
await page.getByRole("button", { name: /Twilight/i }).click();
const setRange = async (index, value) => {
  await page.locator('input[type="range"]').nth(index).evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, String(value));
};
await setRange(0, 35);
await setRange(2, 1.4);
await setRange(3, 0.5);
await page.waitForTimeout(200);
await page.getByRole("button", { name: /Save changes/i }).click();
await page.waitForTimeout(1200);
const afterBanner = await page.evaluate(async () => (await fetch("/api/profile/customization", { cache: "no-store" })).json());
results.customization.twilightSaved = afterBanner.config?.bannerSource === "twilight";
results.customization.bannerCropSaved = afterBanner.config?.bannerCrop?.x === 35 && afterBanner.config?.bannerCrop?.zoom === 1.4 && afterBanner.config?.bannerOverlay === 0.5 ? true : { crop: afterBanner.config?.bannerCrop, overlay: afterBanner.config?.bannerOverlay };
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1200);
results.customization.twilightReloadSrc = await page.locator('section[aria-labelledby="hunter-profile-heading"] img[alt="Hunter profile banner"]').getAttribute("src");

await page.getByLabel("Edit profile banner and avatar").click();
await page.waitForTimeout(400);
await page.locator('input[aria-label="Upload profile picture"]').setInputFiles(path.resolve("public/assets/zora/Avatars/hunter-avatar.png"));
await page.waitForTimeout(500);
await setRange(0, 42);
await setRange(2, 1.5);
await page.waitForTimeout(200);
await page.screenshot({ path: `${outDir}/customizer-avatar-upload.png` });
await page.getByRole("button", { name: /Save changes/i }).click();
await page.waitForTimeout(2200);
const afterAvatar = await page.evaluate(async () => (await fetch("/api/profile/customization", { cache: "no-store" })).json());
results.customization.avatarUploaded = afterAvatar.config?.avatarSource === "custom" && Boolean(afterAvatar.config?.avatarVersion);
results.customization.avatarCropSaved = afterAvatar.config?.avatarCrop?.x === 42 && afterAvatar.config?.avatarCrop?.zoom === 1.5 ? true : afterAvatar.config?.avatarCrop;
if (results.customization.avatarUploaded) {
  const media = await page.evaluate(async () => {
    const res = await fetch(`/api/profile/media/${encodeURIComponent((await (await fetch("/api/profile/customization")).json()).userId)}/avatar`, { cache: "no-store" });
    return { status: res.status, type: res.headers.get("content-type"), size: (await res.arrayBuffer()).byteLength };
  });
  results.customization.media = media;
}
await page.screenshot({ path: `${outDir}/dashboard-customized.png` });

// Reload in a separate authenticated context to prove account persistence.
const context2 = await browser.newContext({ viewport: { width: 1586, height: 992 }, storageState: await context.storageState() });
const page2 = await context2.newPage();
await page2.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
await page2.waitForTimeout(1800);
results.customization.persistedAvatarSrc = await page2.locator('header img[alt*="profile picture"]').first().getAttribute("src").catch(() => null);
results.customization.persistedBannerSrc = await page2.locator('section[aria-labelledby="hunter-profile-heading"] img[alt="Hunter profile banner"]').getAttribute("src").catch(() => null);
await context2.close();

// Invalid content upload is rejected server-side.
const invalid = await page.evaluate(async () => {
  const form = new FormData();
  form.set("kind", "avatar");
  form.set("file", new File([new Uint8Array([1, 2, 3, 4, 5])], "fake.png", { type: "image/png" }));
  const res = await fetch("/api/profile/media", { method: "POST", body: form });
  return { status: res.status, body: await res.json().catch(() => ({})) };
});
results.customization.invalidUpload = invalid;

// Restore defaults through the UI and confirm the account is back to presets.
await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await page.getByLabel("Edit profile banner and avatar").click();
await page.waitForTimeout(400);
await page.getByRole("button", { name: /Restore defaults/i }).click();
await page.getByRole("button", { name: /Save changes/i }).click();
await page.waitForTimeout(1500);
const restored = await page.evaluate(async () => (await fetch("/api/profile/customization", { cache: "no-store" })).json());
results.customization.restoredDefaults =
  restored.config?.bannerSource === "hunter" && restored.config?.avatarSource === "default" && restored.config?.bannerCrop?.x === 50 && restored.config?.avatarCrop?.zoom === 1 && restored.config?.bannerOverlay === 0.72;

// 3. Responsive overflow checks.
const viewports = [
  [360, 800],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1366, 768],
  [1586, 992],
  [1920, 1080],
];
for (const [width, height] of viewports) {
  await page.setViewportSize({ width, height });
  const key = `${width}x${height}`;
  results.overflow[key] = {};
  for (const route of ["/dashboard", "/learn", "/practice", "/rpg", "/profile", "/settings", "/studio"]) {
    await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(700);
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    }));
    results.overflow[key][route] = metrics.overflow;
  }
  if (width === 1024 || width === 768) {
    await page.goto(`${BASE}/dashboard`, { waitUntil: "networkidle" });
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${outDir}/dashboard-${width}x${height}.png` });
  }
}

results.consoleErrors = [...new Set(errors)].slice(0, 25);
console.log(JSON.stringify(results, null, 2));
fs.writeFileSync(`${outDir}/verification-results.json`, JSON.stringify(results, null, 2));
await browser.close();
