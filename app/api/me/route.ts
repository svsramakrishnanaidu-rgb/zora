import { after } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { auditLogs, profiles, users } from "@/lib/db/schema";
import { verifyPassword } from "@/lib/auth/password";
import { currentSessionWithProfile, destroyCurrentSession, profileOf, requireSession } from "@/lib/auth/session";
import { badRequest, json, readJson, route, unauthorized } from "@/lib/http";
import { log } from "@/lib/log";
import { removeHunterFromDirectory, syncHunterToDirectory } from "@/lib/world-hunters/server";
import { getWorldHuntersHub } from "@/lib/world-hunters/hub";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const session = await currentSessionWithProfile();
  if (!session) throw unauthorized();
  return json(200, { user: session.user, profile: session.profile });
});

/** Updates the signed-in user's display name and syncs the World Hunters directory. */
export const PATCH = route(async (request) => {
  const user = await requireSession();
  const db = getDb();
  if (!db) return json(503, { error: "db_not_configured", message: "Accounts need a database." });

  const body = await readJson<{ displayName?: string; name?: string }>(request);
  const displayName = String(body.displayName ?? body.name ?? "").trim();
  if (displayName.length < 2 || displayName.length > 40) {
    throw badRequest("Name must be 2 to 40 characters.", "bad_name");
  }

  await Promise.all([
    db.update(users).set({ name: displayName }).where(eq(users.id, user.id)),
    db
      .insert(profiles)
      .values({ userId: user.id, displayName })
      .onConflictDoUpdate({ target: profiles.userId, set: { displayName } }),
  ]);

  after(async () => {
    try {
      await syncHunterToDirectory(user.id);
    } catch {
      // The directory mirror is best effort.
    }
  });
  const profile = await profileOf(user.id);
  return json(200, { ok: true, user: { ...user, name: displayName }, profile });
});

/** Deletes the account and its rows. Requires the password to confirm. */
export const DELETE = route(async (request) => {
  const user = await requireSession();
  const db = getDb();
  if (!db) return json(503, { error: "db_not_configured", message: "Account deletion needs a database." });

  const body = await readJson<{ password?: string }>(request);
  const rows = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
  const hash = rows[0]?.hash ?? null;
  if (hash) {
    const ok = await verifyPassword(body.password ?? "", hash);
    if (!ok) throw badRequest("The password is not correct.", "bad_password");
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
