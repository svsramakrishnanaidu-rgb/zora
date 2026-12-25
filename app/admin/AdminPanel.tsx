"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Database, Flag, Gauge, ShieldCheck, Users, Warning } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { Badge, Button, Panel, Select } from "@/frontend/components/ui";
import { ADMIN_FLAGS, type Role } from "@/backend/admin/index";

type Overview = {
  counts: { users: number; xp: number; rooms: number; threads: number; openReports: number; certificates: number };
  database: { reachable: boolean; latencyMs: number };
  flags: { key: string; enabled: boolean; description: string }[];
  audit: { id: string; action: string; actorId: string | null; target: string | null; at: string }[];
  ai: { configured: boolean; providers: { id: string; label: string; configured: boolean; health: string }[]; languages: number; localModels: number; budget: unknown };
};
type UserRow = { id: string; email: string; name: string; role: string; createdAt: string; xp: number; certificates: number };
type Report = { id: string; targetType: string; targetId: string; reason: string; status: string; createdAt: string };
type DBHealth = { reachable: boolean; latencyMs: number; tables: string[]; profiles: number; backup: { supported: boolean; note: string } };
type CapstoneRow = { id: string; title: string; userId: string; repoUrl: string | null; status: string; updatedAt: string; stack?: { notes?: string; review?: { decision?: string; feedback?: string } } | null };

