"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Bell, DoorOpen, Users, WifiHigh, WifiSlash } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Input, Panel, SectionTitle, Select } from "@/frontend/components/ui";
import { Avatar } from "@/frontend/components/rpg/Art";
import { DEFAULT_NOTIFICATION_PREFS, DIFFICULTIES, MP_MODES, inQuietHours, type NotificationPrefs } from "@/backend/mp/index";

type RoomRow = { code: string; mode: string; difficulty: string; language: string; status: string; maxPlayers: number; players: number; host: string };

type Prefs = NotificationPrefs;

export default function LobbyPage() {
  const { progress, ready } = useProgress();
  const router = useRouter();
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [mode, setMode] = useState("duel");
  const [difficulty, setDifficulty] = useState("normal");
  const [language, setLanguage] = useState("javascript");
  const [visibility, setVisibility] = useState("public");
  const [joinCode, setJoinCode] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [online, setOnline] = useState(true);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_NOTIFICATION_PREFS);
  const [notices, setNotices] = useState<{ id: string; body: string; href: string | null; at: string }[]>([]);
  const [loaded, setLoaded] = useState(false);
  const searchTimer = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [roomRes, notificationRes] = await Promise.all([fetch("/api/mp/rooms"), fetch("/api/notifications")]);
      setOnline(true);
      const roomData = (await roomRes.json().catch(() => ({}))) as { rooms?: RoomRow[] };
      setRooms(roomData.rooms ?? []);
      if (notificationRes.ok) {
        const data = (await notificationRes.json().catch(() => ({}))) as { prefs?: Prefs; items?: { id: string; body: string; href: string | null; createdAt: string }[] };
        if (data.prefs) setPrefs({ ...DEFAULT_NOTIFICATION_PREFS, ...data.prefs });
        setNotices((data.items ?? []).map((item) => ({ id: item.id, body: item.body, href: item.href, at: item.createdAt })));
      }
      setLoaded(true);
    } catch {
      setOnline(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(load, 5000);
    return () => {
      window.clearInterval(timer);
      if (searchTimer.current) window.clearInterval(searchTimer.current);
    };
  }, [load]);

  const create = async () => {
    setStatus(null);
    const response = await fetch("/api/mp/rooms", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode, difficulty, language, visibility }),
    });
    const data = (await response.json().catch(() => ({}))) as { room?: { code: string }; message?: string };
    if (!response.ok || !data.room) {
      setStatus(data.message ?? "The room could not be created.");
      return;
    }
    router.push(`/match/${data.room.code}`);
  };

  const matchmake = async () => {
    setSearching(true);
    setStatus("Searching for an opponent. Keep this page open.");
    try {
      const response = await fetch("/api/mp/matchmake", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode, difficulty, language }),
      });
      const data = (await response.json().catch(() => ({}))) as { matched?: boolean; code?: string; message?: string };
      if (data.matched && data.code) router.push(`/match/${data.code}`);
      else setStatus(data.message ?? "No opponent yet. Press search again.");
    } catch {
      setStatus("The server could not be reached.");
    } finally {
      setSearching(false);
    }
  };

  const savePrefs = async (next: Prefs) => {
    setPrefs(next);
    await fetch("/api/notifications", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ prefs: next }) });
  };

  if (!ready) return <AppShell wide><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell wide>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-4 tracking-[0.14em] text-cyan uppercase">Multiplayer lobby</p>
          <h1 className="heading-4 mt-1">Play, race and build with other learners</h1>
          <p className="body-6 mt-1 max-w-[680px] text-muted">
            Matches are server-timed and server-scored. You need an account to play; signing in also stores rewards on the server.
          </p>
        </div>
        <Badge tone={online ? "mint" : "crimson"}>{online ? <WifiHigh size={12} aria-hidden="true" /> : <WifiSlash size={12} aria-hidden="true" />} {online ? "server online" : "server offline"}</Badge>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_1.4fr]">
        <Panel className="p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Find a match</p>
          <div className="mt-2 space-y-2">
            <label className="caption-5 block text-dim" htmlFor="mode">Mode</label>
            <Select id="mode" className="w-full" value={mode} onChange={(event) => setMode(event.target.value)}>
              {MP_MODES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </Select>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="caption-5 block text-dim" htmlFor="difficulty">Difficulty</label>
                <Select id="difficulty" className="w-full" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
                  {DIFFICULTIES.map((item) => <option key={item} value={item}>{item}</option>)}
                </Select>
              </div>
              <div>
                <label className="caption-5 block text-dim" htmlFor="language">Language</label>
                <Select id="language" className="w-full" value={language} onChange={(event) => setLanguage(event.target.value)}>
                  {["javascript", "python", "html", "css"].map((item) => <option key={item} value={item}>{item}</option>)}
                </Select>
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={matchmake} disabled={searching}><Users size={13} aria-hidden="true" /> {searching ? "Searching" : "Quick match"}</Button>
              <Button size="sm" variant="secondary" onClick={create}><DoorOpen size={13} aria-hidden="true" /> Create room</Button>
            </div>
            <Select className="w-full" value={visibility} onChange={(event) => setVisibility(event.target.value)} aria-label="Room visibility">
              <option value="public">Public room</option>
              <option value="private">Private room (code only)</option>
            </Select>
            <div className="flex gap-1.5">
              <Input value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase())} placeholder="Room code" maxLength={6} aria-label="Room code" />
              <Button size="sm" variant="secondary" onClick={() => joinCode.length === 6 && router.push(`/match/${joinCode}`)}>Join</Button>
            </div>
            {status ? <p className="caption-3 rounded border border-line-soft bg-abyss p-2 text-muted">{status}</p> : null}
          </div>
          <p className="caption-5 mt-2 text-dim">Current mode: {MP_MODES.find((item) => item.id === mode)?.detail}</p>
        </Panel>

        <Panel className="p-4">
          <div className="flex items-center justify-between">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Open rooms</p>
            <Badge tone="neutral">{rooms.length}</Badge>
          </div>
          {!loaded ? <p className="caption-2 mt-2 text-dim">Loading rooms…</p> : null}
          {loaded && rooms.length === 0 ? <p className="caption-2 mt-2 text-dim">No public room yet. Create one, or use a private code.</p> : null}
          <ul className="mt-2 space-y-1.5">
            {rooms.map((room) => (
              <li key={room.code} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line-soft bg-abyss p-2">
                <div>
                  <p className="body-6 text-ink">{room.host} · {room.code}</p>
                  <p className="caption-5 text-dim">{room.mode} · {room.difficulty} · {room.language} · {room.players}/{room.maxPlayers}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge tone={room.status === "live" ? "gold" : "mint"}>{room.status}</Badge>
                  <Button size="sm" variant="ghost" onClick={() => router.push(`/match/${room.code}`)}>Open <ArrowRight size={11} aria-hidden="true" /></Button>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <Panel className="p-4">
          <p className="caption-4 tracking-[0.14em] text-dim uppercase">Notifications</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {([
              { key: "matchInvites", label: "Match invites" },
              { key: "guildActivity", label: "Guild activity" },
              { key: "forumReplies", label: "Forum replies" },
              { key: "inApp", label: "In-app notices" },
            ] as const).map((item) => (
              <label key={item.key} className="flex items-center justify-between gap-2 rounded-lg border border-line-soft bg-abyss p-2 text-sm">
                <span className="text-muted">{item.label}</span>
                <input type="checkbox" checked={prefs[item.key]} onChange={(event) => void savePrefs({ ...prefs, [item.key]: event.target.checked })} />
              </label>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="caption-3 flex items-center gap-1 text-muted">
              <input type="checkbox" checked={prefs.quietHours.enabled} onChange={(event) => void savePrefs({ ...prefs, quietHours: { ...prefs.quietHours, enabled: event.target.checked } })} />
              Quiet hours
            </label>
            <input type="time" value={prefs.quietHours.start} onChange={(event) => void savePrefs({ ...prefs, quietHours: { ...prefs.quietHours, start: event.target.value } })} className="rounded border border-line bg-abyss px-1.5 py-1 text-xs text-ink" aria-label="Quiet hours start" />
            <span className="caption-5 text-dim">to</span>
            <input type="time" value={prefs.quietHours.end} onChange={(event) => void savePrefs({ ...prefs, quietHours: { ...prefs.quietHours, end: event.target.value } })} className="rounded border border-line bg-abyss px-1.5 py-1 text-xs text-ink" aria-label="Quiet hours end" />
            <Badge tone={inQuietHours(prefs) ? "gold" : "neutral"}>{inQuietHours(prefs) ? "quiet now" : "active now"}</Badge>
          </div>
          <p className="caption-5 mt-1 text-dim">Quiet hours use your device offset ({prefs.timeZoneOffsetMinutes} minutes). Held notices are not stored.</p>
          <p className="caption-4 mt-3 flex items-center gap-1 text-dim"><Bell size={12} aria-hidden="true" /> Inbox</p>
          <ul className="mt-1 space-y-1">
            {notices.length === 0 ? <li className="caption-5 text-dim">No notifications.</li> : null}
            {notices.slice(0, 6).map((item) => (
              <li key={item.id} className="caption-3 text-muted">
                {item.href ? <Link href={item.href} className="hover:text-ink">{item.body}</Link> : item.body}
                <span className="caption-5 block text-dim">{new Date(item.at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel className="flex flex-col items-center p-4 text-center">
          <Avatar config={progress.rpg.avatar} size={96} />
          <p className="title-3 mt-1">{progress.name}</p>
          <p className="caption-5 text-dim">Your lobby card. Sign in to host or join.</p>
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            <Link href="/guilds"><Button size="sm" variant="secondary">Guilds</Button></Link>
            <Link href="/community"><Button size="sm" variant="secondary">Community</Button></Link>
            <Link href="/leaderboard"><Button size="sm" variant="ghost">Leaderboard</Button></Link>
          </div>
        </Panel>
      </div>

      <SectionTitle eyebrow="Fair play" title="Server rules" description="The server sets the clock, picks the challenge, scores the result and records one reward per room." />
      <ul className="grid gap-2 text-sm text-muted sm:grid-cols-2">
        <li>• The client cannot choose its score or the end time.</li>
        <li>• A finished room settles once. Duplicate rewards are refused.</li>
        <li>• Reconnect loads the full state again, so nothing is lost.</li>
        <li>• Private rooms appear in no public list.</li>
      </ul>
    </AppShell>
  );
}
