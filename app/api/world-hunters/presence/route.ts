import { NextResponse } from "next/server";
import { currentSession } from "@/backend/auth/session";
import { getWorldHuntersHub, type PresenceStatus } from "@/backend/world-hunters/hub";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await currentSession();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (user.moderationStatus === "suspended") {
    return NextResponse.json({ error: "account_suspended", message: "Your account is suspended. Live presence is paused while the suspension is active." }, { status: 403, headers: { "cache-control": "no-store" } });
  }
  let body: { connectionId?: unknown; status?: unknown; heartbeat?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const connectionId = typeof body.connectionId === "string" ? body.connectionId : "";
  if (!connectionId || connectionId.length > 80) {
    return NextResponse.json({ error: "bad_connection" }, { status: 400 });
  }
  const hub = getWorldHuntersHub();
  void hub.ensureStarted().catch(() => undefined);
  const status: PresenceStatus | null = body.status === "online" ? "online" : body.status === "idle" ? "idle" : null;
  let ok: boolean;
  if (status) ok = await hub.updateConnectionStatus(connectionId, user.id, status);
  else ok = await hub.heartbeat(connectionId, user.id);
  if (!ok) {
    return NextResponse.json(
      { ok: false, error: "connection_not_found", statuses: hub.getPresenceSnapshot() },
      { status: 404, headers: { "cache-control": "no-store" } },
    );
  }
  return NextResponse.json(
    { ok: true, status: status ?? "online", statuses: hub.getPresenceSnapshot() },
    { headers: { "cache-control": "no-store" } },
  );
}
