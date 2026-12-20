import { currentSession, profileOf } from "@/lib/auth/session";
import { dbConfigured } from "@/lib/db";
import { json, route } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async () => {
  if (!dbConfigured()) {
    return json(200, { configured: false, user: null, profile: null });
  }
  const user = await currentSession();
  const profile = user ? await profileOf(user.id) : null;
  return json(200, {
    configured: true,
    user,
    profile: profile
      ? {
          displayName: profile.displayName,
          path: profile.path,
          xp: profile.xp,
          level: profile.level,
          rank: profile.rank,
          streakCount: profile.streakCount,
        }
      : null,
  });
});
