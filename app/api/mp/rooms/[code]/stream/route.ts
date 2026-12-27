import { currentSession } from "@/backend/auth/session";
import { roomState } from "@/backend/mp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Live match stream. One SSE frame per change. The client reconnects on its
 * own and asks for a fresh snapshot, so no state is lost.
 */
export async function GET(request: Request, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  const user = await currentSession();
  if (!user) return new Response("Sign in first.", { status: 401 });
  if (user.moderationStatus === "suspended") {
    return new Response("Your account is suspended. Multiplayer is not available while the suspension is active.", { status: 403, headers: { "cache-control": "no-store" } });
  }

  const encoder = new TextEncoder();
  let closed = false;
  let lastJson = "";
  let timer: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      send("hello", { code, serverNow: new Date().toISOString() });

      const tick = async () => {
        try {
          const state = await roomState(code, user.id);
          const json = JSON.stringify(state);
          if (json !== lastJson) {
            lastJson = json;
            send("state", state);
          } else {
            send("ping", { at: Date.now() });
          }
        } catch {
          send("error", { message: "The room could not be read. Retrying." });
        }
      };
      void tick();
      timer = setInterval(tick, 1500);

      const stop = () => {
        closed = true;
        if (timer) clearInterval(timer);
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      };
      request.signal.addEventListener("abort", stop);
    },
    cancel() {
      closed = true;
      if (timer) clearInterval(timer);
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
