import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { rateLimit } from "@/backend/platform/rate-limit";
import { findMatch } from "@/backend/mp/server";
import { DIFFICULTIES, MP_MODES } from "@/backend/mp/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async (request) => {
  const user = await currentSession();
  if (!user) return json(401, { error: "sign_in_required", message: "Sign in to enter matchmaking." });
  if (user.moderationStatus === "suspended") {
    return json(403, { error: "account_suspended", message: "Your account is suspended. Matchmaking is not available while the suspension is active." });
  }
  const limit = await rateLimit(`matchmake:${user.id}`, 20, 60_000);
  if (!limit.ok) return json(429, { error: "rate_limited" });

  const body = await readJson<{ mode?: string; difficulty?: string; language?: string }>(request);
  const mode = MP_MODES.some((item) => item.id === body.mode) ? body.mode! : "duel";
  const difficulty = (DIFFICULTIES as readonly string[]).includes(body.difficulty ?? "") ? (body.difficulty as "easy" | "normal" | "hard") : "normal";
  const language = typeof body.language === "string" ? body.language.slice(0, 20) : "javascript";

  try {
    const result = await findMatch(user.id, { mode, difficulty, language });
    return json(200, result.matched ? { matched: true, code: result.code } : { matched: false, message: "No opponent yet. Stay in the lobby; the search runs again." });
  } catch {
    return json(503, { error: "db_not_configured", message: "Matchmaking needs a database." });
  }
});
