/**
 * Route audit for the production server.
 *
 * For each route it records: HTTP status, TTFB, HTML size, first load JS from
 * the build manifest, console errors, failed requests, and laboratory Core Web
 * Vitals (LCP, CLS, FCP, TTFB, TBT) sampled with PerformanceObserver in one
 * Chromium build.
 *
 * Usage: bun tests/integration/audit-routes.ts [--base=http://127.0.0.1:3000] [--vitals=/,/quests]
 * Writes docs/route-audit.json and docs/route-audit.md.
 */
import { chromium, type Page } from "playwright";
import { saveArtifact } from "../../scripts/save-artifact.mjs";
import { readFile } from "node:fs/promises";
import path from "node:path";

const args = new Map(process.argv.slice(2).map((item) => {
  const [key, ...rest] = item.replace(/^--/, "").split("=");
  return [key, rest.join("=") || "true"];
}));

const BASE = args.get("base") ?? "http://127.0.0.1:3000";
const VITALS_ROUTES = (args.get("vitals") ?? "/,/dashboard,/quests,/studio,/mentor,/lesson/1,/rpg").split(",");

const ROUTES = [
  "/",
  "/dashboard",
  "/roadmap",
  "/quests",
  "/lobby",
  "/studio",
  "/lab",
  "/rpg",
  "/story",
  "/boss",
  "/arena",
  "/company",
  "/internet-lab",
  "/teach-zeo",
  "/mentor",
  "/achievements",
  "/skill-tree",
  "/analytics",
  "/twin",
  "/planner",
  "/mistake-dungeon",
  "/community",
  "/guilds",
  "/leaderboard",
  "/interview",
  "/career",
  "/project-generator",
  "/bookmarks",
  "/curriculum",
  "/help",
  "/account",
  // Added in Task 12 and checked here too.
  "/downloads",
  "/settings/performance",
  "/settings/memory",
  "/admin/performance",
  "/lesson/1",
  "/privacy",
  "/terms",
];

type RouteResult = {
  path: string;
  status: number;
  ttfbMs: number;
  htmlKb: number;
  firstLoadKb: number | null;
  consoleErrors: number;
  failedRequests: number;
  consoleMessages: string[];
  finalUrl: string;
  signedIn: boolean;
};

type Vitals = { lcp: number; cls: number; ttfb: number; fcp: number; tbt: number; samples: number };

function kb(bytes: number): number {
  return Math.round((bytes / 1024) * 10) / 10;
}

async function firstLoadSizes(): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  try {
    const manifest = JSON.parse(await readFile(path.join(process.cwd(), ".next", "app-build-manifest.json"), "utf8")) as {
      pages: Record<string, string[]>;
    };
    const cache = new Map<string, number>();
    for (const [route, files] of Object.entries(manifest.pages)) {
      let total = 0;
      for (const file of files) {
        let size = cache.get(file);
        if (size === undefined) {
          try {
            size = (await readFile(path.join(process.cwd(), ".next", file))).byteLength;
          } catch {
            size = 0;
          }
          cache.set(file, size);
        }
        total += size;
      }
      out.set(route, kb(total));
    }
  } catch {
    /* no build manifest: sizes stay null */
  }
  return out;
}

function lookupSize(sizes: Map<string, number>, route: string): number | null {
  const key = route === "/" ? "/page" : `${route}/page`;
  if (sizes.has(key)) return sizes.get(key) ?? null;
  for (const [manifestRoute, size] of sizes) {
    if (manifestRoute === `${route}/page` || manifestRoute === route) return size;
  }
  return null;
}

async function collect(page: Page): Promise<Vitals> {
  return page.evaluate(
    () =>
      new Promise<Vitals>((resolve) => {
        const data = { lcp: 0, cls: 0, ttfb: 0, fcp: 0, tbt: 0, samples: 0 };
        const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
        if (nav) data.ttfb = Math.round(nav.responseStart);
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.name === "first-contentful-paint") data.fcp = Math.round(entry.startTime);
              if (entry.entryType === "largest-contentful-paint") data.lcp = Math.round(entry.startTime);
              if (entry.entryType === "layout-shift" && !(entry as unknown as { hadRecentInput: boolean }).hadRecentInput) {
                data.cls += (entry as unknown as { value: number }).value;
              }
              if (entry.entryType === "longtask") data.tbt += Math.max(0, Math.round(entry.duration - 50));
            }
          }).observe({ type: "largest-contentful-paint", buffered: true });
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.entryType === "layout-shift" && !(entry as unknown as { hadRecentInput: boolean }).hadRecentInput) {
                data.cls += (entry as unknown as { value: number }).value;
              }
              if (entry.entryType === "longtask") data.tbt += Math.max(0, Math.round(entry.duration - 50));
            }
          }).observe({ type: "layout-shift", buffered: true });
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) data.tbt += Math.max(0, Math.round(entry.duration - 50));
          }).observe({ type: "longtask", buffered: true });
        } catch {
          /* older engine: some observers are missing */
        }
        setTimeout(() => {
          data.cls = Math.round(data.cls * 1000) / 1000;
          data.samples = 1;
          resolve(data);
        }, 2600);
      }),
  );
}

