"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowClockwise,
  BookOpen,
  CaretLeft,
  CaretRight,
  Clock,
  Flask,
  Flame,
  LockKey,
  MagnifyingGlass,
  Medal,
  Trophy,
  X,
} from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { LanguageIcon } from "@/frontend/components/LanguageIcon";
import { useWorldHuntersPresence } from "@/frontend/components/world-hunters/PresenceProvider";
import { ALL_TRACKS, TRACK_LABELS } from "@/packages/curriculum/v2/engine";
import { RANKS, rankDefinitionForLevel } from "@/packages/curriculum/v2/ranks";
import { ZORA_ASSETS } from "@/packages/shared/assets";
import { ReportUserButton } from "@/frontend/components/moderation/ReportUserButton";

type HunterStatus = "online" | "idle" | "offline";

type HunterStackItem = {
  track: string;
  label: string;
  completed: number;
  total: number;
  percent: number;
  mastered: boolean;
  learning: boolean;
  active: boolean;
};

type Hunter = {
  hunterKey: string;
  displayName: string;
  level: number;
  rank: string;
  rankTitle: string;
  rankColor: string;
  avatarSrc: string;
  status: HunterStatus;
  presenceHidden: boolean;
  showLastSeen: boolean;
  lastSeenAt: string | null;
  equippedBadges: { id: string; label: string }[];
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

type Stats = { total: number; online: number; idle: number; offline: number };

export type Prefs = {
  userId: string;
  publicId: string;
  visible: boolean;
  showPresence: boolean;
  showTechnology: boolean;
  showProgress: boolean;
  showLastSeen: boolean;
  featuredTech: string[];
  equippedBadges: string[];
  earnedBadges?: { id: string; label: string }[];
};

export type DirectoryResponse = {
  rows?: Hunter[];
  users?: Hunter[];
  page: number;
  pageSize: number;
  totalPages: number;
  filteredTotal: number;
  stats: Stats;
  selfPublicId: string | null;
};

type CachedDirectory = {
  rows: Hunter[];
  stats: Stats;
  filteredTotal: number;
  totalPages: number;
  pageSize: number;
  page: number;
  selfPublicId: string | null;
};

const DIRECTORY_CACHE_KEY = "zora:world-hunters:cache:v1";

function readDirectoryCache(): CachedDirectory | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(DIRECTORY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedDirectory;
    if (!parsed || !Array.isArray(parsed.rows)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeDirectoryCache(data: CachedDirectory): void {
  try {
    window.sessionStorage.setItem(DIRECTORY_CACHE_KEY, JSON.stringify(data));
  } catch {
    /* storage may be disabled or full */
  }
}

const STATUS_OPTIONS: { value: "all" | HunterStatus; label: string }[] = [
  { value: "all", label: "All Hunters" },
  { value: "online", label: "Online" },
  { value: "idle", label: "Idle" },
  { value: "offline", label: "Offline" },
];

const SORT_OPTIONS = [
  { value: "online", label: "Online first" },
  { value: "level_desc", label: "Highest level" },
  { value: "achievements", label: "Most achievements" },
  { value: "streak", label: "Longest streak" },
  { value: "languages", label: "Most languages mastered" },
  { value: "name", label: "Alphabetical" },
];

const STATUS_META: Record<HunterStatus, { label: string; color: string; glow: string }> = {
  online: { label: "Online", color: "#4EEAB1", glow: "0 0 0 3px rgba(78,234,177,0.16), 0 0 14px rgba(78,234,177,0.55)" },
  idle: { label: "Idle", color: "#FFD24D", glow: "0 0 0 3px rgba(255,210,77,0.14), 0 0 12px rgba(255,210,77,0.4)" },
  offline: { label: "Offline", color: "#8B90AA", glow: "none" },
};

function formatLastSeen(iso: string | null): string | null {
  if (!iso) return null;
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return null;
  const diff = Math.max(0, Date.now() - time);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function pageNumbers(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((item) => pages.add(item));
  if (current >= total - 2) [total - 3, total - 2, total - 1].forEach((item) => pages.add(item));
  const sorted = [...pages].filter((item) => item >= 1 && item <= total).sort((a, b) => a - b);
  const out: (number | "ellipsis")[] = [];
  let previous = 0;
  for (const item of sorted) {
    if (previous && item - previous > 1) out.push("ellipsis");
    out.push(item);
    previous = item;
  }
  return out;
}

export default function WorldHuntersPage({
  initial = null,
  initialPrefs = null,
}: {
  initial?: DirectoryResponse | null;
  initialPrefs?: Prefs | null;
}) {
  const { connected, statuses, selfPublicId, lastSeen, localStatus, directoryVersion, refreshDirectory } = useWorldHuntersPresence();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState<"all" | HunterStatus>("all");
  const [rank, setRank] = useState("all");
  const [levelMin, setLevelMin] = useState("");
  const [levelMax, setLevelMax] = useState("");
  const [language, setLanguage] = useState("all");
  const [stack, setStack] = useState("all");
  const [sort, setSort] = useState("online");
  const [page, setPage] = useState(1);

  const [hunters, setHunters] = useState<Hunter[]>(() =>
    (initial?.rows ?? initial?.users ?? []).map((item) => ({
      ...item,
      isSelf: item.isSelf || item.hunterKey === initial?.selfPublicId,
    })),
  );
  const [stats, setStats] = useState<Stats>(initial?.stats ?? { total: 0, online: 0, idle: 0, offline: 0 });
  const [filteredTotal, setFilteredTotal] = useState(Number(initial?.filteredTotal ?? initial?.rows?.length ?? 0));
  const [totalPages, setTotalPages] = useState(Math.max(1, Number(initial?.totalPages ?? 1)));
  const [pageSize, setPageSize] = useState(Number(initial?.pageSize ?? 20));
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const skipFirstFetchRef = useRef(Boolean(initial));
  const hasFreshPage = useRef(Boolean(initial));

  const [prefs, setPrefs] = useState<Prefs | null>(initialPrefs);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const skipFirstPrefsFetchRef = useRef(Boolean(initialPrefs));

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [liveCards, setLiveCards] = useState<Hunter[]>([]);

  const isFirstOnlinePage =
    !debouncedSearch && rank === "all" && !levelMin && !levelMax && language === "all" && stack === "all" && sort === "online" && page === 1;
  // If all eligible hunters fit on one page, the live stream is authoritative.
  // Keep that page across status changes, including when another instance serves the API.
  const localStatusFilter = isFirstOnlinePage && stats.total > 0 && stats.total <= pageSize;
  const requestStatus = localStatusFilter ? "all" : status;
  const isDefaultView = isFirstOnlinePage && requestStatus === "all";

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [search]);

  useEffect(() => {
    if (skipFirstPrefsFetchRef.current) {
      skipFirstPrefsFetchRef.current = false;
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/world-hunters/preferences", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as Prefs;
        if (!cancelled) setPrefs(data);
      } catch {
        /* Preferences are optional for rendering the directory. */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [directoryVersion]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (requestStatus !== "all") params.set("status", requestStatus);
    if (rank !== "all") params.set("rank", rank);
    if (levelMin) params.set("levelMin", levelMin);
    if (levelMax) params.set("levelMax", levelMax);
    if (language !== "all") params.set("language", language);
    if (stack !== "all") params.set("stack", stack);
    if (sort) params.set("sort", sort);
    params.set("page", String(page));
    return params.toString();
  }, [debouncedSearch, requestStatus, rank, levelMin, levelMax, language, stack, sort, page]);

  // Repeat visits show the last permitted directory at once, then refresh in the background.
  useEffect(() => {
    if (initial?.rows && initial.selfPublicId) {
      writeDirectoryCache({ ...initial, rows: initial.rows });
    }
  }, [initial]);

  useEffect(() => {
    if (hasFreshPage.current || !selfPublicId || !isDefaultView) return;
    const cached = readDirectoryCache();
    if (!cached || cached.selfPublicId !== selfPublicId) return;
    setHunters(cached.rows.map((item) => ({ ...item, isSelf: item.isSelf || item.hunterKey === cached.selfPublicId })));
    setStats(cached.stats ?? { total: 0, online: 0, idle: 0, offline: 0 });
    setFilteredTotal(Number(cached.filteredTotal ?? cached.rows.length));
    setTotalPages(Math.max(1, Number(cached.totalPages ?? 1)));
    setPageSize(Number(cached.pageSize ?? 20));
    setLoading(false);
  }, [initial, selfPublicId, isDefaultView]);

  useEffect(() => {
    // The server already sent the first page in the HTML; fetch again on changes only.
    if (skipFirstFetchRef.current) {
      skipFirstFetchRef.current = false;
      return;
    }
    const controller = new AbortController();
    let alive = true;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/world-hunters?${queryString}`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) {
          if (response.status === 401) {
            try {
              window.sessionStorage.removeItem(DIRECTORY_CACHE_KEY);
            } catch {
              /* ignore */
            }
            window.location.href = `/login?next=${encodeURIComponent("/world-hunters")}`;
            return;
          }
          throw new Error(`request_failed_${response.status}`);
        }
        const data = (await response.json()) as DirectoryResponse;
        if (!alive) return;
        const incoming = data.rows ?? data.users ?? [];
        const nextHunters = incoming.map((item) => ({ ...item, isSelf: item.isSelf || item.hunterKey === data.selfPublicId }));
        const nextStats = data.stats ?? { total: 0, online: 0, idle: 0, offline: 0 };
        const nextFiltered = Number(data.filteredTotal ?? incoming.length);
        const nextTotalPages = Math.max(1, Number(data.totalPages ?? 1));
        const nextPageSize = Number(data.pageSize ?? 20);
        hasFreshPage.current = true;
        setHunters(nextHunters);
        setStats(nextStats);
        setFilteredTotal(nextFiltered);
        setTotalPages(nextTotalPages);
        setPageSize(nextPageSize);
        if (data.page && data.page !== page) setPage(data.page);
        if (isDefaultView) {
          writeDirectoryCache({
            rows: incoming,
            stats: nextStats,
            filteredTotal: nextFiltered,
            totalPages: nextTotalPages,
            pageSize: nextPageSize,
            page: 1,
            selfPublicId: data.selfPublicId ?? null,
          });
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "load_failed");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
      controller.abort();
    };
  }, [queryString, directoryVersion, reloadTick, page, isDefaultView]);

  // The first page may be full. Keep its original rows so a temporary online
  // promotion can be reversed without losing the displaced offline hunter.
  const missingQuery = useMemo(() => {
    if (!connected || !isFirstOnlinePage || status === "offline") return "";
    const shown = new Set(hunters.map(item => item.hunterKey));
    const params = new URLSearchParams();
    let count = 0;
    for (const key of Object.keys(statuses)) {
      if (shown.has(key) || (status !== "all" && statuses[key].status !== status)) continue;
      params.append("hunter", key);
      if (++count === pageSize) break;
    }
    return params.toString();
  }, [connected, isFirstOnlinePage, status, hunters, statuses, pageSize]);

  useEffect(() => {
    if (!missingQuery) {
      setLiveCards([]);
      return;
    }
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/world-hunters?${missingQuery}`, {
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) return;
        const data = (await response.json()) as DirectoryResponse;
        if (!controller.signal.aborted) setLiveCards(data.rows ?? []);
      } catch {
        /* Reconnects and directory changes reconcile missed updates. */
      }
    })();
    return () => controller.abort();
  }, [missingQuery, directoryVersion, reloadTick]);

  async function updatePrefs(patch: Partial<Prefs>) {
    if (!prefs) return;
    const previous = prefs;
    // Apply the toggle immediately so the checkbox never snaps back while the
    // request is in flight. Roll back if the save fails.
    setPrefs({ ...prefs, ...patch });
    setPrefsSaving(true);
    try {
      const response = await fetch("/api/world-hunters/preferences", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (response.ok) {
        const data = (await response.json()) as Prefs;
        setPrefs(data);
        refreshDirectory();
      } else {
        setPrefs(previous);
      }
    } catch {
      setPrefs(previous);
    } finally {
      setPrefsSaving(false);
    }
  }

  function clearFilters() {
    setSearch("");
    setDebouncedSearch("");
    setStatus("all");
    setRank("all");
    setLevelMin("");
    setLevelMax("");
    setLanguage("all");
    setStack("all");
    setSort("online");
    setPage(1);
  }

  const hasFilters =
    Boolean(search) || status !== "all" || rank !== "all" || Boolean(levelMin) || Boolean(levelMax) || language !== "all" || stack !== "all";

  const liveStats = useMemo<Stats>(() => {
    if (!connected) return stats;
    let online = 0;
    let idle = 0;
    for (const entry of Object.values(statuses)) {
      if (entry.status === "online") online += 1;
      else if (entry.status === "idle") idle += 1;
    }
    return { total: stats.total, online, idle, offline: Math.max(0, stats.total - online - idle) };
  }, [connected, statuses, stats.total]);

  const displayedHunters = useMemo(() => {
    const resolve = (hunter: Hunter): HunterStatus => {
      if (hunter.presenceHidden) return "offline";
      const live = statuses[hunter.hunterKey];
      if (live) return live.status;
      // While reconnecting, keep the last live status instead of marking everyone offline.
      return connected ? "offline" : hunter.status;
    };
    const pageHunters = new Map(hunters.map(item => [item.hunterKey, item]));
    if (isFirstOnlinePage && connected) {
      for (const card of liveCards) {
        if (!card.presenceHidden && statuses[card.hunterKey] && !pageHunters.has(card.hunterKey)) {
          pageHunters.set(card.hunterKey, card);
        }
      }
    }
    let list = Array.from(pageHunters.values(), hunter => ({ hunter, status: resolve(hunter) }));
    if (status !== "all") list = list.filter((item) => item.status === status);
    if (sort === "online") {
      const weight: Record<HunterStatus, number> = { online: 0, idle: 1, offline: 2 };
      list = [...list].sort((a, b) => {
        if (weight[a.status] !== weight[b.status]) return weight[a.status] - weight[b.status];
        if (a.hunter.level !== b.hunter.level) return b.hunter.level - a.hunter.level;
        return a.hunter.displayName.localeCompare(b.hunter.displayName) || a.hunter.hunterKey.localeCompare(b.hunter.hunterKey);
      });
    }
    return list.slice(0, pageSize);
  }, [hunters, liveCards, isFirstOnlinePage, status, sort, connected, statuses, pageSize]);

  const resultCount = localStatusFilter ? displayedHunters.length : filteredTotal;
  const pageOffset = (page - 1) * pageSize;

  return (
    <AppShell wide>
      <div className="min-w-0 space-y-5">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-black tracking-tight text-ink sm:text-3xl">World Hunters</h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${
                  connected ? "border-[#1f4d33] bg-[#0c1f16] text-[#8ff0bf]" : "border-[#3a3f58] bg-[#151827] text-[#B9BDD4]"
                }`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: connected ? "#4EEAB1" : "#8B90AA" }}
                  aria-hidden="true"
                />
                {connected ? "Live presence connected" : "Connecting to live presence"}
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-sm text-[#B9BDD4]">
              Every registered Hunter has a persistent public card, online or offline. You control which statistics and
              technology details are visible.
            </p>
            <p className="mt-1 text-xs text-[#8B90AA]">
              Your status:{" "}
              <span className="font-semibold" style={{ color: STATUS_META[localStatus].color }}>
                {STATUS_META[localStatus].label}
              </span>{" "}
              · Idle starts after 5 minutes without activity
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:w-[560px]">
            <StatCard label="Total Hunters" value={liveStats.total} hint="Visible" accent="#F7F7FF" />
            <StatCard label="Online Hunters" value={liveStats.online} hint="Live" accent="#4EEAB1" />
            <StatCard label="Idle Hunters" value={liveStats.idle} hint="5m+" accent="#FFD24D" />
            <StatCard label="Offline Hunters" value={liveStats.offline} hint="Saved cards" accent="#A3B5CA" />
          </div>
        </header>

        {prefs ? (
          <section
            aria-labelledby="privacy-heading"
            className="rounded-2xl border border-[#24283D] bg-[#151827] p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="privacy-heading" className="text-sm font-bold text-ink">
                  Your Hunter card & privacy
                </h2>
                <p className="mt-0.5 text-xs text-[#B9BDD4]">
                  Display name, level, rank, equipped badges and presence status (when shown) are always public on your
                  card. Detailed stats and technology stack are shown only when enabled.
                </p>
              </div>
              <span className="text-[11px] font-semibold text-[#8B90AA]" aria-live="polite">
                {prefsSaving ? "Saving…" : "Changes save automatically"}
              </span>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <PrefToggle
                checked={prefs.visible}
                disabled={prefsSaving}
                onChange={(value) => void updatePrefs({ visible: value })}
                label="Show me in World Hunters"
                hint="Off hides your card until you return."
              />
              <PrefToggle
                checked={prefs.showPresence}
                disabled={prefsSaving}
                onChange={(value) => void updatePrefs({ showPresence: value })}
                label="Show online, idle and offline status"
                hint="Off shows your card as status private."
              />
              <PrefToggle
                checked={prefs.showTechnology}
                disabled={prefsSaving}
                onChange={(value) => void updatePrefs({ showTechnology: value })}
                label="Show technology stack"
                hint="Language progress, mastered and learning lists."
              />
              <PrefToggle
                checked={prefs.showProgress}
                disabled={prefsSaving}
                onChange={(value) => void updatePrefs({ showProgress: value })}
                label="Show detailed statistics"
                hint="Completed Learn tasks, labs and learning streak."
              />
              <PrefToggle
                checked={prefs.showLastSeen}
                disabled={prefsSaving}
                onChange={(value) => void updatePrefs({ showLastSeen: value })}
                label="Show approximate last seen"
                hint="Rounded time only, shown while offline."
              />
            </div>
            <details className="mt-3 rounded-xl border border-[#2D314A] bg-[#101321] p-3">
              <summary className="cursor-pointer text-xs font-bold text-[#D9B8FF]">
                Customize featured technologies and equipped badges
              </summary>
              <div className="mt-3 space-y-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8B90AA]">
                    Featured technologies · {prefs.featuredTech.length}/4
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {ALL_TRACKS.map((track) => {
                      const selected = prefs.featuredTech.includes(track);
                      const maxed = !selected && prefs.featuredTech.length >= 4;
                      return (
                        <button
                          key={track}
                          type="button"
                          disabled={prefsSaving || maxed}
                          aria-pressed={selected}
                          onClick={() => {
                            const next = selected
                              ? prefs.featuredTech.filter((item) => item !== track)
                              : [...prefs.featuredTech, track];
                            void updatePrefs({ featuredTech: next });
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-semibold transition-colors disabled:opacity-40 ${
                            selected
                              ? "border-[#BB86FC] bg-[#2c2244] text-ink"
                              : "border-[#343852] bg-[#151827] text-[#B9BDD4] hover:text-ink"
                          }`}
                        >
                          <LanguageIcon track={track} size={16} />
                          {TRACK_LABELS[track]}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8B90AA]">
                    Equipped badges · {prefs.equippedBadges.length}/4
                  </p>
                  {prefs.earnedBadges && prefs.earnedBadges.length > 0 ? (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {prefs.earnedBadges.map((badge) => {
                        const selected = prefs.equippedBadges.includes(badge.id);
                        const maxed = !selected && prefs.equippedBadges.length >= 4;
                        return (
                          <button
                            key={badge.id}
                            type="button"
                            disabled={prefsSaving || maxed}
                            aria-pressed={selected}
                            onClick={() => {
                              const next = selected
                                ? prefs.equippedBadges.filter((item) => item !== badge.id)
                                : [...prefs.equippedBadges, badge.id];
                              void updatePrefs({ equippedBadges: next });
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition-colors disabled:opacity-40 ${
                              selected
                                ? "border-[#FFD24D] bg-[#2a2412] text-[#FFE68D]"
                                : "border-[#343852] bg-[#151827] text-[#B9BDD4] hover:text-ink"
                            }`}
                          >
                            <Medal size={13} aria-hidden="true" />
                            {badge.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-[#8B90AA]">
                      Complete Learn tasks to earn mastery badges. Empty default shows your latest earned badges.
                    </p>
                  )}
                </div>
              </div>
            </details>
          </section>
        ) : null}

        <section aria-labelledby="filters-heading" className="rounded-2xl border border-[#24283D] bg-[#151827] p-4">
          <h2 id="filters-heading" className="sr-only">
            Search, filter and sort Hunters
          </h2>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Status filter">
            {STATUS_OPTIONS.map((item) => {
              const active = status === item.value;
              const count =
                item.value === "all"
                  ? liveStats.total
                  : item.value === "online"
                    ? liveStats.online
                    : item.value === "idle"
                      ? liveStats.idle
                      : liveStats.offline;
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setStatus(item.value);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "border-[#BB86FC] bg-[#2c2244] text-ink"
                      : "border-[#343852] bg-[#101321] text-[#B9BDD4] hover:text-ink"
                  }`}
                >
                  {item.label}
                  <span className="rounded-md bg-black/25 px-1.5 py-0.5 text-[10px] font-extrabold text-[#D9B8FF]">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <label className="relative block">
              <span className="sr-only">Search hunters by display name, public technology stack or public badges</span>
              <MagnifyingGlass
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8B90AA]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, public stack or badges"
                className="h-10 w-full rounded-xl border border-[#343852] bg-[#101321] pl-9 pr-3 text-sm text-ink placeholder:text-[#8B90AA] focus:outline-none focus:ring-2 focus:ring-[#7B5FA8]"
              />
            </label>
            <select
              value={rank}
              onChange={(event) => {
                setRank(event.target.value);
                setPage(1);
              }}
              className="h-10 min-w-0 rounded-xl border border-[#343852] bg-[#101321] px-3 text-sm text-ink"
              aria-label="Hunter rank filter"
            >
              <option value="all">All hunter ranks</option>
              {RANKS.map((item) => (
                <option key={item.rank} value={item.rank}>
                  {item.rank} · {item.title}
                </option>
              ))}
            </select>
            <select
              value={language}
              onChange={(event) => {
                setLanguage(event.target.value);
                setPage(1);
              }}
              className="h-10 min-w-0 rounded-xl border border-[#343852] bg-[#101321] px-3 text-sm text-ink"
              aria-label="Programming language filter"
            >
              <option value="all">All programming languages</option>
              {ALL_TRACKS.map((track) => (
                <option key={track} value={track}>
                  {TRACK_LABELS[track]}
                </option>
              ))}
            </select>
            <select
              value={stack}
              onChange={(event) => {
                setStack(event.target.value);
                setPage(1);
              }}
              className="h-10 min-w-0 rounded-xl border border-[#343852] bg-[#101321] px-3 text-sm text-ink"
              aria-label="Technology stack filter"
            >
              <option value="all">All technology stacks</option>
              {ALL_TRACKS.map((track) => (
                <option key={track} value={track}>
                  {TRACK_LABELS[track]} stack
                </option>
              ))}
            </select>
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value);
                setPage(1);
              }}
              className="h-10 min-w-0 rounded-xl border border-[#343852] bg-[#101321] px-3 text-sm text-ink"
              aria-label="Sort order"
            >
              {SORT_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={100}
                inputMode="numeric"
                value={levelMin}
                onChange={(event) => {
                  setLevelMin(event.target.value);
                  setPage(1);
                }}
                placeholder="Min level"
                className="h-10 min-w-0 flex-1 rounded-xl border border-[#343852] bg-[#101321] px-3 text-sm text-ink placeholder:text-[#8B90AA] focus:outline-none focus:ring-2 focus:ring-[#7B5FA8]"
                aria-label="Minimum Hunter level"
              />
              <span className="text-xs text-[#8B90AA]" aria-hidden="true">
                to
              </span>
              <input
                type="number"
                min={1}
                max={100}
                inputMode="numeric"
                value={levelMax}
                onChange={(event) => {
                  setLevelMax(event.target.value);
                  setPage(1);
                }}
                placeholder="Max level"
                className="h-10 min-w-0 flex-1 rounded-xl border border-[#343852] bg-[#101321] px-3 text-sm text-ink placeholder:text-[#8B90AA] focus:outline-none focus:ring-2 focus:ring-[#7B5FA8]"
                aria-label="Maximum Hunter level"
              />
            </div>
            <div className="flex items-center justify-between gap-2 md:col-span-2 xl:col-span-2">
              <p className="text-xs text-[#8B90AA]">
                {displayedHunters.length === 0 || resultCount === 0
                  ? "No matching Hunters"
                  : `Showing ${pageOffset + 1}–${Math.min(pageOffset + displayedHunters.length, resultCount)} of ${resultCount}`}
              </p>
              {hasFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#343852] bg-[#101321] px-2.5 py-1.5 text-xs font-semibold text-[#B9BDD4] hover:text-ink"
                >
                  <X size={12} aria-hidden="true" /> Clear filters
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#7A3340] bg-[#2A171C] px-4 py-3 text-sm text-[#FFB3C0]"
          >
            <span>Could not load World Hunters. Check your connection and try again.</span>
            <button
              type="button"
              onClick={() => setReloadTick((value) => value + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#7A3340] bg-[#3a1f26] px-3 py-1.5 text-xs font-bold text-[#FFD7DD]"
            >
              <ArrowClockwise size={13} aria-hidden="true" /> Retry
            </button>
          </div>
        ) : null}

        {loading && hunters.length === 0 ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading hunters">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-[330px] animate-pulse rounded-2xl border border-[#24283D] bg-[#151827]" />
            ))}
          </div>
        ) : !loading && hunters.length === 0 && displayedHunters.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#343852] bg-[#151827] px-6 py-14 text-center">
            {error ? (
              <>
                <p className="text-lg font-bold text-ink">World Hunters is unavailable right now</p>
                <p className="mt-2 text-sm text-[#B9BDD4]">Your filters are kept. Press Retry to load the directory.</p>
                <button
                  type="button"
                  onClick={() => setReloadTick((value) => value + 1)}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#343852] bg-[#101321] px-4 py-2 text-sm font-bold text-ink hover:bg-[#22263C]"
                >
                  <ArrowClockwise size={14} aria-hidden="true" /> Retry
                </button>
              </>
            ) : (
              <>
                <p className="text-lg font-bold text-ink">No Hunters found</p>
                <p className="mt-2 text-sm text-[#B9BDD4]">
                  {hasFilters ? "Try a different search, filter or sort order." : "Registered Hunters will appear here."}
                </p>
                {hasFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-4 rounded-xl border border-[#343852] bg-[#101321] px-4 py-2 text-sm font-bold text-ink hover:bg-[#22263C]"
                  >
                    Clear filters
                  </button>
                ) : null}
              </>
            )}
          </div>
        ) : displayedHunters.length === 0 ? (
          <>
            <div className="rounded-2xl border border-dashed border-[#343852] bg-[#151827] px-6 py-12 text-center">
              <p className="text-base font-bold text-ink">No Hunters on this page match the live {status} status</p>
              <p className="mt-1 text-sm text-[#B9BDD4]">Presence changed live. Refresh the list or choose All Hunters.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setStatus("all")}
                  className="rounded-xl border border-[#343852] bg-[#101321] px-4 py-2 text-sm font-bold text-ink hover:bg-[#22263C]"
                >
                  Show all Hunters
                </button>
                <button
                  type="button"
                  onClick={refreshDirectory}
                  className="rounded-xl border border-[#343852] bg-[#101321] px-4 py-2 text-sm font-bold text-ink hover:bg-[#22263C]"
                >
                  Refresh directory
                </button>
              </div>
            </div>
            <PaginationBar page={page} totalPages={totalPages} onPage={setPage} disabled={loading} />
          </>
        ) : (
          <>
            <ul className={`grid gap-4 md:grid-cols-2 xl:grid-cols-3 ${loading ? "opacity-60" : ""}`} aria-label="Hunter directory">
              {displayedHunters.map((item) => (
                <li key={item.hunter.hunterKey} className="min-w-0">
                  <HunterCard hunter={item.hunter} connected={connected} status={item.status} liveLastSeen={lastSeen[item.hunter.hunterKey] ?? null} />
                </li>
              ))}
            </ul>
            <PaginationBar page={page} totalPages={totalPages} onPage={setPage} disabled={loading} />
          </>
        )}

        <p className="text-center text-[11px] text-[#8B90AA]">
          Hunter cards use account learning data. Private details stay hidden.{" "}
          <Link href="/profile" className="underline decoration-[#454961] underline-offset-4 hover:text-[#B9BDD4]">
            Open profile settings
          </Link>
        </p>
      </div>
    </AppShell>
  );
}

