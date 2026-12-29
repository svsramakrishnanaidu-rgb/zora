"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

export type LivePresenceStatus = "online" | "idle" | "offline";
export type LivePresenceMap = Record<string, { status: "online" | "idle" }>;

type PresenceContextValue = {
  connected: boolean;
  connectionId: string | null;
  statuses: LivePresenceMap;
  lastSeen: Record<string, string>;
  selfPublicId: string | null;
  localStatus: "online" | "idle";
  directoryVersion: number;
  refreshDirectory: () => void;
};

const PresenceContext = createContext<PresenceContextValue>({
  connected: false,
  connectionId: null,
  statuses: {},
  lastSeen: {},
  selfPublicId: null,
  localStatus: "online",
  directoryVersion: 0,
  refreshDirectory: () => undefined,
});

const IDLE_AFTER_MS = 5 * 60 * 1000;
// Keeps presence fresh under the 30s offline timeout. A lost heartbeat marks
// the hunter Offline without relying on a browser unload event.
const HEARTBEAT_MS = 10 * 1000;

export function WorldHuntersPresenceProvider({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const [connected, setConnected] = useState(false);
  const [connectionId, setConnectionId] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<LivePresenceMap>({});
  const [lastSeen, setLastSeen] = useState<Record<string, string>>({});
  const statusesRef = useRef<LivePresenceMap>({});
  const [selfPublicId, setSelfPublicId] = useState<string | null>(null);
  const [localStatusState, setLocalStatusState] = useState<"online" | "idle">("online");
  const [directoryVersion, setDirectoryVersion] = useState(0);

  const connectionIdRef = useRef<string | null>(null);
  const statusRef = useRef<"online" | "idle">("online");
  const selfPublicIdRef = useRef<string | null>(null);
  const canShowRef = useRef(true);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastMoveRef = useRef(0);
  const sourceRef = useRef<EventSource | null>(null);

  const applyLocalStatus = useCallback((next: "online" | "idle") => {
    statusRef.current = next;
    setLocalStatusState(next);
  }, []);

  const applyStatuses = useCallback((next: LivePresenceMap) => {
    const previous = statusesRef.current;
    const gone = Object.keys(previous).filter((key) => !next[key]);
    if (gone.length > 0) {
      const at = new Date().toISOString();
      setLastSeen((current) => {
        const updated = { ...current };
        for (const key of gone) updated[key] = at;
        return updated;
      });
    }
    statusesRef.current = next;
    setStatuses(next);
  }, []);

  const postPresence = useCallback(async (payload: { connectionId: string; status?: "online" | "idle" }) => {
    try {
      const response = await fetch("/api/world-hunters/presence", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        cache: "no-store",
        keepalive: true,
      });
      // A delayed heartbeat must not overwrite a newer SSE session.
      if (payload.connectionId !== connectionIdRef.current) return;
      if (response.status === 404) {
        // The server pruned this connection after the heartbeat timeout.
        // Reopen the stream so the hunter returns Online automatically.
        connectionIdRef.current = null;
        setConnectionId(null);
        setConnected(false);
        try {
          sourceRef.current?.close();
        } catch {
          /* ignore */
        }
        sourceRef.current = null;
        window.dispatchEvent(new Event("zora:presence-reconnect"));
        return;
      }
      if (!response.ok) return;
      const data = (await response.json().catch(() => null)) as { statuses?: LivePresenceMap } | null;
      if (data?.statuses && payload.connectionId === connectionIdRef.current) applyStatuses(data.statuses);
    } catch {
      /* Network hiccup: the next heartbeat or SSE reconnect retries. */
    }
  }, [applyStatuses]);

  const clearIdleTimer = useCallback(() => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = null;
  }, []);

  const scheduleIdle = useCallback(() => {
    clearIdleTimer();
    idleTimerRef.current = setTimeout(() => {
      if (statusRef.current === "idle") return;
      applyLocalStatus("idle");
      const id = connectionIdRef.current;
      if (id && canShowRef.current) void postPresence({ connectionId: id, status: "idle" });
    }, IDLE_AFTER_MS);
  }, [applyLocalStatus, clearIdleTimer, postPresence]);

  const markActive = useCallback(() => {
    scheduleIdle();
    if (statusRef.current === "online") return;
    applyLocalStatus("online");
    const id = connectionIdRef.current;
    if (id && canShowRef.current) void postPresence({ connectionId: id, status: "online" });
  }, [applyLocalStatus, postPresence, scheduleIdle]);

  // Open one SSE presence connection per tab for the whole signed-in app.
  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      setConnectionId(null);
      connectionIdRef.current = null;
      statusesRef.current = {};
      setStatuses({});
      setLastSeen({});
      setSelfPublicId(null);
      selfPublicIdRef.current = null;
      clearIdleTimer();
      return;
    }
    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const open = () => {
      reconnectTimer = null;
      if (disposed || sourceRef.current) return;
      let source: EventSource;
      try {
        source = new EventSource("/api/world-hunters/events");
      } catch {
        reconnectTimer = setTimeout(open, 2000);
        return;
      }
      sourceRef.current = source;
      source.onmessage = (event) => {
        if (disposed) return;
        try {
          const payload = JSON.parse(event.data) as {
            type?: string;
            statuses?: LivePresenceMap;
            connectionId?: string;
            selfPublicId?: string;
            canShowPresence?: boolean;
          };
          if (payload.type === "ready") {
            if (payload.connectionId) {
              connectionIdRef.current = payload.connectionId;
              setConnectionId(payload.connectionId);
            }
            if (payload.selfPublicId) {
              selfPublicIdRef.current = payload.selfPublicId;
              setSelfPublicId(payload.selfPublicId);
            }
            canShowRef.current = payload.canShowPresence !== false;
            if (payload.statuses) applyStatuses(payload.statuses);
            setConnected(true);
            const own = payload.selfPublicId && payload.statuses ? payload.statuses[payload.selfPublicId] : undefined;
            applyLocalStatus(own?.status === "idle" ? "idle" : "online");
            scheduleIdle();
          } else if (payload.type === "presence") {
            if (payload.statuses) {
              applyStatuses(payload.statuses);
              const self = selfPublicIdRef.current;
              if (self && payload.statuses[self]) {
                const serverStatus = payload.statuses[self].status;
                if (serverStatus !== statusRef.current) {
                  applyLocalStatus(serverStatus);
                  if (serverStatus === "online") scheduleIdle();
                }
              }
            }
          } else if (payload.type === "directory") {
            setDirectoryVersion((value) => value + 1);
          }
        } catch {
          /* Ignore malformed events. */
        }
      };
      source.onerror = () => {
        if (disposed) return;
        setConnected(false);
        setConnectionId(null);
        connectionIdRef.current = null;
        // EventSource retries automatically; recreate only if it closed.
        if (source.readyState === EventSource.CLOSED) {
          try {
            source.close();
          } catch {
            /* ignore */
          }
          sourceRef.current = null;
          if (!reconnectTimer) reconnectTimer = setTimeout(open, 1500);
        }
      };
    };

    open();

    const onOnline = () => {
      if (disposed) return;
      if (!sourceRef.current || sourceRef.current.readyState !== EventSource.OPEN) {
        try {
          sourceRef.current?.close();
        } catch {
          /* ignore */
        }
        sourceRef.current = null;
        open();
      }
      markActive();
    };
    const onOffline = () => setConnected(false);
    const onVisibility = () => {
      if (document.visibilityState === "visible") markActive();
    };
    const onPointer = () => markActive();
    const onKey = () => markActive();
    const onScroll = () => markActive();
    const onMove = () => {
      const now = Date.now();
      if (now - lastMoveRef.current < 1500) return;
      lastMoveRef.current = now;
      markActive();
    };

    const onReconnect = () => {
      if (disposed) return;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      try {
        sourceRef.current?.close();
      } catch {
        /* ignore */
      }
      sourceRef.current = null;
      open();
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("zora:presence-reconnect", onReconnect);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("keydown", onKey, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("touchstart", onPointer, { passive: true });
    window.addEventListener("mousemove", onMove, { passive: true });

    const heartbeat = setInterval(() => {
      if (disposed) return;
      const id = connectionIdRef.current;
      if (id) void postPresence({ connectionId: id });
    }, HEARTBEAT_MS);

    return () => {
      disposed = true;
      clearInterval(heartbeat);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      clearIdleTimer();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("zora:presence-reconnect", onReconnect);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("touchstart", onPointer);
      window.removeEventListener("mousemove", onMove);
      try {
        sourceRef.current?.close();
      } catch {
        /* ignore */
      }
      sourceRef.current = null;
      connectionIdRef.current = null;
    };
  }, [enabled, applyLocalStatus, applyStatuses, clearIdleTimer, markActive, postPresence, scheduleIdle]);

  const refreshDirectory = useCallback(() => setDirectoryVersion((value) => value + 1), []);
  const value = useMemo<PresenceContextValue>(
    () => ({
      connected,
      connectionId,
      statuses,
      lastSeen,
      selfPublicId,
      localStatus: localStatusState,
      directoryVersion,
      refreshDirectory,
    }),
    [connected, connectionId, statuses, lastSeen, selfPublicId, localStatusState, directoryVersion, refreshDirectory],
  );

  return <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>;
}

export function useWorldHuntersPresence(): PresenceContextValue {
  return useContext(PresenceContext);
}
