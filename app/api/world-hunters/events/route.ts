import { NextResponse } from "next/server";
import { currentSession } from "@/lib/auth/session";
import { ensureHunterProfile } from "@/lib/world-hunters/server";
import { getWorldHuntersHub } from "@/lib/world-hunters/hub";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await currentSession();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const prefs = await ensureHunterProfile(user.id);
  const showPresence = prefs.visible && prefs.showPresence;

  const hub = getWorldHuntersHub();
  const encoder = new TextEncoder();
  let closed = false;
  let cleanup: (() => Promise<void>) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };
      const registration = await hub.registerConnection(user.id, prefs.publicId, showPresence, user.sessionId, (event) => {
        send(event);
      });
      cleanup = registration.cleanup;
      send({ type: "ready", online: hub.getOnlinePublicIds(), connectionId: registration.connectionId });

      heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          void close();
        }
      }, 15000);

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
    },
  });
}
