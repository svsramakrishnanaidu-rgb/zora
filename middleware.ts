import { NextResponse, type NextRequest } from "next/server";
import { isPublicApi, isPublicPage, isRunnerFramePage, loginNext } from "./backend/auth/route-access";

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

/**
 * Page and API gate for every ZORA route.
 * - Auth pages (sign-in, sign-up, password recovery, OAuth callback) stay public.
 * - Every other page redirects signed-out users to /login with the requested page.
 * - Protected APIs return 401 JSON without a session cookie.
 * - The server layout and each API route verify the session against the database.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  if (pathname.startsWith("/api/")) {
    if (isPublicApi(pathname)) return withCsp(NextResponse.next(), false);
    if (!hasSession) {
      return NextResponse.json(
        { error: "unauthorized", message: "Sign in to continue." },
        { status: 401, headers: { "cache-control": "no-store" } },
      );
    }
    return withCsp(NextResponse.next(), false);
  }

  if (isPublicPage(pathname)) {
    if (isRunnerFramePage(pathname)) {
      const response = NextResponse.next();
      response.headers.set("X-Content-Type-Options", "nosniff");
      const mode = request.nextUrl.searchParams.get("mode");
      if (mode === "sql" || mode === "py") return withCsp(response, true);
      response.headers.set(
        "Content-Security-Policy",
        "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; worker-src blob:; connect-src 'none'; frame-ancestors 'self'; base-uri 'none'",
      );
      return response;
    }
    const headers = new Headers(request.headers);
    headers.set("x-zora-path", `${pathname}${search}`);
    return withCsp(NextResponse.next({ request: { headers } }), false);
  }

  if (!hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(loginNext(pathname, search))}`;
    return withCsp(NextResponse.redirect(url, 307), false);
  }

  // The server layout verifies this cookie against the sessions table.
  const headers = new Headers(request.headers);
  headers.set("x-zora-path", `${pathname}${search}`);
  return withCsp(NextResponse.next({ request: { headers } }), false);
}

export const config = {
  // Page routes, API routes and the sandbox frame. Static files are excluded.
  matcher: ["/((?!_next/|.*\\..*).*)", "/runner-frame.html"],
};
