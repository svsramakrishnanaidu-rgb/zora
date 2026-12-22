import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  hunterProfiles,
  learnerProgress,
  profileCustomizations,
  profileMedia,
  profiles,
  users,
} from "@/lib/db/schema";
import { loadAccountV2 } from "@/lib/curriculum/v2/progress-server";
import {
  ALL_TRACKS,
  TRACK_LABELS,
  badgeLabel,
  defaultV2,
  levelInfo,
  normalizeV2,
  rankForLevel,
  rankTitleForLevel,
  trackWins,
  type V2State,
} from "@/lib/curriculum/v2/engine";
import { normalizeProfileConfig } from "@/lib/profile-config";
import { ZORA_ASSETS } from "@/lib/assets";
import { getSupabaseAdmin } from "./supabase";
import { getWorldHuntersHub, type PresenceMap, type PresenceStatus } from "./hub";

export type HunterPrefs = {
  userId: string;
  publicId: string;
  visible: boolean;
  showPresence: boolean;
  showTechnology: boolean;
  showProgress: boolean;
  showLastSeen: boolean;
  featuredTech: string[];
  equippedBadges: string[];
  lastSeenAt: string | null;
};

export type WorldHuntersQuery = {
  search: string;
  status: "all" | "online" | "offline" | "idle";
  rank: string;
  levelMin: number | null;
  levelMax: number | null;
  language: string;
  stack: string;
  sort: "online" | "level_desc" | "level_asc" | "achievements" | "streak" | "languages" | "name";
  page: number;
  statuses: PresenceMap;
  selfPublicId: string | null;
};

export type HunterStackItem = {
  track: string;
  label: string;
  completed: number;
  total: number;
  percent: number;
  mastered: boolean;
  learning: boolean;
  active: boolean;
};

export type HunterBadge = { id: string; label: string };

export type WorldHunterCard = {
  hunterKey: string;
  displayName: string;
  level: number;
  rank: string;
  rankTitle: string;
  rankColor: string;
  avatarSrc: string;
  status: PresenceStatus | "offline";
  presenceHidden: boolean;
  showLastSeen: boolean;
  lastSeenAt: string | null;
  equippedBadges: HunterBadge[];
  achievementCount: number;
  showTechnology: boolean;
  showProgress: boolean;
  stack: HunterStackItem[];
  featuredTech: string[];
  masteredLanguages: number;
  learningLanguages: number;
  activeTrack: string | null;
  activeTrackLabel: string | null;
  completedLearn: number | null;
  completedLabs: number | null;
  streak: number | null;
  isSelf: boolean;
};

export type WorldHuntersRow = WorldHunterCard;

export type WorldHuntersStats = { total: number; online: number; idle: number; offline: number };

export type WorldHuntersResult = {
  rows: WorldHunterCard[];
  users: WorldHunterCard[];
  nextCursor: string | null;
  page: number;
  pageSize: number;
  totalPages: number;
  filteredTotal: number;
  stats: WorldHuntersStats;
  statuses: PresenceMap;
  selfPublicId: string | null;
  serverTime: string;
};

type WorldHuntersSettings = {
  showTechnology: boolean;
  showProgress: boolean;
  showLastSeen: boolean;
  featuredTech: string[];
  equippedBadges: string[];
  lastSeenAt: string | null;
};

const DEFAULT_WH_SETTINGS: WorldHuntersSettings = {
  showTechnology: true,
  showProgress: true,
  showLastSeen: false,
  featuredTech: [],
  equippedBadges: [],
  lastSeenAt: null,
};

const PAGE_SIZE = 20;
const GUEST_FAKE_EMAIL = /^(guest|fake|guest[-_.+]|fake[-_.+])/i;

function db() {
  const handle = getDb();
  if (!handle) throw new Error("db_not_configured");
  return handle;
}

