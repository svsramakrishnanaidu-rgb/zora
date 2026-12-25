"use client";

import { useEffect, useMemo, useState } from "react";
import { Sparkle, Lightning } from "@phosphor-icons/react";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { t } from "@/packages/shared/i18n";
import { Button } from "@/frontend/components/ui";

const LINES = 6;

export function CinematicIntro({ onDone }: { onDone: () => void }) {
  const { lang, progress } = useProgress();
  const reduced = progress.settings.reducedMotion;
  const [step, setStep] = useState(reduced ? LINES : 0);

  useEffect(() => {
    if (reduced) {
      setStep(LINES);
      return;
    }
    const id = window.setInterval(() => {
      setStep((s) => (s >= LINES ? s : s + 1));
    }, 450);
    return () => window.clearInterval(id);
  }, [reduced]);

  const particles = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        left: (i * 37) % 100,
        top: 30 + ((i * 53) % 60),
        delay: (i % 7) * 0.7,
        size: 2 + (i % 3),
        dx: i % 2 === 0 ? 30 : -26,
      })),
    [],
  );

  const rows = [
    { label: t("opening_level", lang), value: "0" },
    { label: t("opening_rank", lang), value: "E" },
    { label: t("opening_knowledge", lang), value: t("opening_untrained", lang) },
    { label: t("opening_potential", lang), value: t("opening_unlimited", lang) },
  ];

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-void px-4 py-16">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute top-1/2 left-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(0,191,255,0.16),rgba(139,92,246,0.08)_45%,transparent_70%)]" />
        <div className="absolute top-1/2 left-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#12406b]" />
        <div className="absolute top-1/2 left-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#1a2a4d]" />
        <div className="absolute top-1/2 left-1/2 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#152139]" />
        {particles.map((p, i) => (
          <span
            key={i}
            className="absolute rounded-full bg-cyan"
            style={{
              left: `${p.left}%`,
              top: `${p.top}%`,
              width: p.size,
              height: p.size,
              opacity: 0.35,
              ["--dx" as string]: `${p.dx}px`,
              animation: reduced ? "none" : `drift ${10 + p.delay}s linear ${p.delay}s infinite`,
            }}
          />
        ))}
      </div>

      <div className="relative z-10 w-full max-w-[680px] text-center">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#0b5f79] bg-[#072839] px-3 py-1 text-xs font-medium text-cyan">
          <Sparkle size={13} weight="fill" aria-hidden="true" /> The Nexus · system waking
        </div>

        <h1 className={`heading-2 text-gradient transition-opacity duration-700 ${step >= 1 ? "opacity-100" : "opacity-0"}`}>
          {t("opening_line1", lang)}
        </h1>
        <p className={`body-2 mt-4 text-muted transition-opacity duration-700 ${step >= 2 ? "opacity-100" : "opacity-0"}`}>
          {t("opening_line2", lang)}
        </p>

        <dl
          className={`mx-auto mt-8 grid max-w-md grid-cols-2 gap-3 transition-opacity duration-700 ${step >= 4 ? "opacity-100" : "opacity-0"}`}
        >
          {rows.map((row) => (
            <div key={row.label} className="rounded-xl border border-line bg-abyss/80 px-3 py-2 text-left">
              <dt className="caption-5 text-dim">{row.label}</dt>
              <dd className="title-1 mt-1 text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-9 flex flex-col items-center gap-3">
          <Button size="lg" onClick={onDone} className="w-full sm:w-auto">
            <Lightning size={18} weight="fill" aria-hidden="true" />
            {t("begin", lang)}
          </Button>
          <button type="button" onClick={onDone} className="text-sm text-dim underline decoration-line underline-offset-4 hover:text-muted">
            {t("skip", lang)}
          </button>
        </div>
      </div>
    </div>
  );
}
