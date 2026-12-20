import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { authTokens, sessions, users } from "@/lib/db/schema";
import { checkPassword, hashPassword } from "@/lib/auth/password";
import { emailIsValid, hashToken, minutesFromNow, newToken, normalizeEmail } from "@/lib/auth/tokens";
import { badRequest, json, readJson, route, tooMany } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { log } from "@/lib/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = { mode?: "forgot" | "reset"; email?: string; token?: string; password?: string };

export const POST = route(async (request) => {
  const db = getDb();
  if (!db) {
    return json(503, {
      error: "db_not_configured",
      message: "Password reset needs a database. Set DATABASE_URL on the server.",
    });
  }

  const body = await readJson<Body>(request);

  if (body.mode === "forgot") {
    const limit = rateLimit(clientKey(request, "forgot"), 5, 30 * 60 * 1000);
    if (!limit.ok) throw tooMany("Too many reset requests. Try again later.");

    const email = normalizeEmail(body.email ?? "");
    if (!emailIsValid(email)) throw badRequest("Enter a valid email address.", "bad_email");

    const rows = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    let resetUrl: string | undefined;
    if (rows[0]) {
      const token = newToken();
      await db.insert(authTokens).values({
        userId: rows[0].id,
        kind: "reset",
        tokenHash: hashToken(token),
        expiresAt: minutesFromNow(30),
      });
      if (process.env.NODE_ENV !== "production") resetUrl = `/reset?token=${token}`;
      log("info", "password_reset_requested", { userId: rows[0].id });
    }
    // Always the same reply, so the endpoint cannot reveal which emails exist.
    return json(200, {
      ok: true,
      message: "If that email has an account, a reset link was created.",
      resetUrl,
      emailNotice: "Email delivery is not connected yet.",
    });
  }

  if (body.mode === "reset") {
    const token = (body.token ?? "").trim();
    const password = body.password ?? "";
    if (!token) throw badRequest("The reset token is missing.", "missing_token");
    const problem = checkPassword(password);
    if (problem) throw badRequest("Use 10+ characters with a letter and a number.", "weak_password");

    const rows = await db
      .select({ id: authTokens.id, userId: authTokens.userId })
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, hashToken(token)),
          eq(authTokens.kind, "reset"),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, new Date()),
        ),
      )
      .limit(1);
    const row = rows[0];
    if (!row) throw badRequest("This reset link expired or was already used.", "bad_token");

    const hash = await hashPassword(password);
    await db.update(users).set({ passwordHash: hash, updatedAt: new Date() }).where(eq(users.id, row.userId));
    await db.update(authTokens).set({ usedAt: new Date() }).where(eq(authTokens.id, row.id));
    // Every old session stops working after a password reset.
    await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.userId, row.userId));
    log("info", "password_reset_done", { userId: row.userId });
    return json(200, { ok: true, message: "Password changed. Please sign in." });
  }

  throw badRequest("Set mode to forgot or reset.", "bad_mode");
});
