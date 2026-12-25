import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { profiles, xpEvents } from "@/database/schema";
import { CHAPTERS, buildBoss, rpgLevel } from "@/backend/rpg/index";
import { questByCode } from "@/packages/curriculum/quests/index";
import { rankFor } from "@/packages/shared/worlds";

export type ClaimResult = {
  ok: boolean;
  duplicate: boolean;
  xp: number;
  totalXp: number;
  level: number;
  rank: string;
  message: string;
};

const MAX_CODE_LENGTH = 12;

/**
 * Records one reward in a transaction. The profile row is locked first so
 * concurrent claims for the same learner serialize; the unique XP index stops
 * duplicates; duplicate requests read the existing total and do not write.
 */
async function recordReward(
  userId: string,
  event: { eventType: string; eventSource: string; xp: number },
  requireEvent?: { eventType: string; eventSource: string },
): Promise<{ duplicate: boolean; totalXp: number; level: number; rank: string }> {
  const db = getDb();
  if (!db) throw new Error("db_not_configured");
  return db.transaction(async (tx) => {
    // Lock this learner's profile row so two claims cannot overwrite each other's total.
    await tx.select({ userId: profiles.userId }).from(profiles).where(eq(profiles.userId, userId)).limit(1).for("update");

    if (requireEvent) {
      const prerequisite = await tx
        .select({ id: xpEvents.id })
        .from(xpEvents)
        .where(
          and(
            eq(xpEvents.userId, userId),
            eq(xpEvents.eventType, requireEvent.eventType),
            eq(xpEvents.eventSource, requireEvent.eventSource),
          ),
        )
        .limit(1);
      if (prerequisite.length === 0) throw new Error("trial_not_claimed");
    }

    const inserted = await tx
      .insert(xpEvents)
      .values({ userId, ...event })
      .onConflictDoNothing()
      .returning({ xp: xpEvents.xp });

    const totalRows = await tx
      .select({ total: sql<number>`coalesce(sum(${xpEvents.xp}), 0)` })
      .from(xpEvents)
      .where(eq(xpEvents.userId, userId));
    const totalXp = Number(totalRows[0]?.total ?? 0);
    const level = rpgLevel(totalXp);
    const rank = rankFor(level).short;

    if (inserted.length === 0) {
      return { duplicate: true, totalXp, level, rank };
    }

    await tx
      .update(profiles)
      .set({ xp: totalXp, level: Math.max(0, level - 1), rank, lastActiveAt: new Date(), updatedAt: new Date() })
      .where(eq(profiles.userId, userId));
    return { duplicate: false, totalXp, level, rank };
  });
}

/** Reward comes from the server quest catalog. The client never sends an XP amount. */
export async function claimQuest(userId: string, code: string): Promise<ClaimResult> {
  const db = getDb();
  if (!db) throw new Error("db_not_configured");
  if (typeof code !== "string" || code.length === 0 || code.length > MAX_CODE_LENGTH) throw new Error("bad_quest");
  const quest = questByCode(code);
  if (!quest) throw new Error("unknown_quest");

  const outcome = await recordReward(userId, {
    eventType: "rpg_quest",
    eventSource: quest.code,
    xp: quest.xp,
  });

  if (outcome.duplicate) {
    return {
      ok: true,
      duplicate: true,
      xp: 0,
      totalXp: outcome.totalXp,
      level: outcome.level,
      rank: outcome.rank,
      message: "This quest reward is already on your record. No XP was added twice.",
    };
  }
  return {
    ok: true,
    duplicate: false,
    xp: quest.xp,
    totalXp: outcome.totalXp,
    level: outcome.level,
    rank: outcome.rank,
    message: `The server recorded ${quest.xp} XP for ${quest.code}.`,
  };
}

/** A boss bonus needs the trial quest reward on the same account. Boss XP is 25% of the trial XP. */
export async function claimBoss(userId: string, chapterId: number): Promise<ClaimResult> {
  const db = getDb();
  if (!db) throw new Error("db_not_configured");
  const chapter = CHAPTERS.find((item) => item.id === chapterId);
  if (!chapter) throw new Error("unknown_chapter");
  const battle = buildBoss(chapterId);
  const quest = battle.trialQuest;
  if (!quest) throw new Error("no_trial");

  const bonus = Math.max(10, Math.round(quest.xp * 0.25));
  const outcome = await recordReward(
    userId,
    { eventType: "rpg_boss", eventSource: `chapter-${chapter.id}`, xp: bonus },
    { eventType: "rpg_quest", eventSource: quest.code },
  );

  if (outcome.duplicate) {
    return {
      ok: true,
      duplicate: true,
      xp: 0,
      totalXp: outcome.totalXp,
      level: outcome.level,
      rank: outcome.rank,
      message: "This boss reward is already on your record.",
    };
  }
  return {
    ok: true,
    duplicate: false,
    xp: bonus,
    totalXp: outcome.totalXp,
    level: outcome.level,
    rank: outcome.rank,
    message: `Chapter ${chapter.id} cleared. The server recorded ${bonus} bonus XP.`,
  };
}

export async function rpgSummary(userId: string) {
  const db = getDb();
  if (!db) return null;
  const rows = await db
    .select({ kind: xpEvents.eventType, source: xpEvents.eventSource, xp: xpEvents.xp })
    .from(xpEvents)
    .where(eq(xpEvents.userId, userId));
  const totalXp = rows.reduce((sum, row) => sum + row.xp, 0);
  const profileRows = await db.select({ settings: profiles.settings }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
  const level = rpgLevel(totalXp);
  return {
    totalXp,
    level,
    rank: rankFor(level).short,
    claimed: rows.filter((row) => row.kind === "rpg_quest").map((row) => row.source),
    bossClaimed: rows.filter((row) => row.kind === "rpg_boss").map((row) => row.source),
    events: rows.length,
    rpg: (profileRows[0]?.settings as { rpg?: unknown } | undefined)?.rpg ?? null,
  };
}

export async function saveRpgSettings(userId: string, rpg: unknown) {
  const db = getDb();
  if (!db) throw new Error("db_not_configured");
  if (!rpg || typeof rpg !== "object") throw new Error("bad_rpg");
  const text = JSON.stringify(rpg);
  if (text.length > 8000) throw new Error("rpg_too_large");
  const rows = await db.select({ settings: profiles.settings }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
  const settings = (rows[0]?.settings as Record<string, unknown> | undefined) ?? {};
  await db
    .update(profiles)
    .set({ settings: { ...settings, rpg }, updatedAt: new Date() })
    .where(eq(profiles.userId, userId));
  return { saved: true };
}

/** Confirms the tables exist without writing. Used by the check script. */
export async function rpgTablesReady(): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  try {
    await db.select({ count: sql<number>`count(*)` }).from(xpEvents);
    return true;
  } catch {
    return false;
  }
}
