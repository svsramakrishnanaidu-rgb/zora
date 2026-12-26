import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { rateLimit } from "@/backend/platform/rate-limit";
import { adminOverview, changeRole, databaseHealth, listFlags, listUsers, moderationQueue, resolveReport, setFlag } from "@/backend/admin/server";
import { ROLES, adminCacheHeaders } from "@/backend/admin/index";
import { isMfaEnabled } from "@/backend/auth/mfa";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function gate(status: number, body: unknown) {
  return json(status, body, adminCacheHeaders());
}

export const GET = route(async (request) => {
  const user = await currentSession();
  if (!user) return gate(401, { error: "sign_in_required", message: "Sign in as an admin." });
  if (user.role !== "admin") return gate(403, { error: "forbidden", message: "This page needs an admin account." });
  if (!(await isMfaEnabled(user.id))) {
    return gate(403, { error: "mfa_required", message: "Turn on two-step verification in your account before using admin tools." });
  }
  const section = new URL(request.url).searchParams.get("section") ?? "overview";
  try {
    if (section === "users") return gate(200, { users: await listUsers() });
    if (section === "moderation") return gate(200, await moderationQueue());
    if (section === "flags") return gate(200, { flags: await listFlags() });
    if (section === "health") return gate(200, { database: await databaseHealth() });
    return gate(200, await adminOverview());
  } catch {
    return gate(503, { error: "db_not_configured", message: "Administration needs a database." });
  }
});

export const POST = route(async (request) => {
  const user = await currentSession();
  if (!user) return gate(401, { error: "sign_in_required" });
  if (user.role !== "admin") return gate(403, { error: "forbidden", message: "This action needs an admin account." });
  if (!(await isMfaEnabled(user.id))) {
    return gate(403, { error: "mfa_required", message: "Turn on two-step verification in your account before using admin tools." });
  }
  const limit = await rateLimit(`admin:${user.id}`, 40, 60_000);
  if (!limit.ok) return gate(429, { error: "rate_limited" });

  const body = await readJson<{ action?: string; targetId?: string; role?: string; reportId?: string; status?: string; key?: string; enabled?: boolean }>(request);
  try {
    switch (body.action) {
      case "role": {
        const role = ROLES.includes((body.role ?? "") as (typeof ROLES)[number]) ? (body.role as (typeof ROLES)[number]) : null;
        if (!role || !body.targetId) return gate(400, { error: "bad_role", message: "Choose a target and a valid role." });
        return gate(200, await changeRole({ id: user.id, role: "admin" }, body.targetId, role));
      }
      case "resolve": {
        if (!body.reportId || (body.status !== "resolved" && body.status !== "dismissed")) return gate(400, { error: "bad_report" });
        return gate(200, await resolveReport(user.id, body.reportId, body.status));
      }
      case "flag": {
        if (!body.key) return gate(400, { error: "bad_flag" });
        return gate(200, await setFlag(user.id, body.key, Boolean(body.enabled)));
      }
      default:
        return gate(400, { error: "bad_action" });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "failed";
    const map: Record<string, [number, string]> = {
      user_not_found: [404, "No user has that id."],
      unknown_flag: [400, "That flag is not on the list."],
      db_not_configured: [503, "A database is needed."],
    };
    if (map[message]) return gate(map[message][0], { error: message, message: map[message][1] });
    return gate(400, { error: message, message });
  }
});
