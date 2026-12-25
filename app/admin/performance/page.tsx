import type { Metadata } from "next";
import Link from "next/link";
import { currentSession } from "@/backend/auth/session";
import { AppShell } from "@/frontend/components/AppShell";
import { Button, Panel } from "@/frontend/components/ui";
import { PerformanceDashboard } from "@/frontend/components/admin/PerformanceDashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "System performance",
  robots: { index: false, follow: false },
};

export default async function AdminPerformancePage() {
  const user = await currentSession();

  if (!user) {
    return (
      <AppShell>
        <Panel className="p-4">
          <h1 className="heading-4">System performance</h1>
          <p className="caption-2 mt-1 text-muted">Sign in with an admin account to read server metrics.</p>
          <Link href="/login" className="mt-2 inline-block"><Button size="sm">Sign in</Button></Link>
        </Panel>
      </AppShell>
    );
  }

  if (user.role !== "admin") {
    return (
      <AppShell>
        <Panel className="p-4">
          <h1 className="heading-4">System performance</h1>
          <p className="caption-2 mt-1 text-muted">This page needs the admin role. Infrastructure data is not shown to other accounts.</p>
          <Link href="/dashboard" className="mt-2 inline-block"><Button size="sm" variant="secondary">Back to dashboard</Button></Link>
        </Panel>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <p className="caption-4 tracking-[0.14em] text-gold uppercase">Administration</p>
          <h1 className="heading-3 mt-1">System performance</h1>
          <p className="body-6 mt-1 max-w-[640px] text-muted">
            Live samples from this server process, plus the last route audit from this machine. A restart clears the sample rings.
          </p>
        </div>
        <Link href="/admin" className="ml-auto"><Button size="sm" variant="secondary">Administration</Button></Link>
      </div>
      <div className="mt-3">
        <PerformanceDashboard />
      </div>
    </AppShell>
  );
}
