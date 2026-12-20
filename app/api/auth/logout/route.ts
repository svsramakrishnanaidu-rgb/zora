import { currentSession, destroyCurrentSession } from "@/lib/auth/session";
import { json, route } from "@/lib/http";
import { getWorldHuntersHub } from "@/lib/world-hunters/hub";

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
  }
  await destroyCurrentSession();
  return json(200, { ok: true });
});
