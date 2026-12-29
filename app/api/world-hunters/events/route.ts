import { NextResponse } from "next/server";
import { currentHunterSession } from "@/backend/auth/session";
import { ensureHunterProfile } from "@/backend/world-hunters/server";
import { getWorldHuntersHub, type HubEvent } from "@/backend/world-hunters/hub";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  const user = await currentHunterSession();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (user.moderationStatus === "suspended") {
    return NextResponse.json({ error: "account_suspended", message: "Your account is suspended. Live presence is paused while the suspension is active." }, { status: 403, headers: { "cache-control": "no-store" } });
  }

  const prefs = user.hunter ?? await ensureHunterProfile(user.id);
  const showPresence = prefs.visible && prefs.showPresence;

  const hub = getWorldHuntersHub();
  if (!hub.hasCapacity()) {
    return NextResponse.json(
      { error: "presence_capacity", message: "The live directory is at capacity on this server. Try again shortly." },
      { status: 503, headers: { "cache-control": "no-store", "retry-after": "5" } },
    );
  }
  // registerConnection starts Realtime in the background and immediately sends local presence.
  const encoder = new TextEncoder();
  let closed = false;
  let cleanup: (() => Promise<void>) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          closed = true;
        }
      };
      const registration = await hub.registerConnection(user.id, prefs.publicId, showPresence, user.sessionId, (event: HubEvent) => {
        send(event);
      });
      cleanup = registration.cleanup;
      send({
        type: "ready",
        statuses: hub.getPresenceSnapshot(),
        online: hub.getOnlinePublicIds(),
        connectionId: registration.connectionId,
        selfPublicId: prefs.publicId,
        canShowPresence: showPresence,
      });

      heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          void close();
        }
      }, 15000);
      // The client heartbeat POST refreshes the presence row. This server ping
      // only detects a dead stream; it does not extend the offline timeout.

      const close = async () => {
        if (closed) return;
        closed = true;
        if (heartbeat) clearInterval(heartbeat);
        heartbeat = null;
        if (cleanup) {
          const fn = cleanup;
          cleanup = null;
          await fn();
        }
        try {
          controller.close();
        } catch {
          // The stream may already be closed.
        }
      };

      request.signal.addEventListener("abort", () => {
        void close();
      });
    },
    cancel() {
      closed = true;
      if (heartbeat) clearInterval(heartbeat);
      heartbeat = null;
      if (cleanup) {
        const fn = cleanup;
        cleanup = null;
        void fn();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
