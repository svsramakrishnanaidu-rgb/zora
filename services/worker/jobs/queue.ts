import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { getDb, dbConfigured } from "@/backend/db/index";
import { backgroundJobs } from "@/database/schema";

export type BackgroundJob = typeof backgroundJobs.$inferSelect;

export type EnqueueOptions = {
  delayMs?: number;
  maxAttempts?: number;
  dedupeKey?: string | null;
};

export type JobHandler = (payload: Record<string, unknown>, job: BackgroundJob) => Promise<void>;
export type HandlerMap = Record<string, JobHandler>;

export function jobsQueueEnabled(): boolean {
  return dbConfigured() && process.env.ZORA_QUEUE_ENABLED === "1";
}

function db() {
  const handle = getDb();
  if (!handle) throw new Error("db_not_configured");
  return handle;
}

/**
 * Adds a job. With a dedupeKey, a queued job of the same kind and key is
 * updated instead of duplicated, so repeated saves do not create row storms.
 */
export async function enqueueJob(
  kind: string,
  payload: Record<string, unknown> = {},
  options: EnqueueOptions = {},
): Promise<{ id: string | null; deduped: boolean }> {
  const handle = db();
  const dedupeKey = options.dedupeKey ?? null;
  const runAt = new Date(Date.now() + Math.max(0, options.delayMs ?? 0));
  const maxAttempts = Math.max(1, Math.min(20, Math.trunc(options.maxAttempts ?? 5)));
  const inserted = await handle
    .insert(backgroundJobs)
    .values({ kind, dedupeKey, payload, maxAttempts, runAt })
    .onConflictDoNothing()
    .returning({ id: backgroundJobs.id });
  if (inserted[0]) return { id: inserted[0].id, deduped: false };
  if (dedupeKey) {
    const updated = await handle
      .update(backgroundJobs)
      .set({ payload, runAt, updatedAt: new Date() })
      .where(and(eq(backgroundJobs.kind, kind), eq(backgroundJobs.dedupeKey, dedupeKey), eq(backgroundJobs.status, "queued")))
      .returning({ id: backgroundJobs.id });
    if (updated[0]) return { id: updated[0].id, deduped: true };
  }
  return { id: null, deduped: false };
}

/**
 * Claims ready jobs atomically. FOR UPDATE SKIP LOCKED lets several workers
 * poll the same table without taking the same job twice.
 */
export async function claimJobs(workerId: string, limit = 5, kinds?: string[]): Promise<BackgroundJob[]> {
  const handle = db();
  const size = Math.max(1, Math.min(100, Math.trunc(limit)));
  return handle.transaction(async (tx) => {
    const filters = [eq(backgroundJobs.status, "queued"), lte(backgroundJobs.runAt, new Date())];
    if (kinds && kinds.length > 0) filters.push(inArray(backgroundJobs.kind, kinds));
    const rows = await tx
      .select()
      .from(backgroundJobs)
      .where(and(...filters))
      .orderBy(asc(backgroundJobs.runAt))
      .limit(size)
      .for("update", { skipLocked: true });
    if (rows.length === 0) return [];
    const now = new Date();
    const ids = rows.map((row) => row.id);
    await tx
      .update(backgroundJobs)
      .set({
        status: "running",
        lockedAt: now,
        lockedBy: workerId,
        attempts: sql`${backgroundJobs.attempts} + 1`,
        updatedAt: now,
      })
      .where(inArray(backgroundJobs.id, ids));
    return rows.map((row) => ({
      ...row,
      status: "running",
      lockedAt: now,
      lockedBy: workerId,
      attempts: row.attempts + 1,
      updatedAt: now,
    }));
  });
}

export async function completeJob(id: string): Promise<void> {
  const handle = db();
  await handle
    .update(backgroundJobs)
    .set({ status: "done", lockedAt: null, lockedBy: null, lastError: null, updatedAt: new Date() })
    .where(eq(backgroundJobs.id, id));
}

export function retryDelayMs(attempt: number): number {
  const base = Math.min(300_000, 1_000 * 2 ** Math.max(0, attempt - 1));
  return Math.round(base * (0.75 + Math.random() * 0.25));
}

