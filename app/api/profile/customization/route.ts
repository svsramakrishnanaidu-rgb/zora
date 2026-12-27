import { after, NextResponse } from "next/server";
import { currentSession } from "@/backend/auth/session";
import { dbConfigured } from "@/backend/db/index";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";
import { DEFAULT_PROFILE_CONFIG, normalizeProfileConfig } from "@/packages/shared/profile-config";
import { getProfileConfigForUser, saveProfileConfigForUser } from "@/backend/profile/server";
import { syncHunterToDirectory } from "@/backend/world-hunters/server";
import { flagPayloadManipulation } from "@/backend/moderation/guard";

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
    return reply({ ok: false, message: "Could not load the saved profile. Try again." }, 503);
  }
}

export async function PUT(request: Request) {
  const limit = await rateLimit(clientKey(request, "profile-customization"), 60, 60_000);
  if (!limit.ok) return reply({ ok: false, message: "Too many changes. Try again in a moment." }, 429);
  const user = await currentSession();
  if (!user) return reply({ ok: false, signedIn: false, message: "Sign in to save profile customization across devices." }, 401);
  if (user.moderationStatus === "suspended") {
    return reply({ ok: false, error: "account_suspended", signedIn: true, message: "Your account is suspended. Profile changes are paused while the suspension is active." }, 403);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reply({ ok: false, message: "Bad request." }, 400);
  }
  const manipulation = await flagPayloadManipulation({ userId: user.id, request, path: "/api/profile/customization", body }).catch(() => null);
  if (manipulation?.recorded) {
    return reply({ ok: false, error: "unexpected_fields", message: "Only appearance settings are accepted." }, 400);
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
