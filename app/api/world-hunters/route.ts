import { NextResponse } from "next/server";
import { currentSession } from "@/lib/auth/session";
import { fromCursor, listWorldHunters } from "@/lib/world-hunters/server";
import { getWorldHuntersHub } from "@/lib/world-hunters/hub";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function numberOrNull(value: string | null): number | null {
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export async function GET(request: Request) {
  const user = await currentSession();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const params = {
    search: (searchParams.get("search") ?? "").slice(0, 80),
    status: (["all", "online", "offline"].includes(searchParams.get("status") ?? "")
      ? searchParams.get("status")
      : "all") as "all" | "online" | "offline",
    rank: searchParams.get("rank") ?? "all",
    levelMin: numberOrNull(searchParams.get("levelMin")),
    levelMax: numberOrNull(searchParams.get("levelMax")),
    sort: (["online", "level_desc", "level_asc", "name"].includes(searchParams.get("sort") ?? "")
      ? searchParams.get("sort")
      : "online") as "online" | "level_desc" | "level_asc" | "name",
    cursor: fromCursor(searchParams.get("cursor")),
    onlineIds: getWorldHuntersHub().getOnlinePublicIds(),
  };

  await getWorldHuntersHub().ensureStarted();
  const result = await listWorldHunters(params);
  return NextResponse.json(result);
}
