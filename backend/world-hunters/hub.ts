import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/backend/world-hunters/supabase";

export type PresenceStatus = "online" | "idle";
export type PresenceMap = Record<string, { status: PresenceStatus }>;

export type HubEvent =
  | { type: "presence"; statuses: PresenceMap }
  | { type: "directory"; publicId?: string };

type Listener = (event: HubEvent) => void;

type Connection = {
  id: string;
  userId: string;
  publicId: string;
  sessionId: string;
  showPresence: boolean;
  status: PresenceStatus;
  lastActivity: number;
  seenAt: number;
  listener: Listener;
};

type UserPresence = {
  userId: string;
  publicId: string;
  client: SupabaseClient;
  channel: ReturnType<SupabaseClient["channel"]>;
  connectionIds: Set<string>;
  tracking: boolean;
  trackedStatus: PresenceStatus | null;
  idleSince: number | null;
  queue: Promise<unknown>;
};

const ACTIVE_LIMIT_MS = 5 * 60 * 1000;
const STALE_LIMIT_MS = 30 * 1000;
// Per-instance cap protects one process from unbounded SSE connections.
const MAX_CONNECTIONS = Math.max(1, Number(process.env.ZORA_PRESENCE_MAX_CONNECTIONS ?? 10000) || 10000);
const PRUNE_INTERVAL_MS = 5 * 1000;
const USER_CHANNEL_IDLE_MS = 5 * 60 * 1000;
const INSTANCE_ID = crypto.randomUUID().slice(0, 8);

const globalForHub = globalThis as unknown as { __zoraWorldHuntersHub?: WorldHuntersHub };

function channelClient(): SupabaseClient | null {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function subscribeChannel(channel: ReturnType<SupabaseClient["channel"]>, timeoutMs = 6000): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error("realtime_subscribe_timeout"));
    }, timeoutMs);
    channel.subscribe((status, error) => {
      if (settled) return;
      if (status === "SUBSCRIBED") {
        settled = true;
        clearTimeout(timer);
        resolve();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        settled = true;
        clearTimeout(timer);
        reject(error ?? new Error(status));
      }
    });
  });
}

class WorldHuntersHub {
  private observerClient: SupabaseClient | null = null;
  private observerChannel: ReturnType<SupabaseClient["channel"]> | null = null;
  private started = false;
  private startPromise: Promise<void> | null = null;
  private pruneTimer: ReturnType<typeof setInterval> | null = null;
  private readonly connections = new Map<string, Connection>();
  private readonly users = new Map<string, UserPresence>();
  private readonly userJoins = new Map<string, Promise<UserPresence | null>>();
  private readonly listeners = new Set<Listener>();
  private readonly remoteStatuses = new Map<string, PresenceStatus>();
  private readonly localLastSeen = new Map<string, string>();
  private statuses: PresenceMap = {};
  private directoryTimer: ReturnType<typeof setTimeout> | null = null;
  private presenceTimer: ReturnType<typeof setTimeout> | null = null;
  private presenceReady: Promise<void> | null = null;
  private markPresenceSynced: (() => void) | null = null;

  async ensureStarted(): Promise<void> {
    if (this.started) return;
    if (this.startPromise) return this.startPromise;
    this.startPromise = this.start().finally(() => {
      this.startPromise = null;
    });
    await this.startPromise;
  }

