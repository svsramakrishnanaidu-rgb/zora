import { after, NextResponse } from "next/server";
import { currentSession } from "@/lib/auth/session";
import { ALL_TRACKS } from "@/lib/curriculum/v2/engine";
import {
  ensureHunterProfile,
  getWorldHunterCard,
  listWorldHunters,
  syncAllEligibleHunters,
  type WorldHuntersQuery,
} from "@/lib/world-hunters/server";
import { getWorldHuntersHub } from "@/lib/world-hunters/hub";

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

export async function GET(request: Request) {
  const user = await currentSession();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const prefs = await ensureHunterProfile(user.id);
  const hub = getWorldHuntersHub();
  // Bounded wait: a warm observer answers at once, a cold one must not block the list.
  await Promise.race([
    hub.ensureStarted().catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, 250)),
  ]);
  // The optional Supabase mirror sync never blocks the directory response.
  after(async () => {
    try {
      await syncAllEligibleHunters();
    } catch {
      // Existing app data still renders even when the mirror is unavailable.
    }
  });

  // One-card lookup lets viewers insert a hunter who came online outside the loaded page.
  const hunterKey = searchParams.get("hunter");
  if (hunterKey) {
    try {
      const card = await getWorldHunterCard(hunterKey, hub.getPresenceSnapshot(), prefs.publicId);
      return NextResponse.json({ rows: card ? [card] : [] }, { headers: { "cache-control": "no-store" } });
    } catch {
      return NextResponse.json({ rows: [] }, { headers: { "cache-control": "no-store" } });
    }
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

  try {
    const result = await listWorldHunters(params);
    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "directory_unavailable", message: "World Hunters could not load. Try again." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
