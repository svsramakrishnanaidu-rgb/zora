import { after } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { profiles, users } from "@/database/schema";
import { createSession } from "@/backend/auth/session";
import { syncHunterToDirectory } from "@/backend/world-hunters/server";
import { verifySupabaseAccessToken } from "@/backend/auth/supabase";
import { badRequest, json, readJson, route } from "@/backend/platform/http";
import { log } from "@/backend/platform/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  const db = getDb();
  if (!db) {
    return json(503, { error: "db_not_configured", message: "Accounts need a database. Set DATABASE_URL on the server." });
  }

  const body = await readJson<{ accessToken?: string }>(request);
  const accessToken = body.accessToken ?? "";
  if (!accessToken) throw badRequest("Missing Supabase access token.", "missing_token");

  const identity = await verifySupabaseAccessToken(accessToken);
  if (!identity) throw badRequest("Supabase sign-in could not be verified.", "invalid_token");
  // An unverified provider email must never link into an existing ZORA account.
  if (!identity.emailVerified) {
    throw badRequest("Verify your email with the sign-in provider, then try again.", "email_not_verified");
  }

  const email = identity.email.toLowerCase();
  const existing = await db.select({ id: users.id, email: users.email, name: users.name, role: users.role }).from(users).where(eq(users.email, email)).limit(1);

  let userId: string;
  if (existing[0]) {
    userId = existing[0].id;
    if (identity.emailVerified) {
      await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
    }
  } else {
    const inserted = await db
      .insert(users)
      .values({ email, name: identity.name, passwordHash: null, emailVerifiedAt: identity.emailVerified ? new Date() : null })
      .returning({ id: users.id });
    userId = inserted[0].id;
    const profileExists = await db.select({ userId: profiles.userId }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
    if (!profileExists[0]) {
      await db.insert(profiles).values({ userId, displayName: identity.name });
    }
  }

  await createSession(userId, request);
  after(async () => {
    try {
      await syncHunterToDirectory(userId);
    } catch {
      // The directory mirror is best effort.
    }
  });
  log("info", "supabase_oauth_login", { userId, email });
  return json(200, { ok: true });
});
