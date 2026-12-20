import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "zora_session";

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
    return NextResponse.redirect(url, 307);
  }
  if (segments[0]?.toLowerCase() === "learn") return NextResponse.next();
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  if (!hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/account", "/account/:path*", "/learn/:path*", "/world-hunters", "/world-hunters/:path*"],
};
