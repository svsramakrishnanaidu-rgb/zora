import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { rateLimit } from "@/backend/platform/rate-limit";
import { adminOverview, changeRole, databaseHealth, listFlags, listUsers, setFlag } from "@/backend/admin/server";
import { ROLES, adminCacheHeaders } from "@/backend/admin/index";
import { isMfaEnabled } from "@/backend/auth/mfa";
import { flagUnauthorizedApi } from "@/backend/moderation/guard";
import {
  ModerationError,
  adminIssueWarning,
  adminModerationCenter,
  adminResetWarnings,
  adminResolveUserReport,
  adminRestoreUser,
  adminReviewAppeal,
  adminRevokeWarning,
  adminSuspendUser,
  recordSignal,
} from "@/backend/moderation/server";
import { removeHunterFromDirectory, syncHunterToDirectory } from "@/backend/world-hunters/server";
import { getWorldHuntersHub } from "@/backend/world-hunters/hub";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function gate(status: number, body: unknown) {
  return json(status, body, adminCacheHeaders());
}

async function flagNonAdmin(userId: string, request: Request, write: boolean) {
  try {
    if (write) {
      await recordSignal({
        userId,
        kind: "privilege_escalation",
        path: "/api/admin",
        dedupeKey: `admin-write:${Math.floor(Date.now() / 60_000)}`,
        signals: { method: "POST", note: "non-admin action on admin endpoint" },
      });
    } else {
      await flagUnauthorizedApi({ userId, request, path: "/api/admin", method: "GET", write: false });
    }
  } catch {
    /* detection must not change the 403 reply */
  }
}

export const GET = route(async (request) => {
  const user = await currentSession();
  if (!user) return gate(401, { error: "sign_in_required", message: "Sign in as an admin." });
  if (user.role !== "admin") {
    await flagNonAdmin(user.id, request, false);
    return gate(403, { error: "forbidden", message: "This page needs an admin account." });
  }
  if (!(await isMfaEnabled(user.id))) {
    return gate(403, { error: "mfa_required", message: "Turn on two-step verification in your account before using admin tools." });
  }
  const url = new URL(request.url);
  const section = url.searchParams.get("section") ?? "overview";
  const search = url.searchParams.get("search") ?? undefined;
  try {
    if (section === "users") return gate(200, { users: await listUsers() });
    if (section === "moderation") return gate(200, await adminModerationCenter(search));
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
  if (user.role !== "admin") {
    await flagNonAdmin(user.id, request, true);
    return gate(403, { error: "forbidden", message: "This action needs an admin account." });
  }
  if (!(await isMfaEnabled(user.id))) {
    return gate(403, { error: "mfa_required", message: "Turn on two-step verification in your account before using admin tools." });
  }
  const limit = await rateLimit(`admin:${user.id}`, 40, 60_000);
  if (!limit.ok) return gate(429, { error: "rate_limited" });

  const body = await readJson<{
    action?: string;
    targetId?: string;
    role?: string;
    reportId?: string;
    status?: string;
    key?: string;
    enabled?: boolean;
    userId?: string;
    reason?: string;
    severity?: string;
    note?: string;
    category?: string;
    warningId?: string;
    appealId?: string;
    decision?: string;
  }>(request);
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  try {
    switch (body.action) {
      case "role": {
        const role = ROLES.includes((body.role ?? "") as (typeof ROLES)[number]) ? (body.role as (typeof ROLES)[number]) : null;
        if (!role || !body.targetId) return gate(400, { error: "bad_role", message: "Choose a target and a valid role." });
        return gate(200, await changeRole({ id: user.id, role: "admin" }, body.targetId, role));
      }
      case "resolve": {
        if (!body.reportId || (body.status !== "resolved" && body.status !== "dismissed")) return gate(400, { error: "bad_report" });
        return gate(200, await adminResolveUserReport(user.id, body.reportId, body.status, ""));
      }
      case "flag": {
        if (!body.key) return gate(400, { error: "bad_flag" });
        return gate(200, await setFlag(user.id, body.key, Boolean(body.enabled)));
      }
      case "warn": {
        if (!body.userId || reason.length < 3) return gate(400, { error: "bad_warning", message: "Choose a user and give a reason." });
        return gate(200, await adminIssueWarning(user.id, { userId: body.userId, reason, severity: body.severity, note: body.note ?? "" }));
      }
      case "warn.revoke": {
        if (!body.warningId || reason.length < 3) return gate(400, { error: "bad_warning", message: "Choose a warning and give a reason." });
        return gate(200, await adminRevokeWarning(user.id, body.warningId, reason));
      }
      case "warn.reset": {
        if (!body.userId || reason.length < 3) return gate(400, { error: "bad_reset", message: "Choose a user and give a reason." });
        return gate(200, await adminResetWarnings(user.id, body.userId, reason));
      }
      case "suspend": {
        if (!body.userId || reason.length < 3) return gate(400, { error: "bad_suspend", message: "Choose a user and give a reason." });
        const result = await adminSuspendUser(user.id, { userId: body.userId, reason, category: body.category, note: body.note ?? "" });
        try {
          await getWorldHuntersHub().disconnectUser(body.userId);
        } catch {
          /* presence cleanup is best effort */
        }
        await removeHunterFromDirectory(body.userId).catch(() => undefined);
        return gate(200, result);
      }
      case "restore": {
        if (!body.userId || reason.length < 3) return gate(400, { error: "bad_restore", message: "Choose a user and give a reason." });
        const result = await adminRestoreUser(user.id, body.userId, reason);
        await syncHunterToDirectory(body.userId).catch(() => undefined);
        return gate(200, result);
      }
      case "appeal": {
        const decisionValue = body.decision ?? body.status ?? "";
        if (!body.appealId || !decisionValue) return gate(400, { error: "bad_appeal", message: "Choose an appeal and a decision." });
        return gate(200, await adminReviewAppeal(user.id, body.appealId, decisionValue, body.note ?? reason));
      }
      case "report": {
        if (!body.reportId || !body.status) return gate(400, { error: "bad_report" });
        return gate(200, await adminResolveUserReport(user.id, body.reportId, body.status, body.note ?? reason));
      }
      default:
        return gate(400, { error: "bad_action" });
    }
  } catch (error) {
    if (error instanceof ModerationError) return gate(error.status, { error: error.code, message: error.message });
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
