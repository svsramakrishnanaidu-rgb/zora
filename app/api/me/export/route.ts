import { desc, eq } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import {
  achievements,
  auditLogs,
  aiConversations,
  aiMessages,
  drafts,
  profiles,
  submissions,
  userAchievements,
  users,
  xpEvents,
} from "@/database/schema";
import { requireSession } from "@/backend/auth/session";
import { json, route } from "@/backend/platform/http";
import { log } from "@/backend/platform/log";
import { rateLimit } from "@/backend/platform/rate-limit";
import { withoutMfaFields } from "@/backend/auth/mfa";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Everything the learner owns, as one file. No hashes, tokens or keys. */
export const GET = route(async () => {
  const user = await requireSession();
  const db = getDb();
  if (!db) return json(503, { error: "db_not_configured", message: "Data export needs a database." });
  const limit = await rateLimit(`me-export:${user.id}`, 5, 60 * 60 * 1000);
  if (!limit.ok) return json(429, { error: "rate_limited", message: "Too many exports. Try again later." });

  const [account] = await db
    .select({ id: users.id, email: users.email, name: users.name, role: users.role, createdAt: users.createdAt })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);

  const [profile] = await db.select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
  const mySubmissions = await db.select().from(submissions).where(eq(submissions.userId, user.id)).limit(500);
  const myDrafts = await db.select().from(drafts).where(eq(drafts.userId, user.id));
  const myXp = await db.select().from(xpEvents).where(eq(xpEvents.userId, user.id)).limit(1000);
  const myAchievements = await db
    .select({ id: achievements.id, title: achievements.title, earnedAt: userAchievements.earnedAt })
    .from(userAchievements)
    .innerJoin(achievements, eq(achievements.id, userAchievements.achievementId))
    .where(eq(userAchievements.userId, user.id));
  const conversations = await db
    .select({ id: aiConversations.id, title: aiConversations.title, updatedAt: aiConversations.updatedAt })
    .from(aiConversations)
    .where(eq(aiConversations.userId, user.id))
    .orderBy(desc(aiConversations.updatedAt))
    .limit(50);

  const withMessages = await Promise.all(
    conversations.map(async (conversation) => {
      const messages = await db
        .select({ role: aiMessages.role, content: aiMessages.content, createdAt: aiMessages.createdAt })
        .from(aiMessages)
        .where(eq(aiMessages.conversationId, conversation.id))
        .orderBy(aiMessages.createdAt)
        .limit(200);
      return { ...conversation, messages };
    }),
  );

  log("info", "data_export", { userId: user.id });
  try {
    await db.insert(auditLogs).values({ actorId: user.id, action: "data_export", target: user.id, meta: {} });
  } catch {
    // Audit logging must not block a user's own data export.
  }
  return json(
    200,
    {
      exportedAt: new Date().toISOString(),
      account,
      profile: profile ? withoutMfaFields(profile) : null,
      submissions: mySubmissions,
      drafts: myDrafts,
      xpEvents: myXp,
      achievements: myAchievements,
      aiConversations: withMessages,
    },
    { "content-disposition": `attachment; filename="zora-export-${user.id}.json"` },
  );
});
