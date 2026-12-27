/**
 * Account persistence for curriculum v2 progress. The server merges incoming
 * state with the stored copy using the same pure engine rules as the client,
 * so reloads and two devices keep every verified completion and XP entry.
 */
import { eq } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { learnerProgress, profiles } from "@/database/schema";

export type V2SaveOutcome = { state: V2State; previousCompletions: string[]; receivedCompletions: string[] };
import {
  applyCheckOutcome,
  defaultV2,
  levelInfo,
  mergeV2,
  normalizeV2,
  xpAvailable,
  type V2State,
} from "@/packages/curriculum/v2/engine";

export async function loadAccountV2(userId: string): Promise<V2State | null> {
  const db = getDb();
  if (!db) return null;
  const rows = await db.select({ state: learnerProgress.state }).from(learnerProgress).where(eq(learnerProgress.userId, userId)).limit(1);
  if (rows.length === 0) return null;
  return normalizeV2(rows[0].state);
}

/** Saves the merged v2 state and mirrors XP/level in one database transaction. */
export async function saveAccountV2(userId: string, incoming: V2State): Promise<V2State> {
  return (await saveAccountV2WithDiff(userId, incoming)).state;
}

/** Same as saveAccountV2 but also reports which completions changed, for anti-cheat review. */
export async function saveAccountV2WithDiff(userId: string, incoming: V2State): Promise<V2SaveOutcome> {
  const db = getDb();
  if (!db) throw new Error("db_not_configured");
  return db.transaction(async (tx) => {
    const rows = await tx
      .select({ state: learnerProgress.state })
      .from(learnerProgress)
      .where(eq(learnerProgress.userId, userId))
      .limit(1);
    const existing = rows.length > 0 ? normalizeV2(rows[0].state) : null;
    const received = normalizeV2(incoming);
    const merged = existing ? mergeV2(existing, received) : received;
    const now = new Date();
    if (existing) {
      await tx.update(learnerProgress).set({ state: merged, updatedAt: now }).where(eq(learnerProgress.userId, userId));
    } else {
      await tx.insert(learnerProgress).values({ userId, state: merged, updatedAt: now });
    }
    const info = levelInfo(merged);
    await tx
      .update(profiles)
      .set({ xp: xpAvailable(merged), level: info.level, rank: info.rank, lastActiveAt: now, updatedAt: now })
      .where(eq(profiles.userId, userId));
    return {
      state: merged,
      previousCompletions: existing ? Object.keys(existing.completions ?? {}) : [],
      receivedCompletions: Object.keys(received.completions ?? {}),
    };
  });
}

/**
 * Records a verified pass on the account as soon as grading succeeds. This is
 * idempotent: the engine stores one ledger row per task id.
 */
export async function recordAccountPass(userId: string, taskId: string, at: string): Promise<V2State | null> {
  const db = getDb();
  if (!db) return null;
  // One transaction reads the stored state, applies the idempotent pass and
  // mirrors XP/level. This removes the extra read that load + save used and
  // keeps simultaneous submissions for the same task safe.
  return db.transaction(async (tx) => {
    const rows = await tx
      .select({ state: learnerProgress.state })
      .from(learnerProgress)
      .where(eq(learnerProgress.userId, userId))
      .limit(1);
    const existing = rows.length > 0 ? normalizeV2(rows[0].state) : null;
    const base = existing ?? defaultV2();
    const outcome = applyCheckOutcome(base, taskId, "passed", at);
    if (!outcome.advanced) return existing ?? base;
    const merged = outcome.state;
    const now = new Date();
    if (existing) {
      await tx.update(learnerProgress).set({ state: merged, updatedAt: now }).where(eq(learnerProgress.userId, userId));
    } else {
      await tx.insert(learnerProgress).values({ userId, state: merged, updatedAt: now });
    }
    const info = levelInfo(merged);
    await tx
      .update(profiles)
      .set({ xp: xpAvailable(merged), level: info.level, rank: info.rank, lastActiveAt: now, updatedAt: now })
      .where(eq(profiles.userId, userId));
    return merged;
  });
}
