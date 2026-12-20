import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { oauthAccounts, profiles, users } from "@/lib/db/schema";
import { oauthConfig, checkState, type Provider } from "@/lib/auth/oauth";
import { createSession } from "@/lib/auth/session";
import { syncHunterToDirectory } from "@/lib/world-hunters/server";
import { json, route } from "@/lib/http";
import { log } from "@/lib/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Identity = { subject: string; email: string; name: string };

async function exchange(provider: Provider, code: string, requestUrl: string): Promise<Identity | null> {
  const config = oauthConfig(provider, requestUrl);
  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code,
    redirect_uri: config.redirectUri,
    grant_type: "authorization_code",
  });

  const tokenResponse = await fetch(config.tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body,
  });
  if (!tokenResponse.ok) return null;
  const tokenJson = (await tokenResponse.json()) as { access_token?: string };
  const token = tokenJson.access_token;
  if (!token) return null;

  if (provider === "google") {
    const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!info.ok) return null;
    const data = (await info.json()) as { sub?: string; email?: string; name?: string };
    if (!data.sub || !data.email) return null;
    return { subject: data.sub, email: data.email, name: data.name || data.email.split("@")[0] };
  }

  const me = await fetch("https://api.github.com/user", {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
  });
  if (!me.ok) return null;
  const user = (await me.json()) as { id?: number; login?: string; name?: string; email?: string | null };
  let email = user.email ?? null;
  if (!email) {
    const emails = await fetch("https://api.github.com/user/emails", {
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
    });
    if (emails.ok) {
      const list = (await emails.json()) as { email: string; primary: boolean; verified: boolean }[];
      email = list.find((item) => item.primary && item.verified)?.email ?? null;
    }
  }
  if (!user.id || !email) return null;
  return { subject: String(user.id), email, name: user.name || user.login || "Learner" };
}

export const GET = route(async (request, context: { params: Promise<{ provider: string }> }) => {
  const { provider } = await context.params;
  if (provider !== "google" && provider !== "github") {
    return json(404, { error: "unknown_provider" });
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const store = await cookies();
  const stored = store.get("zora_oauth_state")?.value ?? "";
  store.delete("zora_oauth_state");

  if (!code || !state || !stored || state !== stored || !checkState(state)) {
    return NextResponse.redirect(new URL("/login?error=state", request.url));
  }

  const identity = await exchange(provider as Provider, code, request.url);
  if (!identity) return NextResponse.redirect(new URL("/login?error=provider", request.url));

  const db = getDb();
  if (!db) {
    return json(503, { error: "db_not_configured", message: "Sign-in needs a database." });
  }

  const linked = await db
    .select({ userId: oauthAccounts.userId })
    .from(oauthAccounts)
    .where(and(eq(oauthAccounts.provider, provider), eq(oauthAccounts.providerAccountId, identity.subject)))
    .limit(1);

  let userId = linked[0]?.userId;

  if (!userId) {
    const email = identity.email.toLowerCase();
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing[0]) {
      userId = existing[0].id;
    } else {
      const inserted = await db
        .insert(users)
        .values({ email, name: identity.name.slice(0, 40), emailVerifiedAt: new Date() })
        .returning({ id: users.id });
      userId = inserted[0].id;
      await db.insert(profiles).values({ userId, displayName: identity.name.slice(0, 40) });
    }
    await db.insert(oauthAccounts).values({ userId, provider, providerAccountId: identity.subject });
  }

  await createSession(userId, request);
  void syncHunterToDirectory(userId);
  log("info", "oauth_login", { provider, userId });
  return NextResponse.redirect(new URL("/account", request.url));
});
