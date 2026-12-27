import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { rateLimit } from "@/backend/platform/rate-limit";
import { careerSummary, issueCertificate, saveInterview, setPublicProfile, verifyCertificate } from "@/backend/company/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (request) => {
  const url = new URL(request.url);
  const code = url.searchParams.get("verify");
  if (code) {
    try {
      const result = await verifyCertificate(code);
      return json(result ? 200 : 404, result ? { valid: true, certificate: result } : { valid: false, message: "No certificate has that code." });
    } catch {
      return json(503, { valid: false, message: "Verification needs the database." });
    }
  }
  const user = await currentSession();
  if (!user) return json(200, { signedIn: false, summary: null });
  try {
    return json(200, { signedIn: true, summary: await careerSummary(user.id) });
  } catch {
    return json(503, { error: "db_not_configured", message: "Career records need a database." });
  }
});

type Body = {
  action?: string;
  ruleId?: string;
  track?: string;
  score?: number;
  total?: number;
  detail?: unknown;
  published?: boolean;
  content?: unknown;
  confirmPublish?: boolean;
};

export const POST = route(async (request) => {
  const user = await currentSession();
  if (!user) return json(401, { error: "sign_in_required", message: "Sign in to use the career centre." });
  if (user.moderationStatus === "suspended") {
    return json(403, { error: "account_suspended", message: "Your account is suspended. Career actions are paused while the suspension is active." });
  }
  const limit = await rateLimit(`career:${user.id}`, 30, 60_000);
  if (!limit.ok) return json(429, { error: "rate_limited" });
  const body = await readJson<Body>(request);

  try {
    switch (body.action) {
      case "certificate": {
        const { certificate, duplicate } = await issueCertificate(user.id, body.ruleId ?? "");
        return json(200, { certificate, duplicate, message: duplicate ? "This certificate already exists." : "Certificate issued from server evidence." });
      }
      case "interview": {
        const row = await saveInterview(user.id, { track: body.track ?? "", score: Number(body.score ?? 0), total: Number(body.total ?? 1), detail: body.detail });
        return json(201, { interview: row });
      }
      case "profile": {
        if (body.published && body.confirmPublish !== true) {
          return json(400, { error: "consent_required", message: "Confirm that you want to publish your developer profile." });
        }
        const row = await setPublicProfile(user.id, { published: Boolean(body.published), content: body.content });
        return json(200, { profile: { slug: row.slug, published: row.published } });
      }
      default:
        return json(400, { error: "bad_action" });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "failed";
    const map: Record<string, [number, string]> = {
      not_eligible: [409, "The server evidence does not meet this certificate rule yet."],
      needs_certificate: [409, "A certificate is needed before you publish a profile."],
      unknown_rule: [400, "Unknown certificate rule."],
      bad_track: [400, "Unknown interview track."],
      db_not_configured: [503, "A database is needed for this action."],
    };
    const [status, text] = map[message] ?? [400, "The action failed."];
    return json(status, { error: message, message: text });
  }
});
