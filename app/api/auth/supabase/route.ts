import { after } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { profiles, users } from "@/database/schema";
import { createSession } from "@/backend/auth/session";
import { syncHunterToDirectory } from "@/backend/world-hunters/server";
import { verifySupabaseAccessToken } from "@/backend/auth/supabase";
import { badRequest, json, readJson, route, tooMany } from "@/backend/platform/http";
import { log } from "@/backend/platform/log";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";
import { createMfaChallenge, noteSuspiciousLogin } from "@/backend/auth/login";
import { isMfaEnabled } from "@/backend/auth/mfa";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  const db = getDb();
  if (!db) {
    return json(503, { error: "db_not_configured", message: "Accounts need a database. Set DATABASE_URL on the server." });
  }

  const limit = await rateLimit(clientKey(request, "auth-supabase"), 15, 15 * 60 * 1000);
  if (!limit.ok) throw tooMany("Too many sign-in attempts. Wait a few minutes.");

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
  const existing = await db
    .select({ id: users.id, email: users.email, name: users.name, role: users.role })
    .from(users)
    .where(and(eq(users.email, email), isNull(users.deletedAt)))
    .limit(1);

  let userId: string;
  if (existing[0]) {
    userId = existing[0].id;
    await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
  } else {
    try {
      const inserted = await db
        .insert(users)
        .values({ email, name: identity.name, passwordHash: null, emailVerifiedAt: new Date() })
        .returning({ id: users.id });
      userId = inserted[0].id;
      const profileExists = await db.select({ userId: profiles.userId }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
      if (!profileExists[0]) {
        await db.insert(profiles).values({ userId, displayName: identity.name });
      }
    } catch {
      throw badRequest("Sign-in could not be completed. Try again.", "signin_failed");
    }
  }

  if (await isMfaEnabled(userId)) {
    const mfaToken = await createMfaChallenge(userId);
    log("info", "supabase_oauth_mfa_challenge", { userId });
    return json(200, { ok: false, mfaRequired: true, mfaToken, message: "Enter the code from your authenticator app." });
  }

  await noteSuspiciousLogin(userId, request);
  await createSession(userId, request);
  after(async () => {
    try {
      await syncHunterToDirectory(userId);
    } catch {
      // The directory mirror is best effort.
    }
  });
  log("info", "supabase_oauth_login", { userId });
  return json(200, { ok: true });
});
