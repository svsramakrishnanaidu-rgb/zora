import Link from "next/link";
import { AppShell } from "@/frontend/components/AppShell";
import { Badge, Panel } from "@/frontend/components/ui";
import { ReportUserButton } from "@/frontend/components/moderation/ReportUserButton";

export const dynamic = "force-dynamic";

export default async function DeveloperPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let profile: { name: string; slug: string; content: unknown; updatedAt: Date } | null = null;
  let unavailable = false;
  try {
    const { publicProfileBySlug } = await import("@/backend/company/server");
    profile = await publicProfileBySlug(slug);
  } catch {
    unavailable = true;
  }
  const content = (profile?.content ?? {}) as { passport?: { label: string; value: number }[]; resume?: string };

  return (
    <AppShell>
      <p className="caption-4 tracking-[0.14em] text-cyan uppercase">Public developer profile</p>
      <h1 className="heading-4 mt-1">{profile?.name ?? "Profile not available"}</h1>
      <p className="caption-2 mt-1 text-muted">The learner published this page on purpose. No other personal detail is shown.</p>

      {unavailable ? (
        <Panel className="mt-3 p-4">
          <Badge tone="crimson">offline</Badge>
          <p className="caption-2 mt-2 text-muted">The record store is offline. No profile content is invented.</p>
        </Panel>
      ) : profile ? (
        <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_1.4fr]">
          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Verified evidence</p>
            <ul className="mt-2 space-y-1">
              {(content.passport ?? []).map((row) => (
                <li key={row.label} className="flex justify-between border-b border-line-soft pb-1 text-sm last:border-0">
                  <span className="text-muted">{row.label}</span>
                  <span className="text-ink">{row.value}</span>
                </li>
              ))}
              {(content.passport ?? []).length === 0 ? <li className="caption-3 text-dim">No evidence rows were saved.</li> : null}
            </ul>
          </Panel>
          <Panel className="p-4">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Resume</p>
            <pre className="mt-1 whitespace-pre-wrap font-mono text-[11px] text-muted">{content.resume ?? "No resume text."}</pre>
          </Panel>
        </div>
      ) : (
        <Panel className="mt-3 p-4">
          <Badge tone="crimson">hidden</Badge>
          <p className="title-4 mt-1">This profile is private or unknown</p>
          <p className="caption-2 mt-1 text-muted">The learner can unpublish at any time. Nothing is kept public without permission.</p>
        </Panel>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Link href="/career" className="caption-3 text-cyan hover:underline">Career centre</Link>
        <Link href="/dashboard" className="caption-3 text-cyan hover:underline">Dashboard</Link>
        {profile ? <ReportUserButton targetSlug={slug} targetName={profile.name} /> : null}
      </div>
    </AppShell>
  );
}