function parseWhSettings(raw: unknown): WorldHuntersSettings {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const wh = value.worldHunters && typeof value.worldHunters === "object" ? (value.worldHunters as Record<string, unknown>) : {};
  return {
    showTechnology: typeof wh.showTechnology === "boolean" ? wh.showTechnology : DEFAULT_WH_SETTINGS.showTechnology,
    showProgress: typeof wh.showProgress === "boolean" ? wh.showProgress : DEFAULT_WH_SETTINGS.showProgress,
    showLastSeen: typeof wh.showLastSeen === "boolean" ? wh.showLastSeen : DEFAULT_WH_SETTINGS.showLastSeen,
    featuredTech: Array.isArray(wh.featuredTech)
      ? [...new Set(wh.featuredTech.filter((item): item is string => typeof item === "string" && (ALL_TRACKS as readonly string[]).includes(item)))].slice(0, 4)
      : [],
    equippedBadges: Array.isArray(wh.equippedBadges)
      ? [...new Set(wh.equippedBadges.filter((item): item is string => typeof item === "string"))].slice(0, 4)
      : [],
    lastSeenAt: typeof wh.lastSeenAt === "string" && Number.isFinite(Date.parse(wh.lastSeenAt)) ? wh.lastSeenAt : null,
  };
}

function mergeSettings(raw: unknown, wh: WorldHuntersSettings): Record<string, unknown> {
  const value = raw && typeof raw === "object" ? { ...(raw as Record<string, unknown>) } : {};
  return { ...value, worldHunters: wh };
}

async function selectPrefs(userId: string): Promise<HunterPrefs | null> {
  const handle = db();
  const rows = await handle
    .select({
      publicId: hunterProfiles.publicId,
      visible: hunterProfiles.visible,
      showPresence: hunterProfiles.showPresence,
      settings: profiles.settings,
    })
    .from(hunterProfiles)
    .leftJoin(profiles, eq(profiles.userId, hunterProfiles.userId))
    .where(eq(hunterProfiles.userId, userId))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    userId,
    publicId: row.publicId,
    visible: row.visible ?? true,
    showPresence: row.showPresence ?? true,
    ...parseWhSettings(row.settings),
  };
}

