import Link from "next/link";
import { AppShell } from "@/frontend/components/AppShell";
import { Button, Panel } from "@/frontend/components/ui";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <AppShell>
      <Panel className="p-5">
        <p className="caption-4 tracking-[0.14em] text-gold uppercase">Offline</p>
        <h1 className="heading-4 mt-1">The network is not here</h1>
        <p className="body-6 mt-1 max-w-[560px] text-muted">
          Pages you visited before are kept by the service worker. Drafts and quest progress are stored on this device. AI help, multiplayer and account actions need the network.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Link href="/dashboard"><Button size="sm">Try dashboard</Button></Link>
          <Link href="/quests"><Button size="sm" variant="secondary">Quest map</Button></Link>
          <Link href="/planner"><Button size="sm" variant="ghost">Revision and notes</Button></Link>
        </div>
      </Panel>
    </AppShell>
  );
}
