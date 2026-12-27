import { json, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { getUserStanding } from "@/backend/moderation/server";
import { STRIKES_BEFORE_SUSPENSION } from "@/backend/moderation/rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Account standing for the signed-in user. Suspended users may read this so
 * they can see the reason, date and appeal option. No risk score or internal
 * evidence is returned here.
 */
export const GET = route(async () => {
  const user = await currentSession();
  if (!user) {
    return json(200, {
      signedIn: false,
      status: "active",
      warningCount: 0,
      maxWarnings: STRIKES_BEFORE_SUSPENSION - 1,
      warnings: [],
      suspension: null,
      appeal: null,
      appealHistory: [],
    });
  }
  try {
    const standing = await getUserStanding(user.id);
    if (!standing) return json(503, { error: "db_not_configured", signedIn: true });
    return json(200, {
      signedIn: true,
      userId: user.id,
      maxWarnings: STRIKES_BEFORE_SUSPENSION - 1,
      ...standing,
    });
  } catch {
    return json(503, { error: "moderation_unavailable", message: "Account standing is not available right now.", signedIn: true });
  }
});
