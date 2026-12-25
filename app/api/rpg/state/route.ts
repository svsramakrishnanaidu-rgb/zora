import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { rpgSummary, saveRpgSettings } from "@/backend/rpg/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await currentSession();
  if (!user) {
    return json(200, { signedIn: false, account: null, note: "Local progress is active. Sign in to store rewards on the server." });
  }
  const summary = await rpgSummary(user.id);
  return json(200, { signedIn: true, account: summary });
});

/** Stores avatar, class, title and cosmetic choices. No rewards are written here. */
export const PATCH = route(async (request) => {
  const user = await currentSession();
  if (!user) {
    return json(401, { error: "sign_in_required", message: "Sign in to sync character choices." });
  }
  const body = await readJson<{ rpg?: unknown }>(request);
  try {
    return json(200, await saveRpgSettings(user.id, body.rpg));
  } catch (error) {
    const message = error instanceof Error ? error.message : "save_failed";
    if (message === "db_not_configured") return json(503, { error: message, message: "A database is needed to sync." });
    return json(400, { error: message, message: "The character data was rejected." });
  }
});
