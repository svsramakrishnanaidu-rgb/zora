"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MagnifyingGlass, PaperPlaneRight, Sparkle, SpeakerHigh, Stop, Warning } from "@phosphor-icons/react";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button } from "@/frontend/components/ui";
import { t } from "@/packages/shared/i18n";
import { localErrorReply, localReply, type Intent } from "@/services/ai/localTutor";
import type { Quest } from "@/packages/shared/types";
import { localize } from "@/packages/shared/i18n";
import { Markdown } from "@/frontend/components/zeo/Markdown";
import { ChatResizeFrame } from "@/frontend/components/ChatResize";
import { loadAiStatus, type AiStatus } from "@/services/ai/statusClient";
import {
  useZeo,
  zeoActiveConversation,
  zeoAppendMessage,
  zeoOpenWorkspace,
  zeoRegenerate,
  zeoSend,
  zeoStop,
} from "@/frontend/lib/zeo/store";

const INTENTS: { id: Intent; key: Parameters<typeof t>[0] }[] = [
  { id: "concept", key: "explain_concept" },
  { id: "how", key: "explain_how" },
  { id: "hint", key: "small_hint" },
  { id: "error", key: "analyze_mistake" },
  { id: "time", key: "explain_time" },
  { id: "space", key: "explain_space" },
];

function detectIntent(text: string): Intent {
  const q = text.toLowerCase();
  if (q.includes("slow") || q.includes("complex") || q.includes("o(") || q.includes("efficien")) return "time";
  if (q.includes("memory") || q.includes("space")) return "space";
  if (q.includes("error") || q.includes("wrong") || q.includes("fail") || q.includes("undefined") || q.includes("why")) return "error";
  if (q.includes("hint") || q.includes("help") || q.includes("stuck")) return "hint";
  if (q.includes("how")) return "how";
  if (q.includes("what") || q.includes("explain") || q.includes("concept")) return "concept";
  return "general";
}

/** Map an intent to the AI task so hints stay short and guarded. */
function taskFor(intent: Intent): "chat" | "hint" | "error" | "complexity" {
  if (intent === "hint") return "hint";
  if (intent === "error") return "error";
  if (intent === "time" || intent === "space") return "complexity";
  return "chat";
}

/**
 * Quest, studio and lab panel. It uses the shared Professor Zora conversation store, so a
 * learner can start here and continue the same thread in /mentor or in the
 * floating chat. The graded context comes from the page that mounts the panel.
 */
