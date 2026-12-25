"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle, Clock, PaperPlaneTilt, Play, Users, WifiHigh, WifiSlash } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { CodeEditor } from "@/frontend/components/CodeEditor";
import { Badge, Button, Meter, Panel } from "@/frontend/components/ui";
import { questByCode } from "@/packages/curriculum/quests/index";
import { gradeJs, runInSandbox } from "@/frontend/lib/runner";
import type { JsRun } from "@/frontend/lib/runner";
import type { TestResult } from "@/packages/shared/types";

type Player = { userId: string; name: string; team: number; role: string; ready: boolean; spectating: boolean; progress: number; passed: number; total: number; score: number; finishedAt: string | null };
type Room = { code: string; mode: string; difficulty: string; language: string; status: string; challengeCode: string; maxPlayers: number; startsAt: string | null; endsAt: string | null; hostId: string; serverNow: string };
type EventRow = { id: string; kind: string; body: { text?: string; name?: string; [key: string]: unknown }; userId: string | null; at: string };
type State = { room: Room; players: Player[]; events: EventRow[]; you: Player | null };

export default function MatchPage() {
  const params = useParams<{ code: string }>();
  const code = (params?.code ?? "").toString().toUpperCase();
  const { progress } = useProgress();
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [chat, setChat] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<TestResult[]>([]);
  const [clockOffset, setClockOffset] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());
  const [codeValue, setCodeValue] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const sourceRef = useRef<EventSource | null>(null);

  const quest = useMemo(() => (state ? questByCode(state.room.challengeCode) : undefined), [state]);
  const visibleTests = quest && quest.kind === "code" ? quest.tests.filter((test) => !test.hidden) : [];

  useEffect(() => {
    if (!quest || !quest.kind || quest.kind !== "code") return;
    setCodeValue((value) => value || quest.starter);
  }, [quest]);

  const fetchState = useCallback(async () => {
    try {
      const response = await fetch(`/api/mp/rooms/${code}`);
      const data = (await response.json().catch(() => ({}))) as State & { message?: string };
      if (!response.ok) {
        setError(data.message ?? "The room could not be opened.");
        return;
      }
      setState(data);
      setError(null);
      setClockOffset(new Date(data.room.serverNow).getTime() - Date.now());
      const you = data.you;
      if (!you) {
        const join = await fetch(`/api/mp/rooms/${code}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "join" }) });
        if (join.ok) setState((await join.json()) as State);
      }
    } catch {
      setError("The server did not answer. Retrying.");
    }
  }, [code]);

  useEffect(() => {
    void fetchState();
  }, [fetchState]);

  useEffect(() => {
    if (!code) return;
    const source = new EventSource(`/api/mp/rooms/${code}/stream`);
    sourceRef.current = source;
    source.addEventListener("hello", () => setLive(true));
    source.addEventListener("state", (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as State;
        setState(data);
        setClockOffset(new Date(data.room.serverNow).getTime() - Date.now());
        setLive(true);
      } catch {
        // Ignore a broken frame; the next frame replaces it.
      }
    });
    source.addEventListener("ping", () => setLive(true));
    source.onerror = () => {
      setLive(false);
      void fetchState();
    };
    return () => source.close();
  }, [code, fetchState]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remaining = state?.room.endsAt ? Math.max(0, Math.floor((new Date(state.room.endsAt).getTime() - (nowTick + clockOffset)) / 1000)) : null;
  const started = state?.room.status === "live" || state?.room.status === "done";
  const you = state?.you ?? null;

  const action = async (payload: Record<string, unknown>) => {
    setNotice(null);
    try {
      const response = await fetch(`/api/mp/rooms/${code}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const data = (await response.json().catch(() => ({}))) as { message?: string } & State;
      if (!response.ok) setNotice(data.message ?? "The action failed.");
      if (data.room) setState(data);
      return response.ok;
    } catch {
      setNotice("The server could not be reached.");
      return false;
    }
  };

  const run = async () => {
    if (!quest || quest.kind !== "code" || !started) return;
    setRunning(true);
    setNotice(null);
    try {
      const runResult: JsRun = await runInSandbox(codeValue, quest.entry, visibleTests.map((test) => test.args), 3000);
      const graded = gradeJs({ tests: visibleTests }, runResult);
      setResults(graded.results);
      const passed = graded.results.filter((row) => row.pass).length;
      await action({ action: "submit", passed, total: visibleTests.length, progress: Math.round((passed / Math.max(1, visibleTests.length)) * 100), finished: graded.pass, source: codeValue.slice(0, 40000) });
      if (graded.pass) setSubmitted(true);
      if (runResult.error) setNotice(runResult.error);
    } catch {
      setNotice("The run could not finish.");
    } finally {
      setRunning(false);
    }
  };

  const sendChat = async () => {
    const text = chat.trim();
    if (!text) return;
    setChat("");
    await action({ action: "chat", chat: text });
  };

  const teamScore = (team: number) => (state?.players ?? []).filter((player) => player.team === team).reduce((sum, player) => sum + player.score, 0);
  const isHost = state?.room.hostId === you?.userId;

  return (
    <AppShell wide>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="caption-4 tracking-[0.14em] text-cyan uppercase">Match {code}</p>
          <h1 className="heading-5 mt-1">{state ? `${state.room.mode} · ${state.room.difficulty}` : "Loading room"}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={live ? "mint" : "gold"}>{live ? <WifiHigh size={12} aria-hidden="true" /> : <WifiSlash size={12} aria-hidden="true" />} {live ? "live" : "reconnecting"}</Badge>
          <Badge tone="neutral">{state?.room.status ?? "…"}</Badge>
        </div>
      </div>

      {error ? <p className="mt-3 rounded-lg border border-crimson/40 bg-crimson/10 p-3 text-sm text-crimson">{error}</p> : null}
      {notice ? <p className="mt-3 rounded-lg border border-line bg-panel p-2 text-sm text-muted">{notice}</p> : null}

      {!state ? (
        <div className="mt-4 h-64 animate-pulse rounded-xl border border-line-soft bg-panel" />
      ) : (
        <>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <Panel className="flex items-center gap-2 p-3">
              <Clock size={18} className="text-cyan" aria-hidden="true" />
              <div>
                <p className="title-2">{remaining === null ? "—" : `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`}</p>
                <p className="caption-5 text-dim">Server timer</p>
              </div>
            </Panel>
            <Panel className="p-3">
              <p className="caption-5 text-dim">Challenge</p>
              <p className="caption-3 text-ink">{state.room.challengeCode} · {quest?.title.en ?? "unknown"}</p>
              <p className="caption-5 text-dim">{visibleTests.length} visible test(s)</p>
            </Panel>
            <Panel className="p-3">
              {state.room.status === "open" ? (
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant={you?.ready ? "secondary" : "primary"} onClick={() => action({ action: "ready", ready: !you?.ready })}>
                    {you?.ready ? "Ready ✓" : "Ready"}
                  </Button>
                  {isHost ? <Button size="sm" variant="secondary" onClick={() => action({ action: "start" })}><Play size={12} aria-hidden="true" /> Start</Button> : null}
                </div>
              ) : (
                <p className="caption-3 text-muted">{state.room.status === "done" ? "Match finished." : "Match live. Your clock is server time."}</p>
              )}
            </Panel>
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-[1.6fr_1fr]">
            <Panel className="overflow-hidden p-0">
              <div className="border-b border-line-soft px-3 py-2">
                <p className="caption-4 text-dim">{state.room.challengeCode} · {quest?.goal.en ?? ""}</p>
              </div>
              <div className="h-[360px]">
                <CodeEditor value={codeValue} language={quest?.lang ?? "javascript"} fontSize={14} onChange={setCodeValue} onRunShortcut={run} ariaLabel="Match code editor" />
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-line-soft px-3 py-2">
                <Button size="sm" onClick={run} disabled={running || !started || submitted}>
                  <Play size={13} aria-hidden="true" /> {running ? "Running" : submitted ? "Submitted" : "Run visible tests"}
                </Button>
                <span className="caption-5 text-dim">{results.filter((row) => row.pass).length}/{results.length} visible pass</span>
                {!started ? <span className="caption-5 text-ml text-gold">Wait for the host to start.</span> : null}
              </div>
              {results.length > 0 ? (
                <ul className="max-h-40 overflow-y-auto px-3 py-2 text-xs">
                  {results.map((row) => (
                    <li key={row.index} className="flex items-start gap-1.5 py-0.5">
                      <CheckCircle size={12} className={row.pass ? "mt-0.5 shrink-0 text-mint" : "mt-0.5 shrink-0 text-crimson"} aria-hidden="true" />
                      <span className="text-muted">{row.label}: expected {row.expected} · got {row.actual}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Panel>

            <div className="space-y-3">
              <Panel className="p-3">
                <p className="caption-4 tracking-[0.14em] text-dim uppercase">Scoreboard</p>
                <ul className="mt-2 space-y-1.5">
                  {state.players.map((player) => (
                    <li key={player.userId} className="rounded-lg border border-line-soft bg-abyss p-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm text-ink">{player.name}{player.userId === you?.userId ? " (you)" : ""}</span>
                        <span className="caption-4 text-cyan">{player.score}</span>
                      </div>
                      <Meter value={player.progress} max={100} tone={player.finishedAt ? "mint" : "violet"} />
                      <p className="caption-5 mt-0.5 text-dim">
                        Team {player.team + 1} · {player.spectating ? "spectator" : player.role} · {player.passed}/{player.total} · {player.finishedAt ? "finished" : `${player.progress}%`}
                      </p>
                    </li>
                  ))}
                </ul>
                {state.players.some((player) => player.team === 1) ? (
                  <p className="caption-5 mt-1 text-dim">Team 1 {teamScore(0)} · Team 2 {teamScore(1)}</p>
                ) : null}
              </Panel>

              <Panel className="flex h-64 flex-col p-3">
                <p className="caption-4 flex items-center gap-1 tracking-[0.14em] text-dim uppercase"><Users size={12} aria-hidden="true" /> Match chat</p>
                <div className="mt-1 flex-1 space-y-1 overflow-y-auto">
                  {state.events.filter((event) => event.kind === "chat").map((event) => (
                    <p key={event.id} className="caption-3 text-muted"><span className="text-cyan">{String(event.body.name ?? "player")}:</span> {String(event.body.text ?? "")}</p>
                  ))}
                </div>
                <div className="mt-1 flex gap-1">
                  <input value={chat} onChange={(event) => setChat(event.target.value)} onKeyDown={(event) => event.key === "Enter" && void sendChat()} maxLength={400} placeholder="Message" aria-label="Match chat" className="min-w-0 flex-1 rounded border border-line bg-abyss px-2 py-1 text-xs text-ink" />
                  <Button size="sm" variant="secondary" onClick={sendChat} aria-label="Send chat"><PaperPlaneTilt size={12} aria-hidden="true" /></Button>
                </div>
              </Panel>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="caption-5 text-dim">Reconnect is automatic. The room code is your invite: <span className="text-ink">{code}</span></p>
            <div className="flex gap-1.5">
              <Link href="/lobby"><Button size="sm" variant="ghost">Back to lobby</Button></Link>
              <Button size="sm" variant="secondary" onClick={() => action({ action: "leave" })}>Leave</Button>
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
