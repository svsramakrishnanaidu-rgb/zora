import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/frontend/components/AppShell";
import { Button, Panel } from "@/frontend/components/ui";
import { OfflineCenter } from "@/frontend/components/offline/OfflineCenter";

export const metadata: Metadata = {
  title: "Offline center",
  description: "Download lessons, read them offline, take offline quizzes and synchronise your progress when the network returns.",
};

export default function DownloadsPage() {
  return (
    <AppShell>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <p className="caption-4 tracking-[0.14em] text-gold uppercase">Offline</p>
          <h1 className="heading-3 mt-1">Offline center</h1>
          <p className="body-6 mt-1 max-w-[620px] text-muted">
            Download a reviewed lesson, read and practise it without a network, then synchronise. Downloads are kept per account on this device.
          </p>
        </div>
        <div className="ml-auto flex gap-1.5">
          <Link href="/settings/performance"><Button size="sm" variant="secondary">Performance settings</Button></Link>
          <Link href="/settings/memory"><Button size="sm" variant="ghost">Professor Zora memory</Button></Link>
        </div>
      </div>
      <div className="mt-3">
        <OfflineCenter />
      </div>
      <Panel className="mt-3 p-3">
        <p className="caption-2 text-dim">
          Offline completions never award competitive XP on their own. The server checks a queued lesson or quiz result before any progress counts, so a local edit cannot buy a rank.
        </p>
      </Panel>
    </AppShell>
  );
}
