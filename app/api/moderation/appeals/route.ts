import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { rateLimit } from "@/backend/platform/rate-limit";
import { ModerationError, listMyAppeals, submitAppeal } from "@/backend/moderation/server";
import { APPEAL_DAILY_LIMIT } from "@/backend/moderation/rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A suspended user reads their own appeal history. Other accounts get an empty list. */
export const GET = route(async () => {
  const user = await currentSession();
  if (!user) return json(401, { error: "sign_in_required", message: "Sign in to see your appeals." });
  try {
    return json(200, { signedIn: true, appeals: await listMyAppeals(user.id) });
  } catch {
    return json(503, { error: "db_not_configured", appeals: [] });
  }
});

/** Submit one appeal for the active suspension. Appeal spam is blocked by limit and unique index. */
export const POST = route(async (request) => {
  const user = await currentSession();
  if (!user) return json(401, { error: "sign_in_required", message: "Sign in to submit an appeal." });
  const limit = await rateLimit(`moderation-appeal:${user.id}`, APPEAL_DAILY_LIMIT, 24 * 60 * 60 * 1000);
  if (!limit.ok) return json(429, { error: "rate_limited", message: "Too many appeals today. Try again tomorrow." });
  const body = await readJson<{ explanation?: unknown; evidence?: unknown }>(request, 16_000);
  try {
    const result = await submitAppeal({ userId: user.id, explanation: body.explanation, evidence: body.evidence });
    return json(201, result);
  } catch (error) {
    if (error instanceof ModerationError) return json(error.status, { error: error.code, message: error.message });
    throw error;
  }
});
