"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUp, Check, X } from "@phosphor-icons/react";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Modal, Toggle } from "@/frontend/components/ui";
import { ZeoLauncher } from "@/frontend/components/zeo/ZeoLauncher";
import { CookieBanner } from "@/frontend/components/CookieBanner";
import { Toaster, toast } from "@/frontend/components/Toaster";
import { AppSidebar } from "@/frontend/components/AppSidebar";
import { TopNavigation } from "@/frontend/components/TopNavigation";
import { LevelUpOverlay } from "@/frontend/components/LevelUpOverlay";
import { ModerationNotice } from "@/frontend/components/moderation/ModerationNotice";

const ZeoChat = dynamic(() => import("@/frontend/components/zeo/ZeoChat").then((mod) => mod.ZeoChat), { ssr: false, loading: () => null });
const CommandPalette = dynamic(() => import("@/frontend/components/CommandPalette").then((mod) => mod.CommandPalette), { ssr: false, loading: () => null });
const ProfileCustomizer = dynamic(() => import("@/frontend/components/profile/ProfileCustomizer").then((mod) => mod.ProfileCustomizer), {
  ssr: false,
  loading: () => null,
});
import { hydratePrefs } from "@/frontend/lib/prefs/performance";

const ZEO_LAUNCHER_ART = "/assets/zora/Mascot/professor-zora-224.avif";
// Same route art as the [data-route] rules in zora-neon.css. Preloading it lets
// the browser start the fetch with the HTML instead of waiting for the CSS.
const ROUTE_ART: Record<string, string> = {
  learn: "/assets/zora/characters/crimson-hunter.webp",
  practice: "/assets/zora/backgrounds/snowy-peaks.webp",
  roadmap: "/assets/zora/backgrounds/floating-citadel.webp",
  rpg: "/assets/zora/characters/crimson-hunter.webp",
  quests: "/assets/zora/backgrounds/crimson-moon-hunter.webp",
  arena: "/assets/zora/backgrounds/crimson-moon-hunter.webp",
  "world-hunters": "/assets/zora/backgrounds/moonlit-citadel.webp",
  "final-dungeon": "/assets/zora/backgrounds/violet-portal.webp",
  planner: "/assets/zora/backgrounds/cherry-shrine.webp",
  twin: "/assets/zora/characters/silver-haired-mage.webp",
  "mistake-dungeon": "/assets/zora/backgrounds/violet-portal.webp",
  "project-generator": "/assets/zora/backgrounds/floating-citadel.webp",
  story: "/assets/zora/backgrounds/crimson-moon-hunter.webp",
  boss: "/assets/zora/backgrounds/violet-portal.webp",
  mentor: "/assets/zora/characters/professor-zora.webp",
  curriculum: "/assets/zora/backgrounds/snowy-peaks.webp",
  "skill-tree": "/assets/zora/backgrounds/floating-citadel.webp",
};
import { t, LANGS } from "@/packages/shared/i18n";
import { LEVEL_SIZE, levelInfo, xpAvailable } from "@/packages/curriculum/v2/engine";
import { rankTitleForLevel } from "@/packages/curriculum/v2/ranks";

const THEMES = [
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
  { id: "amoled", label: "AMOLED" },
  { id: "contrast", label: "High contrast" },
] as const;

