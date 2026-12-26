import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { auditLogs, sessions } from "@/database/schema";
import { destroyCurrentSession, requireSession, revokeAllSessions, revokeOtherSessions, revokeSessionById } from "@/backend/auth/session";
import { rateLimit } from "@/backend/platform/rate-limit";
import { json, route, tooMany } from "@/backend/platform/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Active sessions for the signed-in user. The token is never returned. */
export const GET = route(async () => {
  const user = await requireSession();
  const limit = await rateLimit(`devices:${user.id}`, 120, 60_000);
  if (!limit.ok) throw tooMany("Too many requests. Try again in a moment.");
  const db = getDb();
  if (!db) return json(200, { devices: [] });

  const rows = await db
    .select({
      id: sessions.id,
      userAgent: sessions.userAgent,
      createdAt: sessions.createdAt,
      lastSeenAt: sessions.lastSeenAt,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .where(and(eq(sessions.userId, user.id), isNull(sessions.revokedAt)))
    .orderBy(desc(sessions.createdAt))
    .limit(20);

  return json(200, {
    devices: rows.map((row) => ({
      ...row,
      current: row.id === user.sessionId,
    })),
  });
});

export const DELETE = route(async (request) => {
  const user = await requireSession();
  const limit = await rateLimit(`devices-revoke:${user.id}`, 20, 60_000);
  if (!limit.ok) throw tooMany("Too many requests. Try again in a moment.");
  const params = new URL(request.url).searchParams;
  const all = params.get("all") === "1" || params.get("all") === "true";
  const includeCurrent = params.get("includeCurrent") === "1" || params.get("includeCurrent") === "true";
  const db = getDb();

  if (all) {
    const revoked = includeCurrent ? await revokeAllSessions(user.id) : await revokeOtherSessions(user.id, user.sessionId);
    if (includeCurrent) await destroyCurrentSession();
    if (db) {
      try {
        await db.insert(auditLogs).values({
          actorId: user.id,
          action: includeCurrent ? "session.revoke_all" : "session.revoke_others",
          target: user.id,
          meta: { revoked },
        });
      } catch {
        // Audit failure does not undo revocation.
      }
    }
    return json(200, { ok: true, revoked, signedOut: includeCurrent });
  }

  const id = params.get("id") ?? "";
  if (!id) return json(400, { error: "bad_request", message: "A session id is required." });
  const revoked = await revokeSessionById(user.id, id);
  if (!revoked) return json(404, { error: "not_found", message: "That session was not found." });
  if (id === user.sessionId) await destroyCurrentSession();
  return json(200, { ok: true, signedOut: id === user.sessionId });
});
