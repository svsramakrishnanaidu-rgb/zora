import { NextResponse } from "next/server";
import { getCatalogSummary } from "@/lib/curriculum/v2/server";

export const runtime = "nodejs";

/** Lightweight catalog summary: tracks, projects and feature rules, no task bodies. */
export async function GET() {
  return NextResponse.json(getCatalogSummary(), {
    headers: { "cache-control": "public, max-age=300, s-maxage=3600" },
  });
}
