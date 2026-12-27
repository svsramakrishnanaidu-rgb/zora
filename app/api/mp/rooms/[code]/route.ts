import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { joinRoom, leaveRoom, roomState, setReady, startMatch, submitWork } from "@/backend/mp/server";
import { getDb } from "@/backend/db/index";
import { mpEvents, mpRooms } from "@/database/schema";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ code: string }> };

function failure(error: unknown) {
  const message = error instanceof Error ? error.message : "failed";
  const map: Record<string, [number, string]> = {
    room_not_found: [404, "No room has that code."],
    room_started: [409, "The match already started."],
    not_host: [403, "Only the host can start the match."],
    need_two: [409, "Two ready players are needed."],
    not_ready: [409, "Every player must press ready first."],
    already_started: [409, "This match already started."],
    not_live: [409, "The match is not live."],
    no_clock: [409, "The server clock is not set."],
    not_in_room: [403, "You are not in this room."],
    already_finished: [409, "Your result is already recorded."],
    db_not_configured: [503, "Multiplayer needs a database."],
  };
  const [status, text] = map[message] ?? [400, "The action could not be done."];
  return json(status, { error: message, message: text });
}

export const GET = route(async (request: Request, context: Ctx) => {
  const { code } = await context.params;
  const user = await currentSession();
  if (!user) return json(401, { error: "sign_in_required", message: "Sign in to open a match." });
  if (user.moderationStatus === "suspended") {
    return json(403, { error: "account_suspended", message: "Your account is suspended. Multiplayer is not available while the suspension is active." });
  }
  try {
    return json(200, await roomState(code, user.id));
  } catch (error) {
    return failure(error);
  }
});

export const POST = route(async (request: Request, context: Ctx) => {
  const { code } = await context.params;
  const user = await currentSession();
  if (!user) return json(401, { error: "sign_in_required", message: "Sign in to play a match." });
  if (user.moderationStatus === "suspended") {
    return json(403, { error: "account_suspended", message: "Your account is suspended. Multiplayer is not available while the suspension is active." });
  }
  const body = await readJson<{
    action?: string;
    ready?: boolean;
    spectating?: boolean;
    role?: string;
    passed?: number;
    total?: number;
    progress?: number;
    finished?: boolean;
    source?: string;
    chat?: string;
  }>(request);
  const db = getDb();
  if (!db) return json(503, { error: "db_not_configured", message: "Multiplayer needs a database." });

  try {
    switch (body.action) {
      case "join":
        await joinRoom(code, user.id, { spectating: Boolean(body.spectating), role: body.role });
        return json(200, await roomState(code, user.id));
      case "ready":
        return json(200, await setReady(code, user.id, Boolean(body.ready)));
      case "start":
        return json(200, { room: await startMatch(code, user.id) });
      case "leave":
        await leaveRoom(code, user.id);
        return json(200, { left: true });
      case "submit": {
        if (typeof body.source === "string" && body.source.length > 40_000) return json(413, { error: "source_too_large" });
        const result = await submitWork({
          code,
          userId: user.id,
          passed: Number(body.passed ?? 0),
          total: Number(body.total ?? 1),
          progress: Number(body.progress ?? 0),
          finished: Boolean(body.finished),
          source: body.source ?? "",
        });
        return json(200, result);
      }
      case "chat": {
        const text = (body.chat ?? "").trim();
        if (!text || text.length > 400) return json(400, { error: "bad_chat", message: "Chat needs 1 to 400 characters." });
        const room = await db.select({ id: mpRooms.id, status: mpRooms.status }).from(mpRooms).where(eq(mpRooms.code, code.toUpperCase())).limit(1);
        if (!room[0]) return json(404, { error: "room_not_found" });
        await db.insert(mpEvents).values({ roomId: room[0].id, userId: user.id, kind: "chat", body: { text, name: user.name.slice(0, 40) } });
        return json(200, { sent: true });
      }
      default:
        return json(400, { error: "bad_action", message: "Unknown action." });
    }
  } catch (error) {
    return failure(error);
  }
});
