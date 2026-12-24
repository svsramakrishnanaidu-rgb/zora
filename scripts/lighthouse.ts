/**
 * Runs Lighthouse against the production server with the installed Chrome.
 * Three runs per route, then reports the median.
 *
 * Usage: bun scripts/lighthouse.ts [--base=http://127.0.0.1:3000] [--routes=/,/dashboard,/mentor] [--formFactor=desktop|mobile]
 * Writes docs/lighthouse.json/md (desktop) or docs/lighthouse-mobile.json/md (mobile).
 */
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { existsSync } from "node:fs";

const args = new Map(process.argv.slice(2).map((item) => {
  const [key, ...rest] = item.replace(/^--/, "").split("=");
  return [key, rest.join("=") || "true"];
}));
const BASE = args.get("base") ?? "http://127.0.0.1:3000";
const ROUTES = (args.get("routes") ?? "/,/dashboard,/mentor,/quests,/studio").split(",");
const RUNS = Number(args.get("runs") ?? 3);
const FORM_FACTOR = args.get("formFactor") === "mobile" ? "mobile" : "desktop";
const OUT_NAME = FORM_FACTOR === "mobile" ? "lighthouse-mobile" : "lighthouse";
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";

type Run = { performance: number; accessibility: number; bestPractices: number; seo: number; lcp: number; cls: number; tbt: number; fcp: number; si: number; ttfb: number };

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

async function runOne(url: string): Promise<Run> {
  const lighthouse = (await import("lighthouse")).default;
  const chromeLauncher = await import("chrome-launcher");
  const chrome = await chromeLauncher.launch({
    chromePath: existsSync(CHROME) ? CHROME : undefined,
    chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu"],
  });
  try {
    const result = await lighthouse(url, {
      port: chrome.port,
      output: "json",
      logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      ...(FORM_FACTOR === "mobile"
        ? {
            formFactor: "mobile" as const,
            screenEmulation: { disabled: false, mobile: true, width: 412, height: 823, deviceScaleFactor: 1.75 },
          }
        : {
            formFactor: "desktop" as const,
            screenEmulation: { disabled: true, mobile: false, width: 1366, height: 900, deviceScaleFactor: 1 },
          }),
    });
    if (!result) throw new Error("lighthouse returned no result");
    const categories = result.lhr.categories;
    const audits = result.lhr.audits;
    if (categories.performance?.score == null) {
      throw new Error("lighthouse returned no performance score");
    }
    return {
      performance: Math.round((categories.performance?.score ?? 0) * 100),
      accessibility: Math.round((categories.accessibility?.score ?? 0) * 100),
      bestPractices: Math.round((categories["best-practices"]?.score ?? 0) * 100),
      seo: Math.round((categories.seo?.score ?? 0) * 100),
      lcp: Math.round(audits["largest-contentful-paint"]?.numericValue ?? 0),
      cls: Math.round((audits["cumulative-layout-shift"]?.numericValue ?? 0) * 1000) / 1000,
      tbt: Math.round(audits["total-blocking-time"]?.numericValue ?? 0),
      fcp: Math.round(audits["first-contentful-paint"]?.numericValue ?? 0),
      si: Math.round(audits["speed-index"]?.numericValue ?? 0),
      ttfb: Math.round(audits["server-response-time"]?.numericValue ?? 0),
    };
  } finally {
    await chrome.kill();
  }
}

async function main() {
  const output: Record<string, { runs: Run[]; median: Run }> = {};
  for (const route of ROUTES) {
    const runs: Run[] = [];
    for (let attempt = 0; attempt < RUNS; attempt += 1) {
      try {
        const run = await runOne(`${BASE}${route}`);
        runs.push(run);
        console.log(`${route} run ${attempt + 1}: performance ${run.performance}, a11y ${run.accessibility}, LCP ${run.lcp} ms, CLS ${run.cls}, TBT ${run.tbt} ms`);
      } catch (error) {
        console.error(`${route} run ${attempt + 1} failed:`, error instanceof Error ? error.message : error);
      }
    }
    if (runs.length === 0) continue;
    const medianRun: Run = {
      performance: median(runs.map((run) => run.performance)),
      accessibility: median(runs.map((run) => run.accessibility)),
      bestPractices: median(runs.map((run) => run.bestPractices)),
      seo: median(runs.map((run) => run.seo)),
      lcp: median(runs.map((run) => run.lcp)),
      cls: Math.round(median(runs.map((run) => run.cls)) * 1000) / 1000,
      tbt: median(runs.map((run) => run.tbt)),
      fcp: median(runs.map((run) => run.fcp)),
      si: median(runs.map((run) => run.si)),
      ttfb: median(runs.map((run) => run.ttfb)),
    };
    output[route] = { runs, median: medianRun };
    console.log(`${route} median:`, medianRun);
  }

  await writeFile(path.join(process.cwd(), "docs", `${OUT_NAME}.json`), JSON.stringify({ generatedAt: new Date().toISOString(), baseUrl: BASE, formFactor: FORM_FACTOR, runs: RUNS, output }, null, 2));
  const md = [
    "# Lighthouse results",
    "",
    `Generated: ${new Date().toISOString()}`,
    `Base: ${BASE} · ${FORM_FACTOR} emulation · ${RUNS} runs per route, median shown`,
    "",
    "| Route | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...Object.entries(output).map(
      ([route, value]) =>
        `| \`${route}\` | ${value.median.performance} | ${value.median.accessibility} | ${value.median.bestPractices} | ${value.median.seo} | ${value.median.lcp} ms | ${value.median.cls} | ${value.median.tbt} ms |`,
    ),
    "",
    "These are laboratory results from one machine. They are not field data, and INP is not measured by Lighthouse in this setup.",
  ].join("\n");
  await writeFile(path.join(process.cwd(), "docs", `${OUT_NAME}.md`), md);
  console.log(`Wrote docs/${OUT_NAME}.md`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
