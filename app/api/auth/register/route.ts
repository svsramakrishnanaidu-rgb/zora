import { eq } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { auditLogs, profiles, authTokens, users } from "@/database/schema";
import { createSession } from "@/backend/auth/session";
import { after } from "next/server";
import { syncHunterToDirectory } from "@/backend/world-hunters/server";
import { checkPassword, hashPassword } from "@/backend/auth/password";
import { emailIsValid, hashToken, minutesFromNow, newToken, normalizeEmail } from "@/backend/auth/tokens";
import { badRequest, json, readJson, route, tooMany } from "@/backend/platform/http";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";
import { appOrigin, emailConfigured, sendEmail } from "@/backend/auth/email";
import { log } from "@/backend/platform/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = { email?: string; password?: string; name?: string; path?: string };

const PASSWORD_MESSAGE: Record<string, string> = {
  short: "Use at least 10 characters.",
  weak: "Use at least one letter and one number.",
  long: "That password is too long.",
};

export const POST = route(async (request) => {
  const limit = await rateLimit(clientKey(request, "register"), 5, 60 * 60 * 1000);
  if (!limit.ok) throw tooMany("Too many sign-ups from this network. Try again later.");

  const db = getDb();
  if (!db) {
    return json(503, {
      error: "db_not_configured",
      message: "Accounts need a database. Set DATABASE_URL on the server. Guest progress still works.",
    });
  }

  const body = await readJson<Body>(request);
  const email = normalizeEmail(body.email ?? "");
  const password = body.password ?? "";
  const name = (body.name ?? "").trim();
  const path = body.path === "dsa" || body.path === "fullstack" ? body.path : "dual";

  if (!emailIsValid(email)) throw badRequest("Enter a valid email address.", "bad_email");
  const problem = checkPassword(password);
  if (problem) throw badRequest(PASSWORD_MESSAGE[problem] ?? "Choose a stronger password.", "weak_password");
  if (name.length < 2 || name.length > 40) throw badRequest("Name must be 2 to 40 characters.", "bad_name");

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing.length > 0) throw badRequest("An account with this email already exists.", "email_taken");

  const passwordHash = await hashPassword(password);
  let inserted: { id: string; email: string; name: string; role: "learner" | "mentor" | "admin" }[];
  try {
    inserted = await db
      .insert(users)
      .values({ email, name, passwordHash })
      .returning({ id: users.id, email: users.email, name: users.name, role: users.role });
  } catch (error) {
    // Two sign-ups can pass the check above at the same time. The unique index
    // decides the winner; the other request gets a clear 400, never a 500.
    const code = (error as { code?: string }).code ?? (error as { cause?: { code?: string } }).cause?.code;
    if (code === "23505") throw badRequest("An account with this email already exists.", "email_taken");
    throw error;
  }

  const user = inserted[0];
  const verifyToken = newToken();
  await Promise.all([
    db.insert(profiles).values({ userId: user.id, displayName: name, path }),
    db.insert(authTokens).values({
      userId: user.id,
      kind: "verify",
      tokenHash: hashToken(verifyToken),
      expiresAt: minutesFromNow(60 * 24),
    }),
    db.insert(auditLogs).values({ actorId: user.id, action: "user.register", target: user.id }),
    createSession(user.id, request),
  ]);
  after(async () => {
    try {
      await syncHunterToDirectory(user.id);
    } catch {
      // The directory mirror is best effort.
    }
  });

  const verifyLink = `${appOrigin(request)}/api/auth/verify-email?token=${encodeURIComponent(verifyToken)}`;
  let emailStatus: "sent" | "failed" | "not_configured" = "not_configured";
  if (emailConfigured()) {
    const sent = await sendEmail({
      to: email,
      subject: "Confirm your zora email",
      text: `Confirm your email address: ${verifyLink}\n\nThis link expires in 24 hours. If you did not create an account, ignore this email.`,
      html: `<p>Confirm your email address:</p><p><a href="${verifyLink}">Confirm email</a></p><p>This link expires in 24 hours. If you did not create an account, ignore this email.</p>`,
    });
    emailStatus = sent.ok ? "sent" : "failed";
  }
  log("info", "user_registered", { userId: user.id, emailStatus });

  return json(201, {
    user: { id: user.id, email: user.email, name: user.name, role: user.role, emailVerified: false },
    // A dev link is returned only when no email was sent outside production.
    verifyUrl:
      process.env.NODE_ENV === "production" || emailStatus === "sent"
        ? undefined
        : `/api/auth/verify-email?token=${verifyToken}`,
    emailStatus,
    emailNotice:
      emailStatus === "sent"
        ? "We sent a confirmation link to your email."
        : emailStatus === "failed"
          ? "The confirmation email could not be sent. Try again later."
          : "Email delivery is not connected yet. The address stays unverified until you confirm it.",
  });
});
