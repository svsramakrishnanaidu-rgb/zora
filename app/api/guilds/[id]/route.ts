import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { guildDetail, joinGuild, leaveGuild } from "@/backend/mp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (_request: Request, context: Ctx) => {
  const { id } = await context.params;
  try {
    return json(200, await guildDetail(id));
  } catch (error) {
    const message = error instanceof Error ? error.message : "failed";
    if (message === "guild_not_found") return json(404, { error: message });
    return json(503, { error: "db_not_configured" });
  }
});

export const POST = route(async (request: Request, context: Ctx) => {
  const { id } = await context.params;
  const user = await currentSession();
  if (!user) return json(401, { error: "sign_in_required", message: "Sign in to join a guild." });
  if (user.moderationStatus === "suspended") {
    return json(403, { error: "account_suspended", message: "Your account is suspended. Guild actions are paused while the suspension is active." });
  }
  const body = await readJson<{ action?: string }>(request);
  try {
    if (body.action === "leave") {
      await leaveGuild(id, user.id);
      return json(200, { left: true });
    }
    return json(200, await joinGuild(id, user.id));
  } catch (error) {
    const message = error instanceof Error ? error.message : "failed";
    if (message === "already_in_guild") return json(409, { error: message, message: "Leave your current guild first." });
    return json(400, { error: message, message: "The guild action failed." });
  }
});
