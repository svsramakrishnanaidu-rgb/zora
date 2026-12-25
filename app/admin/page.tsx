import type { Metadata } from "next";
import Link from "next/link";
import { currentSession } from "@/backend/auth/session";
import { AppShell } from "@/frontend/components/AppShell";
import { Button, Panel } from "@/frontend/components/ui";
import AdminPanel from "@/app/admin/AdminPanel";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Administration",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const user = await currentSession();

  if (!user) {
    return (
      <AppShell>
        <Panel className="p-4">
          <h1 className="heading-4">Administration</h1>
          <p className="caption-2 mt-1 text-muted">Sign in with an admin account to open the control page.</p>
          <Link href="/login" className="mt-2 inline-block"><Button size="sm">Sign in</Button></Link>
        </Panel>
      </AppShell>
    );
  }

  if (user.role !== "admin") {
    return (
      <AppShell>
        <Panel className="p-4">
          <h1 className="heading-4">Administration</h1>
          <p className="caption-2 mt-1 text-muted">This page needs the admin role. Your account does not have it, and the server refuses admin data for it.</p>
          <Link href="/dashboard" className="mt-2 inline-block"><Button size="sm" variant="secondary">Back to dashboard</Button></Link>
        </Panel>
      </AppShell>
    );
  }

  return <AdminPanel />;
}