export function MentorPanel({
  quest,
  lastCheck,
  code,
  onUseHint,
  compact = false,
  workspace,
}: {
  quest?: Quest;
  lastCheck?: string;
  code?: string;
  onUseHint?: () => void;
  compact?: boolean;
  workspace?: string;
}) {
  const { lang, progress, setConsent } = useProgress();
  const snapshot = useZeo();
  const conversation = zeoActiveConversation(snapshot);
  const messages = useMemo(
    () => (conversation?.messages ?? []).filter((message) => message.content || message.role === "user"),
    [conversation],
  );
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const busy = snapshot.streamingId !== null;
  const key = useMemo(
    () => workspace ?? (quest ? `quest:${quest.code}` : "tool:mentor-panel"),
    [quest, workspace],
  );

  useEffect(() => {
    zeoOpenWorkspace(key, { title: quest ? `Quest ${quest.code}` : "Professor Zora tool panel" });
  }, [key, quest]);

  useEffect(() => {
    let cancelled = false;
    loadAiStatus()
      .then((data) => {
        if (!cancelled) setStatus(data);
      })
      .catch(() => {
        if (!cancelled) setStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
  }, [messages.length, snapshot.streamingId]);

  const localFor = (intent: Intent, question: string): string => {
    if (intent === "error" && lastCheck) {
      return localErrorReply(lastCheck, "see the failing case above", lang);
    }
    if (intent === "hint" && onUseHint) onUseHint();
    const text = localReply(intent, lang, quest);
    if (!quest && question.length > 0) return localReply("general", lang);
    return text;
  };

  const ask = (question: string, intent: Intent = detectIntent(question)) => {
    const text = question.trim();
    if (!text || busy) return;
    setInput("");
    if (intent === "hint" && onUseHint) onUseHint();

    if (!progress.aiConsent || status?.anyConfigured === false) {
      zeoAppendMessage(
        `${localFor(intent, text)}\n${progress.aiConsent ? "Local guide." : "Turn on the mentor permission in settings for live help."}`,
      );
      return;
    }

    void zeoSend(
      text,
      {
        questCode: quest?.code,
        questTitle: quest ? localize(quest.title, lang) : undefined,
        goal: quest ? localize(quest.goal, lang) : undefined,
        concept: quest ? localize(quest.concept, "en") : undefined,
        hint: quest ? localize(quest.hint, "en") : undefined,
        code,
        lastCheck,
        lang,
        page: quest ? `quest:${quest.code}` : "tool",
      },
      { task: taskFor(intent), hintLevel: intent === "hint" ? 1 : 0 },
    );
  };

  const searchDocs = async () => {
    const topic = input.trim() || (quest ? localize(quest.title, lang) : "programming basics");
    setSearching(true);
    setVoiceNote(null);
    try {
      const response = await fetch("/api/ai/search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: topic }),
      });
      const data = (await response.json()) as {
        answer?: string | null;
        results?: { title: string; url: string; snippet: string }[];
        message?: string;
      };
      if (!response.ok) {
        zeoAppendMessage(data.message ?? "Search is not available.");
        return;
      }
      const results = data.results ?? [];
      if (results.length === 0) {
        zeoAppendMessage("No sources found for that topic.");
        return;
      }
      zeoAppendMessage(
        `${data.answer ? `${data.answer}\n\n` : ""}${results
          .map((item) => `• [${item.title}](${item.url})\n\n  ${item.snippet}`)
          .join("\n\n")}`,
        { provider: "web sources" },
      );
    } catch {
      zeoAppendMessage("Search did not answer. Check the connection.");
    } finally {
      setSearching(false);
    }
  };

  const speak = async (id: string, text: string) => {
    if (!text.trim()) return;
    setVoiceNote(null);
    setSpeaking(id);
    try {
      const response = await fetch("/api/ai/voice", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: text.slice(0, 1100) }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { message?: string };
        setVoiceNote(data.message ?? "Voice is not available.");
        return;
      }
      const blob = await response.blob();
      const audio = new Audio(URL.createObjectURL(blob));
      audio.onended = () => setSpeaking(null);
      audio.onerror = () => {
        setSpeaking(null);
        setVoiceNote("The audio could not play.");
      };
      await audio.play();
    } catch {
      setVoiceNote("Voice is not available.");
    } finally {
      setSpeaking(null);
    }
  };

  const live = status?.anyConfigured ?? false;

  return (
    <ChatResizeFrame storeKey={`mentor:${key}`} defaultHeight={compact ? 480 : 600} minHeight={300} maxHeight={920} label="Resize Professor Zora chat height">
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-line-soft px-3 py-2">
        <span className="grid h-7 w-7 place-items-center rounded-lg border border-[#0b5f79] bg-[#072839]">
          <Sparkle size={14} className="text-cyan" weight="fill" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="title-4">Professor Zora</p>
          <p className="caption-5 text-dim">
            {status === null ? "Checking connection" : live ? "AI mentor · shared thread" : t("local_guide", lang)}
          </p>
        </div>
        <span className="ml-auto">
          <Badge tone={live ? "mint" : "neutral"}>{live ? "Live" : "Local"}</Badge>
        </span>
      </div>

      <div ref={scroller} className="scrollbar-slim min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <div className="rounded-xl border border-line-soft bg-abyss p-3">
            <p className="body-6 text-muted">{t("mentor_idle", lang)}</p>
            {status?.anyConfigured === false ? (
              <p className="caption-2 mt-2 flex items-start gap-1.5 text-[#e8c98a]">
                <Warning size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                {t("mentor_unconfigured", lang)}
              </p>
            ) : null}
          </div>
        ) : null}
        {messages.map((message) => (
          <div
            key={message.id}
            className={
              message.role === "user"
                ? "ml-6 rounded-xl rounded-br-sm border border-[#22375c] bg-[#152542] p-2.5"
                : "mr-2 rounded-xl rounded-bl-sm border border-line-soft bg-abyss p-2.5"
            }
          >
            <div className="mb-1 flex items-center gap-2">
              <p className="caption-5 text-dim">
                {message.role === "user" ? "You" : message.provider === "web sources" ? "Web sources" : message.provider === "local guide" ? t("local_guide", lang) : "Professor Zora"}
              </p>
              {message.role === "assistant" && message.content && !snapshot.streamingId ? (
                <button
                  type="button"
                  onClick={() => void speak(message.id, message.content)}
                  aria-label="Read this answer aloud"
                  className="ml-auto rounded p-1 text-dim transition-colors hover:text-cyan"
                >
                  <SpeakerHigh size={14} className={speaking === message.id ? "animate-pulse" : ""} aria-hidden="true" />
                </button>
              ) : null}
            </div>
            {message.content ? (
              <div className="body-6 text-ink">
                {snapshot.streamingId === message.id ? (
                  <p className="whitespace-pre-wrap break-words">{message.content}</p>
                ) : (
                  <Markdown text={message.content} />
                )}
              </div>
            ) : (
              <p className="body-6 text-dim">…</p>
            )}
            {message.truncated ? (
              <p className="caption-2 mt-1 text-[#e8c98a]">This answer may be cut off. Open /mentor and use “Finish this answer”.</p>
            ) : null}
          </div>
        ))}
        {busy ? <p className="caption-4 text-dim">Professor Zora is thinking…</p> : null}
      </div>

      <div className="border-t border-line-soft p-3">
        {!progress.aiConsent ? (
          <button
            type="button"
            onClick={() => setConsent(true)}
            className="caption-2 mb-2 w-full rounded-lg border border-[#6b5620] bg-[#2a2208] p-2 text-left text-[#e8c98a]"
          >
            {t("ai_consent", lang)}
          </button>
        ) : null}

        <div className="mb-2 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => void searchDocs()}
            disabled={busy || searching}
            className="inline-flex items-center gap-1 rounded-full border border-line bg-panel px-2 py-1 text-xs text-muted transition-colors hover:border-[#33507f] hover:text-ink disabled:opacity-50"
          >
            <MagnifyingGlass size={11} aria-hidden="true" /> {searching ? "Searching…" : "Search docs"}
          </button>
          {INTENTS.slice(0, compact ? 3 : 6).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => ask(t(item.key, lang), item.id)}
              disabled={busy}
              className="rounded-full border border-line bg-panel px-2 py-1 text-xs text-muted transition-colors duration-300 hover:border-[#33507f] hover:text-ink disabled:opacity-50"
            >
              {t(item.key, lang)}
            </button>
          ))}
          {messages.length > 0 ? (
            <button
              type="button"
              onClick={() => zeoRegenerate({ questCode: quest?.code, code, lastCheck, lang })}
              disabled={busy}
              className="rounded-full border border-line bg-panel px-2 py-1 text-xs text-muted hover:text-ink disabled:opacity-50"
            >
              Try again
            </button>
          ) : null}
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            ask(input);
          }}
          className="flex items-end gap-2"
        >
          <label htmlFor={`mentor-input-${key}`} className="sr-only">
            {t("ask_placeholder", lang)}
          </label>
          <textarea
            id={`mentor-input-${key}`}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                ask(input);
              }
            }}
            rows={2}
            placeholder={t("ask_placeholder", lang)}
            className="min-h-[42px] flex-1 resize-none rounded-lg border border-line bg-abyss px-2 py-2 text-sm text-ink outline-none placeholder:text-dim focus:border-cyan"
          />
          {busy ? (
            <Button size="sm" variant="secondary" onClick={() => zeoStop()} aria-label={t("stop", lang)}>
              <Stop size={14} aria-hidden="true" />
            </Button>
          ) : (
            <Button size="sm" type="submit" disabled={!input.trim()} aria-label={t("send", lang)}>
              <PaperPlaneRight size={14} aria-hidden="true" />
            </Button>
          )}
        </form>
        {voiceNote ? <p className="caption-5 mt-1 text-[#e8c98a]">{voiceNote}</p> : null}
        <p className="caption-5 mt-2 text-dim">{t("mentor_note", lang)}</p>
      </div>
    </div>
    </ChatResizeFrame>
  );
}
