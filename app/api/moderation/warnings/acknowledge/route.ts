import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { ModerationError, acknowledgeWarning } from "@/backend/moderation/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A signed-in user acknowledges one of their own active warning banners. */
export const POST = route(async (request) => {
  const user = await currentSession();
  if (!user) return json(401, { error: "sign_in_required", message: "Sign in to acknowledge this warning." });
  const body = await readJson<{ warningId?: unknown }>(request, 2_000);
  const warningId = typeof body.warningId === "string" ? body.warningId.trim() : "";
  if (!warningId) return json(400, { error: "bad_warning", message: "Choose a warning to acknowledge." });
  try {
    const result = await acknowledgeWarning(user.id, warningId);
    return json(200, { ok: true, warningId: result.id, acknowledgedAt: result.acknowledgedAt });
  } catch (error) {
    if (error instanceof ModerationError) return json(error.status, { error: error.code, message: error.message });
    throw error;
  }
});
