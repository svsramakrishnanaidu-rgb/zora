import { currentHunterSession } from "@/backend/auth/session";
import { ensureHunterProfile, getEarnedBadges, listWorldHunters } from "@/backend/world-hunters/server";
import { getWorldHuntersHub } from "@/backend/world-hunters/hub";
import WorldHuntersPage, { type DirectoryResponse, type Prefs } from "@/frontend/components/world-hunters/WorldHuntersClient";

export const dynamic = "force-dynamic";

/**
 * Server-renders the first directory page so genuine hunter cards are in the
 * first HTML response. Live presence and filters then run on the client.
 */
export default async function WorldHuntersRoute() {
  let initial: DirectoryResponse | null = null;
  let initialPrefs: Prefs | null = null;
  try {
    const user = await currentHunterSession();
    if (user) {
      const prefs = await ensureHunterProfile(user.id);
      const hub = getWorldHuntersHub();
      void hub.ensureStarted().catch(() => undefined);
      const [pageResult, earnedBadges] = await Promise.all([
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
      const { rows, page, pageSize, totalPages, filteredTotal, stats, selfPublicId } = pageResult;
      const sourceRows = rows ?? pageResult.users ?? [];
      const selfId = selfPublicId ?? prefs.publicId;
      let selfBecameOnline = false;
      const nextRows = selfId
        ? sourceRows.map((row) => {
            if (row.hunterKey === selfId && !row.presenceHidden && row.status === "offline") {
              selfBecameOnline = true;
              return { ...row, status: "online" as const };
            }
            return row;
          })
        : sourceRows;
      // This tab opens one live presence connection at once, so render the
      // signed-in hunter as online in the first page. The order then does
      // not jump when presence connects, which removes the main layout shift.
      initial = {
        rows: nextRows,
        page,
        pageSize,
        totalPages,
        filteredTotal,
        stats: selfBecameOnline
          ? { ...stats, online: stats.online + 1, offline: Math.max(0, stats.offline - 1) }
          : stats,
        selfPublicId,
      };
    }
  } catch {
    // The client component retries and shows a clear error if the directory is unavailable.
  }
  return <WorldHuntersPage initial={initial} initialPrefs={initialPrefs} />;
}
