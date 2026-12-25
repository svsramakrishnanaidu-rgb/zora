import { json, route } from "@/backend/platform/http";
import { currentHunterSession } from "@/backend/auth/session";
import { ALL_TRACKS } from "@/packages/curriculum/v2/engine";
import {
  ensureHunterProfile,
  getWorldHunterCards,
  listWorldHunters,
  type WorldHuntersQuery,
} from "@/backend/world-hunters/server";
import { getWorldHuntersHub } from "@/backend/world-hunters/hub";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const STATUSES = ["all", "online", "offline", "idle"] as const;
const SORTS = ["online", "level_desc", "level_asc", "achievements", "streak", "languages", "name"] as const;

function numberOrNull(value: string | null): number | null {
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(100, Math.max(1, Math.trunc(n))) : null;
}

function trackOrAll(value: string | null): string {
  if (!value || value === "all") return "all";
  return (ALL_TRACKS as readonly string[]).includes(value) ? value : "all";
}

export const GET = route(async (request) => {
  const user = await currentHunterSession();
  if (!user) return json(401, { error: "unauthorized" });

  const { searchParams } = new URL(request.url);
  const prefs = user.hunter ?? await ensureHunterProfile(user.id);
  const hub = getWorldHuntersHub();
  void hub.ensureStarted().catch(() => undefined);
  const keys = searchParams.getAll("hunter");
  if (keys.length) {
    const rows = await getWorldHunterCards(keys, hub.getPresenceSnapshot(), prefs.publicId);
    return json(200, { rows });
  }

  const statusParam = searchParams.get("status") ?? "all";
  const sortParam = searchParams.get("sort") ?? "online";
  const pageParam = Number(searchParams.get("page") ?? "1");
  const params: WorldHuntersQuery = {
    search: (searchParams.get("search") ?? "").slice(0, 80),
    status: (STATUSES.includes(statusParam as (typeof STATUSES)[number]) ? statusParam : "all") as WorldHuntersQuery["status"],
    rank: searchParams.get("rank") ?? "all",
    levelMin: numberOrNull(searchParams.get("levelMin")),
    levelMax: numberOrNull(searchParams.get("levelMax")),
    language: trackOrAll(searchParams.get("language")),
    stack: trackOrAll(searchParams.get("stack")),
    sort: (SORTS.includes(sortParam as (typeof SORTS)[number]) ? sortParam : "online") as WorldHuntersQuery["sort"],
    page: Number.isFinite(pageParam) ? Math.max(1, Math.trunc(pageParam)) : 1,
    statuses: hub.getPresenceSnapshot(),
    selfPublicId: prefs.publicId,
  };

  const result = await listWorldHunters(params);
  return json(200, result);
});
