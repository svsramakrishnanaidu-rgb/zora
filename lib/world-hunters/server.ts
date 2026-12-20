import { eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { hunterProfiles, profiles, users } from "@/lib/db/schema";
import { loadAccountV2 } from "@/lib/curriculum/v2/progress-server";
import { defaultV2, levelInfo, rankForLevel } from "@/lib/curriculum/v2/engine";
import { getSupabaseAdmin } from "./supabase";
import type { SupabaseClient } from "@supabase/supabase-js";

export type HunterPrefs = {
  userId: string;
  publicId: string;
  visible: boolean;
  showPresence: boolean;
};

export type WorldHuntersQuery = {
  search: string;
  status: "all" | "online" | "offline";
  rank: string;
  levelMin: number | null;
  levelMax: number | null;
  sort: "online" | "level_desc" | "level_asc" | "name";
  cursor: string | null;
  onlineIds: string[];
};

export type WorldHuntersRow = {
  hunterKey: string;
  displayName: string;
  level: number;
  rank: string;
  status: "online" | "offline";
};

export type WorldHuntersResult = {
  rows: WorldHuntersRow[];
  nextCursor: string | null;
  filteredTotal: number;
  stats: { total: number; online: number; offline: number };
};

function db() {
  const handle = getDb();
  if (!handle) throw new Error("db_not_configured");
  return handle;
}

export async function ensureHunterProfile(userId: string): Promise<HunterPrefs> {
  const handle = db();
  const rows = await handle.select().from(hunterProfiles).where(eq(hunterProfiles.userId, userId)).limit(1);
  if (rows[0]) {
    return {
      userId,
      publicId: rows[0].publicId,
      visible: rows[0].visible,
      showPresence: rows[0].showPresence,
    };
  }
  const publicId = `h_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  try {
    await handle.insert(hunterProfiles).values({ userId, publicId });
  } catch {
    // A concurrent request may have created the row; the select below resolves it.
  }
  const finalRows = await handle.select().from(hunterProfiles).where(eq(hunterProfiles.userId, userId)).limit(1);
  if (!finalRows[0]) throw new Error("hunter_profile_create_failed");
  return {
    userId,
    publicId: finalRows[0].publicId,
    visible: finalRows[0].visible,
    showPresence: finalRows[0].showPresence,
  };
}

export async function getHunterPrefs(userId: string): Promise<HunterPrefs> {
  return ensureHunterProfile(userId);
}

export async function updateHunterPrefs(
  userId: string,
  patch: { visible?: boolean; showPresence?: boolean },
): Promise<HunterPrefs> {
  const handle = db();
  const current = await ensureHunterProfile(userId);
  const next = {
    visible: patch.visible === undefined ? current.visible : Boolean(patch.visible),
    showPresence: patch.showPresence === undefined ? current.showPresence : Boolean(patch.showPresence),
  };
  await handle
    .update(hunterProfiles)
    .set({ visible: next.visible, showPresence: next.showPresence, updatedAt: new Date() })
    .where(eq(hunterProfiles.userId, userId));

  const client = getSupabaseAdmin();
  if (client) {
    await client
      .from("hunter_directory")
      .update({
        visible: next.visible,
        show_presence: next.showPresence,
        updated_at: new Date().toISOString(),
      })
      .eq("app_user_id", userId);
  }

  // Keep the live presence state in sync without importing the hub at module load.
  try {
    const { getWorldHuntersHub } = await import("./hub");
    getWorldHuntersHub().updateUserPresence(userId, next.visible && next.showPresence);
  } catch {
    // Presence updates are best-effort; the next sync event reconciles the state.
  }

  return { userId, publicId: current.publicId, visible: next.visible, showPresence: next.showPresence };
}

export async function syncHunterToDirectory(userId: string): Promise<void> {
  const handle = getDb();
  if (!handle) return;
  const client = getSupabaseAdmin();
  if (!client) return;

  const userRows = await handle.select().from(users).where(eq(users.id, userId)).limit(1);
  const user = userRows[0];
  if (!user) return;

  const profileRows = await handle.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  const profile = profileRows[0] ?? null;
  const prefs = await ensureHunterProfile(userId);

  if (user.deletedAt) {
    await removeHunterFromDirectory(userId);
    return;
  }

  const state = await loadAccountV2(userId);
  const info = levelInfo(state ?? defaultV2());
  const level = Math.max(1, info.level);
  const rank = rankForLevel(level);
  const displayName = (profile?.displayName || user.name || "Hunter").trim().slice(0, 40) || "Hunter";

  const { error } = await client.from("hunter_directory").upsert(
    {
      public_id: prefs.publicId,
      app_user_id: userId,
      display_name: displayName,
      level,
      rank,
      visible: prefs.visible,
      show_presence: prefs.showPresence,
      disabled: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "app_user_id" },
  );
  if (error) console.warn("world-hunters sync failed", error.message);
}

export async function removeHunterFromDirectory(userId: string): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  await client.from("hunter_directory").delete().eq("app_user_id", userId);
}

export async function listWorldHunters(params: WorldHuntersQuery): Promise<WorldHuntersResult> {
  const client = getSupabaseAdmin();
  if (client) {
    try {
      const onlineSet = new Set(params.onlineIds);
      const { data, error } = await client.rpc("world_hunters_page", {
        p_search: params.search,
        p_status: params.status,
        p_rank: params.rank && params.rank !== "all" ? params.rank : null,
        p_level_min: params.levelMin,
        p_level_max: params.levelMax,
        p_sort: params.sort,
        p_online: params.onlineIds,
        p_cursor: params.cursor,
        p_limit: 30,
      });
      if (error) throw error;
      const payload = (data ?? {}) as {
        rows?: Array<{
          hunterKey: string;
          displayName: string;
          level: number;
          rank: string;
          showPresence: boolean;
          sortKey: string;
        }>;
        hasMore?: boolean;
        filteredTotal?: number;
        stats?: { total: number; online: number; offline: number };
      };
      const rows = (payload.rows ?? []).map((row) => ({
        hunterKey: row.hunterKey,
        displayName: row.displayName,
        level: row.level,
        rank: row.rank,
        status: (row.showPresence && onlineSet.has(row.hunterKey) ? "online" : "offline") as "online" | "offline",
      }));
      const last = payload.rows?.[payload.rows.length - 1];
      return {
        rows,
        nextCursor: payload.hasMore && last ? toCursor(last.sortKey) : null,
        filteredTotal: Number(payload.filteredTotal ?? rows.length),
        stats: {
          total: Number(payload.stats?.total ?? 0),
          online: Number(payload.stats?.online ?? 0),
          offline: Number(payload.stats?.offline ?? 0),
        },
      };
    } catch (error) {
      console.warn("world-hunters supabase read failed, using local fallback", error instanceof Error ? error.message : error);
    }
  }

  return listWorldHuntersLocal(params);
}

function toCursor(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

export function fromCursor(value: string | null): string | null {
  if (!value) return null;
  try {
    return Buffer.from(value, "base64url").toString("utf8");
  } catch {
    return null;
  }
}

async function listWorldHuntersLocal(params: WorldHuntersQuery): Promise<WorldHuntersResult> {
  const handle = db();
  const rows = await handle
    .select({
      publicId: hunterProfiles.publicId,
      displayName: profiles.displayName,
      accountName: users.name,
      level: profiles.level,
      rank: profiles.rank,
      visible: hunterProfiles.visible,
      showPresence: hunterProfiles.showPresence,
      deletedAt: users.deletedAt,
    })
    .from(hunterProfiles)
    .innerJoin(users, eq(users.id, hunterProfiles.userId))
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .where(eq(hunterProfiles.visible, true));

  const onlineSet = new Set(params.onlineIds);
  const cursorKey = fromCursor(params.cursor);

  const filtered = rows
    .filter((row) => !row.deletedAt)
    .map((row) => {
      const level = Math.max(1, Number(row.level ?? 0));
      const rank = rankForLevel(level);
      const displayName = (row.displayName || row.accountName || "Hunter").trim().slice(0, 40) || "Hunter";
      const online = row.showPresence && onlineSet.has(row.publicId);
      const status: "online" | "offline" = online ? "online" : "offline";
      return { row, level, rank, displayName, status, online };
    })
    .filter(({ displayName, rank, level, status }) => {
      if (params.search && !displayName.toLowerCase().includes(params.search.toLowerCase())) return false;
      if (params.rank && params.rank !== "all" && rank !== params.rank) return false;
      if (params.levelMin !== null && level < params.levelMin) return false;
      if (params.levelMax !== null && level > params.levelMax) return false;
      if (params.status === "online" && status !== "online") return false;
      if (params.status === "offline" && status !== "offline") return false;
      return true;
    });

  const keyed = filtered.map((item) => {
    let sortKey = item.row.publicId;
    if (params.sort === "level_desc") sortKey = `${String(1000 - item.level).padStart(4, "0")}|${item.row.publicId}`;
    else if (params.sort === "level_asc") sortKey = `${String(item.level).padStart(4, "0")}|${item.row.publicId}`;
    else if (params.sort === "name") sortKey = `${item.displayName.toLowerCase()}|${item.row.publicId}`;
    else sortKey = `${item.online ? "0" : "1"}|${String(1000 - item.level).padStart(4, "0")}|${item.displayName.toLowerCase()}|${item.row.publicId}`;
    return { ...item, sortKey };
  }).sort((a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : 0));

  const startIndex = cursorKey ? keyed.findIndex((item) => item.sortKey > cursorKey) : 0;
  const pageStart = startIndex < 0 ? keyed.length : startIndex;
  const page = keyed.slice(pageStart, pageStart + 30);
  const hasMore = pageStart + 30 < keyed.length;

  const allVisible = rows.filter((row) => !row.deletedAt);
  const onlineCount = allVisible.filter((row) => row.showPresence && onlineSet.has(row.publicId)).length;

  return {
    rows: page.map((item) => ({
      hunterKey: item.row.publicId,
      displayName: item.displayName,
      level: item.level,
      rank: item.rank,
      status: item.status,
    })),
    nextCursor: hasMore && page.length > 0 ? toCursor(page[page.length - 1].sortKey) : null,
    filteredTotal: filtered.length,
    stats: {
      total: allVisible.length,
      online: onlineCount,
      offline: allVisible.length - onlineCount,
    },
  };
}
