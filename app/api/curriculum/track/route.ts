import { NextResponse } from "next/server";
import { getTrackTasks } from "@/backend/curriculum/server";

export const runtime = "nodejs";

/** Task log metadata for one language. No answers or hidden tests are sent. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const track = (url.searchParams.get("track") ?? "").toUpperCase();
  const data = getTrackTasks(track);
  if (!data) {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "cache-control": "no-store" } });
  }
  return NextResponse.json(data, { headers: { "cache-control": "public, max-age=300, s-maxage=3600" } });
}