  /**
   * Waits briefly for the cross-instance presence observer to connect on a
   * cold serverless instance. Requests that read presence can then include
   * remote hunters instead of reporting them offline during startup.
   */
  async waitForPresenceReady(timeoutMs = 2000): Promise<void> {
    if (this.started && !this.presenceReady) return;
    const flow = (async () => {
      await this.ensureStarted();
      // Wait for the first presence sync so the snapshot includes remote hunters.
      if (this.presenceReady) await this.presenceReady;
    })().catch(() => undefined);
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      await Promise.race([
        flow,
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, timeoutMs);
          timer.unref?.();
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async start(): Promise<void> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      this.started = true;
      this.startPruner();
      return;
    }
    const client = channelClient();
    if (!client) {
      this.started = true;
      this.startPruner();
      return;
    }
    this.observerClient = client;
    this.presenceReady = new Promise<void>((resolve) => {
      this.markPresenceSynced = resolve;
    });
    const channel = client.channel("world-hunters:presence", { config: { private: true } });
    channel
      .on("presence", { event: "sync" }, () => {
        this.recomputePresence();
        this.markPresenceSynced?.();
        this.markPresenceSynced = null;
        this.presenceReady = null;
      })
      .on("broadcast", { event: "directory" }, (payload) => {
        const publicId = (payload as { payload?: { publicId?: string } })?.payload?.publicId;
        this.emitDirectory(publicId);
      })
      .on("broadcast", { event: "logout" }, (payload) => {
        const sessionId = (payload as { payload?: { sessionId?: string } })?.payload?.sessionId;
        if (sessionId) void this.disconnectSession(sessionId);
      });
    try {
      await subscribeChannel(channel);
      this.observerChannel = channel;
      this.recomputePresence();
    } catch (error) {
      console.warn("world-hunters observer subscribe failed", error instanceof Error ? error.message : error);
      this.presenceReady = null;
      this.markPresenceSynced?.();
      this.markPresenceSynced = null;
      try {
        await channel.unsubscribe();
      } catch {
        /* ignore */
      }
    }
    this.started = true;
    this.startPruner();
  }

  private startPruner(): void {
    if (this.pruneTimer) return;
    this.pruneTimer = setInterval(() => {
      void this.pruneStaleConnections();
    }, PRUNE_INTERVAL_MS);
    // Do not keep a Node process alive only for cleanup.
    this.pruneTimer.unref?.();
  }

  private async pruneStaleConnections(): Promise<void> {
    const now = Date.now();
    const cutoff = now - STALE_LIMIT_MS;
    for (const connection of [...this.connections.values()]) {
      if (connection.seenAt < cutoff) {
        await this.unregisterConnection(connection.id, true);
      }
    }
    // Subscribed user channels stay warm for reconnects, then are released.
    for (const [userId, user] of [...this.users.entries()]) {
      if (user.connectionIds.size > 0) continue;
      if ((user.idleSince ?? now) > now - USER_CHANNEL_IDLE_MS) continue;
      this.users.delete(userId);
      try {
        if (user.tracking) await user.channel.untrack();
      } catch {
        /* ignore */
      }
      try {
        await user.channel.unsubscribe();
      } catch {
        /* ignore */
      }
      try {
        user.client.removeAllChannels();
      } catch {
        /* ignore */
      }
    }
  }

  /** Reads server-side Supabase Realtime Presence records from all instances. */
  private recomputePresence(): void {
    const channel = this.observerChannel;
    if (channel) {
      const state = channel.presenceState() as Record<
        string,
        Array<{ publicId?: string; showPresence?: boolean; status?: string; lastSeenAt?: string; instanceId?: string }>
      >;
      const remote = new Map<string, PresenceStatus>();
      for (const key of Object.keys(state)) {
        for (const meta of state[key] ?? []) {
          if (!meta.publicId || meta.showPresence === false) continue;
          // This instance's own connections are tracked locally with zero lag.
          if (meta.instanceId === INSTANCE_ID) continue;
          if (meta.lastSeenAt && !this.localLastSeen.has(meta.publicId)) {
            // Remote disconnect time is kept for approximate last-seen display.
            const previous = this.localLastSeen.get(meta.publicId);
            if (!previous || meta.lastSeenAt > previous) this.localLastSeen.set(meta.publicId, meta.lastSeenAt);
          }
          const next: PresenceStatus = meta.status === "idle" ? "idle" : "online";
          const current = remote.get(meta.publicId);
          if (current !== "online") remote.set(meta.publicId, current === "idle" && next === "online" ? "online" : next);
        }
      }
      this.remoteStatuses.clear();
      for (const [key, value] of remote) this.remoteStatuses.set(key, value);
    }
    this.applyPresenceSnapshot();
  }

