import { eq } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { users } from "@/database/schema";
import { currentSessionWithProfile } from "@/backend/auth/session";
import { isMfaEnabled } from "@/backend/auth/mfa";
import { dbConfigured } from "@/backend/db/index";
import { json, route } from "@/backend/platform/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async () => {
  if (!dbConfigured()) {
    return json(200, { configured: false, user: null, profile: null, mfaEnabled: false, hasPassword: false });
  }
  const session = await currentSessionWithProfile();
  if (!session) return json(200, { configured: true, user: null, profile: null, mfaEnabled: false, hasPassword: false });
  const { user, profile } = session;
  const db = getDb();
  let hasPassword = false;
  if (db) {
    try {
      const rows = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
      hasPassword = Boolean(rows[0]?.hash);
    } catch {
      hasPassword = false;
    }
  }
  let mfaEnabled = false;
  try {
    mfaEnabled = await isMfaEnabled(user.id);
  } catch {
    mfaEnabled = false;
  }
  return json(200, {
    configured: true,
    user,
    profile: profile
      ? {
          displayName: profile.displayName,
          path: profile.path,
          xp: profile.xp,
          level: profile.level,
          rank: profile.rank,
          streakCount: profile.streakCount,
        }
      : null,
    mfaEnabled,
    hasPassword,
  });
});
