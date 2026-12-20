import { NextResponse } from "next/server";
import { currentSession } from "@/lib/auth/session";
import { ensureHunterProfile, getHunterPrefs, updateHunterPrefs } from "@/lib/world-hunters/server";
import { getWorldHuntersHub } from "@/lib/world-hunters/hub";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const user = await currentSession();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const prefs = await ensureHunterProfile(user.id);
  return NextResponse.json(prefs);
}

export async function PUT(request: Request) {
  const user = await currentSession();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { visible?: unknown; showPresence?: unknown };
  const patch: { visible?: boolean; showPresence?: boolean } = {};
  if (typeof body.visible === "boolean") patch.visible = body.visible;
  if (typeof body.showPresence === "boolean") patch.showPresence = body.showPresence;
  const prefs = await updateHunterPrefs(user.id, patch);
  await getWorldHuntersHub().ensureStarted();
  return NextResponse.json(prefs);
}
