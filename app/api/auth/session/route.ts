import { currentSessionWithProfile } from "@/backend/auth/session";
import { dbConfigured } from "@/backend/db/index";
import { json, route } from "@/backend/platform/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async () => {
  if (!dbConfigured()) {
    return json(200, { configured: false, user: null, profile: null });
  }
  const session = await currentSessionWithProfile();
  if (!session) return json(200, { configured: true, user: null, profile: null });
  const { user, profile } = session;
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
