"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { ArrowUp, BookmarkSimple, ChatCircle, Flag, PaperPlaneTilt, Plus, ShieldWarning } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { Badge, Button, Input, Panel, SectionTitle, Select, Textarea } from "@/frontend/components/ui";

type Thread = { id: string; title: string; kind: string; tags: unknown; locked: boolean; createdAt: string; author: string; replies: number; votes: number };
type Reply = { id: string; body: string; accepted: boolean; createdAt: string; author: string };
type Detail = { thread: { id: string; title: string; body: string; kind: string; authorId: string; locked: boolean; createdAt: string }; replies: Reply[]; votes: number };

function CommunityInner() {
  const params = useSearchParams();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [openId, setOpenId] = useState<string | null>(params.get("thread"));
  const [detail, setDetail] = useState<Detail | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState("");
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [sort, setSort] = useState("new");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/community");
      const data = (await response.json().catch(() => ({}))) as { threads?: Thread[] };
      setThreads(data.threads ?? []);
    } catch {
      setStatus("The community service is offline.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    const response = await fetch(`/api/community?thread=${id}`);
    const data = (await response.json().catch(() => ({}))) as Detail;
    if (response.ok) setDetail(data);
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (openId) void loadDetail(openId); else setDetail(null); }, [openId, loadDetail]);

  const post = async (payload: Record<string, unknown>) => {
    setStatus(null);
    const response = await fetch("/api/community", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const data = (await response.json().catch(() => ({}))) as { message?: string; thread?: { id: string } };
    if (!response.ok) {
      setStatus(data.message ?? "The post failed. Sign in first.");
      return false;
    }
    await load();
    if (openId) await loadDetail(openId);
    return true;
  };

  const rows = [...threads].sort((a, b) => (sort === "votes" ? b.votes - a.votes : sort === "replies" ? b.replies - a.replies : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));

  return (
    <AppShell wide>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-4 tracking-[0.14em] text-cyan uppercase">Community</p>
          <h1 className="heading-4 mt-1">Ask, answer, and show your reasoning</h1>
          <p className="body-6 mt-1 max-w-[640px] text-muted">Questions get educational answers. Share the step you reached, not the full solution. Reports go to a moderation queue.</p>
        </div>
        <div className="flex items-center gap-1.5">
          <Select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort threads">
            <option value="new">Newest</option>
            <option value="votes">Most upvoted</option>
            <option value="replies">Most answers</option>
          </Select>
          <Link href="/guilds"><Button size="sm" variant="secondary">Guilds</Button></Link>
        </div>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-2">
          {loading ? <p className="caption-2 text-dim">Loading threads…</p> : null}
          {!loading && rows.length === 0 ? <p className="caption-2 text-dim">No thread yet. Start the first question.</p> : null}
          {rows.map((thread) => (
            <Panel key={thread.id} className={`p-3 ${openId === thread.id ? "border-line" : ""}`}>
              <button type="button" onClick={() => setOpenId(thread.id === openId ? null : thread.id)} className="w-full text-left">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={thread.kind === "answer" ? "mint" : "electric"}>{thread.kind}</Badge>
                  {thread.locked ? <Badge tone="crimson">locked</Badge> : null}
                  <span className="caption-5 text-dim">{new Date(thread.createdAt).toLocaleDateString()} · {thread.author}</span>
                </div>
                <p className="title-4 mt-1">{thread.title}</p>
                <div className="mt-1 flex items-center gap-3 text-xs text-dim">
                  <span className="flex items-center gap-1"><ArrowUp size={11} aria-hidden="true" /> {thread.votes}</span>
                  <span className="flex items-center gap-1"><ChatCircle size={11} aria-hidden="true" /> {thread.replies}</span>
                  {Array.isArray(thread.tags) ? thread.tags.slice(0, 3).map((tag) => <span key={String(tag)} className="rounded bg-abyss px-1">{String(tag)}</span>) : null}
                </div>
              </button>
            </Panel>
          ))}

          {detail && openId ? (
            <Panel className="p-4">
              <h2 className="title-3">{detail.thread.title}</h2>
              <p className="caption-5 mt-0.5 text-dim">Asked {new Date(detail.thread.createdAt).toLocaleString()}</p>
              <pre className="mt-2 whitespace-pre-wrap rounded-lg border border-line-soft bg-abyss p-2 font-sans text-sm text-muted">{detail.thread.body}</pre>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => post({ action: "vote", threadId: detail.thread.id })}><ArrowUp size={12} aria-hidden="true" /> Useful ({detail.votes})</Button>
                <Button size="sm" variant="ghost" onClick={() => post({ action: "report", targetType: "thread", targetId: detail.thread.id, reason: "Reported from the thread page" })}><Flag size={12} aria-hidden="true" /> Report</Button>
              </div>
              <p className="caption-4 mt-3 text-dim">Answers</p>
              <ul className="mt-1 space-y-1.5">
                {detail.replies.length === 0 ? <li className="caption-5 text-dim">No answer yet.</li> : null}
                {detail.replies.map((item) => (
                  <li key={item.id} className="rounded-lg border border-line-soft bg-abyss p-2">
                    <p className="caption-5 text-dim">{item.author} · {new Date(item.createdAt).toLocaleString()}</p>
                    <pre className="whitespace-pre-wrap font-sans text-sm text-muted">{item.body}</pre>
                  </li>
                ))}
              </ul>
              <div className="mt-2">
                <Textarea rows={3} value={reply} onChange={(event) => setReply(event.target.value)} placeholder="Explain the step you tried. Use code fences for short snippets." aria-label="Your answer" />
                <Button
                  size="sm"
                  className="mt-1"
                  onClick={async () => {
                    if (await post({ action: "reply", threadId: detail.thread.id, body: reply })) setReply("");
                  }}
                >
                  <PaperPlaneTilt size={12} aria-hidden="true" /> Post answer
                </Button>
              </div>
            </Panel>
          ) : null}
        </div>

        <div className="space-y-3">
          <Panel className="p-4">
            <p className="caption-4 flex items-center gap-1 tracking-[0.14em] text-dim uppercase"><Plus size={12} aria-hidden="true" /> Ask a question</p>
            <div className="mt-2 space-y-2">
              <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Title: what are you stuck on?" aria-label="Thread title" />
              <Textarea rows={5} value={body} onChange={(event) => setBody(event.target.value)} placeholder={"What I tried\nWhat I expected\nWhat happened"} aria-label="Thread body" />
              <Input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="Tags, comma separated" aria-label="Tags" />
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  onClick={async () => {
                    const ok = await post({ action: "thread", title, body, kind: "question", tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean) });
                    if (ok) { setTitle(""); setBody(""); setTags(""); }
                  }}
                >
                  Publish question
                </Button>
                <Button size="sm" variant="ghost" onClick={() => post({ action: "thread", title: title || "Educational answer", body, kind: "answer", tags: [] })}>Share an answer</Button>
              </div>
              {status ? <p className="caption-3 rounded border border-line-soft bg-abyss p-2 text-gold">{status}</p> : null}
            </div>
          </Panel>

          <Panel className="p-4">
            <p className="caption-4 flex items-center gap-1 tracking-[0.14em] text-dim uppercase"><ShieldWarning size={12} aria-hidden="true" /> Safety</p>
            <ul className="mt-1 space-y-1 text-sm text-muted">
              <li>• Report a post or answer with the report button.</li>
              <li>• Blocking a player hides their lobby messages from you.</li>
              <li>• No private messages exist yet, so blocking is limited to match chat.</li>
              <li>• Never post passwords or private keys.</li>
            </ul>
            <p className="caption-5 mt-2 flex items-center gap-1 text-dim"><BookmarkSimple size={11} aria-hidden="true" /> Bookmarks live under your account.</p>
          </Panel>
        </div>
      </div>

      <SectionTitle eyebrow="Mentorship" title="Answers are checked by people, not by XP" description="Use the upvote to mark a useful answer. Accepted answers are not rewarded automatically." />
    </AppShell>
  );
}

export default function CommunityPage() {
  return (
    <Suspense fallback={<AppShell wide><div className="min-h-[90vh]" aria-busy="true" /></AppShell>}>
      <CommunityInner />
    </Suspense>
  );
}
