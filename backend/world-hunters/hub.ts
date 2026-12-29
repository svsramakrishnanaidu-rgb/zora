import { sql } from "drizzle-orm";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getDb } from "@/backend/db/index";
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

const ACTIVE_LIMIT_MS = 5 * 60 * 1000;
// A missing heartbeat (crash, network loss) marks the hunter Offline after this.
const PRESENCE_TTL_MS = Math.min(120000, Math.max(10000, Number(process.env.ZORA_PRESENCE_TTL_MS ?? 30000) || 30000));
const STALE_LIMIT_MS = PRESENCE_TTL_MS;
// Per-instance cap protects one process from unbounded SSE connections.
const MAX_CONNECTIONS = Math.max(1, Number(process.env.ZORA_PRESENCE_MAX_CONNECTIONS ?? 10000) || 10000);
const PRUNE_INTERVAL_MS = 5 * 1000;
const PRESENCE_POLL_MS = 2 * 1000;
const INSTANCE_ID = crypto.randomUUID().slice(0, 8);

function resultRows<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  return ((result as { rows?: T[] })?.rows ?? []) as T[];
}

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
  private observerChannel: ReturnType<SupabaseClient["channel"]> | null = null;
  private started = false;
  private startPromise: Promise<void> | null = null;
  private pruneTimer: ReturnType<typeof setInterval> | null = null;
  private dbPoller: ReturnType<typeof setInterval> | null = null;
  private readonly connections = new Map<string, Connection>();
  private readonly listeners = new Set<Listener>();
  private readonly remoteStatuses = new Map<string, PresenceStatus>();
  private readonly localLastSeen = new Map<string, string>();
  private statuses: PresenceMap = {};
  private presenceTimer: ReturnType<typeof setTimeout> | null = null;

  async ensureStarted(): Promise<void> {
    if (this.started) return;
    if (this.startPromise) return this.startPromise;
    this.startPromise = this.start().finally(() => {
      this.startPromise = null;
    });
    await this.startPromise;
  }

  async waitForPresenceReady(timeoutMs = 2000): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      await Promise.race([
        this.ensureStarted(),
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, timeoutMs);
          timer.unref?.();
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
    await this.refreshPresenceFromDatabase().catch(() => undefined);
  }

  private async start(): Promise<void> {
    this.startPruner();
    this.startDbPoller();
    await this.refreshPresenceFromDatabase().catch(() => undefined);
    await this.startBroadcastObserver().catch(() => undefined);
    this.started = true;
  }

  private startPruner(): void {
    if (this.pruneTimer) return;
    this.pruneTimer = setInterval(() => {
      void this.pruneStaleConnections();
    }, PRUNE_INTERVAL_MS);
    this.pruneTimer.unref?.();
  }

  private startDbPoller(): void {
    if (this.dbPoller) return;
    this.dbPoller = setInterval(() => {
      void this.refreshPresenceFromDatabase();
    }, PRESENCE_POLL_MS);
    this.dbPoller.unref?.();
  }

  private async startBroadcastObserver(): Promise<void> {
    const client = channelClient();
    if (!client) return;
    const channel = client.channel("world-hunters:presence", { config: { private: true } });
    channel.on("broadcast", { event: "directory" }, (payload) => {
      const publicId = (payload as { payload?: { publicId?: string } })?.payload?.publicId;
      this.emitDirectory(publicId);
    });
    channel.on("broadcast", { event: "logout" }, (payload) => {
      const sessionId = (payload as { payload?: { sessionId?: string } })?.payload?.sessionId;
      if (sessionId) void this.disconnectSession(sessionId);
    });
    channel.on("broadcast", { event: "prefs" }, (payload) => {
      const data = (payload as { payload?: { userId?: string; active?: boolean } })?.payload;
      if (data?.userId) this.applyRemotePreferences(data.userId, Boolean(data.active));
    });
    try {
      await subscribeChannel(channel);
      this.observerChannel = channel;
    } catch (error) {
      console.warn("world-hunters broadcast observer subscribe failed", error instanceof Error ? error.message : error);
      try {
        await channel.unsubscribe();
      } catch {
        /* ignore */
      }
    }
  }

  private async refreshPresenceFromDatabase(): Promise<void> {
    const handle = getDb();
    if (!handle) return;
    try {
      const result = await handle.execute(sql`
        select public_id, status
        from world_hunters_presence
        where show_presence = true and expires_at > now()
      `);
      const rows = resultRows<{ public_id: string; status: string }>(result);
      const remote = new Map<string, PresenceStatus>();
      for (const row of rows) {
        if (!row.public_id) continue;
        const next: PresenceStatus = row.status === "idle" ? "idle" : "online";
        const current = remote.get(row.public_id);
        remote.set(row.public_id, current === "online" || next === "online" ? "online" : "idle");
      }
      this.remoteStatuses.clear();
      for (const [key, value] of remote) this.remoteStatuses.set(key, value);
      this.applyPresenceSnapshot();
    } catch (error) {
      console.warn("world-hunters presence refresh failed", error instanceof Error ? error.message : error);
    }
  }

  private async upsertPresenceRow(
    connectionId: string,
    userId: string,
    publicId: string,
    status: PresenceStatus,
    showPresence: boolean,
  ): Promise<void> {
    const handle = getDb();
    if (!handle) return;
    const expiresAt = new Date(Date.now() + PRESENCE_TTL_MS).toISOString();
    try {
      await handle.execute(sql`
        insert into world_hunters_presence
          (connection_id, user_id, public_id, status, show_presence, last_seen_at, expires_at, instance_id)
        values
          (${connectionId}, ${userId}::uuid, ${publicId}, ${status}, ${showPresence}, now(), ${expiresAt}::timestamptz, ${INSTANCE_ID})
        on conflict (connection_id) do update set
          user_id = excluded.user_id,
          public_id = excluded.public_id,
          status = excluded.status,
          show_presence = excluded.show_presence,
          last_seen_at = now(),
          expires_at = excluded.expires_at,
          instance_id = excluded.instance_id
      `);
    } catch (error) {
      console.warn("world-hunters presence upsert failed", error instanceof Error ? error.message : error);
    }
  }

  private async touchPresenceRow(connectionId: string): Promise<void> {
    const handle = getDb();
    if (!handle) return;
    const expiresAt = new Date(Date.now() + PRESENCE_TTL_MS).toISOString();
    try {
      await handle.execute(sql`
        update world_hunters_presence
        set last_seen_at = now(), expires_at = ${expiresAt}::timestamptz
        where connection_id = ${connectionId}
      `);
    } catch (error) {
      console.warn("world-hunters presence touch failed", error instanceof Error ? error.message : error);
    }
  }

  private async deletePresenceRow(connectionId: string): Promise<void> {
    const handle = getDb();
    if (!handle) return;
    try {
      await handle.execute(sql`delete from world_hunters_presence where connection_id = ${connectionId}`);
    } catch (error) {
      console.warn("world-hunters presence delete failed", error instanceof Error ? error.message : error);
    }
  }

  private async deletePresenceRowsForUser(userId: string): Promise<void> {
    const handle = getDb();
    if (!handle) return;
    try {
      await handle.execute(sql`delete from world_hunters_presence where user_id = ${userId}::uuid`);
    } catch (error) {
      console.warn("world-hunters presence user delete failed", error instanceof Error ? error.message : error);
    }
  }

  /** Connection ids start with the auth session id, so a sign-out clears every tab of that session. */
  private async deletePresenceRowsForSession(sessionId: string): Promise<void> {
    const handle = getDb();
    if (!handle) return;
    try {
      await handle.execute(sql`delete from world_hunters_presence where connection_id like ${`${sessionId}:%`}`);
    } catch (error) {
      console.warn("world-hunters presence session delete failed", error instanceof Error ? error.message : error);
    }
  }

  private async pruneStaleConnections(): Promise<void> {
    const now = Date.now();
    const cutoff = now - STALE_LIMIT_MS;
    for (const connection of [...this.connections.values()]) {
      if (connection.seenAt < cutoff) {
        await this.unregisterConnection(connection.id, true);
      }
    }
    const handle = getDb();
    if (handle) {
      try {
        await handle.execute(sql`delete from world_hunters_presence where expires_at < now() - interval '30 seconds'`);
      } catch (error) {
        console.warn("world-hunters presence prune failed", error instanceof Error ? error.message : error);
      }
    }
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

  async notifyDirectory(publicId?: string): Promise<void> {
    this.emitDirectory(publicId);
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
    void this.refreshPresenceFromDatabase();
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
    const connectionId = `${sessionId}:${crypto.randomUUID()}`;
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

    this.applyPresenceSnapshot();
    void this.ensureStarted().catch(() => undefined);
    void (async () => {
      try {
        if (!this.connections.has(connectionId)) return;
        // Hidden hunters keep a private row so tab/device heartbeats still work.
        // The database reader exposes only rows where show_presence = true.
        await this.upsertPresenceRow(connectionId, userId, publicId, "online", showPresence);
        this.applyPresenceSnapshot();
        void this.refreshPresenceFromDatabase();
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
    this.applyPresenceSnapshot();

    await this.deletePresenceRow(connectionId);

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
    void this.refreshPresenceFromDatabase();
  }

  async updateConnectionStatus(connectionId: string, userId: string, status: PresenceStatus): Promise<boolean> {
    const connection = this.connections.get(connectionId);
    if (connection && connection.userId === userId) {
      const now = Date.now();
      connection.seenAt = now;
      if (status === "online") {
        connection.status = "online";
        connection.lastActivity = now;
      } else if (connection.status !== "idle") {
        connection.status = "idle";
      }
      this.applyPresenceSnapshot();
      await this.upsertPresenceRow(connectionId, userId, connection.publicId, status, connection.showPresence);
      void this.refreshPresenceFromDatabase();
      return true;
    }
    // The SSE stream may live on another serverless instance. Update its row.
    const handle = getDb();
    if (!handle) return false;
    try {
      const expiresAt = new Date(Date.now() + PRESENCE_TTL_MS).toISOString();
      const result = await handle.execute(sql`
        update world_hunters_presence
        set status = ${status}, last_seen_at = now(), expires_at = ${expiresAt}::timestamptz
        where connection_id = ${connectionId} and user_id = ${userId}::uuid
        returning connection_id
      `);
      const ok = resultRows<{ connection_id: string }>(result).length > 0;
      if (ok) void this.refreshPresenceFromDatabase();
      return ok;
    } catch (error) {
      console.warn("world-hunters presence status failed", error instanceof Error ? error.message : error);
      return false;
    }
  }

  async heartbeat(connectionId: string, userId: string): Promise<boolean> {
    const connection = this.connections.get(connectionId);
    if (connection && connection.userId === userId) {
      connection.seenAt = Date.now();
      await this.touchPresenceRow(connectionId);
      void this.refreshPresenceFromDatabase();
      return true;
    }
    // Heartbeats can land on a different instance than the SSE stream.
    const handle = getDb();
    if (!handle) return false;
    try {
      const expiresAt = new Date(Date.now() + PRESENCE_TTL_MS).toISOString();
      const result = await handle.execute(sql`
        update world_hunters_presence
        set last_seen_at = now(), expires_at = ${expiresAt}::timestamptz
        where connection_id = ${connectionId} and user_id = ${userId}::uuid
        returning connection_id
      `);
      const ok = resultRows<{ connection_id: string }>(result).length > 0;
      if (ok) void this.refreshPresenceFromDatabase();
      return ok;
    } catch (error) {
      console.warn("world-hunters presence heartbeat failed", error instanceof Error ? error.message : error);
      return false;
    }
  }

  private applyRemotePreferences(userId: string, active: boolean): void {
    for (const connection of this.connections.values()) {
      if (connection.userId === userId) connection.showPresence = active;
    }
    this.applyPresenceSnapshot();
  }

  private async broadcastPreferences(userId: string, active: boolean): Promise<void> {
    try {
      if (this.observerChannel) {
        await this.observerChannel.send({
          type: "broadcast",
          event: "prefs",
          payload: { userId, active },
        });
      }
    } catch {
      /* the database poll reconciles other instances */
    }
  }

  async updateUserPresence(userId: string, visible: boolean, showPresence: boolean): Promise<void> {
    const active = Boolean(visible && showPresence);
    for (const connection of this.connections.values()) {
      if (connection.userId === userId) connection.showPresence = active;
    }
    this.applyPresenceSnapshot();
    const handle = getDb();
    if (handle) {
      try {
        // Hidden rows stay private: the database reader filters show_presence.
        await handle.execute(sql`
          update world_hunters_presence set show_presence = ${active} where user_id = ${userId}::uuid
        `);
      } catch (error) {
        console.warn("world-hunters presence privacy update failed", error instanceof Error ? error.message : error);
      }
    }
    await this.broadcastPreferences(userId, active);
    void this.refreshPresenceFromDatabase();
  }

  async disconnectUser(userId: string): Promise<void> {
    for (const connection of [...this.connections.values()]) {
      if (connection.userId === userId) await this.unregisterConnection(connection.id, false);
    }
    await this.deletePresenceRowsForUser(userId);
    void this.refreshPresenceFromDatabase();
  }

  async disconnectSession(sessionId: string): Promise<void> {
    for (const connection of [...this.connections.values()]) {
      if (connection.sessionId === sessionId) await this.unregisterConnection(connection.id, false);
    }
    // Clear rows for this session on every instance. Other active sessions stay online.
    await this.deletePresenceRowsForSession(sessionId);
    void this.refreshPresenceFromDatabase();
  }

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