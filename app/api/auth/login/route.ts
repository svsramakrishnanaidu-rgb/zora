import { after } from "next/server";
import { eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { syncHunterToDirectory } from "@/lib/world-hunters/server";
import { emailIsValid, normalizeEmail } from "@/lib/auth/tokens";
import { badRequest, json, readJson, route, tooMany, unauthorized } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { log } from "@/lib/log";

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

  const ipLimit = rateLimit(clientKey(request, "login-ip"), 20, 15 * 60 * 1000);
  const emailLimit = rateLimit(`login-email:${email}`, 8, 15 * 60 * 1000);
  if (!ipLimit.ok || !emailLimit.ok) throw tooMany("Too many attempts. Wait a few minutes.");

  const rows = await db
    .select({ id: users.id, email: users.email, name: users.name, role: users.role, hash: users.passwordHash, verified: users.emailVerifiedAt })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  const user = rows[0];

  // Same message and similar work for unknown email and wrong password.
  const ok = user ? await verifyPassword(password, user.hash) : await verifyPassword(password, "scrypt$00$00");
  if (!user || !ok) {
    log("warn", "login_failed", { email });
    throw unauthorized("Email or password is not correct.");
  }

  await createSession(user.id, request);
  // Mirror sync runs after the response so sign-in is not held by Supabase.
  after(async () => {
    try {
      await syncHunterToDirectory(user.id);
    } catch {
      // The directory mirror is best effort.
    }
  });
  log("info", "login_ok", { userId: user.id });
  return json(200, {
    user: { id: user.id, email: user.email, name: user.name, role: user.role, emailVerified: Boolean(user.verified) },
  });
});