function StatCard({ label, value, accent, hint }: { label: string; value: number; accent: string; hint: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-[#24283D] bg-[#151827] px-3 py-2">
      <p className="truncate text-[10px] font-bold uppercase tracking-wider text-[#8B90AA]">{label}</p>
      <div className="mt-0.5 flex items-baseline gap-2">
        <p className="text-2xl font-black leading-none" style={{ color: accent }}>
          {value}
        </p>
        <span className="text-[10px] font-semibold text-[#8B90AA]">{hint}</span>
      </div>
    </div>
  );
}

function PrefToggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint: string;
  disabled?: boolean;
}) {
  return (
    <label className="flex min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border border-[#2D314A] bg-[#101321] p-2.5">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[#BB86FC]"
      />
      <span className="min-w-0">
        <span className="block text-sm font-semibold leading-snug text-ink">{label}</span>
        <span className="mt-0.5 block text-[11px] leading-snug text-[#8B90AA]">{hint}</span>
      </span>
    </label>
  );
}

const HunterCard = memo(function HunterCard({
  hunter,
  connected,
  status,
  liveLastSeen,
}: {
  hunter: Hunter;
  connected: boolean;
  status: HunterStatus;
  liveLastSeen: string | null;
}) {
  const rankDef = rankDefinitionForLevel(hunter.level);
  const meta = STATUS_META[connected ? status : "offline"];
  const statusLabel = hunter.presenceHidden ? "Status private" : connected ? meta.label : "Connecting…";
  const lastSeenText =
    connected && !hunter.presenceHidden && status === "offline" && hunter.showLastSeen
      ? formatLastSeen(liveLastSeen ?? hunter.lastSeenAt)
      : null;
  const featuredSet = new Set(hunter.featuredTech);
  const badges = hunter.equippedBadges.slice(0, 4);

  return (
    <article
      aria-label={`${hunter.displayName} hunter card${hunter.isSelf ? " (you)" : ""}`}
      className={`relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border bg-[#151827] transition-shadow ${
        hunter.isSelf ? "border-[#BB86FC] shadow-[0_0_0_1px_rgba(187,134,252,0.35),0_12px_30px_rgba(0,0,0,0.28)]" : "border-[#24283D]"
      } ${status === "offline" ? "bg-[#131625]" : ""}`}
    >
      <div
        className="h-1.5 w-full shrink-0"
        style={{ background: `linear-gradient(90deg, ${hunter.rankColor}, rgba(21,24,39,0.2))` }}
        aria-hidden="true"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="relative shrink-0">
            <span
              className="block rounded-full p-[2px]"
              style={{ background: `linear-gradient(135deg, ${hunter.rankColor}, #24283D)` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={hunter.avatarSrc || ZORA_ASSETS.hunterAvatarSmall.webp}
                alt={`${hunter.displayName} profile picture`}
                width={64}
                height={64}
                loading="lazy"
                className="h-16 w-16 rounded-full bg-[#0D101E] object-cover"
                onError={(event) => {
                  const target = event.currentTarget;
                  if (!target.src.endsWith(ZORA_ASSETS.hunterAvatarSmall.webp)) target.src = ZORA_ASSETS.hunterAvatarSmall.webp;
                }}
              />
            </span>
            <span
              className="absolute bottom-0 right-0 h-4 w-4 rounded-full border-2 border-[#151827]"
              style={{ background: hunter.presenceHidden ? "#5A5F7A" : meta.color, boxShadow: status === "offline" || hunter.presenceHidden ? "none" : meta.glow }}
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-start justify-between gap-2">
              <h3 className="min-w-0 break-words text-base font-black leading-tight text-ink">
                {hunter.displayName}
                {hunter.isSelf ? (
                  <span className="ml-1.5 inline-block rounded-md border border-[#BB86FC] bg-[#2c2244] px-1.5 py-0.5 align-middle text-[9px] font-extrabold uppercase tracking-wider text-[#D9B8FF]">
                    You
                  </span>
                ) : null}
              </h3>
              <span
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide"
                style={{
                  color: hunter.presenceHidden ? "#A3B5CA" : meta.color,
                  borderColor: hunter.presenceHidden ? "#3a3f58" : `${meta.color}55`,
                  background: hunter.presenceHidden ? "#101321" : `${meta.color}12`,
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: hunter.presenceHidden ? "#8B90AA" : meta.color }}
                  aria-hidden="true"
                />
                {statusLabel}
              </span>
            </div>
            <p className="mt-1 text-xs font-bold" style={{ color: hunter.rankColor }}>
              Level {hunter.level} · {hunter.rank} · {hunter.rankTitle}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#2D314A] bg-[#101321] px-1.5 py-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={rankDef.badgeWebp} alt={`${rankDef.rank} rank badge`} width={22} height={22} loading="lazy" className="h-5 w-5 object-contain" />
                <span className="text-[10px] font-extrabold" style={{ color: rankDef.color }}>
                  {rankDef.rank}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#2D314A] bg-[#101321] px-2 py-1 text-[10px] font-bold text-[#B9BDD4]">
                <Trophy size={12} className="text-[#FFD24D]" aria-hidden="true" />
                {hunter.achievementCount} achievement{hunter.achievementCount === 1 ? "" : "s"}
              </span>
              {lastSeenText ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#8B90AA]">
                  <Clock size={11} aria-hidden="true" /> Last seen ~{lastSeenText}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#8B90AA]">Equipped badges</p>
          {badges.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {badges.map((badge) => (
                <span
                  key={badge.id}
                  className="inline-flex max-w-full items-center gap-1 rounded-lg border border-[#3a3152] bg-[#1d1930] px-2 py-1 text-[10px] font-bold text-[#E7D8FF]"
                >
                  <Medal size={11} aria-hidden="true" />
                  <span className="truncate">{badge.label}</span>
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-xs text-[#8B90AA]">No equipped badges yet.</p>
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#8B90AA]">Technology stack</p>
            {hunter.showTechnology ? (
              <span className="text-[10px] font-semibold text-[#8B90AA]">
                {hunter.masteredLanguages} mastered · {hunter.learningLanguages} learning
              </span>
            ) : null}
          </div>
          {!hunter.showTechnology ? (
            <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-[#2D314A] bg-[#101321] px-2 py-1.5 text-xs text-[#8B90AA]">
              <LockKey size={13} aria-hidden="true" /> Technology stack is private.
            </p>
          ) : hunter.stack.length === 0 ? (
            <p className="mt-1.5 text-xs text-[#8B90AA]">No public language progress yet.</p>
          ) : (
            <ul className="mt-1.5 space-y-2">
              {hunter.stack.slice(0, 5).map((item) => (
                <li key={item.track} className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <LanguageIcon track={item.track} size={22} />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-ink">
                          {item.label}
                          {featuredSet.has(item.track) ? (
                            <span className="ml-1.5 text-[9px] font-extrabold uppercase tracking-wider text-[#D9B8FF]">Featured</span>
                          ) : null}
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-[#B9BDD4]">
                          {item.completed}/{item.total}
                          {item.mastered ? <span className="ml-1 text-[#FFD24D]">· Mastered</span> : item.active ? <span className="ml-1 text-[#4EEAB1]">· Learning</span> : null}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#0D101E]" aria-hidden="true">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(2, item.percent)}%`,
                            background: item.mastered
                              ? "linear-gradient(90deg,#FFD24D,#FF914D)"
                              : item.active
                                ? "linear-gradient(90deg,#4EEAB1,#69F4FF)"
                                : "linear-gradient(90deg,#BB86FC,#7B5FA8)",
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </li>
              ))}
              {hunter.stack.length > 5 ? (
                <li className="text-[10px] font-semibold text-[#8B90AA]">+{hunter.stack.length - 5} more visible languages</li>
              ) : null}
            </ul>
          )}
        </div>

        <div className="mt-auto min-w-0 border-t border-[#24283D] pt-3">
          {!hunter.showProgress ? (
            <p className="inline-flex items-center gap-1.5 text-xs text-[#8B90AA]">
              <LockKey size={13} aria-hidden="true" /> Detailed statistics are private.
            </p>
          ) : (
            <dl className="grid grid-cols-3 gap-2">
              <div className="min-w-0 rounded-lg border border-[#24283D] bg-[#101321] px-2 py-1.5">
                <dt className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-[#8B90AA]">
                  <BookOpen size={11} aria-hidden="true" /> Learn
                </dt>
                <dd className="mt-0.5 text-sm font-black text-ink">{hunter.completedLearn ?? 0}</dd>
              </div>
              <div className="min-w-0 rounded-lg border border-[#24283D] bg-[#101321] px-2 py-1.5">
                <dt className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-[#8B90AA]">
                  <Flask size={11} aria-hidden="true" /> Labs
                </dt>
                <dd className="mt-0.5 text-sm font-black text-ink">{hunter.completedLabs ?? 0}</dd>
              </div>
              <div className="min-w-0 rounded-lg border border-[#24283D] bg-[#101321] px-2 py-1.5">
                <dt className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-[#8B90AA]">
                  <Flame size={11} aria-hidden="true" /> Streak
                </dt>
                <dd className="mt-0.5 text-sm font-black text-ink">
                  {hunter.streak ?? 0}
                  <span className="ml-0.5 text-[10px] font-semibold text-[#8B90AA]">d</span>
                </dd>
              </div>
            </dl>
          )}
          {hunter.activeTrackLabel ? (
            <p className="mt-2 truncate text-[10px] font-semibold text-[#8B90AA]">Current focus: {hunter.activeTrackLabel}</p>
          ) : null}
          {!hunter.isSelf ? (
            <div className="mt-2 flex justify-end">
              <ReportUserButton targetPublicId={hunter.hunterKey} targetName={hunter.displayName} />
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
});

function PaginationBar({
  page,
  totalPages,
  onPage,
  disabled,
}: {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
  disabled?: boolean;
}) {
  if (totalPages <= 1) return null;
  const items = pageNumbers(page, totalPages);
  return (
    <nav aria-label="World Hunters pagination" className="mt-5 flex flex-wrap items-center justify-center gap-1.5">
      <button
        type="button"
        onClick={() => onPage(Math.max(1, page - 1))}
        disabled={disabled || page <= 1}
        aria-label="Previous page"
        className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#343852] bg-[#151827] px-3 text-xs font-bold text-ink transition-colors hover:bg-[#22263C] disabled:opacity-40"
      >
        <CaretLeft size={13} aria-hidden="true" /> Prev
      </button>
      {items.map((item, index) =>
        item === "ellipsis" ? (
          <span key={`ellipsis-${index}`} className="px-1 text-xs text-[#8B90AA]" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            onClick={() => onPage(item)}
            disabled={disabled}
            aria-current={item === page ? "page" : undefined}
            aria-label={`Page ${item}`}
            className={`h-9 min-w-9 rounded-xl border px-2.5 text-xs font-extrabold transition-colors disabled:opacity-50 ${
              item === page
                ? "border-[#BB86FC] bg-[#2c2244] text-ink"
                : "border-[#343852] bg-[#151827] text-[#B9BDD4] hover:bg-[#22263C] hover:text-ink"
            }`}
          >
            {item}
          </button>
        ),
      )}
      <button
        type="button"
        onClick={() => onPage(Math.min(totalPages, page + 1))}
        disabled={disabled || page >= totalPages}
        aria-label="Next page"
        className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#343852] bg-[#151827] px-3 text-xs font-bold text-ink transition-colors hover:bg-[#22263C] disabled:opacity-40"
      >
        Next <CaretRight size={13} aria-hidden="true" />
      </button>
      <span className="ml-1 text-[11px] font-semibold text-[#8B90AA]">
        Page {page} of {totalPages}
      </span>
    </nav>
  );
}
