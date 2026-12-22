import { currentSession } from "@/lib/auth/session";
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
    const user = await currentSession();
    if (user) {
      const prefs = await ensureHunterProfile(user.id);
      const hub = getWorldHuntersHub();
      await Promise.race([
        hub.ensureStarted().catch(() => undefined),
        new Promise<void>((resolve) => setTimeout(resolve, 250)),
      ]);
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
      initial = result as DirectoryResponse;
    }
  } catch {
    // The client component retries and shows a clear error if the directory is unavailable.
  }
  return <WorldHuntersPage initial={initial} />;
}
