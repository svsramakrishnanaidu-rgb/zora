import { cookies } from "next/headers";
import { and, eq, getTableColumns, gt, isNull, ne, sql } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { hunterProfiles, learnerProgress, profileCustomizations, profiles, sessions, userModerationStatus, users } from "@/database/schema";
import { ApiError } from "@/backend/platform/http";
import { daysFromNow, hashToken, newToken } from "@/backend/auth/tokens";
import { withoutMfaFields } from "@/backend/auth/mfa";

export const SESSION_COOKIE = "zora_session";
const SESSION_DAYS = 30;

export type ModerationState = "active" | "warned" | "suspended";

export function normalizeModerationState(value: unknown): ModerationState {
  return value === "suspended" ? "suspended" : value === "warned" ? "warned" : "active";
}

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: "learner" | "mentor" | "admin";
  emailVerified: boolean;
  sessionId: string;
  moderationStatus: ModerationState;
};

/**
 * A database that has not applied migration 0010 yet must not lock users out.
 * Session reads retry once without the moderation join when that table is missing.
 */
async function moderationSafe<T>(withJoin: () => Promise<T[]>, withoutJoin: () => Promise<T[]>): Promise<T[]> {
  try {
    return await withJoin();
  } catch (error) {
    if (error instanceof Error && /user_moderation_status|42P01|does not exist/i.test(error.message)) {
      return withoutJoin();
    }
    throw error;
  }
}

const ACTIVE_MODERATION = sql<string>`'active'`;

export async function createSession(userId: string, request: Request) {
  const db = getDb();
  if (!db) throw new ApiError(503, "db_not_configured", "Accounts need a database. Set DATABASE_URL on the server.");
  const token = newToken();
  const agent = request.headers.get("user-agent")?.slice(0, 200) ?? null;
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "local";

  await db.insert(sessions).values({
    userId,
    tokenHash: hashToken(token),
    userAgent: agent,
    ipHash: hashToken(ip),
    expiresAt: daysFromNow(SESSION_DAYS),
  });

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return token;
}

/** Both session readers enforce the same revocation, expiry and deletion checks. */
async function sessionCondition() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return and(
    eq(sessions.tokenHash, hashToken(token)),
    isNull(sessions.revokedAt),
    gt(sessions.expiresAt, new Date()),
    isNull(users.deletedAt),
  );
}

/** Avoid a separate preferences round trip on every directory read and SSE reconnect. */
export async function currentHunterSession() {
  const db = getDb();
  if (!db) return null;
  const condition = await sessionCondition();
  if (!condition) return null;
  const rows = await moderationSafe(
    () =>
      db
        .select({
          id: users.id,
          sessionId: sessions.id,
          moderationStatus: userModerationStatus.status,
          hunter: {
            publicId: hunterProfiles.publicId,
            visible: hunterProfiles.visible,
            showPresence: hunterProfiles.showPresence,
          },
        })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .leftJoin(hunterProfiles, eq(hunterProfiles.userId, users.id))
        .leftJoin(userModerationStatus, eq(userModerationStatus.userId, users.id))
        .where(condition)
        .limit(1),
    () =>
      db
        .select({
          id: users.id,
          sessionId: sessions.id,
          moderationStatus: ACTIVE_MODERATION,
          hunter: {
            publicId: hunterProfiles.publicId,
            visible: hunterProfiles.visible,
            showPresence: hunterProfiles.showPresence,
          },
        })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .leftJoin(hunterProfiles, eq(hunterProfiles.userId, users.id))
        .where(condition)
        .limit(1),
  );
  const row = rows[0];
  if (!row) return null;
  return { ...row, moderationStatus: normalizeModerationState(row.moderationStatus) };
}

export async function currentSession(): Promise<SessionUser | null> {
  const db = getDb();
  if (!db) return null;
  const condition = await sessionCondition();
  if (!condition) return null;

  const rows = await moderationSafe(
    () =>
      db
        .select({
          sessionId: sessions.id,
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          emailVerifiedAt: users.emailVerifiedAt,
          moderationStatus: userModerationStatus.status,
        })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .leftJoin(userModerationStatus, eq(userModerationStatus.userId, users.id))
        .where(condition)
        .limit(1),
    () =>
      db
        .select({
          sessionId: sessions.id,
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          emailVerifiedAt: users.emailVerifiedAt,
          moderationStatus: ACTIVE_MODERATION,
        })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(condition)
        .limit(1),
  );

  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    emailVerified: Boolean(row.emailVerifiedAt),
    sessionId: row.sessionId,
    moderationStatus: normalizeModerationState(row.moderationStatus),
  };
}

