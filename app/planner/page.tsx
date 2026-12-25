"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, BookmarkSimple, Cards, Check, Clock, Coffee, NotePencil, Play, Plus, Timer, Trash } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Input, Meter, Panel, SectionTitle, Textarea } from "@/frontend/components/ui";
import { dueReviews, revisionCalendar } from "@/packages/analytics/revision";
import { QUESTS } from "@/packages/curriculum/quests/index";

const FOCUS_MIN = 25;
const BREAK_MIN = 5;

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function PlannerPage() {
  const {
    progress,
    ready,
    setPlan,
    addFocus,
    addNote,
    deleteNote,
    addFlashcard,
    reviewFlashcard,
    deleteFlashcard,
    gradeReviewFor,
  } = useProgress();

  const [mode, setMode] = useState<"focus" | "break">("focus");
  const [remaining, setRemaining] = useState(FOCUS_MIN * 60);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [objective, setObjective] = useState("");
  const [target, setTarget] = useState("2");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [cardFront, setCardFront] = useState("");
  const [cardBack, setCardBack] = useState("");
  const [showBack, setShowBack] = useState<Record<string, boolean>>({});
  const timer = useRef<number | null>(null);

  const day = todayKey();
  const plan = progress.plans?.[day];
  const due = useMemo(() => dueReviews(progress), [progress]);
  const calendar = useMemo(() => revisionCalendar(progress), [progress]);
  const cardsDue = progress.flashcards.filter((card) => new Date(card.dueAt).getTime() <= Date.now());

  useEffect(() => {
    if (!running) return;
    timer.current = window.setInterval(() => {
      setRemaining((value) => Math.max(0, value - 1));
    }, 1000);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [running]);

  useEffect(() => {
    if (remaining > 0) return;
    setRunning(false);
    if (mode === "focus") {
      addFocus(FOCUS_MIN);
      setCompleted((value) => value + 1);
      setMode("break");
      setRemaining(BREAK_MIN * 60);
      setNotice("Focus session done. Stand up, look away and rest your eyes for 5 minutes.");
    } else {
      setMode("focus");
      setRemaining(FOCUS_MIN * 60);
      setNotice("Break over. One task only for the next 25 minutes.");
    }
  }, [remaining, mode, addFocus]);

  const start = () => setRunning(true);
  const pause = () => setRunning(false);
  const reset = () => {
    setRunning(false);
    setRemaining((mode === "focus" ? FOCUS_MIN : BREAK_MIN) * 60);
  };

  if (!ready) return <AppShell wide><div className="min-h-[90vh]" aria-busy="true" /></AppShell>;

  return (
    <AppShell wide>
      <div>
        <p className="caption-4 tracking-[0.14em] text-cyan uppercase">Study planner</p>
        <h1 className="heading-4 mt-1">Focus, revision and notes</h1>
        <p className="body-6 mt-1 max-w-[640px] text-muted">
          The timer records real focus minutes. The revision list uses the review dates stored for won quests.
        </p>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_1.3fr]">
        <Panel className="p-4">
          <div className="flex items-center justify-between">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Pomodoro</p>
            <Badge tone={mode === "focus" ? "electric" : "mint"}>
              {mode === "focus" ? <Timer size={12} aria-hidden="true" /> : <Coffee size={12} aria-hidden="true" />} {mode}
            </Badge>
          </div>
          <p className="mt-3 text-center font-mono text-5xl tabular-nums text-ink">
            {String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}
          </p>
          <div className="mt-2">
            <Meter value={(mode === "focus" ? FOCUS_MIN * 60 : BREAK_MIN * 60) - remaining} max={mode === "focus" ? FOCUS_MIN * 60 : BREAK_MIN * 60} tone={mode === "focus" ? "electric" : "mint"} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {running ? (
              <Button size="sm" onClick={pause}>
                Pause
              </Button>
            ) : (
              <Button size="sm" onClick={start}>
                <Play size={13} aria-hidden="true" /> Start
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={reset}>
              Reset
            </Button>
          </div>
          <p className="caption-5 mt-2 text-dim">
            {completed} focus session(s) today. The session is saved when the timer reaches zero.
          </p>
          {notice ? (
            <p className="caption-3 mt-2 flex items-start gap-1.5 rounded-lg border border-line-soft bg-abyss p-2 text-gold">
              <Bell size={13} className="mt-0.5 shrink-0" aria-hidden="true" /> {notice}
            </p>
          ) : null}
        </Panel>

        <Panel className="p-4">
          <div className="flex items-center justify-between">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Daily objective</p>
            <Badge tone={plan?.done ? "mint" : "neutral"}>{day}</Badge>
          </div>
          {plan ? (
            <div className="mt-2 rounded-lg border border-line-soft bg-abyss p-2">
              <p className="body-6 text-ink">{plan.objective}</p>
              <p className="caption-5 text-dim">{plan.targetWins} quest win(s) planned</p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant={plan.done ? "secondary" : "primary"} onClick={() => setPlan(day, { done: !plan.done })}>
                  <Check size={13} aria-hidden="true" /> {plan.done ? "Reopen" : "Mark done"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPlan(day, { objective: "", targetWins: 1, done: false })}>
                  Edit
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              <Input value={objective} onChange={(event) => setObjective(event.target.value)} placeholder="One sentence: what will you finish?" aria-label="Daily objective" />
              <div className="flex items-center gap-2">
                <Input value={target} onChange={(event) => setTarget(event.target.value)} type="number" min={1} max={10} aria-label="Target quest wins" className="w-24" />
                <Button size="sm" onClick={() => setPlan(day, { objective: objective || "One focused quest", targetWins: Math.max(1, Number(target) || 1) })}>
                  Save
                </Button>
              </div>
            </div>
          )}
          <div className="mt-3">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">This week</p>
            <ul className="mt-1 space-y-1">
              {calendar.map((row) => (
                <li key={row.day} className="flex items-start justify-between gap-2 text-xs text-muted">
                  <span>{row.day.slice(5)}</span>
                  <span className="caption-5 text-right text-dim">
                    {row.items.length === 0 ? "free" : row.items.map((item) => QUESTS.find((q) => q.id === item.questId)?.code ?? item.questId).join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel className="p-4">
          <div className="flex items-center justify-between">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Revision queue</p>
            <Badge tone={due.length > 0 ? "gold" : "mint"}>{due.length} due</Badge>
          </div>
          {due.length === 0 ? (
            <p className="caption-2 mt-2 text-dim">Nothing due. A won quest returns after 1, 3, 7, 14, 30 and 60 days.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {due.map((item) => {
                const quest = QUESTS.find((q) => q.id === item.questId);
                return (
                  <li key={item.questId} id={`review-${item.questId}`} className="rounded-lg border border-line-soft bg-abyss p-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="body-6 text-ink">{quest ? `${quest.code} ${quest.title.en}` : item.questId}</p>
                        <p className="caption-5 text-dim">
                          Step {item.step + 1} of 6 · {item.overdueDays > 0 ? `${item.overdueDays} day(s) late` : "due today"}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <Button size="sm" variant="secondary" onClick={() => gradeReviewFor(item.questId, true)}>
                          Remembered
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => gradeReviewFor(item.questId, false)}>
                          Forgot
                        </Button>
                      </div>
                    </div>
                    <p className="caption-5 mt-1 text-dim">Say the main idea aloud in two sentences before you answer. Be honest: a wrong pass delays real revision.</p>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel className="p-4">
          <div className="flex items-center justify-between">
            <p className="caption-4 tracking-[0.14em] text-dim uppercase">Flashcards</p>
            <Badge tone="neutral">{cardsDue.length} due · {progress.flashcards.length} total</Badge>
          </div>
          <div className="mt-2 space-y-2">
            <Input value={cardFront} onChange={(event) => setCardFront(event.target.value)} placeholder="Front: question or term" aria-label="Flashcard front" />
            <Textarea value={cardBack} onChange={(event) => setCardBack(event.target.value)} rows={2} placeholder="Back: the answer in your own words" aria-label="Flashcard back" />
            <Button
              size="sm"
              onClick={() => {
                if (!cardFront.trim() || !cardBack.trim()) return;
                addFlashcard({ front: cardFront, back: cardBack });
                setCardFront("");
                setCardBack("");
              }}
            >
              <Plus size={13} aria-hidden="true" /> Add card
            </Button>
          </div>
          <ul className="mt-3 space-y-1.5">
            {cardsDue.map((card) => (
              <li key={card.id} className="rounded-lg border border-line-soft bg-abyss p-2">
                <p className="body-6 text-ink">{card.front}</p>
                {showBack[card.id] ? <p className="caption-3 mt-1 text-muted">{card.back}</p> : null}
                <div className="mt-1 flex flex-wrap gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setShowBack((value) => ({ ...value, [card.id]: !value[card.id] }))}>
                    <Cards size={12} aria-hidden="true" /> {showBack[card.id] ? "Hide" : "Show answer"}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => reviewFlashcard(card.id, true)}>
                    Knew it
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => reviewFlashcard(card.id, false)}>
                    Again
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => deleteFlashcard(card.id)} aria-label="Delete card">
                    <Trash size={12} aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
            {cardsDue.length === 0 && progress.flashcards.length > 0 ? <li className="caption-2 text-dim">No card due. Come back later.</li> : null}
          </ul>
        </Panel>
      </div>

      <SectionTitle eyebrow="Notes" title="Write it down once" description="Short notes in your own words. They stay on this device." />
      <Panel className="p-4">
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
          <Input value={noteTitle} onChange={(event) => setNoteTitle(event.target.value)} placeholder="Title" aria-label="Note title" />
          <Input value={noteBody} onChange={(event) => setNoteBody(event.target.value)} placeholder="One idea, one example, one open question" aria-label="Note body" />
          <Button
            size="sm"
            onClick={() => {
              if (!noteBody.trim() && !noteTitle.trim()) return;
              addNote({ title: noteTitle || "Note", body: noteBody });
              setNoteTitle("");
              setNoteBody("");
            }}
          >
            <NotePencil size={13} aria-hidden="true" /> Save note
          </Button>
        </div>
        <ul className="mt-3 space-y-1.5">
          {progress.notes.length === 0 ? <li className="caption-2 text-dim">No notes yet.</li> : null}
          {progress.notes.map((note) => (
            <li key={note.id} className="flex items-start justify-between gap-2 rounded-lg border border-line-soft bg-abyss p-2">
              <div>
                <p className="body-6 text-ink">{note.title}</p>
                <p className="caption-3 text-muted">{note.body}</p>
                <p className="caption-5 text-dim">{new Date(note.at).toLocaleString()}</p>
              </div>
              <button type="button" onClick={() => deleteNote(note.id)} aria-label={`Delete note ${note.title}`} className="text-dim hover:text-ink">
                <Trash size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel className="mt-3 flex flex-wrap items-center gap-3 p-3">
        <Clock size={15} className="text-cyan" aria-hidden="true" />
        <p className="caption-2 text-muted">Study in 25 minute blocks. The app reminds you to break, but it cannot check whether you did.</p>
        <span className="caption-5 ml-auto flex items-center gap-1 text-dim">
          <BookmarkSimple size={12} aria-hidden="true" /> Bookmarks live in the studio panel
        </span>
      </Panel>
    </AppShell>
  );
}