  private localPresence(): Map<string, PresenceStatus> {
    const local = new Map<string, PresenceStatus>();
    const now = Date.now();
    for (const connection of this.connections.values()) {
      if (!connection.showPresence) continue;
      if (connection.seenAt < now - STALE_LIMIT_MS) continue;
      const effective: PresenceStatus =
        connection.status === "online" && now - connection.lastActivity > ACTIVE_LIMIT_MS ? "idle" : connection.status;
      const current = local.get(connection.publicId);
      local.set(connection.publicId, current === "online" || effective === "online" ? "online" : "idle");
    }
    return local;
  }

  private applyPresenceSnapshot(): void {
    const combined = new Map<string, PresenceStatus>();
    for (const [publicId, status] of this.remoteStatuses) combined.set(publicId, status);
    for (const [publicId, status] of this.localPresence()) {
      const current = combined.get(publicId);
      combined.set(publicId, current === "online" || status === "online" ? "online" : "idle");
    }
    // Only local connections are authoritative for our own visible state when
    // they exist; remote presence from other instances is merged above.
    const next: PresenceMap = {};
    for (const [publicId, status] of combined) next[publicId] = { status };
    if (JSON.stringify(next) !== JSON.stringify(this.statuses)) {
      this.statuses = next;
      this.schedulePresenceBroadcast();
    }
  }

  private schedulePresenceBroadcast(): void {
    if (this.presenceTimer) return;
    this.presenceTimer = setTimeout(() => {
      this.presenceTimer = null;
      const snapshot = this.getPresenceSnapshot();
      for (const listener of this.listeners) {
        try {
          listener({ type: "presence", statuses: snapshot });
        } catch {
          /* dead listeners are removed on close */
        }
      }
    }, 40);
  }

  private emitDirectory(publicId?: string): void {
    for (const listener of this.listeners) {
      try {
        listener({ type: "directory", publicId });
      } catch {
        /* ignore dead listener */
      }
    }
  }

  private scheduleDirectoryUpdate(publicId?: string): void {
    this.emitDirectory(publicId);
  }

  async notifyDirectory(publicId?: string): Promise<void> {
    // Never block a save or request on the Realtime observer handshake.
    if (!this.started && !this.startPromise) {
      void this.ensureStarted().catch(() => undefined);
    }
    this.scheduleDirectoryUpdate(publicId);
    try {
      if (this.observerChannel) {
        await this.observerChannel.send({
          type: "broadcast",
          event: "directory",
          payload: { publicId: publicId ?? null },
        });
      }
    } catch {
      // Local listeners already received the update.
    }
  }

  private async ensureUserChannel(userId: string, publicId: string): Promise<UserPresence | null> {
    const existing = this.users.get(userId);
    if (existing) return existing;
    // Two tabs can arrive while the first channel is still subscribing.
    const pending = this.userJoins.get(userId);
    if (pending) return pending;
    const join = this.joinUserChannel(userId, publicId).finally(() => this.userJoins.delete(userId));
    this.userJoins.set(userId, join);
    return join;
  }

  private async joinUserChannel(userId: string, publicId: string): Promise<UserPresence | null> {
    const client = channelClient();
    if (!client) return null;
    const channel = client.channel("world-hunters:presence", {
      config: { private: true, presence: { key: `${publicId}:${INSTANCE_ID}:${crypto.randomUUID().slice(0, 6)}` } },
    });
    try {
      await subscribeChannel(channel);
    } catch (error) {
      console.warn("world-hunters user presence subscribe failed", error instanceof Error ? error.message : error);
      try {
        await channel.unsubscribe();
      } catch {
        /* ignore */
      }
      try {
        client.removeAllChannels();
      } catch {
        /* ignore */
      }
      return null;
    }
    const record: UserPresence = {
      userId,
      publicId,
      client,
      channel,
      connectionIds: new Set(),
      tracking: false,
      trackedStatus: null,
      idleSince: Date.now(),
      queue: Promise.resolve(),
    };
    this.users.set(userId, record);
    return record;
  }

