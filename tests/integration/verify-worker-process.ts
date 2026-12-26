/**
 * Verifies the standalone background worker process on a disposable PGlite
 * TCP database: starts the database, queues a real job, runs the worker, and
 * checks that the job is marked done.
 * Run: bun tests/integration/verify-worker-process.ts
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import postgres from "postgres";

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail)}`);
}

function waitFor(child: ChildProcess, pattern: RegExp, timeoutMs: number, label: string): Promise<string> {
  let output = "";
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out. Output:\n${output}`)), timeoutMs);
    const onData = (chunk: Buffer) => {
      output += chunk.toString();
      if (pattern.test(output)) {
        clearTimeout(timer);
        resolve(output);
      }
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.once("exit", (code) => {
      if (!pattern.test(output)) {
        clearTimeout(timer);
        reject(new Error(`${label} exited with code ${code}. Output:\n${output}`));
      }
    });
  });
}

function stopChild(child: ChildProcess | undefined) {
  if (!child || child.exitCode !== null) return;
  child.kill("SIGTERM");
  const timer = setTimeout(() => {
    if (child.exitCode === null) child.kill("SIGKILL");
  }, 3000);
  timer.unref?.();
}

async function waitExit(child: ChildProcess | undefined, timeoutMs = 5000) {
  if (!child || child.exitCode !== null) return;
  await Promise.race([
    new Promise<void>((resolve) => child.once("exit", () => resolve())),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

async function main() {
  const dir = await mkdtemp(path.join(tmpdir(), "zora-worker-"));
  const port = 55000 + Math.floor(Math.random() * 500);
  let dbProc: ChildProcess | undefined;
  let workerProc: ChildProcess | undefined;
  let sql: ReturnType<typeof postgres> | undefined;
  try {
    dbProc = spawn(process.execPath, ["scripts/dev-db.ts"], {
      cwd: process.cwd(),
      env: { ...process.env, LOCAL_DB_DIR: dir, LOCAL_DB_PORT: String(port) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const startup = await waitFor(dbProc, /PGlite listening on/, 30_000, "dev-db");
    check("fresh local database applies migration 0008", /applied 0008_background_jobs\.sql/.test(startup), startup.slice(-500));

    const databaseUrl = `postgres://postgres@127.0.0.1:${port}/postgres`;
    sql = postgres(databaseUrl, { max: 1, connect_timeout: 10 });
    const inserted = await sql`
      insert into background_jobs (kind, payload, status)
      values ('last_seen', ${JSON.stringify({ userId: "00000000-0000-0000-0000-000000000000", at: new Date().toISOString() })}::jsonb, 'queued')
      returning id
    `;
    const jobId = inserted[0].id as string;
    await sql.end({ timeout: 5 });
    sql = undefined;

    workerProc = spawn(process.execPath, ["services/worker/worker.ts"], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        WORKER_POLL_MS: "100",
        WORKER_BATCH: "1",
        WORKER_TIMEOUT_MS: "5000",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const workerLog = await waitFor(workerProc, /"completed":1/, 20_000, "worker process");
    check("worker claims and completes the queued job", /"claimed":1/.test(workerLog) && /"completed":1/.test(workerLog), workerLog.slice(-500));
    stopChild(workerProc);
    await waitExit(workerProc);

    sql = postgres(databaseUrl, { max: 1, connect_timeout: 10 });
    const rows = await sql`select status, locked_by, attempts from background_jobs where id = ${jobId}`;
    check("job row is done after processing", rows[0]?.status === "done" && rows[0]?.attempts === 1, rows[0]);
    await sql.end({ timeout: 5 });
    sql = undefined;
  } finally {
    stopChild(workerProc);
    await waitExit(workerProc);
    if (sql) await sql.end({ timeout: 2 }).catch(() => undefined);
    stopChild(dbProc);
    await waitExit(dbProc);
    await new Promise((resolve) => setTimeout(resolve, 300));
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }

  console.log(`verify-worker-process: ${passed} checks passed, ${failures.length} failed`);
  for (const item of failures) console.error("FAIL " + item);
  if (failures.length > 0) process.exitCode = 1;
  else console.log("OK verify-worker-process");
}

main().catch((error) => {
  console.error("verify-worker-process crashed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
