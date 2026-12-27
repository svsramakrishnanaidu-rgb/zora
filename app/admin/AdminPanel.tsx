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
type ModUser = { id: string; email: string; name: string; role: string; createdAt: string; xp: number; moderationStatus: string; warningCount: number; riskScore: number; suspendedAt: string | null; suspensionReason: string | null; openReports: number };
type ModEvent = { id: string; userId: string | null; email: string | null; name: string | null; kind: string; severity: string; weight: number; signals: unknown; path: string | null; createdAt: string };
type ModReport = { id: string; status: string; category: string | null; severity: string; verified: boolean; description: string | null; evidence: unknown; reason: string; createdAt: string; resolutionNote: string | null; targetUserId: string | null; targetEmail: string | null; targetName: string | null; reporterEmail: string | null; reporterName: string | null };
type ModWarning = { id: string; userId: string; email: string | null; name: string | null; strikeNumber: number; severity: string; reason: string; status: string; createdAt: string; revokeReason: string | null; issuedByEmail: string | null };
type ModSuspension = { id: string; userId: string; email: string | null; name: string | null; category: string; reason: string; source: string; status: string; startsAt: string; liftedAt: string | null; liftReason: string | null; suspendedByEmail: string | null };
type ModAppeal = { id: string; userId: string; email: string | null; name: string | null; explanation: string; evidence: unknown; status: string; decisionNote: string | null; createdAt: string; reviewedByEmail: string | null; suspensionReason: string | null };
type ModAudit = { id: string; action: string; reason: string; createdAt: string; adminEmail: string | null; targetEmail: string | null; previousState: unknown; newState: unknown };
type ModerationCenter = { counts: Record<string, number>; users: ModUser[]; events: ModEvent[]; reports: ModReport[]; warnings: ModWarning[]; suspensions: ModSuspension[]; appeals: ModAppeal[]; audit: ModAudit[] };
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
  const [center, setCenter] = useState<ModerationCenter | null>(null);
  const [modSearch, setModSearch] = useState("");
  const [modReason, setModReason] = useState("");
  const [modSeverity, setModSeverity] = useState("warning");
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async (section: string, searchTerm?: string) => {
    setError(null);
    const query = section === "moderation" && searchTerm !== undefined ? `&search=${encodeURIComponent(searchTerm)}` : "";
    const response = await fetch(`/api/admin?section=${section}${query}`);
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown> & { message?: string; error?: string };
    if (response.status === 401) { setError("Sign in with an admin account."); return; }
    if (response.status === 403 && data.error !== "mfa_required") { setError("Your account does not have the admin role."); return; }
    if (!response.ok) { setError(data.message ?? "The admin request failed."); return; }
    if (section === "overview") setOverview(data as unknown as Overview);
    if (section === "users") setUsers((data.users as UserRow[]) ?? []);
    if (section === "moderation") {
      setCenter(data as unknown as ModerationCenter);
      setReports((data.reports as Report[]) ?? []);
    }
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

  const moderationAction = async (payload: Record<string, unknown>, successText: string) => {
    setActionError(null);
    setNotice(null);
    if (modReason.trim().length < 3) {
      setActionError("Enter a reason of at least 3 characters in the reason box before you run a moderation action.");
      return;
    }
    const response = await fetch("/api/admin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...payload, reason: modReason.trim() }),
    });
    const data = (await response.json().catch(() => ({}))) as { message?: string };
    if (!response.ok) {
      setActionError(data.message ?? "The moderation action failed.");
      return;
    }
    setNotice(successText);
    setModReason("");
    await load("moderation", modSearch);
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
            <div className="mt-3 space-y-3">
              <Panel className="p-3">
                <p className="caption-4 flex items-center gap-1 tracking-[0.14em] text-dim uppercase"><Warning size={12} aria-hidden="true" /> Moderation controls</p>
                <p className="caption-5 mt-0.5 text-dim">
                  Every moderation action records your admin id, the reason, the timestamp and the previous and new account state in the moderation audit log. Reports never warn or suspend anyone by themselves.
                </p>
                <div className="mt-2 grid gap-2 md:grid-cols-4">
                  <label className="caption-5 text-dim">
                    Search users (email, name or id)
                    <input value={modSearch} onChange={(event) => setModSearch(event.target.value)} placeholder="learner@example.com" className="z-input mt-1 w-full rounded-lg px-2 py-1.5 text-sm" />
                  </label>
                  <label className="caption-5 text-dim">
                    Reason for the next action (required)
                    <input value={modReason} onChange={(event) => setModReason(event.target.value)} maxLength={500} placeholder="Evidence reviewed with admin" className="z-input mt-1 w-full rounded-lg px-2 py-1.5 text-sm" />
                  </label>
                  <label className="caption-5 text-dim">
                    Warning level
                    <Select value={modSeverity} onChange={(event) => setModSeverity(event.target.value)} className="mt-1 w-full">
                      <option value="warning">warning</option>
                      <option value="serious">serious</option>
                      <option value="final">final</option>
                      <option value="critical">critical (suspend at once)</option>
                    </Select>
                  </label>
                  <div className="flex items-end">
                    <Button size="sm" variant="secondary" onClick={() => void load("moderation", modSearch)}>Search</Button>
                  </div>
                </div>
                {center ? (
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
                    <span>Open reports: <strong className="text-ink">{center.counts.openReports ?? 0}</strong></span>
                    <span>Open appeals: <strong className="text-ink">{center.counts.openAppeals ?? 0}</strong></span>
                    <span>Active suspensions: <strong className="text-ink">{center.counts.activeSuspensions ?? 0}</strong></span>
                    <span>Active warnings: <strong className="text-ink">{center.counts.activeWarnings ?? 0}</strong></span>
                    <span>Signals (24h): <strong className="text-ink">{center.counts.signals24h ?? 0}</strong></span>
                  </div>
                ) : <p className="caption-2 mt-2 text-dim">Loading moderation data…</p>}
                {actionError ? <p className="caption-3 mt-2 rounded border border-[#FF647C]/45 bg-[#2a0d12] p-2 text-[#FFB3BF]" role="alert">{actionError}</p> : null}
              </Panel>

              <Panel className="p-3">
                <p className="caption-4 tracking-[0.14em] text-dim uppercase">Users, risk and moderation state</p>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead><tr className="caption-5 text-dim"><th className="py-1">User</th><th>State</th><th>Warnings</th><th>Risk</th><th>Open reports</th><th>Actions</th></tr></thead>
                    <tbody>
                      {(center?.users ?? []).map((row) => (
                        <tr key={row.id} className="border-t border-line-soft align-top">
                          <td className="py-1.5"><span className="block text-ink">{row.name}</span><span className="caption-5 text-muted">{row.email}</span><span className="caption-5 block text-dim">{row.id}</span></td>
                          <td><Badge tone={row.moderationStatus === "suspended" ? "crimson" : row.moderationStatus === "warned" ? "gold" : "mint"}>{row.moderationStatus}</Badge>{row.suspensionReason ? <span className="caption-5 mt-1 block max-w-[180px] text-dim">{row.suspensionReason}</span> : null}</td>
                          <td className="text-muted">{row.warningCount}</td>
                          <td className="text-muted">{row.riskScore}</td>
                          <td className="text-muted">{row.openReports}</td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              <Button size="sm" variant="gold" onClick={() => void moderationAction({ action: "warn", userId: row.id, severity: modSeverity }, `Warning issued to ${row.email}.`)}>Warn</Button>
                              {row.moderationStatus === "suspended" ? (
                                <Button size="sm" variant="secondary" onClick={() => void moderationAction({ action: "restore", userId: row.id }, `${row.email} was restored.`)}>Restore</Button>
                              ) : (
                                <Button size="sm" variant="danger" onClick={() => void moderationAction({ action: "suspend", userId: row.id, category: "manual" }, `${row.email} was suspended.`)}>Suspend</Button>
                              )}
                              <Button size="sm" variant="ghost" onClick={() => void moderationAction({ action: "warn.reset", userId: row.id }, `Warnings reset for ${row.email}.`)}>Reset warnings</Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {center && center.users.length === 0 ? <p className="caption-2 mt-2 text-dim">No user matches that search.</p> : null}
                </div>
              </Panel>

              <Panel className="p-3">
                <p className="caption-4 tracking-[0.14em] text-dim uppercase">User reports and evidence</p>
                {(center?.reports ?? []).length === 0 ? <p className="caption-2 mt-1 text-dim">No reports.</p> : null}
                <ul className="mt-2 space-y-1.5">
                  {(center?.reports ?? []).map((report) => (
                    <li key={report.id} className="rounded border border-line-soft bg-abyss p-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={report.status === "open" ? "gold" : report.status === "resolved" ? "mint" : "neutral"}>{report.status}</Badge>
                        <Badge tone={report.severity === "high" ? "crimson" : report.severity === "invalid" ? "neutral" : "violet"}>{report.category ?? "legacy"} · {report.severity}</Badge>
                        <span className="caption-5 text-dim">{new Date(report.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="caption-3 mt-1 text-ink">Target: {report.targetName ?? report.targetEmail ?? "—"} {report.targetEmail ? <span className="text-muted">({report.targetEmail})</span> : null}</p>
                      <p className="caption-5 text-muted">Reporter (confidential): {report.reporterName ?? "—"} {report.reporterEmail ?? ""}</p>
                      <p className="caption-3 mt-1 whitespace-pre-wrap text-muted">{report.description ?? report.reason}</p>
                      {report.evidence && Object.keys(report.evidence as Record<string, unknown>).length > 0 ? (
                        <p className="caption-5 mt-1 break-words text-dim">Evidence: {JSON.stringify(report.evidence)}</p>
                      ) : null}
                      {report.resolutionNote ? <p className="caption-5 mt-1 text-dim">Resolution note: {report.resolutionNote}</p> : null}
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => void moderationAction({ action: "report", reportId: report.id, status: "under_review" }, "Report marked under review.")}>Under review</Button>
                        <Button size="sm" variant="secondary" onClick={() => void moderationAction({ action: "report", reportId: report.id, status: "resolved" }, "Report resolved. Issue a warning separately if evidence confirms it.")}>Resolve</Button>
                        <Button size="sm" variant="ghost" onClick={() => void moderationAction({ action: "report", reportId: report.id, status: "dismissed" }, "Report dismissed as invalid.")}>Dismiss</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>

              <div className="grid gap-3 lg:grid-cols-2">
                <Panel className="p-3">
                  <p className="caption-4 tracking-[0.14em] text-dim uppercase">Warning history</p>
                  {(center?.warnings ?? []).length === 0 ? <p className="caption-2 mt-1 text-dim">No warnings.</p> : null}
                  <ul className="mt-2 max-h-96 space-y-1.5 overflow-y-auto pr-1">
                    {(center?.warnings ?? []).map((warning) => (
                      <li key={warning.id} className="rounded border border-line-soft bg-abyss p-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={warning.status === "revoked" ? "neutral" : warning.strikeNumber >= 3 ? "crimson" : "gold"}>strike {warning.strikeNumber} · {warning.severity}</Badge>
                          <span className="caption-3 text-ink">{warning.name ?? warning.email ?? warning.userId}</span>
                        </div>
                        <p className="caption-5 mt-1 text-muted">{warning.reason}</p>
                        <p className="caption-5 mt-1 text-dim">{new Date(warning.createdAt).toLocaleString()} · by {warning.issuedByEmail ?? "system"}{warning.revokeReason ? ` · revoked: ${warning.revokeReason}` : ""}</p>
                        {warning.status === "active" ? (
                          <Button className="mt-1" size="sm" variant="ghost" onClick={() => void moderationAction({ action: "warn.revoke", warningId: warning.id }, "Warning revoked.")}>Revoke warning</Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </Panel>

                <Panel className="p-3">
                  <p className="caption-4 tracking-[0.14em] text-dim uppercase">Suspensions</p>
                  {(center?.suspensions ?? []).length === 0 ? <p className="caption-2 mt-1 text-dim">No suspensions.</p> : null}
                  <ul className="mt-2 max-h-96 space-y-1.5 overflow-y-auto pr-1">
                    {(center?.suspensions ?? []).map((item) => (
                      <li key={item.id} className="rounded border border-line-soft bg-abyss p-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={item.status === "active" ? "crimson" : "neutral"}>{item.status}</Badge>
                          <span className="caption-3 text-ink">{item.name ?? item.email ?? item.userId}</span>
                        </div>
                        <p className="caption-5 mt-1 text-muted">{item.reason}</p>
                        <p className="caption-5 mt-1 text-dim">{item.source} · {new Date(item.startsAt).toLocaleString()} · by {item.suspendedByEmail ?? "system"}{item.liftReason ? ` · lifted: ${item.liftReason}` : ""}</p>
                      </li>
                    ))}
                  </ul>
                </Panel>

                <Panel className="p-3">
                  <p className="caption-4 tracking-[0.14em] text-dim uppercase">Appeals</p>
                  {(center?.appeals ?? []).length === 0 ? <p className="caption-2 mt-1 text-dim">No appeals.</p> : null}
                  <ul className="mt-2 max-h-96 space-y-1.5 overflow-y-auto pr-1">
                    {(center?.appeals ?? []).map((appeal) => (
                      <li key={appeal.id} className="rounded border border-line-soft bg-abyss p-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={appeal.status === "approved" ? "mint" : appeal.status === "rejected" ? "crimson" : "gold"}>{appeal.status}</Badge>
                          <span className="caption-3 text-ink">{appeal.name ?? appeal.email ?? appeal.userId}</span>
                          <span className="caption-5 text-dim">{new Date(appeal.createdAt).toLocaleString()}</span>
                        </div>
                        {appeal.suspensionReason ? <p className="caption-5 mt-1 text-dim">Suspension: {appeal.suspensionReason}</p> : null}
                        <p className="caption-3 mt-1 whitespace-pre-wrap text-muted">{appeal.explanation}</p>
                        {appeal.evidence && Object.keys(appeal.evidence as Record<string, unknown>).length > 0 ? <p className="caption-5 mt-1 break-words text-dim">Evidence: {JSON.stringify(appeal.evidence)}</p> : null}
                        {appeal.decisionNote ? <p className="caption-5 mt-1 text-dim">Decision note: {appeal.decisionNote} {appeal.reviewedByEmail ? `· ${appeal.reviewedByEmail}` : ""}</p> : null}
                        {appeal.status === "pending" || appeal.status === "under_review" ? (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {appeal.status === "pending" ? <Button size="sm" variant="secondary" onClick={() => void moderationAction({ action: "appeal", appealId: appeal.id, decision: "under_review" }, "Appeal marked under review.")}>Under review</Button> : null}
                            <Button size="sm" variant="gold" onClick={() => void moderationAction({ action: "appeal", appealId: appeal.id, decision: "approved" }, "Appeal approved and account restored.")}>Approve</Button>
                            <Button size="sm" variant="ghost" onClick={() => void moderationAction({ action: "appeal", appealId: appeal.id, decision: "rejected" }, "Appeal rejected.")}>Reject</Button>
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </Panel>

                <Panel className="p-3">
                  <p className="caption-4 tracking-[0.14em] text-dim uppercase">Suspicious activity and risk signals</p>
                  {(center?.events ?? []).length === 0 ? <p className="caption-2 mt-1 text-dim">No signals recorded.</p> : null}
                  <ul className="mt-2 max-h-96 space-y-1 overflow-y-auto pr-1">
                    {(center?.events ?? []).map((event) => (
                      <li key={event.id} className="border-b border-line-soft pb-1 text-xs last:border-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={event.severity === "critical" ? "crimson" : event.severity === "high" ? "gold" : "neutral"}>{event.severity}</Badge>
                          <span className="font-bold text-ink">{event.kind}</span>
                          <span className="text-dim">+{event.weight}</span>
                          <span className="text-muted">{event.name ?? event.email ?? "unknown user"}</span>
                          <span className="text-dim">{new Date(event.createdAt).toLocaleString()}</span>
                        </div>
                        <p className="mt-0.5 break-words text-[11px] text-dim">{event.path ?? ""} {event.signals ? JSON.stringify(event.signals).slice(0, 180) : ""}</p>
                      </li>
                    ))}
                  </ul>
                </Panel>
              </div>

              <Panel className="p-3">
                <p className="caption-4 tracking-[0.14em] text-dim uppercase">Moderation audit log</p>
                {(center?.audit ?? []).length === 0 ? <p className="caption-2 mt-1 text-dim">No moderation audit rows yet.</p> : null}
                <ul className="mt-2 max-h-96 space-y-1 overflow-y-auto pr-1">
                  {(center?.audit ?? []).map((row) => (
                    <li key={row.id} className="border-b border-line-soft pb-1 text-xs last:border-0">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="text-ink">{row.action} → {row.targetEmail ?? "—"} <span className="text-dim">by {row.adminEmail ?? "system"}</span></span>
                        <span className="text-dim">{new Date(row.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="break-words text-[11px] text-muted">reason: {row.reason || "—"}</p>
                      <p className="break-words text-[11px] text-dim">prev {JSON.stringify(row.previousState).slice(0, 100)} → new {JSON.stringify(row.newState).slice(0, 120)}</p>
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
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
