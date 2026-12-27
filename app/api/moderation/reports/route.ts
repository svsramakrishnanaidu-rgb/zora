import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { rateLimit } from "@/backend/platform/rate-limit";
import { ModerationError, submitUserReport } from "@/backend/moderation/server";
import { REPORT_DAILY_LIMIT, REPORT_HOURLY_LIMIT } from "@/backend/moderation/rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = {
  targetUserId?: unknown;
  targetPublicId?: unknown;
  targetSlug?: unknown;
  category?: unknown;
  description?: unknown;
  evidence?: unknown;
};

/**
 * Report another user from a profile. Reports are rate limited, deduplicated,
 * protected against false-report abuse, and never suspend or warn anyone alone.
 */
export const POST = route(async (request) => {
  const user = await currentSession();
  if (!user) return json(401, { error: "sign_in_required", message: "Sign in to report a user." });
  if (user.moderationStatus === "suspended") {
    return json(403, { error: "account_suspended", message: "Your account is suspended. Reporting is paused while the suspension is active." });
  }

  const hourly = await rateLimit(`moderation-report:${user.id}`, REPORT_HOURLY_LIMIT, 60 * 60 * 1000);
  if (!hourly.ok) return json(429, { error: "rate_limited", message: "You reached the report limit for this hour. Try again later." });
  const daily = await rateLimit(`moderation-report-day:${user.id}`, REPORT_DAILY_LIMIT, 24 * 60 * 60 * 1000);
  if (!daily.ok) return json(429, { error: "rate_limited", message: "You reached the report limit for today. Try again later." });

  const body = await readJson<Body>(request, 16_000);
  try {
    const result = await submitUserReport({
      reporterId: user.id,
      targetUserId: typeof body.targetUserId === "string" ? body.targetUserId : undefined,
      targetPublicId: typeof body.targetPublicId === "string" ? body.targetPublicId : undefined,
      targetSlug: typeof body.targetSlug === "string" ? body.targetSlug : undefined,
      category: body.category,
      description: body.description,
      evidence: body.evidence,
    });
    return json(201, result);
  } catch (error) {
    if (error instanceof ModerationError) return json(error.status, { error: error.code, message: error.message });
    throw error;
  }
});
