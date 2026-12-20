"use client";

import { useEffect, useState } from "react";

export function SiteServices() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setOnline(navigator.onLine);
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    // The service worker caches production assets. In development it would
    // serve stale CSS and JS after every edit, so it is production only.
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // A failed registration must not break the app.
      });
    }

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  return (
    <>
      {!online ? (
        <div
          role="status"
          className="fixed bottom-16 left-1/2 z-[70] -translate-x-1/2 rounded-lg border border-gold/50 bg-panel px-3 py-1.5 text-xs text-gold shadow-lg sm:bottom-4"
        >
          You are offline. Visited pages stay readable. Code runs locally; AI help needs the network.
        </div>
      ) : null}
    </>
  );
}