export async function ensureHunterProfile(userId: string): Promise<HunterPrefs> {
  // One query resolves the hunter key, visibility and privacy settings.
  const existing = await selectPrefs(userId);
  if (existing) return existing;
  const handle = db();
  const publicId = `h_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  try {
    await handle.insert(hunterProfiles).values({ userId, publicId });
  } catch {
    // A concurrent request may have created the row; the select below resolves it.
  }
  const created = await selectPrefs(userId);
  if (!created) throw new Error("hunter_profile_create_failed");
  return created;
}

export async function getHunterPrefs(userId: string): Promise<HunterPrefs> {
  return ensureHunterProfile(userId);
}

export async function getEarnedBadges(userId: string): Promise<HunterBadge[]> {
  const state = (await loadAccountV2(userId)) ?? defaultV2();
  return state.badges.map((id) => ({ id, label: badgeLabel(id) }));
}

export async function updateHunterPrefs(
  userId: string,
  patch: {
    visible?: boolean;
    showPresence?: boolean;
    showTechnology?: boolean;
    showProgress?: boolean;
    showLastSeen?: boolean;
    featuredTech?: string[];
    equippedBadges?: string[];
  },
): Promise<HunterPrefs> {
  const handle = db();
  const current = await ensureHunterProfile(userId);
  const state = (await loadAccountV2(userId)) ?? defaultV2();
  const nextVisibility = {
    visible: patch.visible === undefined ? current.visible : Boolean(patch.visible),
    showPresence: patch.showPresence === undefined ? current.showPresence : Boolean(patch.showPresence),
  };
  const nextWh: WorldHuntersSettings = {
    showTechnology: patch.showTechnology === undefined ? current.showTechnology : Boolean(patch.showTechnology),
    showProgress: patch.showProgress === undefined ? current.showProgress : Boolean(patch.showProgress),
    showLastSeen: patch.showLastSeen === undefined ? current.showLastSeen : Boolean(patch.showLastSeen),
    featuredTech:
      patch.featuredTech === undefined
        ? current.featuredTech
        : [...new Set(patch.featuredTech.filter((item) => (ALL_TRACKS as readonly string[]).includes(item)))].slice(0, 4),
    equippedBadges:
      patch.equippedBadges === undefined
        ? current.equippedBadges
        : [...new Set(patch.equippedBadges.filter((item) => state.badges.includes(item)))].slice(0, 4),
    lastSeenAt: current.lastSeenAt,
  };

  await handle
    .update(hunterProfiles)
    .set({ visible: nextVisibility.visible, showPresence: nextVisibility.showPresence, updatedAt: new Date() })
    .where(eq(hunterProfiles.userId, userId));

  const profileRows = await handle.select({ settings: profiles.settings }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
  if (profileRows[0]) {
    await handle
      .update(profiles)
      .set({ settings: mergeSettings(profileRows[0].settings, nextWh), updatedAt: new Date() })
      .where(eq(profiles.userId, userId));
  } else {
    const userRows = await handle.select({ name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
    if (userRows[0]) {
      await handle.insert(profiles).values({ userId, displayName: userRows[0].name, settings: mergeSettings({}, nextWh) });
    }
  }

  const client = getSupabaseAdmin();
  if (client) {
    await client
      .from("hunter_directory")
      .update({
        visible: nextVisibility.visible,
        show_presence: nextVisibility.showPresence,
        updated_at: new Date().toISOString(),
      })
      .eq("app_user_id", userId);
  }

  try {
    const hub = getWorldHuntersHub();
    await hub.ensureStarted();
    await hub.updateUserPresence(userId, nextVisibility.visible, nextVisibility.showPresence);
    await hub.notifyDirectory(current.publicId);
  } catch {
    // Presence updates are best effort; the next sync reconciles the state.
  }

  return { ...current, ...nextVisibility, ...nextWh };
}

export async function recordHunterLastSeen(userId: string, at: string): Promise<void> {
  const handle = getDb();
  if (!handle) return;
  try {
    const rows = await handle.select({ settings: profiles.settings }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
    if (!rows[0]) return;
    const wh = parseWhSettings(rows[0].settings);
    wh.lastSeenAt = at;
    await handle.update(profiles).set({ settings: mergeSettings(rows[0].settings, wh) }).where(eq(profiles.userId, userId));
  } catch {
    // Approximate last-seen is best effort.
  }
}

function isEligibleAccount(row: { email: string; accountName: string; displayName: string | null; deletedAt: Date | null; publicId: string | null; visible: boolean | null }): boolean {
  if (row.deletedAt) return false;
  if (!row.publicId) return false;
  if (row.visible === false) return false;
  const email = (row.email ?? "").trim().toLowerCase();
  const local = email.split("@")[0] ?? "";
  if (GUEST_FAKE_EMAIL.test(local)) return false;
  const display = (row.displayName || row.accountName || "").trim().toLowerCase();
  if (display === "guest" || display === "guest user" || display === "fake user") return false;
  return true;
}

function settingsFromPrefs(prefs: HunterPrefs): WorldHuntersSettings {
  return {
    showTechnology: prefs.showTechnology,
    showProgress: prefs.showProgress,
    showLastSeen: prefs.showLastSeen,
    featuredTech: prefs.featuredTech,
    equippedBadges: prefs.equippedBadges,
    lastSeenAt: prefs.lastSeenAt,
  };
}

export async function syncHunterToDirectory(userId: string, options: { notify?: boolean; state?: V2State } = {}): Promise<void> {
  const handle = getDb();
  if (!handle) return;
  // The local directory is authoritative. The Supabase mirror is optional, so
  // a self-hosted or local deployment still gets hunter profiles and presence.
  const client = getSupabaseAdmin();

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

  const state = options.state ?? (await loadAccountV2(userId)) ?? defaultV2();
  const info = levelInfo(state);
  const level = Math.max(1, info.level);
  const rank = rankForLevel(level);
  const displayName = (profile?.displayName || user.name || "Hunter").trim().slice(0, 40) || "Hunter";
  const wh = parseWhSettings(profile?.settings);
  const mergedWh: WorldHuntersSettings = { ...wh, ...settingsFromPrefs(prefs) };

  // A slow mirror must never hold an app request open.
  if (client) {
    const upsertResult = await Promise.race([
      client.from("hunter_directory").upsert(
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
      ),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
    ]);
    if (upsertResult && upsertResult.error) console.warn("world-hunters sync failed", upsertResult.error.message);
  }

  if (options.notify !== false) {
    try {
      await getWorldHuntersHub().notifyDirectory(prefs.publicId);
    } catch {
      /* live notification is best effort */
    }
  }
  // Keep merged settings written when an older profile did not have defaults yet.
  if (profile && JSON.stringify(profile.settings) !== JSON.stringify(mergeSettings(profile.settings, mergedWh))) {
    try {
      await handle.update(profiles).set({ settings: mergeSettings(profile.settings, mergedWh) }).where(eq(profiles.userId, userId));
    } catch {
      /* ignore */
    }
  }
}

let fullSyncAt = 0;
let fullSyncPromise: Promise<void> | null = null;

/** Synchronizes eligible existing accounts into the directory at most every 5 minutes. */
export async function syncAllEligibleHunters(force = false): Promise<void> {
  if (!force && Date.now() - fullSyncAt < 5 * 60 * 1000) return;
  if (fullSyncPromise) return fullSyncPromise;
  const run = (async () => {
    const handle = getDb();
    if (!handle) return;
    const rows = await handle
      .select({
        id: users.id,
        email: users.email,
        accountName: users.name,
        displayName: profiles.displayName,
        deletedAt: users.deletedAt,
        publicId: hunterProfiles.publicId,
        visible: hunterProfiles.visible,
      })
      .from(users)
      .leftJoin(profiles, eq(profiles.userId, users.id))
      .leftJoin(hunterProfiles, eq(hunterProfiles.userId, users.id))
      .where(isNull(users.deletedAt));
    const eligible = rows.filter((row) =>
      isEligibleAccount({
        email: row.email,
        accountName: row.accountName,
        displayName: row.displayName,
        deletedAt: row.deletedAt,
        publicId: row.publicId ?? "__pending__",
        visible: row.visible ?? true,
      }),
    );
    fullSyncAt = Date.now();
    for (const row of eligible) {
      try {
        await syncHunterToDirectory(row.id, { notify: false });
      } catch {
        /* one account failure must not stop the directory */
      }
    }
    if (eligible.length > 0) {
      try {
        await getWorldHuntersHub().notifyDirectory();
      } catch {
        /* ignore */
      }
    }
  })();
  fullSyncPromise = run.finally(() => {
    fullSyncPromise = null;
  });
  return fullSyncPromise;
}

export async function removeHunterFromDirectory(userId: string, publicId?: string): Promise<void> {
  const handle = getDb();
  let resolvedPublicId = publicId ?? null;
  if (handle && !resolvedPublicId) {
    try {
      const rows = await handle.select({ publicId: hunterProfiles.publicId }).from(hunterProfiles).where(eq(hunterProfiles.userId, userId)).limit(1);
      resolvedPublicId = rows[0]?.publicId ?? null;
    } catch {
      /* ignore */
    }
  }
  const client = getSupabaseAdmin();
  if (client) await client.from("hunter_directory").delete().eq("app_user_id", userId);
  try {
    await getWorldHuntersHub().notifyDirectory(resolvedPublicId ?? undefined);
  } catch {
    /* ignore */
  }
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function computeStreak(state: V2State, fallback: number): number {
  const days = new Set<string>();
  for (const completion of Object.values(state.completions)) {
    const at = completion?.at ? new Date(completion.at) : null;
    if (at && Number.isFinite(at.getTime())) days.add(dayKey(at));
  }
  if (days.size === 0) return Math.max(0, Number(fallback) || 0);
  const today = new Date();
  const todayKey = dayKey(today);
  const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayKey = dayKey(yesterday);
  let cursor: Date;
  if (days.has(todayKey)) cursor = new Date(`${todayKey}T00:00:00.000Z`);
  else if (days.has(yesterdayKey)) cursor = new Date(`${yesterdayKey}T00:00:00.000Z`);
  else return 0;
  let count = 0;
  while (days.has(dayKey(cursor))) {
    count += 1;
    cursor = new Date(cursor.getTime() - 24 * 60 * 60 * 1000);
  }
  return count;
}

function buildStack(state: V2State, activeTrack: string | null, featured: string[]): HunterStackItem[] {
  const items: HunterStackItem[] = [];
  for (const track of ALL_TRACKS) {
    const completed = trackWins(state, track);
    const active = activeTrack === track;
    if (completed <= 0 && !active && !featured.includes(track)) continue;
    items.push({
      track,
      label: TRACK_LABELS[track] ?? track,
      completed,
      total: 100,
      percent: Math.min(100, completed),
      mastered: completed >= 100,
      learning: completed < 100 && (completed > 0 || active),
      active,
    });
  }
  const order = new Map(featured.map((track, index) => [track, index]));
  items.sort((a, b) => {
    const fa = order.has(a.track) ? order.get(a.track)! : 999;
    const fb = order.has(b.track) ? order.get(b.track)! : 999;
    if (fa !== fb) return fa - fb;
    return b.completed - a.completed;
  });
  return items;
}

function approxMinute(iso: string | null): string | null {
  if (!iso) return null;
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return null;
  return new Date(Math.floor(time / 60000) * 60000).toISOString();
}

type LoadedProfileRow = {
  userId: string;
  email: string;
  accountName: string;
  displayName: string | null;
  profileStreak: number | null;
  profileLastActiveAt: Date | null;
  settings: unknown;
  publicId: string | null;
  visible: boolean | null;
  showPresence: boolean | null;
  state: unknown;
  config: unknown;
  configUpdatedAt: Date | null;
  deletedAt: Date | null;
};

async function loadRows(): Promise<LoadedProfileRow[]> {
  const handle = db();
  const rows = await handle
    .select({
      userId: users.id,
      email: users.email,
      accountName: users.name,
      displayName: profiles.displayName,
      profileStreak: profiles.streakCount,
      profileLastActiveAt: profiles.lastActiveAt,
      settings: profiles.settings,
      publicId: hunterProfiles.publicId,
      visible: hunterProfiles.visible,
      showPresence: hunterProfiles.showPresence,
      state: learnerProgress.state,
      config: profileCustomizations.config,
      configUpdatedAt: profileCustomizations.updatedAt,
      deletedAt: users.deletedAt,
    })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .leftJoin(hunterProfiles, eq(hunterProfiles.userId, users.id))
    .leftJoin(learnerProgress, eq(learnerProgress.userId, users.id))
    .leftJoin(profileCustomizations, eq(profileCustomizations.userId, users.id))
    .where(isNull(users.deletedAt));
  return rows as LoadedProfileRow[];
}

export function buildVisibleHunterCard(
  row: LoadedProfileRow,
  statuses: PresenceMap,
  options: { selfPublicId?: string | null; lastSeen?: string | null; hasAvatarMedia?: boolean } = {},
): WorldHunterCard | null {
  if (
    !isEligibleAccount({
      email: row.email,
      accountName: row.accountName,
      displayName: row.displayName,
      deletedAt: row.deletedAt,
      publicId: row.publicId,
      visible: row.visible,
    }) ||
    !row.publicId
  ) {
    return null;
  }
  const state = row.state ? normalizeV2(row.state) : defaultV2();
  const info = levelInfo(state);
  const level = Math.max(1, info.level);
  const rank = rankForLevel(level);
  const wh = parseWhSettings(row.settings);
  const displayName = (row.displayName || row.accountName || "Hunter").trim().slice(0, 40) || "Hunter";
  const showPresence = row.showPresence !== false;
  const presence = showPresence ? statuses[row.publicId]?.status : undefined;
  const status: PresenceStatus | "offline" = presence ?? "offline";
  const presenceHidden = !showPresence;
  const activeTrack = state.activeTrack && (ALL_TRACKS as readonly string[]).includes(state.activeTrack) ? state.activeTrack : null;
  const featuredTech = wh.featuredTech.length > 0 ? wh.featuredTech : [];
  const stack = wh.showTechnology ? buildStack(state, activeTrack, featuredTech) : [];
  const effectiveFeatured = (featuredTech.length > 0 ? featuredTech : stack.slice(0, 4).map((item) => item.track)).filter((track) =>
    stack.some((item) => item.track === track),
  );
  const equippedIds = wh.equippedBadges.length > 0 ? wh.equippedBadges.filter((badge) => state.badges.includes(badge)) : state.badges.slice(-4);
  const equippedBadges = equippedIds.map((id) => ({ id, label: badgeLabel(id) }));
  const avatarConfig = normalizeProfileConfig(row.config);
  const mediaVersion = options.hasAvatarMedia ? (row.configUpdatedAt ? String(row.configUpdatedAt.getTime()) : "1") : "1";
  const avatarSrc =
    avatarConfig.avatarSource === "custom" && options.hasAvatarMedia
      ? `/api/world-hunters/avatar/${row.publicId}?v=${avatarConfig.avatarVersion ?? mediaVersion}`
      : avatarConfig.avatarSource === "mascot"
        ? ZORA_ASSETS.professorZora.webp
        : ZORA_ASSETS.hunterAvatar.webp;
  const lastSeenSource =
    options.lastSeen ?? getWorldHuntersHub().getLastSeen(row.publicId) ?? wh.lastSeenAt ?? row.profileLastActiveAt?.toISOString() ?? null;
  const lastSeenAt = wh.showLastSeen && showPresence && status === "offline" ? approxMinute(lastSeenSource) : null;
  const rankMeta = { rank, title: rankTitleForLevel(level) };
  const colorByRank: Record<string, string> = {
    E: "#A3B5CA",
    D: "#7CD4FD",
    C: "#4EEAB1",
    B: "#BB86FC",
    A: "#FFD24D",
    S: "#FF914D",
    SS: "#FF556E",
    SSS: "#69F4FF",
    MAX: "#FFE68D",
  };

  return {
    hunterKey: row.publicId,
    displayName,
    level,
    rank,
    rankTitle: rankMeta.title,
    rankColor: colorByRank[rank] ?? "#A3B5CA",
    avatarSrc,
    status,
    presenceHidden,
    showLastSeen: wh.showLastSeen,
    lastSeenAt,
    equippedBadges,
    achievementCount: state.badges.length,
    showTechnology: wh.showTechnology,
    showProgress: wh.showProgress,
    stack,
    featuredTech: effectiveFeatured,
    masteredLanguages: wh.showTechnology ? stack.filter((item) => item.mastered).length : 0,
    learningLanguages: wh.showTechnology ? stack.filter((item) => item.learning).length : 0,
    activeTrack,
    activeTrackLabel: activeTrack ? TRACK_LABELS[activeTrack] ?? activeTrack : null,
    completedLearn: wh.showProgress ? info.core : null,
    completedLabs: wh.showProgress ? info.labs : null,
    streak: wh.showProgress ? computeStreak(state, row.profileStreak ?? 0) : null,
    isSelf: Boolean(options.selfPublicId && row.publicId === options.selfPublicId),
  };
}

function sortKeyFor(card: WorldHunterCard, sort: WorldHuntersQuery["sort"]): string {
  const statusRank = card.status === "online" ? "0" : card.status === "idle" ? "1" : "2";
  switch (sort) {
    case "level_desc":
      return `${String(1000 - card.level).padStart(4, "0")}|${card.displayName.toLowerCase()}|${card.hunterKey}`;
    case "level_asc":
      return `${String(card.level).padStart(4, "0")}|${card.displayName.toLowerCase()}|${card.hunterKey}`;
    case "achievements":
      return `${String(1000 - card.achievementCount).padStart(4, "0")}|${String(1000 - card.level).padStart(4, "0")}|${card.hunterKey}`;
    case "streak":
      return `${String(1000 - (card.streak ?? 0)).padStart(4, "0")}|${String(1000 - card.level).padStart(4, "0")}|${card.hunterKey}`;
    case "languages":
      return `${String(1000 - card.masteredLanguages).padStart(4, "0")}|${String(1000 - card.learningLanguages).padStart(4, "0")}|${card.hunterKey}`;
    case "name":
      return `${card.displayName.toLowerCase()}|${card.hunterKey}`;
    default:
      return `${statusRank}|${String(1000 - card.level).padStart(4, "0")}|${card.displayName.toLowerCase()}|${card.hunterKey}`;
  }
}

export async function listWorldHunters(params: WorldHuntersQuery): Promise<WorldHuntersResult> {
  const hub = getWorldHuntersHub();
  const statuses = params.statuses && Object.keys(params.statuses).length >= 0 ? params.statuses : hub.getPresenceSnapshot();
  const [rawRows, mediaRows] = await Promise.all([
    loadRows(),
    db()
      .select({ userId: profileMedia.userId, updatedAt: profileMedia.updatedAt })
      .from(profileMedia)
      .where(eq(profileMedia.kind, "avatar")),
  ]);
  const avatarMedia = new Map(mediaRows.map((row) => [row.userId, row.updatedAt]));

  const allCards: WorldHunterCard[] = [];
  for (const row of rawRows) {
    const card = buildVisibleHunterCard(row, statuses, {
      selfPublicId: params.selfPublicId,
      lastSeen: null,
      hasAvatarMedia: avatarMedia.has(row.userId),
    });
    if (card) allCards.push(card);
  }

  const online = allCards.filter((card) => !card.presenceHidden && card.status === "online").length;
  const idle = allCards.filter((card) => !card.presenceHidden && card.status === "idle").length;
  const total = allCards.length;
  const stats: WorldHuntersStats = { total, online, idle, offline: Math.max(0, total - online - idle) };

  const search = params.search.trim().toLowerCase();
  const language = params.language && params.language !== "all" ? params.language : "";
  const stackFilter = params.stack && params.stack !== "all" ? params.stack : "";
  const filtered = allCards
    .filter((card) => {
      if (params.status === "online" && (card.presenceHidden || card.status !== "online")) return false;
      if (params.status === "idle" && (card.presenceHidden || card.status !== "idle")) return false;
      if (params.status === "offline" && !card.presenceHidden && card.status !== "offline") return false;
      if (params.rank && params.rank !== "all" && card.rank !== params.rank) return false;
      if (params.levelMin !== null && card.level < params.levelMin) return false;
      if (params.levelMax !== null && card.level > params.levelMax) return false;
      if (language) {
        if (!card.showTechnology || !card.stack.some((item) => item.track === language)) return false;
      }
      if (stackFilter) {
        if (!card.showTechnology || !card.stack.some((item) => item.track === stackFilter)) return false;
      }
      if (search) {
        const haystack = [
          card.displayName,
          ...card.equippedBadges.map((badge) => badge.label),
          ...(card.showTechnology ? card.stack.map((item) => item.label) : []),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const ak = sortKeyFor(a, params.sort);
      const bk = sortKeyFor(b, params.sort);
      return ak < bk ? -1 : ak > bk ? 1 : 0;
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(Number.isFinite(params.page) ? params.page : 1)), totalPages);
  const start = (page - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(start, start + PAGE_SIZE);
  return {
    rows: pageRows,
    users: pageRows,
    nextCursor: page < totalPages ? Buffer.from(String(page + 1), "utf8").toString("base64url") : null,
    page,
    pageSize: PAGE_SIZE,
    totalPages,
    filteredTotal: filtered.length,
    stats,
    statuses,
    selfPublicId: params.selfPublicId,
    serverTime: new Date().toISOString(),
  };
}

/** Loads one public hunter card by public key, for live presence inserts. */
export async function getWorldHunterCard(
  publicId: string,
  statuses: PresenceMap,
  selfPublicId: string | null,
): Promise<WorldHunterCard | null> {
  if (!/^h_[a-z0-9]{16}$/.test(publicId)) return null;
  const handle = db();
  const rows = await handle
    .select({
      userId: users.id,
      email: users.email,
      accountName: users.name,
      displayName: profiles.displayName,
      profileStreak: profiles.streakCount,
      profileLastActiveAt: profiles.lastActiveAt,
      settings: profiles.settings,
      publicId: hunterProfiles.publicId,
      visible: hunterProfiles.visible,
      showPresence: hunterProfiles.showPresence,
      state: learnerProgress.state,
      config: profileCustomizations.config,
      configUpdatedAt: profileCustomizations.updatedAt,
      deletedAt: users.deletedAt,
    })
    .from(hunterProfiles)
    .innerJoin(users, eq(users.id, hunterProfiles.userId))
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .leftJoin(learnerProgress, eq(learnerProgress.userId, users.id))
    .leftJoin(profileCustomizations, eq(profileCustomizations.userId, users.id))
    .where(and(eq(hunterProfiles.publicId, publicId), isNull(users.deletedAt)))
    .limit(1);
  const row = rows[0] as LoadedProfileRow | undefined;
  if (!row) return null;
  const media = await handle
    .select({ userId: profileMedia.userId })
    .from(profileMedia)
    .where(and(eq(profileMedia.userId, row.userId), eq(profileMedia.kind, "avatar")))
    .limit(1);
  return buildVisibleHunterCard(row, statuses, { selfPublicId, lastSeen: null, hasAvatarMedia: media.length > 0 });
}

/** Loads the public directory row for one public key, for the avatar proxy. */
export async function getPublicHunterIdentity(publicKey: string): Promise<{ userId: string; avatarSource: string; configUpdatedAt: Date | null } | null> {
  if (!/^h_[a-z0-9]{16}$/.test(publicKey)) return null;
  const handle = db();
  const rows = await handle
    .select({
      userId: users.id,
      email: users.email,
      accountName: users.name,
      displayName: profiles.displayName,
      deletedAt: users.deletedAt,
      publicId: hunterProfiles.publicId,
      visible: hunterProfiles.visible,
      config: profileCustomizations.config,
      configUpdatedAt: profileCustomizations.updatedAt,
    })
    .from(hunterProfiles)
    .innerJoin(users, eq(users.id, hunterProfiles.userId))
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .leftJoin(profileCustomizations, eq(profileCustomizations.userId, users.id))
    .where(and(eq(hunterProfiles.publicId, publicKey), isNull(users.deletedAt)))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (
    !isEligibleAccount({
      email: row.email,
      accountName: row.accountName,
      displayName: row.displayName,
      deletedAt: row.deletedAt,
      publicId: row.publicId,
      visible: row.visible,
    })
  ) {
    return null;
  }
  const config = normalizeProfileConfig(row.config);
  return { userId: row.userId, avatarSource: config.avatarSource, configUpdatedAt: row.configUpdatedAt ?? null };
}

export { PAGE_SIZE };
