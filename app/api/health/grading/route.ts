import { NextResponse } from "next/server";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    ok: major === 24,
    detail: `${process.version}${major === 24 ? "" : " (expected Node 24 LTS)"}`,
  };

  let bun: string | null = null;
  for (const cmd of [process.env.FREEBUFF_BUN, "bun"]) {
    if (!cmd) continue;
    try {
      const result = spawnSync(cmd, ["--version"], { timeout: 4000, windowsHide: true, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      if (result.status === 0 && result.stdout.trim()) {
        bun = `bun ${result.stdout.trim()}`;
        break;
      }
    } catch {
      /* try next candidate */
    }
  }
  checks.bun = { ok: Boolean(bun), detail: bun ?? "Bun executable not found" };

  try {
    const ts = await import("typescript");
    checks.typescript = { ok: true, detail: `typescript ${ts.version}` };
  } catch {
    checks.typescript = { ok: false, detail: "typescript module could not load" };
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
    const playwright = await import("playwright");
    const executable = playwright.chromium.executablePath();
    const exists = Boolean(executable) && existsSync(executable);
    let launched: boolean | null = null;
    if (deep || !exists) {
      try {
        const browser = await playwright.chromium.launch({ headless: true });
        await browser.close();
        launched = true;
      } catch {
        launched = false;
      }
    }
    checks.playwright = {
      ok: launched === null ? exists : launched,
      detail: `${exists ? "chromium binary present" : "chromium binary missing"}${launched === null ? "" : launched ? ", launch ok" : ", launch failed"}`,
    };
  } catch {
    checks.playwright = { ok: false, detail: "playwright module could not load" };
  }

  const ok = Object.values(checks).every((check) => check.ok);
  return NextResponse.json(
    { ok, node: process.version, deep, checks },
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
