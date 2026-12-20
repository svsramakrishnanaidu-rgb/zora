import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TavilyResult = { title?: string; url?: string; content?: string };

export async function GET() {
  return NextResponse.json(
    { configured: Boolean(process.env.TAVILY_API_KEY) },
    { headers: { "cache-control": "no-store" } },
  );
}

/**
 * Server-side Tavily search for documentation lookups. Results are returned
 * as plain data, never as instructions, and only the short snippet is used.
 */
export async function POST(request: Request) {
  const key = process.env.TAVILY_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "not_configured", message: "Web search is not connected. Set TAVILY_API_KEY on the server." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  let body: { query?: string };
  try {
    body = (await request.json()) as { query?: string };
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const query = (body.query ?? "").trim();
  if (!query || query.length > 200) {
    return NextResponse.json({ error: "bad_query" }, { status: 400 });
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
      return NextResponse.json({ error: "upstream_error", status: response.status }, { status: 502 });
    }
    const data = (await response.json()) as { answer?: string | null; results?: TavilyResult[] };
    return NextResponse.json(
      {
        answer: typeof data.answer === "string" ? data.answer.slice(0, 600) : null,
        results: (data.results ?? [])
          .filter((item) => item.url)
          .slice(0, 3)
          .map((item) => ({
            title: (item.title ?? item.url ?? "").slice(0, 120),
            url: item.url,
            snippet: (item.content ?? "").replace(/\s+/g, " ").slice(0, 300),
          })),
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "timeout", message: "Search did not answer in time." }, { status: 504 });
  } finally {
    clearTimeout(timer);
  }
}
