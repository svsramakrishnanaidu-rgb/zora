import { NextResponse } from "next/server";
import { currentSession } from "@/backend/auth/session";
import { ensureHunterProfile, getEarnedBadges, updateHunterPrefs } from "@/backend/world-hunters/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const user = await currentSession();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const prefs = await ensureHunterProfile(user.id);
  const earnedBadges = await getEarnedBadges(user.id);
  return NextResponse.json({ ...prefs, earnedBadges }, { headers: { "cache-control": "no-store" } });
}

function stringList(value: unknown, max: number): string[] | null {
  if (!Array.isArray(value)) return null;
  if (value.length > max) return null;
  if (value.some((item) => typeof item !== "string" || item.length > 80)) return null;
  return value as string[];
}

export async function PUT(request: Request) {
  const user = await currentSession();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (user.moderationStatus === "suspended") {
    return NextResponse.json({ error: "account_suspended", message: "Your account is suspended. Directory changes are paused while the suspension is active." }, { status: 403, headers: { "cache-control": "no-store" } });
  }
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const patch: Parameters<typeof updateHunterPrefs>[1] = {};
  for (const key of ["visible", "showPresence", "showTechnology", "showProgress", "showLastSeen"] as const) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== "boolean") {
        return NextResponse.json({ error: "bad_request", message: `${key} must be true or false.` }, { status: 400 });
      }
      patch[key] = body[key] as boolean;
    }
  }
  if (body.featuredTech !== undefined) {
    const list = stringList(body.featuredTech, 4);
    if (!list) return NextResponse.json({ error: "bad_request", message: "Choose up to 4 featured technologies." }, { status: 400 });
    patch.featuredTech = list;
  }
  if (body.equippedBadges !== undefined) {
    const list = stringList(body.equippedBadges, 4);
    if (!list) return NextResponse.json({ error: "bad_request", message: "Choose up to 4 equipped badges." }, { status: 400 });
    patch.equippedBadges = list;
  }
  try {
    const prefs = await updateHunterPrefs(user.id, patch);
    const earnedBadges = await getEarnedBadges(user.id);
    return NextResponse.json({ ...prefs, earnedBadges }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "update_failed", message: "Preferences could not be saved. Try again." }, { status: 503 });
  }
}
