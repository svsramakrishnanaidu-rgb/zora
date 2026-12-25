import { enqueueJob, jobsQueueEnabled } from "@/services/worker/jobs/queue";
import { recordHunterLastSeen } from "@/backend/world-hunters/server";
import type { V2State } from "@/packages/curriculum/v2/engine";

/**
 * Noncritical writes go through the queue when ZORA_QUEUE_ENABLED=1.
 * Returns false when the caller should keep its inline/after() path.
 */
export async function scheduleHunterSync(userId: string, state?: V2State | null): Promise<boolean> {
  if (!jobsQueueEnabled()) return false;
  try {
    await enqueueJob(
      "hunter_sync",
      { userId, state: state ?? null },
      { dedupeKey: userId, maxAttempts: 5 },
    );
    return true;
  } catch {
    return false;
  }
}

const lastSeenStore = globalThis as typeof globalThis & { __zoraLastSeenWrites?: Map<string, number> };

function lastSeenWrites(): Map<string, number> {
  if (!lastSeenStore.__zoraLastSeenWrites) lastSeenStore.__zoraLastSeenWrites = new Map();
  return lastSeenStore.__zoraLastSeenWrites;
}

/**
 * Approximate last-seen time. With the queue enabled, repeated disconnects for
 * one user collapse into one queued job. Without it, writes are throttled to
 * one per user per 10 seconds so disconnect storms do not hit the database.
 */
export async function scheduleHunterLastSeen(userId: string, at: string): Promise<void> {
  if (jobsQueueEnabled()) {
    try {
      await enqueueJob(
        "last_seen",
        { userId, at },
        { dedupeKey: `seen:${userId}`, maxAttempts: 3 },
      );
      return;
    } catch {
      /* fall back to a throttled direct write */
    }
  }
  const now = Date.now();
  const map = lastSeenWrites();
  if (map.size > 5000) {
    for (const [key, stamp] of map) {
      if (now - stamp > 60_000) map.delete(key);
    }
  }
  const previous = map.get(userId) ?? 0;
  if (now - previous < 10_000) return;
  map.set(userId, now);
  await recordHunterLastSeen(userId, at);
}
