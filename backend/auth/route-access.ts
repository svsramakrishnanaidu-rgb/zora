/**
 * Route access rules shared by middleware and the server layout.
 * Authentication pages stay public so signed-out users can sign in.
 * Everything else in the ZORA app requires a verified session.
 */

const PUBLIC_PAGES = new Set(["/login", "/register", "/reset", "/auth/callback"]);

function cleanPath(pathname: string): string {
  if (!pathname || pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") || "/";
}

export function isPublicPage(pathname: string): boolean {
  return PUBLIC_PAGES.has(cleanPath(pathname));
}

/** APIs that never return private account data and must work without a session. */
export function isPublicApi(pathname: string): boolean {
  const path = cleanPath(pathname);
  if (path.startsWith("/api/auth/")) return true;
  if (path.startsWith("/api/health/")) return true;
  if (path === "/api/leaderboard") return true;
  // Public course catalog and quiz metadata. No account data or answer keys.
  if (path === "/api/curriculum/summary" || path === "/api/curriculum/task" || path === "/api/curriculum/track") return true;
  if (path === "/api/search-index") return true;
  // Guests get a safe signedIn:false reply with no account data.
  if (path === "/api/moderation/status") return true;
  return false;
}

/** The page to open after a successful sign-in. */
export function loginNext(pathname: string, search = ""): string {
  if (!pathname || pathname === "/") return "/dashboard";
  return `${pathname}${search}`;
}