export async function failJob(job: BackgroundJob, error: unknown, permanent = false): Promise<void> {
  const handle = db();
  const message = (error instanceof Error ? error.message : String(error)).slice(0, 1000);
  const now = new Date();
  if (permanent || job.attempts >= job.maxAttempts) {
    await handle
      .update(backgroundJobs)
      .set({ status: "dead", lockedAt: null, lockedBy: null, lastError: message, updatedAt: now })
      .where(eq(backgroundJobs.id, job.id));
    return;
  }
  await handle
    .update(backgroundJobs)
    .set({
      status: "queued",
      runAt: new Date(now.getTime() + retryDelayMs(job.attempts)),
      lockedAt: null,
      lockedBy: null,
      lastError: message,
      updatedAt: now,
    })
    .where(eq(backgroundJobs.id, job.id));
}

/** Returns jobs abandoned by crashed workers to the queue (or dead letter). */
export async function recoverStaleJobs(lockTimeoutMs = 5 * 60_000): Promise<number> {
  const handle = db();
  const cutoff = new Date(Date.now() - lockTimeoutMs);
  const stale = await handle
    .select()
    .from(backgroundJobs)
    .where(and(eq(backgroundJobs.status, "running"), lte(backgroundJobs.lockedAt, cutoff)))
    .limit(50);
  let recovered = 0;
  for (const job of stale) {
    const now = new Date();
    if (job.attempts >= job.maxAttempts) {
      await handle
        .update(backgroundJobs)
        .set({ status: "dead", lockedAt: null, lockedBy: null, lastError: "worker_timeout", updatedAt: now })
        .where(and(eq(backgroundJobs.id, job.id), eq(backgroundJobs.status, "running")));
    } else {
      await handle
        .update(backgroundJobs)
        .set({ status: "queued", lockedAt: null, lockedBy: null, runAt: now, lastError: "worker_timeout", updatedAt: now })
        .where(and(eq(backgroundJobs.id, job.id), eq(backgroundJobs.status, "running")));
    }
    recovered += 1;
  }
  return recovered;
}

export type WorkerRunResult = { claimed: number; completed: number; failed: number; unknownKind: number };

export async function runWorkerOnce(options: {
  workerId: string;
  handlers: HandlerMap;
  limit?: number;
  kinds?: string[];
  timeoutMs?: number;
}): Promise<WorkerRunResult> {
  const jobs = await claimJobs(options.workerId, options.limit ?? 5, options.kinds);
  const result: WorkerRunResult = { claimed: jobs.length, completed: 0, failed: 0, unknownKind: 0 };
  const timeoutMs = Math.max(1000, options.timeoutMs ?? 30_000);
  for (const job of jobs) {
    const handler = options.handlers[job.kind];
    if (!handler) {
      result.unknownKind += 1;
      result.failed += 1;
      await failJob(job, new Error(`unknown_job_kind:${job.kind}`), true);
      continue;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const payload = (job.payload ?? {}) as Record<string, unknown>;
      await Promise.race([
        handler(payload, job),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("job_timeout")), timeoutMs);
        }),
      ]);
      await completeJob(job.id);
      result.completed += 1;
    } catch (error) {
      result.failed += 1;
      await failJob(job, error);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  return result;
}

export async function queueSnapshot(): Promise<{ configured: boolean; enabled: boolean; counts: Record<string, number>; error?: string }> {
  const handle = getDb();
  if (!handle) return { configured: false, enabled: false, counts: {} };
  try {
    const rows = await handle
      .select({ status: backgroundJobs.status, n: sql<number>`count(*)` })
      .from(backgroundJobs)
      .groupBy(backgroundJobs.status);
    const counts: Record<string, number> = {};
    for (const row of rows) counts[row.status] = Number(row.n);
    return { configured: true, enabled: jobsQueueEnabled(), counts };
  } catch {
    return { configured: true, enabled: jobsQueueEnabled(), counts: {}, error: "table_not_migrated" };
  }
}