export default function AdminPage() {
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [health, setHealth] = useState<DBHealth | null>(null);
  const [capstones, setCapstones] = useState<CapstoneRow[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<"system" | "users" | "moderation" | "flags" | "health" | "capstones">("system");

  const load = useCallback(async (section: string) => {
    setError(null);
    const response = await fetch(`/api/admin?section=${section}`);
    if (response.status === 401) { setError("Sign in with an admin account."); return; }
    if (response.status === 403) { setError("Your account does not have the admin role."); return; }
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown> & { message?: string };
    if (!response.ok) { setError(data.message ?? "The admin request failed."); return; }
    if (section === "overview") setOverview(data as unknown as Overview);
    if (section === "users") setUsers((data.users as UserRow[]) ?? []);
    if (section === "moderation") setReports((data.reports as Report[]) ?? []);
    if (section === "health") setHealth(data.database as unknown as DBHealth);
  }, []);

  const loadCapstones = useCallback(async () => {
    setError(null);
    const response = await fetch("/api/curriculum/evidence/review");
    if (response.status === 401) { setError("Sign in with a reviewer account."); return; }
    if (response.status === 403) { setError("Your account does not have the mentor or admin role."); return; }
    const data = (await response.json().catch(() => ({}))) as { submissions?: CapstoneRow[]; message?: string };
    if (!response.ok) { setError(data.message ?? "The review list could not load."); return; }
    setCapstones(data.submissions ?? []);
  }, []);

  const review = async (id: string, decision: "approved" | "rejected" | "revision_required") => {
    setNotice(null);
    const response = await fetch("/api/curriculum/evidence/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, decision }) });
    const data = (await response.json().catch(() => ({}))) as { message?: string };
    setNotice(response.ok ? data.message ?? "Saved." : data.message ?? "The review failed.");
    await loadCapstones();
  };

  useEffect(() => { void load("overview"); }, [load]);
  useEffect(() => {
    if (tab === "users") void load("users");
    if (tab === "moderation") void load("moderation");
    if (tab === "health") void load("health");
    if (tab === "flags") void load("overview");
    if (tab === "capstones") void loadCapstones();
  }, [tab, load, loadCapstones]);

  const post = async (payload: Record<string, unknown>) => {
    setNotice(null);
    const response = await fetch("/api/admin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const data = (await response.json().catch(() => ({}))) as { message?: string };
    setNotice(response.ok ? "Saved." : data.message ?? "The action failed.");
    await load("overview");
    if (tab === "users") await load("users");
    if (tab === "moderation") await load("moderation");
  };

  const flags = overview?.flags?.length ? overview.flags : ADMIN_FLAGS.map((flag) => ({ ...flag }));

  return (
    <AppShell wide>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-4 tracking-[0.14em] text-gold uppercase">Administration</p>
          <h1 className="heading-4 mt-1">System control</h1>
          <p className="body-6 mt-1 max-w-[680px] text-muted">
            Personal rows are never cached and admin pages are set to noindex. Role changes and flags are written to the audit log.
          </p>
        </div>
        <Badge tone="neutral"><ShieldCheck size={12} aria-hidden="true" /> admin only</Badge>
      </div>

      {error ? (
        <Panel className="mt-3 p-4">
          <p className="title-4">Access is closed</p>
          <p className="caption-2 mt-1 text-muted">{error}</p>
          <p className="caption-5 mt-1 text-dim">Set a user role to admin in the database, then sign in. This build has no self-service admin promotion.</p>
        </Panel>
      ) : null}

      {!error ? (
        <>
          <div className="mt-3 flex flex-wrap gap-1">
            {([
              { id: "system", label: "System" },
              { id: "users", label: "Users" },
              { id: "moderation", label: "Moderation" },
              { id: "flags", label: "Feature flags" },
              { id: "health", label: "Database" },
              { id: "capstones", label: "Capstones" },
            ] as const).map((item) => (
              <button key={item.id} type="button" onClick={() => setTab(item.id)} aria-pressed={tab === item.id} className={`rounded-lg border px-2.5 py-1.5 text-sm ${tab === item.id ? "border-cyan bg-panel-2 text-ink" : "border-line-soft text-muted"}`}>
                {item.label}
              </button>
            ))}
          </div>
          {notice ? <p className="caption-3 mt-2 rounded border border-line-soft bg-abyss p-2 text-gold">{notice}</p> : null}

          {tab === "system" ? (
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <Panel className="p-4">
                <p className="caption-4 flex items-center gap-1 tracking-[0.14em] text-dim uppercase"><Gauge size={12} aria-hidden="true" /> Counts</p>
                {overview ? (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {Object.entries(overview.counts).map(([key, value]) => (
                      <div key={key}><p className="title-3">{String(value)}</p><p className="caption-5 text-dim">{key}</p></div>
                    ))}
                  </div>
                ) : <p className="caption-2 mt-1 text-dim">Loading…</p>}
                <p className="caption-5 mt-2 text-dim">Database reachable: {overview?.database.reachable ? "yes" : "unknown"} · {overview?.database.latencyMs ?? "—"} ms</p>
              </Panel>
              <Panel className="p-4">
                <p className="caption-4 flex items-center gap-1 tracking-[0.14em] text-dim uppercase"><Flag size={12} aria-hidden="true" /> AI providers</p>
                <ul className="mt-2 space-y-1">
                  {(overview?.ai.providers ?? []).map((provider) => (
                    <li key={provider.id} className="flex items-center justify-between text-sm">
                      <span className="text-muted">{provider.label}</span>
                      <span className="flex items-center gap-1.5">
                        <Badge tone={provider.configured ? "mint" : "neutral"}>{provider.configured ? "key set" : "no key"}</Badge>
                        <span className="caption-5 text-dim">{provider.health}</span>
                      </span>
                    </li>
                  ))}
                  {!overview ? <li className="caption-2 text-dim">Loading…</li> : null}
                </ul>
                <p className="caption-5 mt-2 text-dim">Budget: {overview ? JSON.stringify(overview.ai.budget) : "—"}. Spend is enforced by Professor Zora, not shown as money here.</p>
              </Panel>
              <Panel className="p-4 lg:col-span-2">
                <p className="caption-4 tracking-[0.14em] text-dim uppercase">Recent audit rows</p>
                <ul className="mt-1 space-y-0.5">
                  {(overview?.audit ?? []).map((row) => (
                    <li key={row.id} className="caption-3 flex justify-between gap-2 text-muted">
                      <span>{row.action} → {row.target ?? row.actorId ?? "—"}</span>
                      <span className="text-dim">{new Date(row.at).toLocaleString()}</span>
                    </li>
                  ))}
                  {(overview?.audit ?? []).length === 0 ? <li className="caption-5 text-dim">No audit rows yet.</li> : null}
                </ul>
              </Panel>
              <Panel className="p-4 lg:col-span-2">
                <p className="caption-4 tracking-[0.14em] text-dim uppercase">Not in this build</p>
                <ul className="caption-5 mt-1 grid gap-1 text-dim sm:grid-cols-2">
                  <li>• Curriculum and lesson editing: content lives in TypeScript files, not a database editor.</li>
                  <li>• Test case editing: hidden tests are code, not rows.</li>
                  <li>• Spending limits: Professor Zora env budget only, no billing dashboard.</li>
                  <li>• Backups: database provider snapshots, no scheduler in the app.</li>
                </ul>
              </Panel>
            </div>
          ) : null}

          {tab === "users" ? (
            <Panel className="mt-3 overflow-x-auto p-3">
              <table className="w-full text-left text-sm">
                <thead><tr className="caption-5 text-dim"><th className="py-1">Name</th><th>Email</th><th>Role</th><th>XP</th><th>Certs</th><th>Change</th></tr></thead>
                <tbody>
                  {(users ?? []).map((user) => (
                    <tr key={user.id} className="border-t border-line-soft">
                      <td className="py-1.5 text-ink">{user.name}</td>
                      <td className="text-muted">{user.email}</td>
                      <td><Badge tone={user.role === "admin" ? "gold" : "neutral"}>{user.role}</Badge></td>
                      <td className="text-muted">{user.xp}</td>
                      <td className="text-muted">{user.certificates}</td>
                      <td>
                        <Select aria-label={`Role for ${user.name}`} value={user.role} onChange={(event) => void post({ action: "role", targetId: user.id, role: event.target.value as Role })}>
                          <option value="learner">learner</option>
                          <option value="mentor">mentor</option>
                          <option value="admin">admin</option>
                        </Select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {users === null ? <p className="caption-2 mt-2 text-dim">Loading users…</p> : null}
              {users !== null && users.length === 0 ? <p className="caption-2 mt-2 text-dim">No users.</p> : null}
            </Panel>
          ) : null}

          {tab === "moderation" ? (
            <Panel className="mt-3 p-3">
              <p className="caption-4 flex items-center gap-1 tracking-[0.14em] text-dim uppercase"><Warning size={12} aria-hidden="true" /> Reports</p>
              {reports === null ? <p className="caption-2 mt-1 text-dim">Loading…</p> : null}
              {reports?.length === 0 ? <p className="caption-2 mt-1 text-dim">No report is open.</p> : null}
              <ul className="mt-2 space-y-1.5">
                {(reports ?? []).map((report) => (
                  <li key={report.id} className="rounded border border-line-soft bg-abyss p-2">
                    <p className="caption-3 text-ink">{report.targetType} {report.targetId}</p>
                    <p className="caption-5 text-muted">{report.reason}</p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <Badge tone={report.status === "open" ? "gold" : "neutral"}>{report.status}</Badge>
                      <Button size="sm" variant="secondary" onClick={() => post({ action: "resolve", reportId: report.id, status: "resolved" })}>Resolve</Button>
                      <Button size="sm" variant="ghost" onClick={() => post({ action: "resolve", reportId: report.id, status: "dismissed" })}>Dismiss</Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {tab === "flags" ? (
            <Panel className="mt-3 p-3">
              <p className="caption-4 tracking-[0.14em] text-dim uppercase">Feature flags</p>
              <p className="caption-5 mt-0.5 text-dim">Flags are stored in the database and written to the audit log. Pages do not read every flag yet.</p>
              <ul className="mt-2 space-y-1">
                {flags.map((flag) => (
                  <li key={flag.key} className="flex items-center justify-between gap-2 rounded border border-line-soft bg-abyss px-2 py-1.5">
                    <span><span className="caption-3 block text-ink">{flag.key}</span><span className="caption-5 block text-dim">{flag.description}</span></span>
                    <input type="checkbox" checked={flag.enabled} onChange={(event) => void post({ action: "flag", key: flag.key, enabled: event.target.checked })} aria-label={`Toggle ${flag.key}`} />
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {tab === "capstones" ? (
            <Panel className="mt-3 p-3">
              <p className="caption-4 tracking-[0.14em] text-dim uppercase">Capstone submissions</p>
              <p className="caption-5 mt-0.5 text-dim">Approve, reject or request a revision. A reviewer cannot decide their own submission. Approval completes the task on the learner account once.</p>
              {capstones === null ? <p className="caption-2 mt-2 text-dim">Loading…</p> : null}
              {capstones?.length === 0 ? <p className="caption-2 mt-2 text-dim">No pending capstone submissions.</p> : null}
              <ul className="mt-2 space-y-2">
                {(capstones ?? []).map((item) => (
                  <li key={item.id} className="rounded border border-line-soft bg-abyss p-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="caption-3 text-ink">{item.title}</span>
                      <Badge tone={item.status === "approved" ? "mint" : item.status === "pending" ? "gold" : "neutral"}>{item.status}</Badge>
                    </div>
                    {item.repoUrl ? <p className="caption-5 mt-1 break-all text-cyan">{item.repoUrl}</p> : null}
                    {item.stack?.notes ? <p className="caption-5 mt-1 text-muted">{item.stack.notes}</p> : null}
                    <p className="caption-5 mt-1 text-dim">Learner {item.userId.slice(0, 8)} · updated {new Date(item.updatedAt).toLocaleString()}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Button size="sm" variant="gold" onClick={() => void review(item.id, "approved")}>Approve</Button>
                      <Button size="sm" variant="secondary" onClick={() => void review(item.id, "revision_required")}>Request revision</Button>
                      <Button size="sm" variant="ghost" onClick={() => void review(item.id, "rejected")}>Reject</Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {tab === "health" ? (
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <Panel className="p-4">
                <p className="caption-4 flex items-center gap-1 tracking-[0.14em] text-dim uppercase"><Database size={12} aria-hidden="true" /> Database</p>
                {health ? (
                  <>
                    <p className="caption-2 mt-1 text-muted">Reachable in {health.latencyMs} ms · {health.profiles} profile(s)</p>
                    <p className="caption-5 mt-1 text-dim">{health.tables.length} tables: {health.tables.slice(0, 14).join(", ")}{health.tables.length > 14 ? "…" : ""}</p>
                  </>
                ) : <p className="caption-2 mt-1 text-dim">Loading…</p>}
              </Panel>
              <Panel className="p-4">
                <p className="caption-4 tracking-[0.14em] text-dim uppercase">Backup</p>
                <p className="caption-2 mt-1 text-muted">{health?.backup.note ?? "No backup scheduler in the app."}</p>
                <Link href="/admin" className="caption-5 mt-1 inline-block text-cyan hover:underline">Backup steps are in docs/backup-recovery.md</Link>
              </Panel>
            </div>
          ) : null}

          <p className="caption-5 mt-3 flex items-center gap-1 text-dim"><Users size={11} aria-hidden="true" /> Role changes are audited. Admin pages are noindex and no-store.</p>
        </>
      ) : null}
    </AppShell>
  );
}
