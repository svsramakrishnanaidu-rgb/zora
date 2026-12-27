"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, CaretDown, GearSix, List, MagnifyingGlass, SignOut, UserCircle } from "@phosphor-icons/react";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { ProfileAvatar } from "@/frontend/components/profile/ProfileAvatar";
import { openProfileCustomizer } from "@/frontend/components/profile/openCustomizer";
import { pageTitleFor } from "@/frontend/components/AppSidebar";
import { ZORA_ASSETS } from "@/packages/shared/assets";
import { levelInfo } from "@/packages/curriculum/v2/engine";
import { rankDefinitionForLevel } from "@/packages/curriculum/v2/ranks";

type NotificationItem = { id?: string; body?: string; kind?: string; href?: string | null; readAt?: string | null; createdAt?: string };

export function TopNavigation({
  onOpenMobile,
  onOpenSearch,
  onOpenSettings,
}: {
  onOpenMobile: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { progress, ready, accountSync } = useProgress();
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [liveSeen, setLiveSeen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const title = pageTitleFor(pathname);

  useEffect(() => {
    try {
      setLiveSeen(window.localStorage.getItem("zora.live-notifications.seen") === "1");
    } catch {
      /* default unread */
    }
  }, []);

  /* When the notification table has no rows for this learner, show truthful
     account-derived updates instead of invented activity. */
  const liveNotifications = useMemo<NotificationItem[]>(() => {
    if (!ready) return [];
    const info = levelInfo(progress.v2);
    const def = rankDefinitionForLevel(info.level);
    const items: NotificationItem[] = [];
    const completions = Object.entries(progress.v2.completions ?? {}).sort((a, b) => String(b[1]?.at ?? "").localeCompare(String(a[1]?.at ?? "")));
    const latest = completions[0];
    if (latest) {
      const [taskId, completion] = latest;
      const href = taskId.startsWith("LAB-")
        ? `/practice/${Number(taskId.slice(4)) || 1}`
        : (() => {
            const [track, num] = taskId.split("-");
            return `/learn/${track}/${Number(num) || 1}`;
          })();
      items.push({
        id: `live-win-${taskId}`,
        kind: "progress",
        href,
        body: `Verified pass: ${taskId} earned +${completion?.xp ?? 10} XP.`,
        createdAt: completion?.at,
        readAt: liveSeen ? "seen" : null,
      });
    }
    items.push({
      id: `live-rank-${info.level}-${info.rank}`,
      kind: "rank",
      href: "/rpg",
      body: `You are Level ${info.level}, Rank ${info.rank} · ${def.title}. ${
        info.level >= 100 ? "Maximum Hunter level reached." : `${info.remainingLearn} Learn tasks remain to Level 100.`
      }`,
      readAt: liveSeen ? "seen" : null,
    });
    items.push({
      id: "live-curriculum",
      kind: "curriculum",
      href: "/learn",
      body: "Active curriculum: 15 languages, 1,500 Learn tasks and 500 Practice labs. PL/SQL and T-SQL history is archived and preserved.",
      readAt: liveSeen ? "seen" : null,
    });
    return items;
  }, [ready, progress.v2, liveSeen]);
  const shownNotifications = notifications.length ? notifications : liveNotifications;

  useEffect(() => {
    setMenuOpen(false);
    setBellOpen(false);
  }, [pathname]);

  // Load account notifications on sign-in and when the bell opens, not on every
  // client-side navigation. This removes one API request and DB query per route.
  const loadNotifications = useCallback(() => {
    if (accountSync !== "enabled") {
      setNotifications([]);
      return;
    }
    fetch("/api/notifications", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { signedIn?: boolean; items?: NotificationItem[] } | null) => {
        if (data?.items) setNotifications(data.items);
      })
      .catch(() => {
        /* notifications are optional */
      });
  }, [accountSync]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    const onDoc = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current && !menuRef.current.contains(target)) setMenuOpen(false);
      if (bellRef.current && !bellRef.current.contains(target)) setBellOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* local session can still be cleared by the login page */
    }
    try {
      window.sessionStorage.removeItem("zora:world-hunters:cache:v1");
    } catch {
      /* storage may be disabled */
    }
    setMenuOpen(false);
    window.dispatchEvent(new Event("zora:account-changed"));
    router.push("/login");
    router.refresh();
  }, [router]);

  const unread = shownNotifications.filter((item) => !item.readAt).length;

  const toggleBell = () => {
    const opening = !bellOpen;
    setBellOpen(opening);
    setMenuOpen(false);
    if (opening) loadNotifications();
    if (opening && notifications.length === 0 && !liveSeen) {
      setLiveSeen(true);
      try {
        window.localStorage.setItem("zora.live-notifications.seen", "1");
      } catch {
        /* still clears for this visit */
      }
    }
  };

  return (
    <header className="zora-topbar sticky top-0 z-40 border-b backdrop-blur-md">
      <div className="flex h-[64px] items-center gap-2 px-4 sm:h-[74px] sm:gap-3 sm:px-6 lg:px-7">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="zora-icon-btn grid h-10 w-10 shrink-0 place-items-center rounded-xl border lg:hidden"
        >
          <List size={20} />
        </button>
        <Link href="/dashboard" className="hidden sm:block lg:hidden" aria-label="ZORA dashboard">
          <img src={ZORA_ASSETS.mark.webp} alt="" className="h-9 w-9 object-contain" width={36} height={36} />
        </Link>

        <h1 className="zora-page-title min-w-0 flex-1 truncate font-display text-[23px] leading-none font-extrabold tracking-tight sm:text-[32px] lg:text-[38px]">
          {title}
        </h1>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search languages, tasks, labs and pages (Control K)"
            className="zora-search hidden h-11 w-[200px] items-center gap-2 rounded-xl border px-3.5 text-left text-sm font-medium text-[#D5C7E4] transition-colors hover:text-white xl:flex"
          >
            <MagnifyingGlass size={18} aria-hidden="true" />
            <span className="flex-1 truncate">Search Zora</span>
            <kbd className="rounded-md border border-[#454961] px-1.5 py-0.5 text-[10px] font-semibold text-[#B9BDD4]">Ctrl K</kbd>
          </button>
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search Zora"
            className="zora-icon-btn grid h-10 w-10 place-items-center rounded-xl border xl:hidden"
          >
            <MagnifyingGlass size={19} />
          </button>

          <div className="relative" ref={bellRef}>
            <button
              type="button"
              onClick={toggleBell}
              aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ""}`}
              aria-expanded={bellOpen}
              className="zora-icon-btn relative grid h-10 w-10 place-items-center rounded-xl border transition-colors sm:h-11 sm:w-11"
            >
              <Bell size={20} />
              {unread > 0 ? (
                <span className="zora-bell-dot absolute top-1.5 right-1.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-extrabold" aria-hidden="true">
                  {unread > 9 ? "9+" : unread}
                </span>
              ) : null}
            </button>
            {bellOpen ? (
              <div className="zora-menu absolute right-0 z-50 mt-2 w-[320px] max-w-[88vw] overflow-hidden rounded-2xl border shadow-2xl">
                <div className="flex items-center justify-between border-b border-[#2D314A] px-4 py-3">
                  <p className="text-sm font-extrabold text-ink">Notifications</p>
                  <span className="text-xs font-semibold text-[#8B90AA]">{unread} unread</span>
                </div>
                {shownNotifications.length === 0 ? (
                  <p className="px-4 py-5 text-sm text-[#B9BDD4]">No notifications yet.</p>
                ) : (
                  <ul className="hunter-scroll max-h-80 overflow-y-auto">
                    {shownNotifications.slice(0, 8).map((item, index) => {
                      const content = (
                        <>
                          <span className="flex items-start gap-2">
                            {!item.readAt ? <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#BB86FC]" aria-hidden="true" /> : <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-transparent" aria-hidden="true" />}
                            <span>
                              <span className="block text-sm font-medium text-ink">{item.body ?? "Notification"}</span>
                              {item.createdAt ? <span className="mt-0.5 block text-[11px] text-[#8B90AA]">{new Date(item.createdAt).toLocaleString()}</span> : null}
                            </span>
                          </span>
                        </>
                      );
                      return (
                        <li key={item.id ?? index} className="border-b border-[#2D314A] last:border-0">
                          {item.href ? (
                            <Link href={item.href} onClick={() => setBellOpen(false)} className="block px-4 py-3 hover:bg-[#22263C]">
                              {content}
                            </Link>
                          ) : (
                            <div className="px-4 py-3">{content}</div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ) : null}
          </div>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => {
                setMenuOpen((open) => !open);
                setBellOpen(false);
              }}
              aria-label="Open account menu"
              aria-expanded={menuOpen}
              className="flex items-center gap-1 rounded-full p-0.5 transition-transform hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#45E8F2]"
            >
              <ProfileAvatar size={40} />
              <CaretDown size={12} className="hidden text-[#8B90AA] sm:block" aria-hidden="true" />
            </button>
            {menuOpen ? (
              <div className="zora-menu absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl border shadow-2xl">
                <div className="border-b border-[#2D314A] px-4 py-3">
                  <p className="truncate text-sm font-extrabold text-ink">{progress.name || "Hunter"}</p>
                  <p className="text-xs font-medium text-[#B9BDD4]">Profile and account</p>
                </div>
                <div className="p-1.5">
                  <Link href="/profile" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#B9BDD4] hover:bg-[#22263C] hover:text-ink">
                    <UserCircle size={17} /> Profile
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      openProfileCustomizer();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-[#B9BDD4] hover:bg-[#22263C] hover:text-ink"
                  >
                    <SparkleIcon /> Customize profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-[#B9BDD4] hover:bg-[#22263C] hover:text-ink"
                  >
                    <GearSix size={17} /> Settings
                  </button>
                  <Link href="/account" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#B9BDD4] hover:bg-[#22263C] hover:text-ink">
                    <UserCircle size={17} /> Account and sign in
                  </Link>
                  <Link href="/suspended" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#B9BDD4] hover:bg-[#22263C] hover:text-ink">
                    <UserCircle size={17} /> Account standing
                  </Link>
                  <button
                    type="button"
                    onClick={logout}
                    className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-bold text-[#FF9AA9] hover:bg-[#FF647C]/10"
                  >
                    <SignOut size={17} /> Log out
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}

function SparkleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
      <path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z" />
    </svg>
  );
}