async function main() {
  const sizes = await firstLoadSizes();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const results: RouteResult[] = [];
  const vitals: Record<string, Vitals> = {};

  for (const route of ROUTES) {
    const page = await context.newPage();
    const errors: string[] = [];
    let failed = 0;
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text().slice(0, 240));
    });
    page.on("pageerror", (error) => errors.push(String(error).slice(0, 240)));
    page.on("requestfailed", (request) => {
      if (!request.url().includes("favicon")) failed += 1;
    });

    const started = Date.now();
    const response = await fetch(`${BASE}${route}`, { redirect: "manual" });
    const ttfbMs = Date.now() - started;
    const htmlKb = kb((await response.arrayBuffer()).byteLength);

    let consoleErrors = errors.length;
    let failedRequests = failed;
    let finalUrl = `${BASE}${route}`;
    try {
      const nav = await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForTimeout(1500);
      consoleErrors = Math.max(consoleErrors, errors.length);
      failedRequests = Math.max(failedRequests, failed);
      finalUrl = page.url();
      if (VITALS_ROUTES.includes(route)) {
        vitals[route] = await collect(page);
      }
      if (!nav) consoleErrors += 1;
    } catch (error) {
      errors.push(`navigation: ${error instanceof Error ? error.message : "failed"}`);
      consoleErrors += 1;
    } finally {
      await page.close();
    }

    results.push({
      path: route,
      status: response.status,
      ttfbMs,
      htmlKb,
      firstLoadKb: lookupSize(sizes, route),
      consoleErrors,
      failedRequests,
      consoleMessages: [...new Set(errors)].slice(0, 6),
      finalUrl: finalUrl.replace(BASE, ""),
      signedIn: false,
    });
    process.stdout.write(`${route} → ${response.status} ${ttfbMs} ms, console ${consoleErrors}, network ${failedRequests}\n`);
  }

  await browser.close();

  const payload = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE,
    chromium: browser.version?.() ?? "unknown",
    note: "Laboratory samples from one machine and one Chromium build. Not field data.",
    routes: results,
    vitals,
  };
  await saveArtifact(path.join(process.cwd(), "docs", "route-audit.json"), JSON.stringify(payload, null, 2));

  const lines = [
    "# ZORA route audit",
    "",
    `Generated: ${payload.generatedAt}`,
    `Base URL: ${BASE}`,
    "",
    "| Route | Status | TTFB | HTML | First load JS | Console errors | Failed requests |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...results.map(
      (row) =>
        `| \`${row.path}\` | ${row.status} | ${row.ttfbMs} ms | ${row.htmlKb} kB | ${row.firstLoadKb === null ? "—" : `${row.firstLoadKb} kB`} | ${row.consoleErrors} | ${row.failedRequests} |`,
    ),
    "",
    "## Laboratory Core Web Vitals",
    "",
    "| Route | LCP | CLS | FCP | TTFB | TBT |",
    "| --- | --- | --- | --- | --- | --- |",
    ...Object.entries(vitals).map(
      ([route, value]) => `| \`${route}\` | ${value.lcp} ms | ${value.cls} | ${value.fcp} ms | ${value.ttfb} ms | ${value.tbt} ms |`,
    ),
    "",
    "LCP, CLS, FCP and TBT come from PerformanceObserver inside Chromium. They are laboratory values, not field measurements.",
  ];
  // Only static labels, local routes and numeric metrics belong in Markdown.
  const markdown = lines.join("\n").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  await saveArtifact(path.join(process.cwd(), "docs", "route-audit.md"), markdown);

  const bad = results.filter((row) => row.status >= 400 || row.consoleErrors > 0);
  console.log(`\n${results.length} routes checked. Problems: ${bad.length}`);
  for (const row of bad) console.log(`  ${row.path} status ${row.status}, console ${row.consoleErrors}`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