export function AppShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  const { progress, setSettings, setName, reset, setConsent, lang, accountSync } = useProgress();
  const pathname = usePathname();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [zeoOpen, setZeoOpen] = useState(false);
  const [zeoMounted, setZeoMounted] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteMounted, setPaletteMounted] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [customizerMounted, setCustomizerMounted] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [online, setOnline] = useState(true);
  const [aiStatus, setAiStatus] = useState<{
    anyConfigured: boolean;
    providers: { id: string; label: string; configured: boolean; model: string; local: boolean }[];
    ollama: { reachable: boolean; models: string[]; note: string };
    extras?: { id: string; label: string; configured: boolean }[];
  } | null>(null);

  const v2Info = levelInfo(progress.v2);
  const routeKey = pathname.split("/").filter(Boolean)[0] ?? "dashboard";
  const routeArt = ROUTE_ART[routeKey];
  const theme = progress.settings.theme ?? "dark";
  // On the dashboard the banner is the largest paint; elsewhere the launcher
  // art is the largest paint, so it loads with high priority there.
  const launcherPriority = pathname.startsWith("/dashboard") || pathname.startsWith("/mentor") ? "low" : "high";

  useEffect(() => {
    hydratePrefs();
    const openZeo = () => setZeoOpen(true);
    const openCustomizer = () => setCustomizerOpen(true);
    window.addEventListener("zora:open-zeo", openZeo);
    window.addEventListener("zora:open-customizer", openCustomizer);
    return () => {
      window.removeEventListener("zora:open-zeo", openZeo);
      window.removeEventListener("zora:open-customizer", openCustomizer);
    };
  }, []);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem("zora.sidebar") === "collapsed");
    } catch {
      /* defaults are fine */
    }
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Heavy overlays load on first use, never in the first page payload.
  useEffect(() => {
    if (zeoOpen) setZeoMounted(true);
  }, [zeoOpen]);
  useEffect(() => {
    if (paletteOpen) setPaletteMounted(true);
  }, [paletteOpen]);
  useEffect(() => {
    if (customizerOpen) setCustomizerMounted(true);
  }, [customizerOpen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const meta = event.metaKey || event.ctrlKey;
      if (meta && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
      if (meta && event.key.toLowerCase() === "j") {
        event.preventDefault();
        setZeoOpen((open) => !open);
      }
      if (event.key === "Escape") {
        setZeoOpen(false);
        setMobileOpen(false);
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 600);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  useEffect(() => {
    if (!settingsOpen) return;
    let live = true;
    fetch("/api/ai/status")
      .then((response) => response.json())
      .then((data) => {
        if (live) setAiStatus(data);
      })
      .catch(() => setAiStatus(null));
    return () => {
      live = false;
    };
  }, [settingsOpen]);

  const toggleSidebar = useCallback(() => {
    setCollapsed((value) => {
      const next = !value;
      try {
        window.localStorage.setItem("zora.sidebar", next ? "collapsed" : "open");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  return (
    <div className="zora-app min-h-dvh" data-route={routeKey}>
      {routeArt ? <link rel="preload" href={routeArt} as="image" type="image/webp" fetchPriority="high" /> : null}
      {pathname.startsWith("/mentor") ? null : (
        <link rel="preload" href={ZEO_LAUNCHER_ART} as="image" type="image/avif" fetchPriority={launcherPriority} />
      )}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:rounded-xl focus:border focus:border-[#BB86FC] focus:bg-[#191D30] focus:px-3 focus:py-2 focus:text-sm focus:text-ink"
      >
        Skip to content
      </a>

      <AppSidebar
        collapsed={collapsed}
        onToggleCollapse={toggleSidebar}
        onOpenSettings={() => setSettingsOpen(true)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className={`flex min-h-dvh min-w-0 flex-col transition-[padding] duration-200 ${collapsed ? "lg:pl-[76px]" : "lg:pl-[255px]"}`}>
        <TopNavigation
          onOpenMobile={() => setMobileOpen(true)}
          onOpenSearch={() => setPaletteOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <ModerationNotice />
        <div className="zora-route-art" aria-hidden="true" />
        <main
          id="main"
          className={`relative z-10 mx-auto w-full flex-1 px-4 py-5 pb-24 sm:px-6 sm:py-6 lg:px-7 lg:pb-10 ${wide ? "max-w-[1400px]" : "max-w-[1180px]"}`}
        >
          {children}
        </main>

        <footer className="relative z-10 mx-auto w-full max-w-[1180px] px-4 pb-20 sm:px-6 lg:pb-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#24283D] py-4 text-[11px] font-medium text-[#8B90AA]">
            <p>ZORA · learn by writing real code. {accountSync === "enabled" ? "Progress syncs to your account." : "Progress is saved in this browser."}</p>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className={`h-1.5 w-1.5 rounded-full ${online ? "bg-[#50E5A8]" : "bg-[#FF914D]"}`} aria-hidden="true" />
                {online ? "Online" : "Offline"}
              </span>
              <Link href="/help" className="underline decoration-[#454961] underline-offset-4 hover:text-[#B9BDD4]">
                Help
              </Link>
            </div>
          </div>
        </footer>
      </div>

      {pathname.startsWith("/mentor") ? null : <ZeoLauncher onOpen={() => setZeoOpen(true)} priority={launcherPriority} />}
      {zeoMounted ? <ZeoChat open={zeoOpen} onClose={() => setZeoOpen(false)} /> : null}

      {showTop ? (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Back to top"
          className="fixed right-5 bottom-24 z-40 grid h-10 w-10 place-items-center rounded-full border border-[#454961] bg-[#191D30] text-[#B9BDD4] shadow-lg transition-colors hover:border-[#BB86FC] hover:text-ink"
        >
          <ArrowUp size={17} aria-hidden="true" />
        </button>
      ) : null}

      {paletteMounted ? (
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onOpenSettings={() => setSettingsOpen(true)} />
      ) : null}
      <CookieBanner />
      <Toaster />
      {customizerMounted ? <ProfileCustomizer open={customizerOpen} onClose={() => setCustomizerOpen(false)} /> : null}
      <LevelUpOverlay />

      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title={t("nav_settings", lang)} width="max-w-2xl">
        <div className="hunter-scroll max-h-[72dvh] space-y-4 overflow-y-auto pr-1">
          <div className="rounded-2xl border border-[#2D314A] bg-[#101321] p-4">
            <div className="mb-2 flex items-center justify-between gap-3">
              <label htmlFor="hunter-name" className="text-sm font-bold text-ink">
                {t("your_name", lang)}
              </label>
              <Badge tone="violet">
                Level {v2Info.level} · {v2Info.rank} · {rankTitleForLevel(v2Info.level)}
              </Badge>
            </div>
            <input
              id="hunter-name"
              value={progress.name}
              onChange={(event) => setName(event.target.value)}
              maxLength={24}
              className="w-full rounded-xl border border-[#454961] bg-[#0D101E] px-3 py-2.5 text-base text-ink outline-none focus:border-[#BB86FC]"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#B9BDD4]">
                {v2Info.intoLevel}/{LEVEL_SIZE} Learn tasks toward next level · {xpAvailable(progress.v2)} XP available
              </p>
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  setCustomizerOpen(true);
                }}
                className="rounded-xl bg-[#BB86FC] px-3 py-1.5 text-xs font-extrabold text-[#1B1428] hover:bg-[#D9B8FF]"
              >
                Customize profile picture and banner
              </button>
            </div>
          </div>

          <div>
            <div className="mb-2 text-[11px] font-bold tracking-[0.14em] text-[#8B90AA] uppercase">Appearance</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {THEMES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSettings({ theme: item.id })}
                  aria-pressed={theme === item.id}
                  className={
                    theme === item.id
                      ? "rounded-xl border border-[#BB86FC] bg-[#463462] px-2 py-2 text-sm font-bold text-ink"
                      : "rounded-xl border border-[#454961] bg-[#22263C] px-2 py-2 text-sm font-semibold text-[#B9BDD4] hover:text-ink"
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-[11px] font-bold tracking-[0.14em] text-[#8B90AA] uppercase">{t("settings_language", lang)}</div>
            <div className="grid grid-cols-3 gap-2">
              {LANGS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSettings({ lang: item.id })}
                  aria-pressed={lang === item.id}
                  className={
                    lang === item.id
                      ? "rounded-xl border border-[#BB86FC] bg-[#463462] px-3 py-2 text-sm font-bold text-ink"
                      : "rounded-xl border border-[#454961] bg-[#22263C] px-3 py-2 text-sm font-semibold text-[#B9BDD4] hover:text-ink"
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor="font-size" className="text-sm font-bold text-ink">
                {t("settings_editor_size", lang)}
              </label>
              <span className="text-sm font-semibold text-[#D9B8FF]">{progress.settings.editorFontSize}px</span>
            </div>
            <input
              id="font-size"
              type="range"
              min={12}
              max={20}
              step={1}
              value={progress.settings.editorFontSize}
              onChange={(event) => setSettings({ editorFontSize: Number(event.target.value) })}
              className="w-full accent-[#BB86FC]"
            />
          </div>

          <Toggle
            checked={progress.settings.reducedMotion}
            onChange={(v) => setSettings({ reducedMotion: v })}
            label={t("settings_motion", lang)}
            description="Turns off portal motion, level-up effects and long animations."
          />
          <Toggle
            checked={progress.settings.highContrast}
            onChange={(v) => setSettings({ highContrast: v })}
            label={t("settings_contrast", lang)}
            description="Raises text and border contrast."
          />

          <div className="rounded-2xl border border-[#2D314A] bg-[#101321] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-ink">AI connection</p>
              {aiStatus ? (
                <Badge tone={aiStatus.anyConfigured ? "mint" : "neutral"}>
                  {aiStatus.anyConfigured ? "Live model ready" : "Local guidance only"}
                </Badge>
              ) : null}
            </div>
            {aiStatus ? (
              <>
                <ul className="mt-2 space-y-1">
                  {aiStatus.providers.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className={item.configured ? "text-ink" : "text-[#8B90AA]"}>
                        {item.label}
                        {item.local ? " · local" : ""}
                      </span>
                      <span className={item.configured ? "text-[#50E5A8]" : "text-[#8B90AA]"}>{item.configured ? "ready" : "no key"}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] text-[#8B90AA]">
                  {aiStatus.ollama.reachable
                    ? `Ollama is reachable. Models: ${aiStatus.ollama.models.slice(0, 4).join(", ") || "none installed"}.`
                    : aiStatus.ollama.note}
                </p>
              </>
            ) : (
              <p className="mt-1 text-xs text-[#8B90AA]">Checking the server…</p>
            )}
          </div>

          <Toggle
            checked={progress.aiConsent}
            onChange={setConsent}
            label={t("ai_consent", lang)}
            description="The mentor needs your task code to explain a mistake. Nothing is sent until you ask."
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FF647C]/35 bg-[#FF647C]/5 p-4">
            <div>
              <div className="text-sm font-bold text-[#FFB3BF]">{t("settings_reset", lang)}</div>
              <p className="mt-1 text-xs text-[#D9A0AB]">
                {Object.keys(progress.wins).length} legacy wins and {Object.keys(progress.drafts).length} drafts on this device.
              </p>
            </div>
            {confirmReset ? (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    reset();
                    setConfirmReset(false);
                    setSettingsOpen(false);
                    toast("Progress cleared on this device.", "warn");
                  }}
                >
                  <Check size={14} /> {t("confirm", lang)}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setConfirmReset(false)}>
                  <X size={14} /> {t("cancel", lang)}
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => setConfirmReset(true)}>
                {t("settings_reset", lang)}
              </Button>
            )}
          </div>
          {confirmReset ? <p className="text-xs text-[#FFB3BF]">{t("settings_reset_confirm", lang)}</p> : null}
        </div>
      </Modal>
    </div>
  );
}
