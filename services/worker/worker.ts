/**
 * Dedicated background worker. Polls the durable background_jobs table with
 * FOR UPDATE SKIP LOCKED and runs handlers outside web request lifetimes.
 *
 * Usage: bun services/worker/worker.ts
 * Env: DATABASE_URL (required), WORKER_POLL_MS (default 1000),
 *      WORKER_BATCH (default 5), WORKER_TIMEOUT_MS (default 30000),
 *      WORKER_KINDS (optional comma list).
 */
import os from "node:os";
import crypto from "node:crypto";
import { recoverStaleJobs, runWorkerOnce } from "@/services/worker/jobs/queue";
import { jobHandlers } from "@/services/worker/jobs/handlers";
import { closeDb, dbConfigured } from "@/backend/db/index";

const workerId = `${os.hostname()}-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
const pollMs = Math.max(100, Number(process.env.WORKER_POLL_MS ?? 1000) || 1000);
const batch = Math.max(1, Math.min(50, Number(process.env.WORKER_BATCH ?? 5) || 5));
const timeoutMs = Math.max(1000, Number(process.env.WORKER_TIMEOUT_MS ?? 30_000) || 30_000);
const kinds = (process.env.WORKER_KINDS ?? "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

if (!dbConfigured()) {
  console.error("worker: DATABASE_URL is not set. The worker needs the application database.");
  process.exit(1);
}

let stopping = false;
let lastRecovery = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  console.log(`worker ${workerId} started (poll=${pollMs}ms batch=${batch} kinds=${kinds.join(",") || "all"})`);
  while (!stopping) {
    try {
      const now = Date.now();
      if (now - lastRecovery > 60_000) {
        lastRecovery = now;
        const recovered = await recoverStaleJobs();
        if (recovered > 0) console.log(`worker recovered ${recovered} stale job(s)`);
      }
      const result = await runWorkerOnce({ workerId, handlers: jobHandlers, limit: batch, timeoutMs, kinds: kinds.length ? kinds : undefined });
      if (result.claimed > 0) {
        console.log(JSON.stringify({ worker: workerId, ...result }));
      }
      if (result.claimed === 0) await sleep(pollMs);
    } catch (error) {
      console.error("worker loop error:", error instanceof Error ? error.message : error);
      await sleep(Math.min(10_000, pollMs * 2));
    }
  }
  await closeDb().catch(() => undefined);
  console.log(`worker ${workerId} stopped`);
}

const stop = () => {
  stopping = true;
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

main().catch((error) => {
  console.error("worker crashed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
