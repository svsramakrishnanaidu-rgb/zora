import { after } from "next/server";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { authTokens, sessions, users } from "@/database/schema";
import { checkPassword, hashPassword } from "@/backend/auth/password";
import { emailIsValid, hashToken, minutesFromNow, newToken, normalizeEmail } from "@/backend/auth/tokens";
import { badRequest, json, readJson, route, tooMany } from "@/backend/platform/http";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";
import { appOrigin, emailConfigured, sendEmail } from "@/backend/auth/email";
import { log } from "@/backend/platform/log";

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
    const limit = await rateLimit(clientKey(request, "forgot"), 5, 30 * 60 * 1000);
    if (!limit.ok) throw tooMany("Too many reset requests. Try again later.");

    const email = normalizeEmail(body.email ?? "");
    if (!emailIsValid(email)) throw badRequest("Enter a valid email address.", "bad_email");

    const rows = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    let resetUrl: string | undefined;
    const configured = emailConfigured();
    if (rows[0]) {
      const token = newToken();
      await db.insert(authTokens).values({
        userId: rows[0].id,
        kind: "reset",
        tokenHash: hashToken(token),
        expiresAt: minutesFromNow(30),
      });
      const resetLink = `${appOrigin(request)}/reset?token=${encodeURIComponent(token)}`;
      if (configured) {
        // Send after the reply so request timing does not reveal whether an account exists.
        after(async () => {
          const sent = await sendEmail({
            to: email,
            subject: "Reset your zora password",
            text: `Reset your password: ${resetLink}\n\nThis link expires in 30 minutes and works once. If you did not ask for this, ignore this email.`,
            html: `<p>Reset your password:</p><p><a href="${resetLink}">Choose a new password</a></p><p>This link expires in 30 minutes and works once. If you did not ask for this, ignore this email.</p>`,
          });
          log("info", "password_reset_email", { userId: rows[0].id, emailSent: sent.ok });
        });
      } else if (process.env.NODE_ENV !== "production") {
        resetUrl = `/reset?token=${token}`;
      }
      log("info", "password_reset_requested", { userId: rows[0].id, emailConfigured: configured });
    }
    // Always the same reply, so the endpoint cannot reveal which emails exist.
    return json(200, {
      ok: true,
      message: configured
        ? "If that email has an account, a reset link is on its way."
        : "If that email has an account, a reset link was created.",
      resetUrl,
      emailNotice: configured ? "Check the inbox for that address." : "Email delivery is not connected yet.",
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
    const now = new Date();
    await Promise.all([
      db.update(users).set({ passwordHash: hash, updatedAt: now }).where(eq(users.id, row.userId)),
      db.update(authTokens).set({ usedAt: now }).where(eq(authTokens.id, row.id)),
      // Every old session stops working after a password reset.
      db.update(sessions).set({ revokedAt: now }).where(eq(sessions.userId, row.userId)),
    ]);
    log("info", "password_reset_done", { userId: row.userId });
    return json(200, { ok: true, message: "Password changed. Please sign in." });
  }

  throw badRequest("Set mode to forgot or reset.", "bad_mode");
});
