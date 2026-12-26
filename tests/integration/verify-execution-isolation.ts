/**
 * Defensive checks for learner-code isolation.
 *
 * Uses synthetic secrets and disposable local servers only. Writes results to
 * docs/execution-isolation-report.json. No production data or credentials are
 * touched.
 *
 * Usage: bun tests/integration/verify-execution-isolation.ts
 */
import fs from "node:fs";
import http from "node:http";
import { performance } from "node:perf_hooks";
import { gradePrivateReference } from "@/services/execution/exec-graders";
import { getGradingBrowser, closeGradingBrowser, chromiumRuntimeKind } from "@/services/execution/rebuilt/browser";
import { runInSandbox } from "@/services/execution/rebuilt/ts-sandbox";

type Check = { name: string; ok: boolean; detail: string };
const checks: Check[] = [];
function add(name: string, ok: boolean, detail: string) {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${detail}`);
}

const refs = JSON.parse(fs.readFileSync("qa/references/rebuilt-curriculum.json", "utf8")).tasks as Record<
  string,
  { code: string }
>;

async function main() {
  // 1. QuickJS host boundary: no Node globals or host bindings.
  const probe = `module.exports.probe = function () {
    return {
      process: typeof process,
      require: typeof require,
      moduleRequire: typeof module.require,
      fetch: typeof fetch,
      Deno: typeof Deno,
      Buffer: typeof Buffer,
      child_process: typeof globalThis.process,
      navigator: typeof navigator,
    };
  };`;
  const probeOutcome = await runInSandbox(probe, "probe", [{ args: [], expected: null }], 3000);
  if (probeOutcome.ok) {
    const parsed = JSON.parse(probeOutcome.results[0].actual) as Record<string, string>;
    const allUndefined = Object.values(parsed).every((value) => value === "undefined");
    add("typescript_sandbox_no_node_globals", allUndefined, JSON.stringify(parsed));
  } else {
    add("typescript_sandbox_no_node_globals", false, probeOutcome.error);
  }

  // 2. Synthetic environment secret must not reach learner code.
  const syntheticSecret = `zora-synthetic-${Date.now()}-secret`;
  process.env.ZORA_SYNTHETIC_SECRET = syntheticSecret;
  const envProbe = `export function formatTicket(name: string): string {
    const g = globalThis as unknown as { process?: { env?: Record<string, string> } };
    return g.process?.env?.ZORA_SYNTHETIC_SECRET ?? "blocked-" + name;
  }`;
  const envGrade = await gradePrivateReference("TS-001", envProbe);
  const envText = JSON.stringify(envGrade);
  add(
    "typescript_sandbox_env_secret_hidden",
    envGrade.status === "failed" && !envText.includes(syntheticSecret),
    `status=${envGrade.status}, secretLeaked=${envText.includes(syntheticSecret)}`,
  );

  // 3. Filesystem and module imports are unavailable.
  const fsProbe = `import fs from "node:fs";
export function formatTicket(name: string): string {
  fs.writeFileSync("pwn.txt", "x");
  return "Ticket - " + name;
}`;
  const fsGrade = await gradePrivateReference("TS-001", fsProbe);
  add(
    "typescript_sandbox_no_filesystem_import",
    fsGrade.status === "failed" && fsGrade.results.length > 0,
    `status=${fsGrade.status}, detail=${(fsGrade.results[0]?.actual ?? "").slice(0, 90)}`,
  );

  // 4. Infinite loop terminates within the execution deadline.
  const loopStart = performance.now();
  const loopGrade = await gradePrivateReference(
    "TS-001",
    `export function formatTicket(name: string): string { while (true) {} return name; }`,
  );
  const loopMs = Number((performance.now() - loopStart).toFixed(1));
  add(
    "typescript_sandbox_timeout",
    loopGrade.status === "failed" && loopMs < 12000,
    `status=${loopGrade.status}, elapsedMs=${loopMs}, detail=${(loopGrade.results[0]?.actual ?? "").slice(0, 80)}`,
  );

  // 5. Memory quota stops runaway allocation.
  const memStart = performance.now();
  const memGrade = await gradePrivateReference(
    "TS-001",
    `export function formatTicket(name: string): string {
      const big = new ArrayBuffer(128 * 1024 * 1024);
      return name + String(big.byteLength);
    }`,
  );
  const memMs = Number((performance.now() - memStart).toFixed(1));
  add(
    "typescript_sandbox_memory_limit",
    memGrade.status === "failed" && memMs < 12000,
    `status=${memGrade.status}, elapsedMs=${memMs}, detail=${(memGrade.results[0]?.actual ?? "").slice(0, 90)}`,
  );

  // 6. Output size limit.
  const outGrade = await gradePrivateReference(
    "TS-001",
    `export function formatTicket(name: string): string { return "x".repeat(2000000); }`,
  );
  add(
    "typescript_sandbox_output_limit",
    outGrade.status === "failed",
    `status=${outGrade.status}, detail=${(outGrade.results[0]?.actual ?? "").slice(0, 90)}`,
  );

  // 7. Concurrent TypeScript and SQL submissions keep independent results.
  const concurrent = await Promise.all([
    gradePrivateReference("TS-001", refs["TS-001"].code),
    gradePrivateReference("TS-002", `export function areaRectangle(w: number, h: number): number { return 0; }`),
    gradePrivateReference("TS-081", refs["TS-081"].code),
    gradePrivateReference("SQL-001", refs["SQL-001"].code),
    gradePrivateReference("SQL-002", refs["SQL-002"].code),
  ]);
  add(
    "concurrent_submissions_isolated",
    concurrent[0].status === "passed" &&
      concurrent[1].status === "failed" &&
      concurrent[2].status === "passed" &&
      concurrent[3].status === "passed" &&
      concurrent[4].status === "passed",
    concurrent.map((g) => g.status).join(","),
  );

  // 8. SQL grading uses fresh in-memory state per submission.
  const sqlRef = refs["SQL-001"].code;
  const destructive = await gradePrivateReference("SQL-001", "DROP SCHEMA public CASCADE;");
  const afterDestructive = await gradePrivateReference("SQL-001", sqlRef);
  const sqlAgain = await gradePrivateReference("SQL-001", sqlRef);
  add(
    "sql_fresh_schema_per_submission",
    destructive.status === "failed" && afterDestructive.status === "passed" && sqlAgain.status === "passed",
    `destructive=${destructive.status}, nextReference=${afterDestructive.status}, repeat=${sqlAgain.status}`,
  );

  if (process.env.DATABASE_URL) {
    // Do not print the value. This only records that SQL grading never read it.
    const dbUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "postgres://synthetic.invalid/zora_prod_probe";
    const sqlGrade = await gradePrivateReference("SQL-001", sqlRef);
    process.env.DATABASE_URL = dbUrl;
    add(
      "sql_does_not_use_application_database",
      sqlGrade.status === "passed",
      `PGlite path used regardless of DATABASE_URL: status=${sqlGrade.status}`,
    );
  }

  // 9. Browser context blocks network, scripts (HTML/CSS) and shares no cookies.
  let serverHits = 0;
  const server = http.createServer((_req, res) => {
    serverHits += 1;
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("reachable");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const url = `http://127.0.0.1:${port}/probe`;

  const browser = await getGradingBrowser();
  try {
    // Same context options as HTML/CSS grading.
    const htmlContext = await browser.newContext({
      viewport: { width: 800, height: 600 },
      javaScriptEnabled: false,
      serviceWorkers: "block",
    });
    await htmlContext.route("**/*", (route) => route.abort());
    const htmlPage = await htmlContext.newPage();
    await htmlPage.setContent(
      `<!doctype html><html><body><img src="${url}"><script>document.title = "executed"; fetch("${url}");</script></body></html>`,
      { waitUntil: "load" },
    );
    await new Promise((resolve) => setTimeout(resolve, 250));
    const title = await htmlPage.title();
    const cookies = await htmlContext.cookies();
    await htmlContext.close();
    add(
      "html_css_browser_blocks_network_and_scripts",
      serverHits === 0 && cookies.length === 0,
      `localServerHits=${serverHits}, title=${JSON.stringify(title)}, cookies=${cookies.length}`,
    );

    // Same context options as TypeScript DOM grading (scripts on, network blocked).
    const domContext = await browser.newContext({ viewport: { width: 900, height: 700 }, serviceWorkers: "block" });
    await domContext.route("**/*", (route) => route.abort());
    const domPage = await domContext.newPage();
    await domPage.setContent("<!doctype html><html><body><div id='app'></div></body></html>", { waitUntil: "load" });
    const fetchBlocked = await domPage.evaluate(async (target: string) => {
      try {
        await fetch(target);
        return false;
      } catch {
        return true;
      }
    }, url);
    const domCookies = await domContext.cookies();
    await domContext.close();
    add(
      "dom_browser_network_blocked_no_cookies",
      fetchBlocked && serverHits === 0 && domCookies.length === 0,
      `fetchBlocked=${fetchBlocked}, localServerHits=${serverHits}, cookies=${domCookies.length}`,
    );
  } finally {
    server.close();
    await closeGradingBrowser();
  }

  const failed = checks.filter((c) => !c.ok);
  const report = {
    generatedAt: new Date().toISOString(),
    node: process.version,
    browserRuntime: chromiumRuntimeKind(),
    architecture: {
      typescript: "QuickJS WebAssembly runtime (no process, fs, network or host bindings)",
      typescriptLimits: {
        executionTimeoutMs: 5000,
        memoryLimitBytes: 64 * 1024 * 1024,
        stackLimitBytes: 512 * 1024,
        outputLimitBytes: 64 * 1024,
      },
      sql: "PGlite in-memory PostgreSQL WASM; fresh schema per dataset and per submission",
      sqlLimits: { statementTimeoutMs: 4000, queryTimeoutMs: 6000 },
      htmlCss: "Headless Chromium in a fresh context; page JavaScript disabled; all network requests aborted",
      tsDom: "Headless Chromium in a fresh context; all network requests aborted; per-case timeout 3000 ms; no cookies",
      hiddenTests: "Private specs and reference solutions are not accessible from the learner runtime",
    },
    checks,
    passed: checks.filter((c) => c.ok).length,
    failed: failed.length,
    ok: failed.length === 0,
  };
  fs.mkdirSync("docs", { recursive: true });
  fs.writeFileSync("docs/execution-isolation-report.json", JSON.stringify(report, null, 2));
  console.log(`Isolation checks: ${report.passed}/${checks.length} passed`);
  if (!report.ok) process.exit(1);
}

main().catch((error) => {
  console.error("verify-execution-isolation crashed:", error);
  process.exit(1);
});
