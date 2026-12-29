import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TavilyResult = { title?: string; url?: string; content?: string };

/** Only plain web links are returned to the browser. */
function safeWebUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export const GET = route(async () => {
  return json(200, { configured: Boolean(process.env.TAVILY_API_KEY) });
});

/**
 * Server-side Tavily search for documentation lookups. Results are returned
 * as plain data, never as instructions, and only the short snippet is used.
 */
export const POST = route(async (request) => {
  const user = await currentSession();
  if (!user) return json(401, { error: "unauthorized", message: "Sign in to continue." });
  const limit = await rateLimit(clientKey(request, "ai-search"), 20, 60_000);
  if (!limit.ok) return json(429, { error: "rate_limited", message: "Too many searches. Try again in a moment." });

  const key = process.env.TAVILY_API_KEY;
  if (!key) {
    return json(503, { error: "not_configured", message: "Web search is not connected. Set TAVILY_API_KEY on the server." });
  }

  const body = await readJson<{ query?: string }>(request, 2_000);
  const query = (body.query ?? "").trim();
  if (!query || query.length > 200) {
    return json(400, { error: "bad_query" });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        api_key: key,
        query: `${query} programming documentation`,
        search_depth: "basic",
        max_results: 3,
        include_answer: true,
      }),
    });
    if (!response.ok) {
      return json(502, { error: "upstream_error", status: response.status });
    }
    const data = (await response.json()) as { answer?: string | null; results?: TavilyResult[] };
    return json(200, {
      answer: typeof data.answer === "string" ? data.answer.slice(0, 600) : null,
      results: (data.results ?? [])
        .map((item) => ({ item, url: safeWebUrl(item.url) }))
        .filter((entry): entry is { item: TavilyResult; url: string } => entry.url !== null)
        .slice(0, 3)
        .map(({ item, url }) => ({
          title: (item.title ?? url).slice(0, 120),
          url,
          snippet: (item.content ?? "").replace(/\s+/g, " ").slice(0, 300),
        })),
    });
  } catch {
    return json(504, { error: "timeout", message: "Search did not answer in time." });
  } finally {
    clearTimeout(timer);
  }
});
