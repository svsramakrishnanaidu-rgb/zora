import { cachedJson } from "@/backend/platform/cache";
import { json, route } from "@/backend/platform/http";
import { leaderboard } from "@/backend/mp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (request) => {
  const scope = new URL(request.url).searchParams.get("scope");
  const clean = scope === "weekly" || scope === "monthly" ? scope : "global";
  try {
    // Public reward rows change slowly; a 20-second cache removes repeated scans.
    const rows = await cachedJson(`leaderboard:${clean}`, 20, () => leaderboard(clean));
    return json(200, { scope: clean, rows });
  } catch {
    return json(503, { error: "db_not_configured", scope: clean, rows: [] });
  }
});
