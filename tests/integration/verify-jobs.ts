/**
 * Verifies the durable background job queue on a disposable PGlite database:
 * enqueue, dedupe, SKIP LOCKED claims, retry backoff, dead letter, worker
 * execution, stale recovery and RLS enabled.
 * Run: bun tests/integration/verify-jobs.ts
 */
import { readdir, readFile, rm } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail)}`);
}

const dir = `./.tmp-jobs-${Date.now()}`;

async function main() {
  const files = (await readdir("database/migrations")).filter((file) => file.endsWith(".sql")).sort();
  const sql = (await Promise.all(files.map((file) => readFile(`database/migrations/${file}`, "utf8")))).join("\n");
  const seed = new PGlite(dir);
  await seed.exec("CREATE SCHEMA IF NOT EXISTS drizzle");
  await seed.exec(sql);
  const rls = await seed.query<{ relrowsecurity: boolean }>(
    "select relrowsecurity from pg_class where relname = 'background_jobs'",
  );
  check("background_jobs has RLS enabled", rls.rows[0]?.relrowsecurity === true, rls.rows);
  await seed.close();

  process.env.DATABASE_URL = `pglite:${dir}`;
  process.env.ZORA_QUEUE_ENABLED = "1";
  const queue = await import("@/services/worker/jobs/queue");
  const dbModule = await import("@/backend/db/index");
  const schema = await import("@/database/schema");
  const { eq } = await import("drizzle-orm");

  const first = await queue.enqueueJob("demo", { n: 1 });
  check("enqueue inserts a queued job", Boolean(first.id) && !first.deduped, first);
  const dup = await queue.enqueueJob("demo", { n: 2 }, { dedupeKey: "same" });
  const dup2 = await queue.enqueueJob("demo", { n: 3 }, { dedupeKey: "same" });
  check("dedupe key updates one queued job instead of duplicating", dup.id === dup2.id && dup2.deduped, { dup, dup2 });
  const otherKey = await queue.enqueueJob("demo", { n: 4 }, { dedupeKey: "other" });
  const counts = await queue.queueSnapshot();
  check("queue snapshot counts queued jobs", counts.counts.queued === 3, counts);

  const claimed = await queue.claimJobs("worker-a", 10);
  const ids = claimed.map((job) => job.id);
  check("claim locks ready jobs and increments attempts", claimed.length === 3 && claimed.every((job) => job.status === "running" && job.attempts === 1), claimed.map((job) => job.attempts));
  const noneLeft = await queue.claimJobs("worker-b", 10);
  check("second worker cannot claim the same jobs", noneLeft.length === 0, noneLeft.length);

  await queue.completeJob(claimed[0].id);
  const doneCounts = await queue.queueSnapshot();
  check("complete moves job to done", doneCounts.counts.done === 1 && doneCounts.counts.running === 2, doneCounts);
  await queue.completeJob(claimed[1].id);
  await queue.completeJob(claimed[2].id);

  // Concurrent workers receive distinct jobs.
  const extra1 = await queue.enqueueJob("demo", { n: 5 });
  const extra2 = await queue.enqueueJob("demo", { n: 6 });
  const [claimA, claimB] = await Promise.all([queue.claimJobs("worker-a", 1), queue.claimJobs("worker-b", 1)]);
  check("concurrent claims use SKIP LOCKED without overlap", claimA.length === 1 && claimB.length === 1 && claimA[0].id !== claimB[0].id, [claimA.map((j) => j.id), claimB.map((j) => j.id)]);
  await queue.completeJob(claimA[0].id);
  await queue.completeJob(claimB[0].id);

  // Retry with backoff and dead letter.
  const retryJobId = (await queue.enqueueJob("demo", { n: 7 }, { maxAttempts: 2 })).id as string;
  const [retryJob] = await queue.claimJobs("worker-a", 1);
  check("claimed retry job matches", retryJob.id === retryJobId && retryJob.attempts === 1, retryJob.id);
  await queue.failJob(retryJob, new Error("first failure"));
  const afterFail = await queue.queueSnapshot();
  check("failed job returns to queued for retry", afterFail.counts.queued === 1 && (afterFail.counts.running ?? 0) === 0 && afterFail.counts.done === 5, afterFail);
  const notReady = await queue.claimJobs("worker-a", 10);
  check("retry delay prevents immediate reclaim", notReady.length === 0, notReady.length);
  const db = dbModule.getDb();
  if (!db) throw new Error("db_not_configured");
  await db.update(schema.backgroundJobs).set({ runAt: new Date(Date.now() - 1000) }).where(eq(schema.backgroundJobs.id, retryJobId));
  const [retryAgain] = await queue.claimJobs("worker-a", 1);
  check("retried job reclaims with attempt 2", retryAgain.id === retryJobId && retryAgain.attempts === 2, retryAgain.attempts);
  await queue.failJob(retryAgain, new Error("second failure"));
  const deadRow = await db.select().from(schema.backgroundJobs).where(eq(schema.backgroundJobs.id, retryJobId));
  check("job goes to dead letter after max attempts", deadRow[0]?.status === "dead" && deadRow[0]?.lastError === "second failure", deadRow[0]);

  // Worker execution paths.
  const okId = (await queue.enqueueJob("ok_kind", { value: 1 })).id as string;
  const badId = (await queue.enqueueJob("bad_kind", {})).id as string;
  const unknownId = (await queue.enqueueJob("missing_kind", {})).id as string;
  let handlerPayload: unknown = null;
  const run = await queue.runWorkerOnce({
    workerId: "worker-test",
    handlers: {
      ok_kind: async (payload) => {
        handlerPayload = payload;
      },
      bad_kind: async () => {
        throw new Error("handler failed");
      },
    },
    limit: 10,
  });
  check("worker runs handlers and reports counts", run.completed === 1 && run.failed === 2 && run.unknownKind === 1, run);
  check("worker passes job payload to handler", (handlerPayload as { value?: number } | null)?.value === 1, handlerPayload);
  const rowsAfter = await db.select().from(schema.backgroundJobs);
  const okRow = rowsAfter.find((row) => row.id === okId);
  const badRow = rowsAfter.find((row) => row.id === badId);
  const unknownRow = rowsAfter.find((row) => row.id === unknownId);
  check("successful job marked done", okRow?.status === "done", okRow?.status);
  check("failing job requeued with last_error", badRow?.status === "queued" && badRow?.lastError === "handler failed", badRow);
  check("unknown kind goes to dead letter", unknownRow?.status === "dead" && Boolean(unknownRow?.lastError?.startsWith("unknown_job_kind")), unknownRow);

  // Stale worker recovery.
  await queue.enqueueJob("stale_kind", {}, { maxAttempts: 3 });
  const [staleClaim] = await queue.claimJobs("crashed-worker", 1);
  await db.update(schema.backgroundJobs).set({ lockedAt: new Date(Date.now() - 10 * 60_000) }).where(eq(schema.backgroundJobs.id, staleClaim.id));
  const recovered = await queue.recoverStaleJobs();
  const staleRow = await db.select().from(schema.backgroundJobs).where(eq(schema.backgroundJobs.id, staleClaim.id));
  check("stale running jobs return to queue", recovered === 1 && staleRow[0]?.status === "queued" && staleRow[0]?.lastError === "worker_timeout", { recovered, status: staleRow[0]?.status, lastError: staleRow[0]?.lastError });

  await dbModule.closeDb();
  await rm(dir, { recursive: true, force: true });
  console.log(`verify-jobs: ${passed} checks passed, ${failures.length} failed`);
  for (const item of failures) console.error("FAIL " + item);
  if (failures.length > 0) process.exitCode = 1;
  else console.log("OK verify-jobs");
}

main().catch(async (error) => {
  console.error("verify-jobs crashed:", error);
  await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  process.exitCode = 1;
});