/** One query for the session user and profile, used by the /api/me hot path. */
export async function currentSessionWithProfile(): Promise<{ user: SessionUser; profile: typeof profiles.$inferSelect | null } | null> {
  const db = getDb();
  if (!db) return null;
  const condition = await sessionCondition();
  if (!condition) return null;
  const rows = await moderationSafe(
    () =>
      db
        .select({
          sessionId: sessions.id,
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          emailVerifiedAt: users.emailVerifiedAt,
          moderationStatus: userModerationStatus.status,
          profile: getTableColumns(profiles),
        })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .leftJoin(userModerationStatus, eq(userModerationStatus.userId, users.id))
        .leftJoin(profiles, eq(profiles.userId, users.id))
        .where(condition)
        .limit(1),
    () =>
      db
        .select({
          sessionId: sessions.id,
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          emailVerifiedAt: users.emailVerifiedAt,
          moderationStatus: ACTIVE_MODERATION,
          profile: getTableColumns(profiles),
        })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .leftJoin(profiles, eq(profiles.userId, users.id))
        .where(condition)
        .limit(1),
  );
  const row = rows[0];
  if (!row) return null;
  const profile = row.profile?.userId ? withoutMfaFields(row.profile as typeof profiles.$inferSelect) : null;
  return {
    user: {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      emailVerified: Boolean(row.emailVerifiedAt),
      sessionId: row.sessionId,
      moderationStatus: normalizeModerationState(row.moderationStatus),
    },
    profile,
  };
}

/** One query for the shell bootstrap: session user, saved progress and profile appearance. */
export async function currentSessionWithProgress(): Promise<{
  user: SessionUser;
  progress: unknown;
  appearance: unknown;
} | null> {
  const db = getDb();
  if (!db) return null;
  const condition = await sessionCondition();
  if (!condition) return null;
  const rows = await moderationSafe(
    () =>
      db
        .select({
          sessionId: sessions.id,
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          emailVerifiedAt: users.emailVerifiedAt,
          moderationStatus: userModerationStatus.status,
          progress: learnerProgress.state,
          appearance: profileCustomizations.config,
        })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .leftJoin(userModerationStatus, eq(userModerationStatus.userId, users.id))
        .leftJoin(learnerProgress, eq(learnerProgress.userId, users.id))
        .leftJoin(profileCustomizations, eq(profileCustomizations.userId, users.id))
        .where(condition)
        .limit(1),
    () =>
      db
        .select({
          sessionId: sessions.id,
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          emailVerifiedAt: users.emailVerifiedAt,
          moderationStatus: ACTIVE_MODERATION,
          progress: learnerProgress.state,
          appearance: profileCustomizations.config,
        })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .leftJoin(learnerProgress, eq(learnerProgress.userId, users.id))
        .leftJoin(profileCustomizations, eq(profileCustomizations.userId, users.id))
        .where(condition)
        .limit(1),
  );
  const row = rows[0];
  if (!row) return null;
  return {
    user: {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      emailVerified: Boolean(row.emailVerifiedAt),
      sessionId: row.sessionId,
      moderationStatus: normalizeModerationState(row.moderationStatus),
    },
    progress: row.progress ?? null,
    appearance: row.appearance ?? null,
  };
}

export async function requireSession(): Promise<SessionUser> {
  const user = await currentSession();
  if (!user) throw new ApiError(401, "unauthorized", "Sign in to continue.");
  return user;
}

export async function requireRole(...roles: SessionUser["role"][]): Promise<SessionUser> {
  const user = await requireSession();
  if (!roles.includes(user.role)) {
    throw new ApiError(403, "forbidden", "You do not have access to this resource.");
  }
  return user;
}

/** Signed-in account that is not suspended. Use for protected actions and competitive APIs. */
export async function requireActiveSession(): Promise<SessionUser> {
  const user = await requireSession();
  if (user.moderationStatus === "suspended") {
    throw new ApiError(403, "account_suspended", "Your account is suspended. Open the account standing page to appeal.");
  }
  return user;
}

/** Clear live presence for revoked sessions on every instance. */
async function disconnectPresenceSessions(sessionIds: string[]) {
  if (sessionIds.length === 0) return;
  try {
    const { getWorldHuntersHub } = await import("@/backend/world-hunters/hub");
    const hub = getWorldHuntersHub();
    for (const sessionId of sessionIds) await hub.disconnectSession(sessionId);
  } catch {
    /* presence timeout still clears the rows if this fails */
  }
}

export async function destroyCurrentSession() {
  const db = getDb();
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (db && token) {
    const rows = await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.tokenHash, hashToken(token)))
      .returning({ id: sessions.id });
    await disconnectPresenceSessions(rows.map((row) => row.id));
  }
  store.delete(SESSION_COOKIE);
}

export async function revokeSessionById(userId: string, sessionId: string) {
  const db = getDb();
  if (!db) return false;
  const result = await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
    .returning({ id: sessions.id });
  if (result.length > 0) await disconnectPresenceSessions([sessionId]);
  return result.length > 0;
}

/** Revokes every active session for the user except the current one. */
export async function revokeOtherSessions(userId: string, keepSessionId: string): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  const rows = await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt), ne(sessions.id, keepSessionId)))
    .returning({ id: sessions.id });
  await disconnectPresenceSessions(rows.map((row) => row.id));
  return rows.length;
}

/** Revokes every active session for the user, including the current one. */
export async function revokeAllSessions(userId: string): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  const rows = await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
    .returning({ id: sessions.id });
  await disconnectPresenceSessions(rows.map((row) => row.id));
  return rows.length;
}

export async function profileOf(userId: string) {
  const db = getDb();
  if (!db) return null;
  const rows = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  return rows[0] ?? null;
}
