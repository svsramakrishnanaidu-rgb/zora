"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Brain,
  Buildings,
  CaretLeft,
  CaretRight,
  Certificate,
  ChatCircle,
  CloudArrowDown,
  Flag,
  Gauge,
  GearSix,
  Graph,
  Medal,
  Question,
  ShieldStar,
  Users,
  X,
} from "@phosphor-icons/react";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { ProfileAvatar } from "@/frontend/components/profile/ProfileAvatar";
import { HunterRankBadge } from "@/frontend/components/hunter/HunterRankBadge";
import { levelInfo } from "@/packages/curriculum/v2/engine";
import { rankDefinitionForLevel } from "@/packages/curriculum/v2/ranks";
import { ZORA_ASSETS } from "@/packages/shared/assets";

type NavIcon = React.ComponentType<{ size?: number; weight?: "regular" | "fill" | "bold" | "duotone"; className?: string }>;
type NavItem = { href: string; label: string; icon?: NavIcon; neonIcon?: string };

const MAIN: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", neonIcon: "dashboard" },
  { href: "/learn", label: "Learn", neonIcon: "learn" },
  { href: "/practice", label: "Practice", neonIcon: "practice" },
  { href: "/studio", label: "Playground", neonIcon: "playground" },
  { href: "/roadmap", label: "Roadmap", neonIcon: "roadmap" },
];

const HUNTER: NavItem[] = [
  { href: "/rpg", label: "Character", neonIcon: "character" },
  { href: "/quests", label: "Quests", neonIcon: "quests" },
  { href: "/arena", label: "Arena", neonIcon: "arena" },
  { href: "/world-hunters", label: "World Hunters", neonIcon: "world-hunters" },
  { href: "/achievements", label: "Achievements", neonIcon: "achievements" },
];

const MORE_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Learning",
    items: [
      { href: "/final-dungeon", label: "Final Dungeon", neonIcon: "final-dungeon" },
      { href: "/skill-tree", label: "Skill tree", neonIcon: "skill-tree" },
      { href: "/analytics", label: "Analytics", neonIcon: "analytics" },
      { href: "/planner", label: "Planner", neonIcon: "planner" },
      { href: "/twin", label: "Learning twin", neonIcon: "learning-twin" },
      { href: "/mistake-dungeon", label: "Mistake dungeon", neonIcon: "mistake-dungeon" },
      { href: "/project-generator", label: "Project generator", neonIcon: "project-generator" },
      { href: "/story", label: "Story", neonIcon: "story" },
      { href: "/boss", label: "Boss battles", neonIcon: "boss-battles" },
      { href: "/mentor", label: "Professor Zora", neonIcon: "professor-zora" },
      { href: "/curriculum", label: "Curriculum", neonIcon: "curriculum" },
      { href: "/bookmarks", label: "Bookmarks", neonIcon: "bookmarks" },
    ],
  },
  {
    title: "Community",
    items: [
      { href: "/lobby", label: "Multiplayer lobby", icon: Users },
      { href: "/community", label: "Community", icon: ChatCircle },
      { href: "/guilds", label: "Guilds", icon: Flag },
      { href: "/leaderboard", label: "Leaderboard", icon: Medal },
      { href: "/interview", label: "Interviews", icon: ChatCircle },
      { href: "/career", label: "Career centre", icon: Certificate },
      { href: "/company", label: "Virtual company", icon: Buildings },
      { href: "/internet-lab", label: "Internet lab", icon: Graph },
      { href: "/teach-zeo", label: "Teach Professor Zora", icon: Brain },
    ],
  },
  {
    title: "Account",
    items: [
      { href: "/profile", label: "Profile", neonIcon: "profile" },
      { href: "/account", label: "Account", icon: ShieldStar },
      { href: "/downloads", label: "Offline center", icon: CloudArrowDown },
      { href: "/settings/performance", label: "Performance", icon: Gauge },
      { href: "/settings/memory", label: "Professor Zora memory", icon: Brain },
      { href: "/help", label: "Help", icon: Question },
    ],
  },
];

function isActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/" || pathname === "/dashboard";
  if (href === "/studio") return pathname === "/studio" || pathname === "/lab";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavRow({ item, active, collapsed, onNavigate }: { item: NavItem; active: boolean; collapsed: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      prefetch={false}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      title={collapsed ? item.label : undefined}
      className={`zora-nav-item group flex h-11 items-center gap-3 rounded-xl px-3 text-[14px] font-bold ${collapsed ? "justify-center px-0" : ""}`}
    >
      {item.neonIcon ? (
        <span className="zora-icon" data-zora-icon={item.neonIcon} aria-hidden="true" />
      ) : Icon ? (
        <Icon size={19} weight={active ? "fill" : "regular"} className="zora-nav-phosphor" aria-hidden="true" />
      ) : null}
      {collapsed ? null : <span className="truncate">{item.label}</span>}
    </Link>
  );
}

function SidebarBody({
  collapsed,
  onToggleCollapse,
  onOpenSettings,
  onNavigate,
  mobile = false,
}: {
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onOpenSettings: () => void;
  onNavigate?: () => void;
  mobile?: boolean;
}) {
  const pathname = usePathname();
  const { progress, accountSync } = useProgress();
  const info = levelInfo(progress.v2);
  const rankDef = rankDefinitionForLevel(info.level);
  const [openGroups, setOpenGroups] = useState<string[]>(["Learning"]);

  useEffect(() => {
    if (collapsed) setOpenGroups([]);
  }, [collapsed]);

  const toggleGroup = (title: string) => {
    setOpenGroups((current) => (current.includes(title) ? current.filter((item) => item !== title) : [...current, title]));
  };

  return (
    <div className="zora-sidebar-body flex h-full min-h-0 flex-col">
      <div className={`flex h-[74px] shrink-0 items-center gap-2 border-b border-[#24283D] px-4 ${collapsed ? "justify-center px-2" : ""}`}>
        <Link href="/dashboard" prefetch={false} onClick={onNavigate} className="flex min-w-0 items-center gap-2" aria-label="ZORA dashboard">
          {collapsed ? (
            <img src={ZORA_ASSETS.mark.webp} alt="ZORA" className="h-10 w-10 object-contain" width={40} height={40} />
          ) : (
            <img src={ZORA_ASSETS.logo.webp} alt="ZORA" className="h-auto w-[132px] object-contain" width={132} height={46} />
          )}
        </Link>
        {mobile ? (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Close navigation"
            className="zora-icon-btn ml-auto grid h-9 w-9 place-items-center rounded-xl border"
          >
            <X size={18} />
          </button>
        ) : null}
      </div>

      <nav className="hunter-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        <ul className="space-y-1">
          {MAIN.map((item) => (
            <li key={item.href}>
              <NavRow item={item} active={isActive(pathname, item.href)} collapsed={collapsed} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>

        <div className="zora-sidebar-divider my-4 border-t" aria-hidden="true" />
        {!collapsed ? <p className="zora-sidebar-label mb-2 px-3 text-[10px] font-bold tracking-[0.2em] uppercase">Hunter</p> : <div className="mb-2 h-1" />}
        <ul className="space-y-1">
          {HUNTER.map((item) => (
            <li key={item.href}>
              <NavRow item={item} active={isActive(pathname, item.href)} collapsed={collapsed} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>

        <div className="zora-sidebar-divider my-4 border-t" aria-hidden="true" />
        {!collapsed ? <p className="zora-sidebar-label mb-2 px-3 text-[10px] font-bold tracking-[0.2em] uppercase">More</p> : <div className="mb-2 h-1" />}
        <div className="space-y-1">
          {MORE_GROUPS.map((group) => {
            const isOpen = collapsed ? false : openGroups.includes(group.title);
            const groupHasActive = group.items.some((item) => isActive(pathname, item.href));
            return (
              <div key={group.title}>
                {!collapsed ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.title)}
                    aria-expanded={isOpen}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-bold tracking-[0.08em] transition-colors ${
                      groupHasActive ? "text-[#D9B8FF]" : "text-[#8B90AA] hover:text-[#B9BDD4]"
                    }`}
                  >
                    <span>{group.title}</span>
                    <CaretRight size={11} className={`transition-transform duration-150 ${isOpen ? "rotate-90" : ""}`} aria-hidden="true" />
                  </button>
                ) : null}
                {isOpen || collapsed || groupHasActive ? (
                  <ul className="space-y-0.5 overflow-hidden">
                    {group.items.map((item) => (
                      <li key={item.href}>
                        <NavRow item={item} active={isActive(pathname, item.href)} collapsed={collapsed} onNavigate={onNavigate} />
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      </nav>

      <div className="zora-sidebar-divider shrink-0 border-t p-3">
        <button
          type="button"
          onClick={onOpenSettings}
          className={`zora-sidebar-card flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-bold text-[#e9dcf4] transition-colors hover:text-white ${collapsed ? "justify-center px-0" : ""}`}
          aria-label="Open settings"
          title={collapsed ? "Settings" : undefined}
        >
          <GearSix size={19} aria-hidden="true" />
          {collapsed ? null : <span>Settings</span>}
        </button>

        <Link
          href="/profile"
          prefetch={false}
          onClick={onNavigate}
          className={`zora-sidebar-card mt-1 flex items-center gap-3 rounded-xl border p-2 transition-colors ${collapsed ? "justify-center" : ""}`}
          title={collapsed ? `${progress.name} · Rank ${info.rank}` : undefined}
        >
          <ProfileAvatar size={38} />
          {collapsed ? null : (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-ink">{progress.name || "Hunter"}</span>
              <span className="mt-0.5 flex items-center gap-1.5 text-xs font-bold" style={{ color: rankDef.color }}>
                <span>Rank {info.rank}</span>
                {accountSync === "enabled" ? <span className="text-[10px] font-semibold text-[#8B90AA]">· synced</span> : null}
              </span>
            </span>
          )}
          {collapsed ? null : <img src={rankDef.badgeWebp} alt="" className="h-8 w-8 object-contain" aria-hidden="true" />}
        </Link>

        {!mobile && onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className={`mt-1 flex h-9 w-full items-center gap-3 rounded-xl px-3 text-xs font-semibold text-[#c9b4dc] transition-colors hover:bg-white/10 hover:text-white ${collapsed ? "justify-center px-0" : ""}`}
          >
            {collapsed ? <CaretRight size={15} aria-hidden="true" /> : <CaretLeft size={15} aria-hidden="true" />}
            {collapsed ? null : <span>Collapse sidebar</span>}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function AppSidebar({
  collapsed,
  onToggleCollapse,
  onOpenSettings,
  mobileOpen,
  onCloseMobile,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenSettings: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  return (
    <>
      <aside
        className={`zora-sidebar fixed inset-y-0 left-0 z-50 hidden shrink-0 border-r transition-[width] duration-200 lg:block ${
          collapsed ? "w-[76px]" : "w-[255px]"
        }`}
        aria-label="Sidebar"
      >
        <SidebarBody collapsed={collapsed} onToggleCollapse={onToggleCollapse} onOpenSettings={onOpenSettings} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button type="button" className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onCloseMobile} aria-label="Close navigation" />
          <div className="zora-sidebar absolute inset-y-0 left-0 w-[280px] max-w-[86vw] border-r shadow-2xl">
            <SidebarBody collapsed={false} onOpenSettings={onOpenSettings} onNavigate={onCloseMobile} mobile />
          </div>
        </div>
      ) : null}
    </>
  );
}

export function pageTitleFor(pathname: string): string {
  const map: [string, string][] = [
    ["/dashboard", "Dashboard"],
    ["/learn", "Learn"],
    ["/practice", "Practice"],
    ["/studio", "Playground"],
    ["/lab", "Playground"],
    ["/roadmap", "Roadmap"],
    ["/rpg", "Character"],
    ["/quests", "Quests"],
    ["/arena", "Arena"],
    ["/world-hunters", "World Hunters"],
    ["/achievements", "Achievements"],
    ["/profile", "Profile"],
    ["/final-dungeon", "Final Dungeon"],
    ["/settings", "Settings"],
    ["/mentor", "Professor Zora"],
    ["/account", "Account"],
    ["/leaderboard", "Leaderboard"],
    ["/lobby", "Multiplayer lobby"],
    ["/admin", "Admin panel"],
    ["/story", "Story"],
    ["/boss", "Boss battles"],
    ["/company", "Virtual company"],
    ["/internet-lab", "Internet lab"],
    ["/login", "Sign in"],
    ["/register", "Create account"],
  ];
  for (const [prefix, title] of map) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return title;
  }
  const segment = pathname.split("/").filter(Boolean)[0] ?? "Dashboard";
  return segment.replace(/-/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}
