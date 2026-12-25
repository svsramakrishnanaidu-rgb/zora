import { NextResponse } from "next/server";
import { chromiumRuntimeKind, closeGradingBrowser, getGradingBrowser } from "@/services/execution/rebuilt/browser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Check = { ok: boolean; detail: string };

/**
 * Health check for the grading dependencies.
 * GET /api/health/grading         checks that binaries and modules exist.
 * GET /api/health/grading?deep=1  also launches Chromium and runs one query.
 * Returns 200 only when every dependency works.
 */
export async function GET(request: Request) {
  const deep = new URL(request.url).searchParams.get("deep") === "1";
  const checks: Record<string, Check> = {};

  const major = Number(process.versions.node.split(".")[0]);
  checks.node = {
    ok: major === 24 || major === 27,
    detail: `${process.version}${major === 24 || major === 27 ? "" : " (expected Node 24 LTS)"}`,
  };

  checks.bun = { ok: true, detail: "Not required; TypeScript uses an isolated WebAssembly runtime" };

  try {
    const ts = await import("typescript");
    checks.typescript = { ok: true, detail: `typescript ${ts.version}` };
  } catch {
    checks.typescript = { ok: false, detail: "typescript module could not load" };
  }

  try {
    const mod = (await import("quickjs-emscripten")) as { getQuickJS?: () => Promise<unknown> };
    if (typeof mod.getQuickJS !== "function") throw new Error("missing runtime");
    await mod.getQuickJS();
    checks.quickjs = { ok: true, detail: "QuickJS WebAssembly sandbox ready" };
  } catch {
    checks.quickjs = { ok: false, detail: "QuickJS WebAssembly sandbox could not load" };
  }

  try {
    const pglite = await import("@electric-sql/pglite");
    const db = new pglite.PGlite({ dataDir: "memory://" });
    await db.waitReady;
    const result = await db.query<{ ok: number }>("select 1 as ok");
    await db.close();
    checks.pglite = { ok: result.rows.length === 1, detail: "PostgreSQL WASM ready" };
  } catch {
    checks.pglite = { ok: false, detail: "PGlite could not start" };
  }

  try {
    const browser = await getGradingBrowser();
    const kind = chromiumRuntimeKind();
    let launched = false;
    if (deep) {
      const context = await browser.newContext({ javaScriptEnabled: false, serviceWorkers: "block" });
      await context.route("**/*", (route) => route.abort());
      const page = await context.newPage();
      await page.setContent("<html><body><p>ok</p></body></html>", { waitUntil: "load" });
      launched = (await page.textContent("p")) === "ok";
      await context.close();
    }
    checks.playwright = {
      ok: launched || !deep,
      detail: `${kind === "sparticuz" ? "bundled serverless chromium" : "playwright chromium"} launched${deep ? (launched ? ", page ok" : ", page failed") : ""}`,
    };
    if (!deep) await closeGradingBrowser();
  } catch (error) {
    const raw = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    const reason = raw.replace(/\s+/g, " ").trim().slice(0, 400);
    checks.playwright = {
      ok: false,
      detail: `${chromiumRuntimeKind() === "sparticuz" ? "bundled serverless chromium" : "playwright chromium"} launch failed: ${reason}`,
    };
  }

  const ok = Object.values(checks).every((check) => check.ok);
  return NextResponse.json(
    { ok, node: process.version, deep, checks },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
