"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Browser, Code, Lightning } from "@phosphor-icons/react";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { localize } from "@/packages/shared/i18n";
import { t } from "@/packages/shared/i18n";
import { Badge, Button } from "@/frontend/components/ui";
import type { Path } from "@/packages/shared/types";
import { QUESTS } from "@/packages/curriculum/quests/index";
import { WORLDS } from "@/packages/shared/worlds";

const OPTIONS: {
  id: Path | "dual";
  icon: React.ReactNode;
  titleKey: "path_dsa" | "path_fs" | "path_dual";
  descKey: "path_dsa_desc" | "path_fs_desc" | "path_dual_desc";
  stats: (lang: "en" | "te" | "hi") => string;
}[] = [
  {
    id: "dsa",
    icon: <Code size={20} weight="bold" aria-hidden="true" />,
    titleKey: "path_dsa",
    descKey: "path_dsa_desc",
    stats: () => `${QUESTS.filter((q) => q.path === "dsa").length} quests · ${WORLDS.filter((w) => w.path === "dsa").length} worlds`,
  },
  {
    id: "fullstack",
    icon: <Browser size={20} weight="bold" aria-hidden="true" />,
    titleKey: "path_fs",
    descKey: "path_fs_desc",
    stats: () => `${QUESTS.filter((q) => q.path === "fullstack").length} quests · ${WORLDS.filter((w) => w.path === "fullstack").length} worlds`,
  },
  {
    id: "dual",
    icon: <Lightning size={20} weight="bold" aria-hidden="true" />,
    titleKey: "path_dual",
    descKey: "path_dual_desc",
    stats: () => `${QUESTS.length} quests · both paths`,
  },
];

export function PathPicker() {
  const { lang, setName, setPath, progress } = useProgress();
  const router = useRouter();
  const [name, setNameLocal] = useState(progress.name === "Hunter" ? "" : progress.name);
  const [choice, setChoice] = useState<Path | "dual">("dual");

  const start = () => {
    setName(name.trim() || "Hunter");
    setPath(choice);
    router.push("/dashboard");
  };

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-[1180px] flex-col justify-center px-4 py-14 sm:px-6">
      <div className="grid-rune pointer-events-none absolute inset-x-0 top-0 h-72 opacity-60" aria-hidden="true" />
      <div className="relative">
        <p className="caption-4 tracking-[0.18em] text-cyan uppercase">The Nexus · new hunter</p>
        <h1 className="heading-3 mt-2 max-w-[680px]">{t("choose_path", lang)}</h1>
        <p className="body-3 mt-2 max-w-[560px] text-muted">
          You can switch paths later. Wins and drafts stay on this device.
        </p>

        <div className="mt-8 grid gap-3 md:grid-cols-3">
          {OPTIONS.map((option) => {
            const selected = choice === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setChoice(option.id)}
                aria-pressed={selected}
                className={
                  selected
                    ? "rounded-2xl border border-electric bg-[#0a1f31] p-5 text-left panel-glow"
                    : "rounded-2xl border border-line bg-panel p-5 text-left transition-colors duration-300 hover:border-[#33507f]"
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <span className={selected ? "grid h-10 w-10 place-items-center rounded-xl border border-[#0b5f79] bg-[#072839] text-cyan" : "grid h-10 w-10 place-items-center rounded-xl border border-line bg-abyss text-muted"}>
                    {option.icon}
                  </span>
                  {option.id === "dual" ? <Badge tone="gold">{t("recommended", lang)}</Badge> : null}
                  {selected ? <span className="caption-4 text-cyan">Selected</span> : null}
                </div>
                <h2 className="title-1 mt-4">{localize({ en: t(option.titleKey, "en"), te: t(option.titleKey, "te"), hi: t(option.titleKey, "hi") }, lang)}</h2>
                <p className="body-6 mt-1 text-muted">{localize({ en: t(option.descKey, "en"), te: t(option.descKey, "te"), hi: t(option.descKey, "hi") }, lang)}</p>
                <p className="caption-4 mt-4 text-dim">{option.stats(lang)}</p>
              </button>
            );
          })}
        </div>

        <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-line bg-panel p-5 sm:flex-row sm:items-end">
          <div className="w-full sm:max-w-xs">
            <label htmlFor="name" className="title-4 mb-1 block">
              {t("your_name", lang)}
            </label>
            <input
              id="name"
              value={name}
              onChange={(event) => setNameLocal(event.target.value)}
              placeholder="Asha"
              maxLength={24}
              className="w-full rounded-lg border border-line bg-abyss px-3 py-2 text-base text-ink outline-none placeholder:text-dim focus:border-cyan"
            />
          </div>
          <Button size="lg" onClick={start} className="sm:mb-0">
            {t("start_as", lang)} {choice === "dsa" ? "DSA" : choice === "fullstack" ? "Full Stack" : "Dual"}
          </Button>
        </div>
      </div>
    </div>
  );
}
