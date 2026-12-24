/* zora service worker. Caches the app shell, public pages and static assets for offline reading. */
const VERSION = "zora-v3";
const SHELL = ["/offline", "/manifest.webmanifest", "/icons/icon.svg", "/icons/icon-maskable.svg", "/hero-nexus.jpg"];
// Account and learner pages stay out of the cache, so a shared device never sees a previous user's copy.
const PUBLIC_PAGES = new Set(["/", "/offline", "/privacy", "/terms", "/help"]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)))).then(() => self.clients.claim()),
  );
});

function isPrivate(url) {
  return (
    url.pathname.startsWith("/api") ||
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/match") ||
    url.pathname.startsWith("/account") ||
    url.pathname.startsWith("/dashboard") ||
    url.pathname.startsWith("/learn") ||
    url.pathname.startsWith("/practice") ||
    url.pathname.startsWith("/world-hunters") ||
    url.pathname.startsWith("/profile") ||
    url.pathname.startsWith("/settings") ||
    url.pathname.startsWith("/verify") ||
    url.pathname.startsWith("/login") ||
    url.pathname.startsWith("/register") ||
    url.pathname.startsWith("/reset")
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isPrivate(url)) return;

  if (request.mode === "navigate") {
    const cacheable = PUBLIC_PAGES.has(url.pathname);
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (cacheable && response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          if (cacheable) {
            const cached = await caches.match(request);
            if (cached) return cached;
          }
          return (await caches.match("/offline")) || new Response("Offline", { status: 503, headers: { "content-type": "text/plain" } });
        }),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static") || /\.(css|js|svg|png|jpg|jpeg|webp|avif|woff2)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
            }
            return response;
          })
          .catch(() => cached);
        return cached || network;
      }),
    );
  }
});
