import { recordHunterLastSeen, syncHunterToDirectory } from "@/backend/world-hunters/server";
import type { V2State } from "@/packages/curriculum/v2/engine";
import type { HandlerMap } from "@/services/worker/jobs/queue";

/**
 * Handlers run in a dedicated worker process, outside web request lifetimes.
 * They must be safe to retry: each one is idempotent or re-derives its result.
 */
export const jobHandlers: HandlerMap = {
  hunter_sync: async (payload) => {
    const userId = typeof payload.userId === "string" ? payload.userId : "";
    if (!userId) return;
    const state = payload.state && typeof payload.state === "object" ? (payload.state as V2State) : undefined;
    await syncHunterToDirectory(userId, { state });
  },
  last_seen: async (payload) => {
    const userId = typeof payload.userId === "string" ? payload.userId : "";
    const at = typeof payload.at === "string" ? payload.at : new Date().toISOString();
    if (!userId) return;
    await recordHunterLastSeen(userId, at);
  },
};
