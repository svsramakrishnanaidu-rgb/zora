"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, DoorOpen, Users } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { Badge, Button, Input, Panel, Textarea } from "@/frontend/components/ui";

type Guild = { id: string; name: string; tag: string; description: string; members: number; createdAt: string };
type Detail = { guild: Guild; members: { userId: string; role: string; name: string; xp: number }[] };

export default function GuildsPage() {
  const [guilds, setGuilds] = useState<Guild[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/guilds");
      const data = (await response.json().catch(() => ({}))) as { guilds?: Guild[] };
      setGuilds(data.guilds ?? []);
    } catch {
      setStatus("Guilds are offline.");
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    const response = await fetch(`/api/guilds/${id}`);
    const data = (await response.json().catch(() => ({}))) as Detail;
    if (response.ok) setDetail(data);
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (open) void loadDetail(open); }, [open, loadDetail]);

  const create = async () => {
    setStatus(null);
    const response = await fetch("/api/guilds", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, tag, description }) });
    const data = (await response.json().catch(() => ({}))) as { message?: string };
    if (!response.ok) { setStatus(data.message ?? "Guild not created. Sign in first."); return; }
    setName(""); setTag(""); setDescription("");
    await load();
  };

  const join = async (id: string) => {
    setStatus(null);
    const response = await fetch(`/api/guilds/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "join" }) });
    const data = (await response.json().catch(() => ({}))) as { message?: string };
    if (!response.ok) setStatus(data.message ?? "Could not join.");
    await load();
    await loadDetail(id);
  };

  return (
    <AppShell wide>
      <div>
        <p className="caption-4 tracking-[0.14em] text-violet uppercase">Guilds</p>
        <h1 className="heading-4 mt-1">Build a team that reviews its own work</h1>
        <p className="body-6 mt-1 max-w-[640px] text-muted">Guild rankings use server-recorded XP only. A guild is a team, not a shortcut to rewards.</p>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-2">
          {guilds.length === 0 ? <p className="caption-2 text-dim">No guild yet.</p> : null}
          {guilds.map((guild) => (
            <Panel key={guild.id} className="p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="title-4">{guild.name} <span className="caption-4 text-dim">[{guild.tag}]</span></p>
                  <p className="caption-3 text-muted">{guild.description || "No description."}</p>
                  <p className="caption-5 text-dim"><Users size={10} className="inline" aria-hidden="true" /> {guild.members} member(s)</p>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => setOpen(open === guild.id ? null : guild.id)}>Roster</Button>
                  <Button size="sm" variant="secondary" onClick={() => join(guild.id)}>Join</Button>
                </div>
              </div>
              {open === guild.id && detail ? (
                <div className="mt-2 rounded-lg border border-line-soft bg-abyss p-2">
                  <p className="caption-5 text-dim">Members · server XP</p>
                  <ul className="mt-1 space-y-0.5">
                    {detail.members.map((member) => (
                      <li key={member.userId} className="flex items-center justify-between text-sm">
                        <span className="text-muted">{member.name} <span className="caption-5 text-dim">{member.role}</span></span>
                        <span className="text-cyan">{member.xp} XP</span>
                      </li>
                    ))}
                  </ul>
                  <p className="caption-5 mt-1 text-dim">Guild challenges are the same quests and boss battles, played as a team. Nothing extra is generated.</p>
                </div>
              ) : null}
            </Panel>
          ))}
        </div>

        <Panel className="p-4">
          <p className="caption-4 flex items-center gap-1 tracking-[0.14em] text-dim uppercase"><DoorOpen size={12} aria-hidden="true" /> Create guild</p>
          <div className="mt-2 space-y-2">
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Guild name" aria-label="Guild name" />
            <Input value={tag} onChange={(event) => setTag(event.target.value.toUpperCase())} placeholder="TAG (2-6)" maxLength={6} aria-label="Guild tag" />
            <Textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What does your guild build and review?" aria-label="Guild description" />
            <Button size="sm" onClick={create}>Create guild</Button>
            {status ? <p className="caption-3 rounded border border-line-soft bg-abyss p-2 text-gold">{status}</p> : null}
          </div>
          <div className="mt-3">
            <p className="caption-4 text-dim">Guild roles</p>
            <ul className="caption-5 mt-1 space-y-0.5 text-dim">
              <li>Owner: created the guild.</li>
              <li>Member: joined and can play guild challenges.</li>
              <li>Roles do not change rewards, so there is no advantage to take.</li>
            </ul>
            <ArrowRight size={14} className="mt-2 text-cyan" aria-hidden="true" />
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
