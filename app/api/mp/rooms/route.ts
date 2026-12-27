import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { rateLimit } from "@/backend/platform/rate-limit";
import { createRoom, listRooms } from "@/backend/mp/server";
import { DIFFICULTIES, MP_MODES } from "@/backend/mp/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async () => {
  try {
    return json(200, { rooms: await listRooms(), modes: MP_MODES });
  } catch {
    return json(503, { error: "db_not_configured", message: "Lobbies need a database. Set DATABASE_URL on the server.", rooms: [] });
  }
});

type Body = { mode?: string; difficulty?: string; language?: string; visibility?: string };

export const POST = route(async (request) => {
  const user = await currentSession();
  if (!user) return json(401, { error: "sign_in_required", message: "Sign in to host a room." });
  if (user.moderationStatus === "suspended") {
    return json(403, { error: "account_suspended", message: "Your account is suspended. Multiplayer is not available while the suspension is active." });
  }
  const limit = await rateLimit(`room-create:${user.id}`, 8, 60_000);
  if (!limit.ok) return json(429, { error: "rate_limited", message: "Too many rooms in one minute." });
  const body = await readJson<Body>(request);
  const mode = MP_MODES.some((item) => item.id === body.mode) ? body.mode! : "duel";
  const difficulty = (DIFFICULTIES as readonly string[]).includes(body.difficulty ?? "") ? (body.difficulty as "easy" | "normal" | "hard") : "normal";
  const language = typeof body.language === "string" ? body.language.slice(0, 20) : "javascript";
  const visibility = body.visibility === "private" ? "private" : "public";
  try {
    const room = await createRoom({ hostId: user.id, mode, difficulty, language, visibility });
    return json(201, { room: { code: room.code, mode: room.mode, difficulty: room.difficulty, language: room.language, status: room.status, visibility: room.visibility } });
  } catch {
    return json(503, { error: "db_not_configured", message: "Rooms need a database." });
  }
});
