import { NextResponse } from "next/server";
import { currentSession } from "@/lib/auth/session";
import { dbConfigured } from "@/lib/db";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { DEFAULT_PROFILE_CONFIG, normalizeProfileConfig } from "@/lib/profile-config";
import { getProfileConfigForUser, saveProfileConfigForUser } from "@/lib/profile/server";
import { after } from "next/server";
import { syncHunterToDirectory } from "@/lib/world-hunters/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function GET() {
  const user = await currentSession();
  if (!user) return reply({ configured: dbConfigured(), signedIn: false, userId: null, config: DEFAULT_PROFILE_CONFIG });
  try {
    const config = await getProfileConfigForUser(user.id);
    return reply({ configured: true, signedIn: true, userId: user.id, config });
  } catch {
    return reply({ configured: dbConfigured(), signedIn: true, userId: user.id, config: DEFAULT_PROFILE_CONFIG });
  }
}

export async function PUT(request: Request) {
  const limit = rateLimit(clientKey(request, "profile-customization"), 60, 60_000);
  if (!limit.ok) return reply({ ok: false, message: "Too many changes. Try again in a moment." }, 429);
  const user = await currentSession();
  if (!user) return reply({ ok: false, signedIn: false, message: "Sign in to save profile customization across devices." }, 401);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reply({ ok: false, message: "Bad request." }, 400);
  }
  try {
    const config = await saveProfileConfigForUser(user.id, normalizeProfileConfig(body));
    after(async () => {
      try {
        await syncHunterToDirectory(user.id);
      } catch {
        /* background sync is best effort */
      }
    });
    return reply({ ok: true, signedIn: true, userId: user.id, config });
  } catch {
    return reply({ ok: false, message: "Customization could not be saved. Your previous profile is kept." }, 503);
  }
}
