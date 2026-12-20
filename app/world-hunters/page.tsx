"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { rankDefinitionForLevel } from "@/lib/curriculum/v2/ranks";
import { RANKS } from "@/lib/curriculum/v2/ranks";

type Hunter = {
  hunterKey: string;
  displayName: string;
  level: number;
  rank: string;
  status: "online" | "offline";
};

type Stats = { total: number; online: number; offline: number };

type Prefs = {
  userId: string;
  publicId: string;
  visible: boolean;
  showPresence: boolean;
};

const SORTS = [
  { value: "online", label: "Online first" },
  { value: "level_desc", label: "Highest level" },
  { value: "level_asc", label: "Lowest level" },
  { value: "name", label: "Alphabetical" },
];

const STATUSES = [
  { value: "all", label: "All Hunters" },
  { value: "online", label: "Online" },
  { value: "offline", label: "Offline" },
];

export default function WorldHuntersPage() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [rank, setRank] = useState("all");
  const [levelMin, setLevelMin] = useState("");
  const [levelMax, setLevelMax] = useState("");
  const [sort, setSort] = useState("online");

  const [users, setUsers] = useState<Hunter[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [filteredTotal, setFilteredTotal] = useState(0);
  const [stats, setStats] = useState<Stats>({ total: 0, online: 0, offline: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [prefsSaving, setPrefsSaving] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [search]);

  const buildUrl = useCallback(
    (nextCursorValue: string | null, append: boolean) => {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (status && status !== "all") params.set("status", status);
      if (rank && rank !== "all") params.set("rank", rank);
      if (levelMin) params.set("levelMin", levelMin);
      if (levelMax) params.set("levelMax", levelMax);
      if (sort) params.set("sort", sort);
      if (nextCursorValue) params.set("cursor", nextCursorValue);
      return `/api/world-hunters?${params.toString()}`;
    },
    [debouncedSearch, status, rank, levelMin, levelMax, sort],
  );

  const fetchPage = useCallback(
    async (cursorValue: string | null, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);
      try {
        const response = await fetch(buildUrl(cursorValue, append), { cache: "no-store" });
        if (!response.ok) {
          if (response.status === 401) {
            window.location.href = `/login?next=${encodeURIComponent("/world-hunters")}`;
            return;
          }
          throw new Error(`request_failed_${response.status}`);
        }
        const data = (await response.json()) as {
          users?: Hunter[];
          rows?: Hunter[];
          nextCursor: string | null;
          filteredTotal: number;
          stats: Stats;
        };
        const incoming = data.users ?? data.rows ?? [];
        setUsers((current) => (append ? [...current, ...incoming] : incoming));
        setNextCursor(data.nextCursor ?? null);
        setFilteredTotal(Number(data.filteredTotal ?? incoming.length));
        setStats(data.stats ?? { total: 0, online: 0, offline: 0 });
        setCursor(data.nextCursor ?? null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "load_failed");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [buildUrl],
  );

  // Initial + filter changes: reset to first page.
  useEffect(() => {
    setCursor(null);
    setNextCursor(null);
    void fetchPage(null, false);
  }, [fetchPage]);

  // Load preferences.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/world-hunters/preferences", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as Prefs;
        if (!cancelled) setPrefs(data);
      } catch {
        // Preferences are optional for rendering the directory.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Realtime updates.
  useEffect(() => {
    let source: EventSource | null = null;
    try {
      source = new EventSource("/api/world-hunters/events");
    } catch {
      return;
    }
    const scheduleRefetch = () => {
      if (refetchTimerRef.current) clearTimeout(refetchTimerRef.current);
      refetchTimerRef.current = setTimeout(() => {
        setCursor(null);
        setNextCursor(null);
        void fetchPage(null, false);
      }, 250);
    };
    source.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as { type?: string };
        if (payload.type === "directory" || payload.type === "presence" || payload.type === "ready") {
          scheduleRefetch();
        }
      } catch {
        // Ignore malformed events.
      }
    };
    source.onerror = () => {
      // EventSource reconnects automatically.
    };
    return () => {
      if (refetchTimerRef.current) clearTimeout(refetchTimerRef.current);
      source?.close();
    };
  }, [fetchPage]);

  async function updatePrefs(patch: Partial<Prefs>) {
    if (!prefs) return;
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
      }
    } finally {
      setPrefsSaving(false);
    }
  }

  function loadMore() {
    if (!nextCursor || loadingMore) return;
    void fetchPage(nextCursor, true);
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-black text-ink sm:text-3xl">World Hunters</h1>
          <p className="mt-1 text-sm text-[#B9BDD4]">
            A live directory of Hunters. Only display name, level, rank badge, and status are shown.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <StatCard label="Total Hunters" value={stats.total} />
          <StatCard label="Online" value={stats.online} accent="#4EEAB1" />
          <StatCard label="Offline" value={stats.offline} accent="#A3B5CA" />
        </div>
      </header>

      {prefs ? (
        <section className="mb-6 rounded-2xl border border-[#24283D] bg-[#151827] p-4">
          <h2 className="text-sm font-bold text-ink">Privacy</h2>
          <p className="mt-1 text-xs text-[#B9BDD4]">
            Control whether you appear in the directory and whether others see your online status.
          </p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:gap-6">
            <label className="flex items-center gap-2 text-sm text-[#F7F7FF]">
              <input
                type="checkbox"
                checked={prefs.visible}
                disabled={prefsSaving}
                onChange={(event) => void updatePrefs({ visible: event.target.checked })}
              />
              Show me in World Hunters
            </label>
            <label className="flex items-center gap-2 text-sm text-[#F7F7FF]">
              <input
                type="checkbox"
                checked={prefs.showPresence}
                disabled={prefsSaving}
                onChange={(event) => void updatePrefs({ showPresence: event.target.checked })}
              />
              Show online status
            </label>
          </div>
        </section>
      ) : null}

      <section className="mb-4 rounded-2xl border border-[#24283D] bg-[#151827] p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by display name"
            className="h-10 rounded-xl border border-[#343852] bg-[#101321] px-3 text-sm text-ink placeholder:text-[#8B90AA] focus:outline-none focus:ring-2 focus:ring-[#7B5FA8]"
            aria-label="Search hunters"
          />
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="h-10 rounded-xl border border-[#343852] bg-[#101321] px-3 text-sm text-ink"
            aria-label="Status filter"
          >
            {STATUSES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <select
            value={rank}
            onChange={(event) => setRank(event.target.value)}
            className="h-10 rounded-xl border border-[#343852] bg-[#101321] px-3 text-sm text-ink"
            aria-label="Rank filter"
          >
            <option value="all">All ranks</option>
            {RANKS.map((item) => (
              <option key={item.rank} value={item.rank}>
                {item.rank} · {item.title}
              </option>
            ))}
          </select>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            className="h-10 rounded-xl border border-[#343852] bg-[#101321] px-3 text-sm text-ink"
            aria-label="Sort order"
          >
            {SORTS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="number"
            min={1}
            max={100}
            value={levelMin}
            onChange={(event) => setLevelMin(event.target.value)}
            placeholder="Min level"
            className="h-10 rounded-xl border border-[#343852] bg-[#101321] px-3 text-sm text-ink placeholder:text-[#8B90AA]"
            aria-label="Minimum level"
          />
          <input
            type="number"
            min={1}
            max={100}
            value={levelMax}
            onChange={(event) => setLevelMax(event.target.value)}
            placeholder="Max level"
            className="h-10 rounded-xl border border-[#343852] bg-[#101321] px-3 text-sm text-ink placeholder:text-[#8B90AA]"
            aria-label="Maximum level"
          />
          <div className="flex items-center text-xs text-[#8B90AA] sm:col-span-2">
            Showing {users.length} of {filteredTotal} matching Hunters
          </div>
        </div>
      </section>

      {error ? (
        <div className="mb-4 rounded-xl border border-[#7A3340] bg-[#2A171C] px-4 py-3 text-sm text-[#FFB3C0]">
          Could not load World Hunters: {error}
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-16 animate-pulse rounded-2xl border border-[#24283D] bg-[#151827]" />
          ))}
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#343852] bg-[#151827] px-6 py-16 text-center">
          <p className="text-lg font-bold text-ink">No Hunters found</p>
          <p className="mt-2 text-sm text-[#B9BDD4]">
            Try changing your search, filters, or privacy settings.
          </p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {users.map((hunter) => {
            const rankDef = rankDefinitionForLevel(hunter.level);
            const badge = rankDef.badgeWebp;
            const online = hunter.status === "online";
            return (
              <li
                key={hunter.hunterKey}
                className="flex items-center gap-3 rounded-2xl border border-[#24283D] bg-[#151827] px-4 py-3"
              >
                <span
                  className={`h-3 w-3 shrink-0 rounded-full ${online ? "bg-[#4EEAB1]" : "bg-[#5A5F7A]"}`}
                  aria-label={online ? "Online" : "Offline"}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink">{hunter.displayName}</p>
                  <p className="text-xs text-[#B9BDD4]">Level {hunter.level}</p>
                </div>
                <div className="flex items-center gap-2">
                  <img src={badge} alt={`${rankDef.rank} rank badge`} className="h-10 w-10 object-contain" />
                  <span className="hidden text-xs font-bold sm:inline" style={{ color: rankDef.color }}>
                    {rankDef.rank}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {nextCursor ? (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="rounded-xl border border-[#343852] bg-[#151827] px-6 py-2 text-sm font-bold text-ink transition-colors hover:bg-[#22263C] disabled:opacity-60"
          >
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        </div>
      ) : null}
    </main>
  );
}

function StatCard({ label, value, accent }: { label: string; value: number; accent?: string }) {
  return (
    <div className="rounded-xl border border-[#24283D] bg-[#151827] px-3 py-2 text-center">
      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8B90AA]">{label}</p>
      <p className="text-xl font-black" style={{ color: accent ?? "#F7F7FF" }}>
        {value}
      </p>
    </div>
  );
}
