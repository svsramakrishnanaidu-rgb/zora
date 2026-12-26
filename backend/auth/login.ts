import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { auditLogs, authTokens, sessions } from "@/database/schema";
import { hashToken, minutesFromNow, newToken } from "@/backend/auth/tokens";
import { clientIp } from "@/backend/platform/rate-limit";
import { log } from "@/backend/platform/log";

export const MFA_TOKEN_KIND = "mfa";
export const MFA_TOKEN_MINUTES = 10;
export const LOGIN_FAILURE_ACTION = "login_failed";
export const LOGIN_FAILURE_IP_ACTION = "login_failed_ip";

function boundedInt(name: string, fallback: number, min: number, max: number): number {
  const raw = Number(process.env[name]);
  if (!Number.isFinite(raw)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(raw)));
}

export function loginLimits() {
  return {
    windowMs: boundedInt("ZORA_LOGIN_WINDOW_MINUTES", 15, 1, 120) * 60 * 1000,
    ipLimit: boundedInt("ZORA_LOGIN_IP_LIMIT", 20, 1, 1000),
    emailLimit: boundedInt("ZORA_LOGIN_EMAIL_LIMIT", 8, 1, 200),
  };
}

function emailTargetHash(email: string): string {
  return `email:${hashToken(email.trim().toLowerCase()).slice(0, 32)}`;
}

function ipTargetHash(request: Request): string {
  return `ip:${hashToken(clientIp(request)).slice(0, 32)}`;
}

const FAILED_TARGET_ACTIONS = [LOGIN_FAILURE_ACTION, LOGIN_FAILURE_IP_ACTION] as const;

/**
 * Cross-instance lockout fallback when Redis is missing or down. Counts hashed
 * failure targets in audit_logs. No email or IP address is stored or logged.
 */
export async function loginLockedOut(email: string, request: Request): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  const limits = loginLimits();
  const since = new Date(Date.now() - limits.windowMs);
  try {
    const emailRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(auditLogs)
      .where(and(eq(auditLogs.action, LOGIN_FAILURE_ACTION), eq(auditLogs.target, emailTargetHash(email)), sql`${auditLogs.createdAt} > ${since}`));
    const ipRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(auditLogs)
      .where(and(eq(auditLogs.action, LOGIN_FAILURE_IP_ACTION), eq(auditLogs.target, ipTargetHash(request)), sql`${auditLogs.createdAt} > ${since}`));
    const emailCount = Number(emailRows[0]?.count ?? 0);
    const ipCount = Number(ipRows[0]?.count ?? 0);
    return emailCount >= limits.emailLimit || ipCount >= limits.ipLimit;
  } catch {
    return false;
  }
}

export async function recordLoginFailure(email: string, request: Request): Promise<void> {
  const db = getDb();
  if (!db) return;
  try {
    await db.insert(auditLogs).values([
      { actorId: null, action: LOGIN_FAILURE_ACTION, target: emailTargetHash(email), meta: {} },
      { actorId: null, action: LOGIN_FAILURE_IP_ACTION, target: ipTargetHash(request), meta: {} },
    ]);
  } catch {
    // Audit failure must not change the login response.
  }
}

/** Creates a short-lived, single-use challenge token. Only its hash is stored. */
export async function createMfaChallenge(userId: string): Promise<string> {
  const db = getDb();
  if (!db) throw new Error("db_not_configured");
  const token = newToken(32);
  await db.insert(authTokens).values({
    userId,
    kind: MFA_TOKEN_KIND,
    tokenHash: hashToken(token),
    expiresAt: minutesFromNow(MFA_TOKEN_MINUTES),
  });
  return token;
}

/**
 * Audits a sign-in that does not match any recent active session by IP or by
 * browser string. This is a signal for review, not a block.
 */
export async function noteSuspiciousLogin(userId: string, request: Request): Promise<void> {
  const db = getDb();
  if (!db) return;
  const ipHash = hashToken(clientIp(request));
  const agent = request.headers.get("user-agent")?.slice(0, 200) ?? null;
  try {
    const previous = await db
      .select({ ipHash: sessions.ipHash, userAgent: sessions.userAgent })
      .from(sessions)
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
      .orderBy(desc(sessions.createdAt))
      .limit(50);
    if (previous.length === 0) return;
    const sameIp = previous.some((row) => row.ipHash === ipHash);
    const sameAgent = Boolean(agent) && previous.some((row) => row.userAgent === agent);
    if (sameIp || sameAgent) return;
    await db.insert(auditLogs).values({
      actorId: userId,
      action: "login_new_device",
      target: null,
      meta: { ipHash: ipHash.slice(0, 16) },
    });
    log("warn", "login_new_device", { userId });
  } catch {
    // Best effort only.
  }
}

export async function consumeMfaChallenge(token: string, userId: string, recordId: string): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  const consumed = await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(authTokens.id, recordId), eq(authTokens.userId, userId), eq(authTokens.kind, MFA_TOKEN_KIND), isNull(authTokens.usedAt)))
    .returning({ id: authTokens.id });
  if (consumed.length === 0) return false;
  // A completed challenge invalidates any other pending challenge for the user.
  await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(authTokens.userId, userId), eq(authTokens.kind, MFA_TOKEN_KIND), isNull(authTokens.usedAt)));
  return true;
}
