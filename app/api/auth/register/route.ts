import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { auditLogs, profiles, authTokens, users } from "@/lib/db/schema";
import { createSession } from "@/lib/auth/session";
import { after } from "next/server";
import { syncHunterToDirectory } from "@/lib/world-hunters/server";
import { checkPassword, hashPassword } from "@/lib/auth/password";
import { emailIsValid, hashToken, minutesFromNow, newToken, normalizeEmail } from "@/lib/auth/tokens";
import { badRequest, json, readJson, route, tooMany } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { log } from "@/lib/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = { email?: string; password?: string; name?: string; path?: string };

const PASSWORD_MESSAGE: Record<string, string> = {
  short: "Use at least 10 characters.",
  weak: "Use at least one letter and one number.",
  long: "That password is too long.",
};

export const POST = route(async (request) => {
  const limit = rateLimit(clientKey(request, "register"), 5, 60 * 60 * 1000);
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
  await db.insert(profiles).values({ userId: user.id, displayName: name, path });

  const verifyToken = newToken();
  await db.insert(authTokens).values({
    userId: user.id,
    kind: "verify",
    tokenHash: hashToken(verifyToken),
    expiresAt: minutesFromNow(60 * 24),
  });

  await db.insert(auditLogs).values({ actorId: user.id, action: "user.register", target: user.id });
  await createSession(user.id, request);
  after(async () => {
    try {
      await syncHunterToDirectory(user.id);
    } catch {
      // The directory mirror is best effort.
    }
  });
  log("info", "user_registered", { userId: user.id });

  return json(201, {
    user: { id: user.id, email: user.email, name: user.name, role: user.role, emailVerified: false },
    // No email service is connected yet, so the link is shown only outside production.
    verifyUrl: process.env.NODE_ENV === "production" ? undefined : `/api/auth/verify-email?token=${verifyToken}`,
    emailNotice: "Email delivery is not connected yet. The address stays unverified until you confirm it.",
  });
});
