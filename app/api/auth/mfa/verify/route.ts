import { after } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { authTokens, users } from "@/database/schema";
import { badRequest, json, readJson, route, tooMany, unauthorized } from "@/backend/platform/http";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";
import { createSession } from "@/backend/auth/session";
import { syncHunterToDirectory } from "@/backend/world-hunters/server";
import { hashToken } from "@/backend/auth/tokens";
import { consumeMfaChallenge, MFA_TOKEN_KIND, noteSuspiciousLogin } from "@/backend/auth/login";
import { verifySecondFactor } from "@/backend/auth/mfa";
import { log } from "@/backend/platform/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Second step of sign-in. The challenge token is single use and short lived. */
export const POST = route(async (request) => {
  const db = getDb();
  if (!db) {
    return json(503, { error: "db_not_configured", message: "Accounts need a database. Set DATABASE_URL on the server." });
  }

  const body = await readJson<{ mfaToken?: string; code?: string }>(request, 4_000);
  const token = String(body.mfaToken ?? "").trim();
  const code = String(body.code ?? "").trim();
  if (!token || !code) throw badRequest("Enter the six-digit code or a recovery code.", "missing_fields");

  const [ipLimit, tokenLimit] = await Promise.all([
    rateLimit(clientKey(request, "mfa-verify-ip"), 30, 15 * 60 * 1000),
    rateLimit(`mfa-verify-token:${hashToken(token).slice(0, 24)}`, 8, 15 * 60 * 1000),
  ]);
  if (!ipLimit.ok || !tokenLimit.ok) throw tooMany("Too many attempts. Wait a few minutes.");

  const rows = await db
    .select({ id: authTokens.id, userId: authTokens.userId, expiresAt: authTokens.expiresAt })
    .from(authTokens)
    .where(and(eq(authTokens.tokenHash, hashToken(token)), eq(authTokens.kind, MFA_TOKEN_KIND), isNull(authTokens.usedAt)))
    .limit(1);
  const challenge = rows[0];
  if (!challenge || challenge.expiresAt.getTime() <= Date.now()) {
    throw unauthorized("The verification step expired. Sign in again.");
  }

  const verified = await verifySecondFactor(challenge.userId, code);
  if (!verified.ok) {
    log("warn", "login_mfa_failed", { userId: challenge.userId });
    throw unauthorized("That code is not correct.");
  }

  if (!(await consumeMfaChallenge(token, challenge.userId, challenge.id))) {
    throw unauthorized("The verification step expired. Sign in again.");
  }

  const userRows = await db
    .select({ id: users.id, email: users.email, name: users.name, role: users.role, verified: users.emailVerifiedAt })
    .from(users)
    .where(and(eq(users.id, challenge.userId), isNull(users.deletedAt)))
    .limit(1);
  const user = userRows[0];
  if (!user) throw unauthorized("Sign in again.");

  await noteSuspiciousLogin(user.id, request);
  await createSession(user.id, request);
  after(async () => {
    try {
      await syncHunterToDirectory(user.id);
    } catch {
      // The directory mirror is best effort.
    }
  });
  log("info", "login_mfa_ok", { userId: user.id, method: verified.method });
  return json(200, {
    ok: true,
    user: { id: user.id, email: user.email, name: user.name, role: user.role, emailVerified: Boolean(user.verified) },
  });
});
