import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { sessions } from "@/database/schema";
import { requireSession, revokeSessionById } from "@/backend/auth/session";
import { json, route } from "@/backend/platform/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Active sessions for the signed-in user. The token is never returned. */
export const GET = route(async () => {
  const user = await requireSession();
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
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!id) return json(400, { error: "bad_request", message: "A session id is required." });
  const revoked = await revokeSessionById(user.id, id);
  if (!revoked) return json(404, { error: "not_found", message: "That session was not found." });
  return json(200, { ok: true });
});
