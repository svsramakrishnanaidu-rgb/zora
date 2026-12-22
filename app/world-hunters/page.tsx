import { currentHunterSession } from "@/lib/auth/session";
import { ensureHunterProfile, listWorldHunters } from "@/lib/world-hunters/server";
import { getWorldHuntersHub } from "@/lib/world-hunters/hub";
import WorldHuntersPage, { type DirectoryResponse } from "@/components/world-hunters/WorldHuntersClient";

export const dynamic = "force-dynamic";

/**
 * Server-renders the first directory page so genuine hunter cards are in the
 * first HTML response. Live presence and filters then run on the client.
 */
export default async function WorldHuntersRoute() {
  let initial: DirectoryResponse | null = null;
  try {
    const user = await currentHunterSession();
    if (user) {
      const prefs = user.hunter ?? await ensureHunterProfile(user.id);
      const hub = getWorldHuntersHub();
      void hub.ensureStarted().catch(() => undefined);
      const result = await listWorldHunters({
        search: "",
        status: "all",
        rank: "all",
        levelMin: null,
        levelMax: null,
        language: "all",
        stack: "all",
        sort: "online",
        page: 1,
        statuses: hub.getPresenceSnapshot(),
        selfPublicId: prefs.publicId,
      });
      const { rows, page, pageSize, totalPages, filteredTotal, stats, selfPublicId } = result;
      initial = { rows, page, pageSize, totalPages, filteredTotal, stats, selfPublicId };
    }
  } catch {
    // The client component retries and shows a clear error if the directory is unavailable.
  }
  return <WorldHuntersPage initial={initial} />;
}
