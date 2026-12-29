import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VOICE_ID = process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM";

export const GET = route(async () => {
  return json(200, { configured: Boolean(process.env.ELEVENLABS_API_KEY) });
});

/** Turns a short mentor answer into speech. Nothing is stored. */
export const POST = route(async (request) => {
  const user = await currentSession();
  if (!user) return json(401, { error: "unauthorized", message: "Sign in to continue." });
  const limit = await rateLimit(clientKey(request, "ai-voice"), 10, 60_000);
  if (!limit.ok) return json(429, { error: "rate_limited", message: "Too many voice requests. Try again in a moment." });

  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) {
    return json(503, { error: "not_configured", message: "Voice is not connected. Set ELEVENLABS_API_KEY on the server." });
  }

  const body = await readJson<{ text?: string }>(request, 4_000);
  const text = (body.text ?? "").trim();
  if (!text || text.length > 1200) {
    return json(400, { error: "bad_text", message: "Send 1 to 1200 characters." });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "audio/mpeg",
        "xi-api-key": key,
      },
      signal: controller.signal,
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.5, similarity_boost: 0.7 },
      }),
    });
    if (!response.ok || !response.body) {
      const reason =
        response.status === 402
          ? "The voice provider reports no remaining credits (402). Read aloud stays off until the plan allows it."
          : response.status === 401
            ? "The voice key was refused (401)."
            : "The voice provider did not answer as expected.";
      return json(502, { error: "upstream_error", status: response.status, message: reason });
    }
    return new Response(response.body, {
      headers: { "content-type": "audio/mpeg", "cache-control": "no-store" },
    });
  } catch {
    return json(504, { error: "timeout" });
  } finally {
    clearTimeout(timer);
  }
});
