"use client";

import dynamic from "next/dynamic";
import { AppShell } from "@/frontend/components/AppShell";
import { Breadcrumbs } from "@/frontend/components/Breadcrumbs";
import { useProgress } from "@/frontend/components/ProgressProvider";

// The editor, its language modes and the AI panel load after the shell paints.
const IdeStudio = dynamic(() => import("@/frontend/components/studio/IdeStudio").then((mod) => mod.IdeStudio), {
  ssr: false,
  loading: () => <div className="h-[70vh] min-h-[420px] animate-pulse rounded-2xl border border-line bg-panel" aria-busy="true" aria-label="Loading the studio" />,
});

export default function StudioPage() {
  const { progress } = useProgress();

  return (
    <AppShell wide>
      <Breadcrumbs items={[{ label: "Coding studio" }]} />
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="heading-4">Coding studio</h1>
          <p className="body-6 mt-1 max-w-[640px] text-muted">
            Files, tabs and a real editor. JavaScript, Python, SQL and web previews run in this browser. TypeScript and compiled
            languages use the code service and say so when it is not connected.
          </p>
        </div>
        <p className="caption-5 text-dim">Editor size {progress.settings.editorFontSize}px · change it in settings</p>
      </div>
      <IdeStudio />
    </AppShell>
  );
}
