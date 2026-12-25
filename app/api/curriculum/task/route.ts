import { NextResponse } from "next/server";
import { getLab, getTrackTask } from "@/backend/curriculum/server";

export const runtime = "nodejs";

/**
 * One curriculum task at a time. The catalog is public course text, so the
 * reply can be cached by the CDN. There are no answer keys in this data.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const labParam = url.searchParams.get("lab");
  const track = url.searchParams.get("track");
  const nParam = url.searchParams.get("n");

  if (labParam !== null) {
    const n = Number(labParam);
    const data = getLab(n);
    if (!data) return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "cache-control": "no-store" } });
    return NextResponse.json(data, { headers: { "cache-control": "public, max-age=300, s-maxage=3600" } });
  }

  if (track) {
    const n = Number(nParam ?? "1");
    const data = getTrackTask(track, n);
    if (!data) return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "cache-control": "no-store" } });
    return NextResponse.json(data, { headers: { "cache-control": "public, max-age=300, s-maxage=3600" } });
  }

  return NextResponse.json({ error: "bad_request", message: "Pass ?track=ID&n=N or ?lab=N." }, { status: 400 });
}
