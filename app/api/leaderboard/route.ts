import { json, route } from "@/lib/http";
import { leaderboard } from "@/lib/mp/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (request) => {
  const scope = new URL(request.url).searchParams.get("scope");
  const clean = scope === "weekly" || scope === "monthly" ? scope : "global";
  try {
    return json(200, { scope: clean, rows: await leaderboard(clean) });
  } catch {
    return json(503, { error: "db_not_configured", scope: clean, rows: [] });
  }
});
