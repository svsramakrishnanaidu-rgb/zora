import Link from "next/link";
import { AppShell } from "@/frontend/components/AppShell";
import { Badge, Button, Panel } from "@/frontend/components/ui";

export const dynamic = "force-dynamic";

export default async function VerifyPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  let certificate: { code: string; title: string; subject: string; issuedAt: Date; evidence: unknown; name: string } | null = null;
  let unavailable = false;
  try {
    const { verifyCertificate } = await import("@/backend/company/server");
    certificate = await verifyCertificate(code);
  } catch {
    unavailable = true;
  }

  return (
    <AppShell>
      <p className="caption-4 tracking-[0.14em] text-gold uppercase">Certificate check</p>
      <h1 className="heading-4 mt-1">Code {code.toUpperCase()}</h1>
      <p className="caption-2 mt-1 text-muted">Anyone can check this page. It shows the stored evidence, not a promise.</p>

      {unavailable ? (
        <Panel className="mt-3 p-4">
          <p className="title-4">The record store is offline</p>
          <p className="caption-2 mt-1 text-muted">A database is needed to check a code. No result is invented.</p>
        </Panel>
      ) : certificate ? (
        <Panel className="mt-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="mint">valid</Badge>
            <p className="title-3">{certificate.title}</p>
          </div>
          <p className="caption-3 mt-1 text-muted">{certificate.subject}</p>
          <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
            <div><dt className="caption-5 text-dim">Learner</dt><dd className="text-ink">{certificate.name}</dd></div>
            <div><dt className="caption-5 text-dim">Issued</dt><dd className="text-ink">{new Date(certificate.issuedAt).toLocaleDateString()}</dd></div>
            <div><dt className="caption-5 text-dim">Rule met</dt><dd className="text-ink">{String((certificate.evidence as { rule?: string }).rule ?? "evidence checked")}</dd></div>
            <div><dt className="caption-5 text-dim">Evidence</dt><dd className="text-ink">{String((certificate.evidence as { wins?: number }).wins ?? 0)} quests · {String((certificate.evidence as { xp?: number }).xp ?? 0)} XP · {String((certificate.evidence as { interviews?: number }).interviews ?? 0)} interviews</dd></div>
          </dl>
          <p className="caption-5 mt-2 text-dim">
            This is a CodeQuest practice record. It is not an accredited qualification and does not claim employment.
          </p>
        </Panel>
      ) : (
        <Panel className="mt-3 p-4">
          <Badge tone="crimson">not found</Badge>
          <p className="title-4 mt-1">No valid certificate matches this code</p>
          <p className="caption-2 mt-1 text-muted">Check the letters and digits. A revoked code also returns no result.</p>
        </Panel>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Link href="/career"><Button size="sm" variant="secondary">Career centre</Button></Link>
        <Link href="/dashboard"><Button size="sm" variant="ghost">Dashboard</Button></Link>
      </div>
    </AppShell>
  );
}
