import { after } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { auditLogs, profiles, users } from "@/database/schema";
import { verifyPassword } from "@/backend/auth/password";
import { currentSessionWithProfile, destroyCurrentSession, requireActiveSession } from "@/backend/auth/session";
import { flagPayloadManipulation } from "@/backend/moderation/guard";
import { withoutMfaFields } from "@/backend/auth/mfa";
import { badRequest, json, readJson, route, tooMany, unauthorized } from "@/backend/platform/http";
import { rateLimit } from "@/backend/platform/rate-limit";
import { log } from "@/backend/platform/log";
import { removeHunterFromDirectory, syncHunterToDirectory } from "@/backend/world-hunters/server";
import { getWorldHuntersHub } from "@/backend/world-hunters/hub";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const session = await currentSessionWithProfile();
  if (!session) throw unauthorized();
  return json(200, { user: session.user, profile: session.profile });
});

/** Updates the signed-in user's display name and syncs the World Hunters directory. */
export const PATCH = route(async (request) => {
  const user = await requireActiveSession();
  const limit = await rateLimit(`me-patch:${user.id}`, 30, 60_000);
  if (!limit.ok) throw tooMany("Too many changes. Try again in a moment.");
  const db = getDb();
  if (!db) return json(503, { error: "db_not_configured", message: "Accounts need a database." });

  const body = await readJson<{ displayName?: string; name?: string } & Record<string, unknown>>(request);
  const manipulation = await flagPayloadManipulation({ userId: user.id, request, path: "/api/me", body }).catch(() => null);
  if (manipulation?.recorded) throw badRequest("Only the display name can be changed.", "unexpected_fields");
  const displayName = String(body.displayName ?? body.name ?? "").trim();
  if (displayName.length < 2 || displayName.length > 40) {
    throw badRequest("Name must be 2 to 40 characters.", "bad_name");
  }

  const [, saved] = await Promise.all([
    db.update(users).set({ name: displayName }).where(eq(users.id, user.id)),
    db
      .insert(profiles)
      .values({ userId: user.id, displayName })
      .onConflictDoUpdate({ target: profiles.userId, set: { displayName } })
      .returning(),
  ]);

  after(async () => {
    try {
      await syncHunterToDirectory(user.id);
    } catch {
      // The directory mirror is best effort.
    }
  });
  return json(200, { ok: true, user: { ...user, name: displayName }, profile: saved[0] ? withoutMfaFields(saved[0]) : null });
});

/** Deletes the account and its rows. Password accounts need the password; OAuth accounts type DELETE. */
export const DELETE = route(async (request) => {
  const user = await requireActiveSession();
  const limit = await rateLimit(`me-delete:${user.id}`, 5, 60 * 60 * 1000);
  if (!limit.ok) throw tooMany("Too many attempts. Try again later.");
  const db = getDb();
  if (!db) return json(503, { error: "db_not_configured", message: "Account deletion needs a database." });

  const body = await readJson<{ password?: string; confirm?: string }>(request);
  const rows = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
  const hash = rows[0]?.hash ?? null;
  if (hash) {
    const ok = await verifyPassword(body.password ?? "", hash);
    if (!ok) throw badRequest("The password is not correct.", "bad_password");
  } else if (String(body.confirm ?? "").trim() !== "DELETE") {
    throw badRequest("Type DELETE to confirm account deletion.", "confirm_required");
  }

  await removeHunterFromDirectory(user.id);
  try {
    const hub = getWorldHuntersHub();
    await hub.disconnectUser(user.id);
  } catch {
    // Presence cleanup is best-effort.
  }
  await db.delete(users).where(eq(users.id, user.id));
  await db.insert(auditLogs).values({ actorId: null, action: "user.delete", target: user.id });
  await destroyCurrentSession();
  log("info", "account_deleted", { userId: user.id });
  return json(200, { ok: true, message: "Your account and its data were deleted." });
});