  /** Serializes track/untrack calls per user so a reload cannot undo new presence. */
  private enqueue<T>(user: UserPresence, op: () => Promise<T>): Promise<T> {
    const run = user.queue.then(op, op);
    user.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private syncUserChannel(user: UserPresence): Promise<void> {
    return this.enqueue(user, async () => {
      const connections = [...this.connections.values()].filter(
        (item) => item.userId === user.userId && item.showPresence,
      );
      if (connections.length === 0) {
        if (user.tracking) {
          user.tracking = false;
          user.trackedStatus = null;
          try {
            await user.channel.untrack();
          } catch {
            /* socket may already be closed */
          }
        }
        return;
      }
      const now = Date.now();
      user.idleSince = null;
      const status: PresenceStatus = connections.some(
        (item) => item.status === "online" && now - item.lastActivity <= ACTIVE_LIMIT_MS,
      )
        ? "online"
        : "idle";
      if (user.tracking && user.trackedStatus === status) return;
      try {
        const outcome = await user.channel.track({
          publicId: user.publicId,
          showPresence: true,
          status,
          lastSeenAt: new Date().toISOString(),
          instanceId: INSTANCE_ID,
        });
        if (outcome === "ok") {
          user.tracking = true;
          user.trackedStatus = status;
        }
      } catch (error) {
        console.warn("world-hunters presence track failed", error instanceof Error ? error.message : error);
      }
    });
  }

  hasCapacity(): boolean {
    return this.connections.size < MAX_CONNECTIONS;
  }

  getConnectionCount(): number {
    return this.connections.size;
  }

  async registerConnection(
    userId: string,
    publicId: string,
    showPresence: boolean,
    sessionId: string,
    listener: Listener,
  ): Promise<{ connectionId: string; cleanup: () => Promise<void> }> {
    if (this.connections.size >= MAX_CONNECTIONS) throw new Error("presence_capacity");
    const connectionId = crypto.randomUUID();
    const now = Date.now();
    const connection: Connection = {
      id: connectionId,
      userId,
      publicId,
      sessionId,
      showPresence,
      status: "online",
      lastActivity: now,
      seenAt: now,
      listener,
    };
    this.connections.set(connectionId, connection);
    this.listeners.add(listener);

    try {
      listener({ type: "presence", statuses: this.getPresenceSnapshot() });
    } catch {
      /* client may have closed */
    }

    // Local presence is visible at once. The shared Realtime channel is joined
    // in the background so the SSE ready event is never delayed by a handshake.
    this.applyPresenceSnapshot();
    void (async () => {
      try {
        // The observer and publisher are independent Supabase connections.
        void this.ensureStarted().catch(() => undefined);
        const user = await this.ensureUserChannel(userId, publicId);
        if (!user || !this.connections.has(connectionId)) return;
        user.connectionIds.add(connectionId);
        await this.syncUserChannel(user);
        this.applyPresenceSnapshot();
      } catch {
        /* presence sync is best effort; the next heartbeat reconciles */
      }
    })();

    return {
      connectionId,
      cleanup: async () => {
        await this.unregisterConnection(connectionId, false);
      },
    };
  }

  private async unregisterConnection(connectionId: string, stale: boolean): Promise<void> {
    const connection = this.connections.get(connectionId);
    if (!connection) return;
    this.connections.delete(connectionId);
    this.listeners.delete(connection.listener);
    // Local viewers update before any shared-network cleanup.
    this.applyPresenceSnapshot();

    const user = this.users.get(connection.userId);
    if (user) {
      user.connectionIds.delete(connectionId);
      if (user.connectionIds.size === 0) {
        // Keep the subscribed channel warm for fast reconnects. The queued check
        // skips untracking when a reload already registered a new connection.
        await this.enqueue(user, async () => {
          if (user.connectionIds.size > 0) return;
          user.idleSince = Date.now();
          if (user.tracking) {
            user.tracking = false;
            user.trackedStatus = null;
            try {
              await user.channel.untrack();
            } catch {
              /* ignore */
            }
          }
        });
      } else {
        await this.syncUserChannel(user);
      }
    }

    const stillLocal = [...this.connections.values()].some(
      (item) => item.publicId === connection.publicId && item.showPresence,
    );
    if (!stillLocal) {
      const at = new Date().toISOString();
      this.localLastSeen.set(connection.publicId, at);
      try {
        const { scheduleHunterLastSeen } = await import("@/services/worker/jobs/schedule");
        await scheduleHunterLastSeen(connection.userId, at);
      } catch {
        /* last-seen persistence is best effort */
      }
    }
    if (stale) {
      // Fresh connections from the same user may exist on another instance.
    }
    this.applyPresenceSnapshot();
  }

  async updateConnectionStatus(connectionId: string, userId: string, status: PresenceStatus): Promise<boolean> {
    const connection = this.connections.get(connectionId);
    if (!connection || connection.userId !== userId) return false;
    const now = Date.now();
    connection.seenAt = now;
    if (status === "online") {
      connection.status = "online";
      connection.lastActivity = now;
    } else if (connection.status !== "idle") {
      connection.status = "idle";
    }
    this.applyPresenceSnapshot();
    const user = this.users.get(connection.userId);
    if (user) await this.syncUserChannel(user);
    return true;
  }

  async heartbeat(connectionId: string, userId: string): Promise<boolean> {
    const connection = this.connections.get(connectionId);
    if (!connection || connection.userId !== userId) return false;
    connection.seenAt = Date.now();
    const user = this.users.get(userId);
    if (user && connection.showPresence && !user.tracking) {
      void this.syncUserChannel(user).catch(() => undefined);
    }
    return true;
  }

  async updateUserPresence(userId: string, visible: boolean, showPresence: boolean): Promise<void> {
    const active = Boolean(visible && showPresence);
    for (const connection of this.connections.values()) {
      if (connection.userId === userId) connection.showPresence = active;
    }
    this.applyPresenceSnapshot();
    const user = this.users.get(userId);
    if (user) await this.syncUserChannel(user);
  }

  async disconnectUser(userId: string): Promise<void> {
    for (const connection of [...this.connections.values()]) {
      if (connection.userId === userId) await this.unregisterConnection(connection.id, false);
    }
  }

  async disconnectSession(sessionId: string): Promise<void> {
    for (const connection of [...this.connections.values()]) {
      if (connection.sessionId === sessionId) await this.unregisterConnection(connection.id, false);
    }
  }

  /** Tells other serverless instances to drop connections for a logged-out session. */
  async broadcastSessionLogout(sessionId: string): Promise<void> {
    try {
      if (this.observerChannel) {
        await this.observerChannel.send({
          type: "broadcast",
          event: "logout",
          payload: { sessionId },
        });
      }
    } catch {
      /* local cleanup already ran */
    }
  }

  getPresenceSnapshot(): PresenceMap {
    const copy: PresenceMap = {};
    for (const [key, value] of Object.entries(this.statuses)) copy[key] = { status: value.status };
    return copy;
  }

  getOnlinePublicIds(): string[] {
    return Object.keys(this.statuses);
  }

  getLastSeen(publicId: string): string | null {
    return this.localLastSeen.get(publicId) ?? null;
  }
}

export function getWorldHuntersHub(): WorldHuntersHub {
  if (!globalForHub.__zoraWorldHuntersHub) {
    globalForHub.__zoraWorldHuntersHub = new WorldHuntersHub();
  }
  return globalForHub.__zoraWorldHuntersHub;
}
