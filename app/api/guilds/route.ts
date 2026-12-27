import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { createGuild, listGuilds } from "@/backend/mp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async () => {
  try {
    return json(200, { guilds: await listGuilds() });
  } catch {
    return json(503, { error: "db_not_configured", guilds: [] });
  }
});

export const POST = route(async (request) => {
  const user = await currentSession();
  if (!user) return json(401, { error: "sign_in_required", message: "Sign in to create a guild." });
  if (user.moderationStatus === "suspended") {
    return json(403, { error: "account_suspended", message: "Your account is suspended. Guild actions are paused while the suspension is active." });
  }
  const body = await readJson<{ name?: string; tag?: string; description?: string }>(request);
  const name = (body.name ?? "").trim();
  if (name.length < 3) return json(400, { error: "bad_name", message: "Guild name needs at least 3 characters." });
  try {
    const guild = await createGuild(user.id, { name, tag: body.tag ?? "", description: body.description ?? "" });
    return json(201, { guild });
  } catch (error) {
    const message = error instanceof Error ? error.message : "failed";
    if (message === "bad_tag") return json(400, { error: message, message: "Use a tag of 2 to 6 letters or digits." });
    if (message === "db_not_configured") return json(503, { error: message });
    return json(409, { error: "tag_taken", message: "That guild tag is already used." });
  }
});
