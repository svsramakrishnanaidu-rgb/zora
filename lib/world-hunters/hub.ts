import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "./supabase";

type Listener = (event: { type: "presence"; online: string[] } | { type: "directory" }) => void;

type Connection = {
  id: string;
  userId: string;
  publicId: string;
  sessionId: string;
  showPresence: boolean;
  listener: Listener;
};

type UserPresence = {
  userId: string;
  publicId: string;
  client: SupabaseClient;
  channel: ReturnType<SupabaseClient["channel"]>;
  connectionIds: Set<string>;
  tracking: boolean;
};

const globalForHub = globalThis as unknown as { __zoraWorldHuntersHub?: WorldHuntersHub };

class WorldHuntersHub {
  private observerClient: SupabaseClient | null = null;
  private observerChannel: ReturnType<SupabaseClient["channel"]> | null = null;
  private started = false;
  private startPromise: Promise<void> | null = null;
  private readonly connections = new Map<string, Connection>();
  private readonly users = new Map<string, UserPresence>();
  private readonly listeners = new Set<Listener>();
  private online = new Set<string>();
  private directoryTimer: ReturnType<typeof setTimeout> | null = null;

  async ensureStarted(): Promise<void> {
    if (this.started) return;
    if (this.startPromise) return this.startPromise;
    this.startPromise = this.start();
    await this.startPromise;
  }

  private async start(): Promise<void> {
    const admin = getSupabaseAdmin();
    if (!admin) {
      this.started = true;
      return;
    }
    this.observerClient = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const channel = this.observerClient.channel("world-hunters:presence", { config: { private: true } });
    channel
      .on("presence", { event: "sync" }, () => {
        this.recomputeOnline();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "hunter_directory" }, () => {
        this.scheduleDirectoryUpdate();
      });
    await new Promise<void>((resolve, reject) => {
      channel.subscribe((status, error) => {
        if (status === "SUBSCRIBED") resolve();
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(error ?? new Error(status));
      });
    });
    this.observerChannel = channel;
    this.started = true;
  }

  private recomputeOnline(): void {
    const channel = this.observerChannel;
    if (!channel) return;
    const state = channel.presenceState() as Record<string, Array<{ publicId?: string; showPresence?: boolean }>>;
    const next = new Set<string>();
    for (const key of Object.keys(state)) {
      for (const meta of state[key] ?? []) {
        if (meta.publicId && meta.showPresence !== false) next.add(meta.publicId);
      }
    }
    this.online = next;
    this.broadcastPresence();
  }

  private broadcastPresence(): void {
    const online = [...this.online];
    for (const listener of this.listeners) {
      try {
        listener({ type: "presence", online });
      } catch {
        // A dead listener is removed when its connection closes.
      }
    }
  }

  private scheduleDirectoryUpdate(): void {
    if (this.directoryTimer) return;
    this.directoryTimer = setTimeout(() => {
      this.directoryTimer = null;
      for (const listener of this.listeners) {
        try {
          listener({ type: "directory" });
        } catch {
          // Ignore dead listeners.
        }
      }
    }, 150);
  }

  async registerConnection(
    userId: string,
    publicId: string,
    showPresence: boolean,
    sessionId: string,
    listener: Listener,
  ): Promise<{ connectionId: string; cleanup: () => Promise<void> }> {
    await this.ensureStarted();
    const connectionId = crypto.randomUUID();
    const connection: Connection = { id: connectionId, userId, publicId, sessionId, showPresence, listener };
    this.connections.set(connectionId, connection);
    this.listeners.add(listener);

    // Give the new client the current online set immediately.
    try {
      listener({ type: "presence", online: [...this.online] });
    } catch {
      // The client may have disconnected during registration.
    }

    let user = this.users.get(userId);
    if (!user) {
      const admin = getSupabaseAdmin();
      if (!admin) {
        user = { userId, publicId, client: null as unknown as SupabaseClient, channel: null as unknown as ReturnType<SupabaseClient["channel"]>, connectionIds: new Set(), tracking: false };
        this.users.set(userId, user);
      } else {
        const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const channel = client.channel("world-hunters:presence", {
          config: { private: true, presence: { key: publicId } },
        });
        await new Promise<void>((resolve, reject) => {
          channel.subscribe((status, error) => {
            if (status === "SUBSCRIBED") resolve();
            if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(error ?? new Error(status));
          });
        });
        user = { userId, publicId, client, channel, connectionIds: new Set(), tracking: false };
        this.users.set(userId, user);
      }
    }

    user.connectionIds.add(connectionId);
    if (showPresence && !user.tracking && user.channel) {
      user.tracking = true;
      await user.channel.track({ publicId, userId, showPresence: true });
    }

    return {
      connectionId,
      cleanup: async () => {
        await this.unregisterConnection(connectionId);
      },
    };
  }

  private async unregisterConnection(connectionId: string): Promise<void> {
    const connection = this.connections.get(connectionId);
    if (!connection) return;
    this.connections.delete(connectionId);
    this.listeners.delete(connection.listener);

    const user = this.users.get(connection.userId);
    if (user) {
      user.connectionIds.delete(connectionId);
      if (user.connectionIds.size === 0) {
        if (user.tracking && user.channel) {
          try {
            await user.channel.untrack();
          } catch {
            // The socket may already be closed.
          }
        }
        if (user.channel) {
          try {
            await user.channel.unsubscribe();
          } catch {
            // Ignore cleanup errors.
          }
        }
        if (user.client) {
          try {
            user.client.removeAllChannels();
          } catch {
            // Ignore cleanup errors.
          }
        }
        this.users.delete(connection.userId);
      }
    }
  }

  async updateUserPresence(userId: string, showPresence: boolean): Promise<void> {
    for (const connection of this.connections.values()) {
      if (connection.userId === userId) connection.showPresence = showPresence;
    }
    const user = this.users.get(userId);
    if (!user) return;
    if (showPresence && user.connectionIds.size > 0 && !user.tracking && user.channel) {
      user.tracking = true;
      await user.channel.track({ publicId: user.publicId, userId, showPresence: true });
    } else if (!showPresence && user.tracking && user.channel) {
      user.tracking = false;
      try {
        await user.channel.untrack();
      } catch {
        // Ignore cleanup errors.
      }
    }
  }

  async disconnectUser(userId: string): Promise<void> {
    for (const connection of [...this.connections.values()]) {
      if (connection.userId === userId) await this.unregisterConnection(connection.id);
    }
  }

  async disconnectSession(sessionId: string): Promise<void> {
    for (const connection of [...this.connections.values()]) {
      if (connection.sessionId === sessionId) await this.unregisterConnection(connection.id);
    }
  }

  getOnlinePublicIds(): string[] {
    return [...this.online];
  }
}

export function getWorldHuntersHub(): WorldHuntersHub {
  if (!globalForHub.__zoraWorldHuntersHub) {
    globalForHub.__zoraWorldHuntersHub = new WorldHuntersHub();
  }
  return globalForHub.__zoraWorldHuntersHub;
}
