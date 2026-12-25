import { after } from "next/server";
import { currentSession, destroyCurrentSession } from "@/backend/auth/session";
import { json, route } from "@/backend/platform/http";
import { getWorldHuntersHub } from "@/backend/world-hunters/hub";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(async () => {
  const user = await currentSession();
  if (user) {
    try {
      await getWorldHuntersHub().disconnectSession(user.sessionId);
    } catch {
      // Presence cleanup is best-effort.
    }
    // Notify other serverless instances after the response is sent.
    after(async () => {
      try {
        const hub = getWorldHuntersHub();
        await hub.ensureStarted();
        await hub.broadcastSessionLogout(user.sessionId);
      } catch {
        // Presence cleanup is best-effort.
      }
    });
  }
  await destroyCurrentSession();
  return json(200, { ok: true });
});
