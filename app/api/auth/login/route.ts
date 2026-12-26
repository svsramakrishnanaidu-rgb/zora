import { after } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { users } from "@/database/schema";
import { verifyPassword } from "@/backend/auth/password";
import { createSession } from "@/backend/auth/session";
import { syncHunterToDirectory } from "@/backend/world-hunters/server";
import { emailIsValid, normalizeEmail } from "@/backend/auth/tokens";
import { badRequest, json, readJson, route, tooMany, unauthorized } from "@/backend/platform/http";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";
import { log } from "@/backend/platform/log";
import { createMfaChallenge, loginLimits, loginLockedOut, noteSuspiciousLogin, recordLoginFailure } from "@/backend/auth/login";
import { isMfaEnabled } from "@/backend/auth/mfa";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  const db = getDb();
  if (!db) {
    return json(503, {
      error: "db_not_configured",
      message: "Accounts need a database. Set DATABASE_URL on the server.",
    });
  }

  const body = await readJson<{ email?: string; password?: string }>(request);
  const email = normalizeEmail(body.email ?? "");
  const password = body.password ?? "";
  if (!emailIsValid(email) || !password) throw badRequest("Enter your email and password.", "missing_fields");

  const limits = loginLimits();
  const [ipLimit, emailLimit] = await Promise.all([
    rateLimit(clientKey(request, "login-ip"), limits.ipLimit, limits.windowMs),
    rateLimit(`login-email:${email}`, limits.emailLimit, limits.windowMs),
  ]);
  if (!ipLimit.ok || !emailLimit.ok) throw tooMany("Too many attempts. Wait a few minutes.");

  // When a rate-limit store falls back to per-process memory, add a shared
  // database-backed lockout so an outage cannot expose uncontrolled guessing.
  if ((ipLimit.store === "memory" || emailLimit.store === "memory") && (await loginLockedOut(email, request))) {
    throw tooMany("Too many attempts. Wait a few minutes.");
  }

  const started = Date.now();
  const rows = await db
    .select({ id: users.id, email: users.email, name: users.name, role: users.role, hash: users.passwordHash, verified: users.emailVerifiedAt })
    .from(users)
    .where(and(eq(users.email, email), isNull(users.deletedAt)))
    .limit(1);
  const lookupMs = Date.now() - started;
  const user = rows[0];

  // Same message and similar work for unknown email and wrong password.
  const ok = user ? await verifyPassword(password, user.hash) : await verifyPassword(password, "scrypt$00$00");
  const verifiedAt = Date.now();
  const verifyMs = verifiedAt - started - lookupMs;
  if (!user || !ok) {
    await recordLoginFailure(email, request);
    log("warn", "login_failed", { lookupMs, verifyMs });
    throw unauthorized("Email or password is not correct.");
  }

  if (await isMfaEnabled(user.id)) {
    const mfaToken = await createMfaChallenge(user.id);
    log("info", "login_mfa_challenge", { lookupMs, verifyMs });
    return json(200, { mfaRequired: true, mfaToken, message: "Enter the code from your authenticator app." });
  }

  await noteSuspiciousLogin(user.id, request);
  await createSession(user.id, request);
  // Mirror sync runs after the response so sign-in is not held by Supabase.
  after(async () => {
    try {
      await syncHunterToDirectory(user.id);
    } catch {
      // The directory mirror is best effort.
    }
  });
  log("info", "login_ok", { lookupMs, verifyMs, sessionMs: Date.now() - verifiedAt });
  return json(200, {
    user: { id: user.id, email: user.email, name: user.name, role: user.role, emailVerified: Boolean(user.verified) },
  });
});
