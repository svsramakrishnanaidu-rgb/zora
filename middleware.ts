import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "zora_session";

// Main pages do not allow eval. The code sandbox runs in its own isolated
// frame document (/runner-frame.html), which has a separate policy.
const MAIN_CSP = [
  "default-src 'self'",
  // static.cloudflareinsights.com is the Web Analytics beacon that the preview host adds to hosted pages.
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://cdn.jsdelivr.net https://cloudflareinsights.com https://txymidpbzngxmdibgots.supabase.co wss://txymidpbzngxmdibgots.supabase.co",
  "frame-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

// Only the sandbox frame loads Python (Pyodide) and SQL (sql.js) wasm engines
// and hosts the learner worker. It is embedded with sandbox="allow-scripts"
// so it has an opaque origin and no access to app storage or cookies.
const RUNNER_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self' https://cdn.jsdelivr.net",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'self'",
].join("; ");

function withCsp(response: NextResponse, runner: boolean) {
  response.headers.set("Content-Security-Policy", runner ? RUNNER_CSP : MAIN_CSP);
  return response;
}

function isPrivatePath(segments: string[]): boolean {
  const first = (segments[0] ?? "").toLowerCase();
  return first === "account" || first === "world-hunters";
}

/**
 * Cheap gate for private pages. It only checks that a cookie is present;
 * every API route still verifies the session against the database.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const segments = pathname.split("/").filter(Boolean);
  if (segments[0]?.toLowerCase() === "learn" && ["pls", "tsql"].includes((segments[1] ?? "").toLowerCase())) {
    const url = request.nextUrl.clone();
    url.pathname = "/learn";
    url.search = "";
    return withCsp(NextResponse.redirect(url, 307), false);
  }
  if (pathname === "/runner-frame.html") {
    const response = NextResponse.next();
    response.headers.set("X-Content-Type-Options", "nosniff");
    const mode = request.nextUrl.searchParams.get("mode");
    if (mode === "sql" || mode === "py") return withCsp(response, true);
    response.headers.set("Content-Security-Policy",
      "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; worker-src blob:; connect-src 'none'; frame-ancestors 'self'; base-uri 'none'");
    return response;
  }
  if (!isPrivatePath(segments)) return withCsp(NextResponse.next(), false);
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  if (!hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return withCsp(NextResponse.redirect(url), false);
  }
  return withCsp(NextResponse.next(), false);
}

export const config = {
  // Page routes (no API, no hashed static assets) and the sandbox frame.
  matcher: ["/((?!api/|_next/|.*\\..*).*)", "/runner-frame.html"],
};
