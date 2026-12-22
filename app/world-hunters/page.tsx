import { currentSession } from "@/lib/auth/session";
import { ensureHunterProfile, getEarnedBadges, listWorldHunters } from "@/lib/world-hunters/server";
import { getWorldHuntersHub } from "@/lib/world-hunters/hub";
import WorldHuntersPage, { type DirectoryResponse, type Prefs } from "@/components/world-hunters/WorldHuntersClient";

export const dynamic = "force-dynamic";

/**
 * Server-renders the first directory page so genuine hunter cards are in the
 * first HTML response. Live presence and filters then run on the client.
 */
export default async function WorldHuntersRoute() {
  let initial: DirectoryResponse | null = null;
  let initialPrefs: Prefs | null = null;
  try {
    const user = await currentSession();
    if (user) {
      const prefs = await ensureHunterProfile(user.id);
      const hub = getWorldHuntersHub();
      await Promise.race([
        hub.ensureStarted().catch(() => undefined),
        new Promise<void>((resolve) => setTimeout(resolve, 250)),
      ]);
      const [result, earnedBadges] = await Promise.all([
        listWorldHunters({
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
        }),
        getEarnedBadges(user.id),
      ]);
      // Render the privacy card in the first HTML response so it never pushes
      // the directory down after hydration, and save one client request.
      initialPrefs = { ...prefs, earnedBadges };
      const pageResult = result as DirectoryResponse;
      const selfId = pageResult.selfPublicId;
      const sourceRows = pageResult.rows ?? pageResult.users ?? [];
      if (selfId) {
        let selfBecameOnline = false;
        const rows = sourceRows.map((row) => {
          if (row.hunterKey === selfId && !row.presenceHidden && row.status === "offline") {
            selfBecameOnline = true;
            return { ...row, status: "online" as const };
          }
          return row;
        });
        if (selfBecameOnline) {
          // This tab opens one live presence connection at once, so render the
          // signed-in hunter as online in the first page. The order then does
          // not jump when presence connects, which removes the main layout shift.
          initial = {
            ...pageResult,
            rows,
            users: rows,
            stats: {
              ...pageResult.stats,
              online: pageResult.stats.online + 1,
              offline: Math.max(0, pageResult.stats.offline - 1),
            },
          };
        } else {
          initial = pageResult;
        }
      } else {
        initial = pageResult;
      }
    }
  } catch {
    // The client component retries and shows a clear error if the directory is unavailable.
  }
  return <WorldHuntersPage initial={initial} initialPrefs={initialPrefs} />;
}
