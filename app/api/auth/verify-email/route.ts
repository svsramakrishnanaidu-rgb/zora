import { and, eq, gt, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/backend/db/index";
import { authTokens, users } from "@/database/schema";
import { hashToken } from "@/backend/auth/tokens";
import { badRequest, json, readJson, route } from "@/backend/platform/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function confirm(token: string) {
  const db = getDb();
  if (!db) return { ok: false as const, status: 503, message: "Email confirmation needs a database." };
  if (!token || token.length > 200) return { ok: false as const, status: 400, message: "That link is not valid." };

  const rows = await db
    .select({ id: authTokens.id, userId: authTokens.userId })
    .from(authTokens)
    .where(
      and(
        eq(authTokens.tokenHash, hashToken(token)),
        eq(authTokens.kind, "verify"),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row) return { ok: false as const, status: 400, message: "This link expired or was already used." };

  const now = new Date();
  await Promise.all([
    db.update(users).set({ emailVerifiedAt: now, updatedAt: now }).where(eq(users.id, row.userId)),
    db.update(authTokens).set({ usedAt: now }).where(eq(authTokens.id, row.id)),
  ]);
  return { ok: true as const, status: 200, message: "Email confirmed." };
}

export const GET = route(async (request) => {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const result = await confirm(token);
  if (result.ok) {
    return NextResponse.redirect(new URL("/account?verified=1", request.url));
  }
  return json(result.status, { error: "verify_failed", message: result.message });
});

export const POST = route(async (request) => {
  const body = await readJson<{ token?: string }>(request);
  const token = body.token?.trim() ?? "";
  if (!token) throw badRequest("A token is required.", "missing_token");
  const result = await confirm(token);
  if (!result.ok) return json(result.status, { error: "verify_failed", message: result.message });
  return json(200, { ok: true, message: result.message });
});
