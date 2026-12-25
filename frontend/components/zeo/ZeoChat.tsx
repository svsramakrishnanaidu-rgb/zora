"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ZORA_ASSETS } from "@/packages/shared/assets";
import {
  ArrowClockwise,
  ArrowDown,
  BookmarkSimple,
  Check,
  ChatsCircle,
  ClockCounterClockwise,
  Copy,
  CornersIn,
  CornersOut,
  GearSix,
  ImageSquare,
  Microphone,
  Minus,
  NotePencil,
  PaperPlaneRight,
  Plus,
  Sparkle,
  SpeakerHigh,
  Stop,
  ThumbsDown,
  ThumbsUp,
  Translate,
  Trash,
  Warning,
  X,
} from "@phosphor-icons/react";
import { Badge } from "@/frontend/components/ui";
import { toast } from "@/frontend/components/Toaster";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { AI_LANGUAGES } from "@/services/ai/languages";
import { loadAiStatus, type AiStatus } from "@/services/ai/statusClient";
import {
  useZeo,
  zeoActiveConversation,
  zeoBookmark,
  zeoContinue,
  zeoDeleteConversation,
  zeoGetDraft,
  zeoArchiveConversation,
  zeoExportConversation,
  zeoFolders,
  zeoNewConversation,
  zeoOpenWorkspace,
  zeoPinConversation,
  zeoPullAccount,
  zeoRegenerate,
  zeoSaveNote,
  zeoSelectConversation,
  zeoSend,
  zeoSetDraft,
  zeoSetLanguage,
  zeoSetMode,
  zeoSetLocalOnly,
  zeoStop,
  type ZeoContext,
  type ZeoMessage,
} from "@/frontend/lib/zeo/store";
import { Markdown } from "@/frontend/components/zeo/Markdown";
import { ShadowChibi } from "@/frontend/components/zeo/ShadowChibi";
import { useActiveZeoContext } from "@/frontend/lib/zeo/activeTask";

/** Window size, position and collapsed state are a local preference. */
const PREFS_KEY = "zora.zeo.window.v2";
const OLD_SIZE_KEY = "zora.zeo.size.v1";
const MIN_SIZE = { w: 380, h: 320 };
const MARGIN = 12;
const HEADER_HEIGHT = 72;

type WindowPrefs = {
  w: number;
  h: number;
  x: number | null;
  y: number | null;
  minimized: boolean;
  wide: boolean;
};

const DEFAULT_PREFS: WindowPrefs = { w: 620, h: 760, x: null, y: null, minimized: false, wide: false };

function viewportSize() {
  if (typeof window === "undefined") return { w: 1280, h: 800 };
  return { w: window.innerWidth, h: window.innerHeight };
}

/** Keeps the window on screen, with a little slack so it can touch an edge. */
function clampWindow(x: number, y: number, w: number, h: number) {
  const view = viewportSize();
  const maxX = Math.max(MARGIN, view.w - w - MARGIN);
  const maxY = Math.max(MARGIN, view.h - Math.min(h, HEADER_HEIGHT) - MARGIN);
  return {
    x: Math.min(Math.max(MARGIN, x), maxX),
    y: Math.min(Math.max(MARGIN, y), maxY),
  };
}

function readPrefs(): WindowPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WindowPrefs>;
      return {
        w: typeof parsed.w === "number" ? Math.max(MIN_SIZE.w, parsed.w) : DEFAULT_PREFS.w,
        h: typeof parsed.h === "number" ? Math.max(MIN_SIZE.h, parsed.h) : DEFAULT_PREFS.h,
        x: typeof parsed.x === "number" ? parsed.x : null,
        y: typeof parsed.y === "number" ? parsed.y : null,
        minimized: Boolean(parsed.minimized),
        wide: Boolean(parsed.wide),
      };
    }
    const old = window.localStorage.getItem(OLD_SIZE_KEY);
    if (old) {
      const parsed = JSON.parse(old) as { w?: number; h?: number };
      return {
        ...DEFAULT_PREFS,
        w: parsed.w ? Math.max(MIN_SIZE.w, parsed.w) : DEFAULT_PREFS.w,
        h: parsed.h ? Math.max(MIN_SIZE.h, parsed.h) : DEFAULT_PREFS.h,
      };
    }
  } catch {
    /* the defaults are fine */
  }
  return DEFAULT_PREFS;
}

function writePrefs(prefs: WindowPrefs) {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* the window size is only a preference */
  }
}

type SpeechEngine = {
  lang: string;
  interimResults: boolean;
  onresult: (event: { results: { [index: number]: { [inner: number]: { transcript: string } } } }) => void;
  onerror?: () => void;
  onend?: () => void;
  start: () => void;
};

function firstCodeBlock(text: string): string | null {
  const match = /```[\w+-]*\n([\s\S]*?)```/.exec(text);
  return match ? match[1].trim() : null;
}

const ACTIONS: { id: string; label: string; prompt?: string }[] = [
  { id: "simple", label: "Explain simply", prompt: "Explain the same answer again in simpler words, with a short everyday example." },
  { id: "detailed", label: "Explain in detail", prompt: "Explain the same topic in more depth, step by step, and include the tradeoffs." },
  { id: "examples", label: "With examples", prompt: "Explain the same topic with two small independent examples that are not my graded task." },
  { id: "telugu", label: "Telugu", prompt: "Translate and explain the same answer in Telugu, keeping technical terms in English." },
];

function ProviderBadge({ status }: { status: AiStatus | null }) {
  if (!status) return <Badge tone="neutral">Checking</Badge>;
  if (!status.anyConfigured) return <Badge tone="neutral">Local guide</Badge>;
  const live = status.providers.filter((item) => item.configured);
  return <Badge tone="mint">{live[0]?.label ?? "Live"}</Badge>;
}

export function ZeoChat({
  open = true,
  mode = "panel",
  onClose,
  context,
}: {
  open?: boolean;
  mode?: "panel" | "page";
  onClose?: () => void;
  context?: ZeoContext;
}) {
  const snapshot = useZeo();
  const { progress, lang } = useProgress();
  const pathname = usePathname();
  const conversation = zeoActiveConversation(snapshot);
  const messages = conversation?.messages ?? [];
  const busy = snapshot.streamingId !== null;

  const [input, setInput] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [prefs, setPrefs] = useState<WindowPrefs>(DEFAULT_PREFS);
  const [loaded, setLoaded] = useState(false);
  const [small, setSmall] = useState(false);
  const [moving, setMoving] = useState(false);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [unseen, setUnseen] = useState(0);
  const [showJump, setShowJump] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const savedScroll = useRef<Record<string, number>>({});
  const lastStreamLength = useRef(0);

  const activeTaskContext = useActiveZeoContext();
  const pageContext = useMemo<ZeoContext>(() => {
    const dsaXp = Object.values(progress.wins).reduce((sum, win) => sum + win.xp, 0);
    const weak = progress.mistakes
      .filter((item) => !item.resolved)
      .slice(-4)
      .map((item) => item.kind)
      .join(", ");
    return {
      ...activeTaskContext,
      ...context,
      page: pathname,
      level: dsaXp > 0 ? Math.max(1, Math.floor(dsaXp / 250) + 1) : 1,
      weak: weak || undefined,
      lang: lang === "te" ? "te" : lang === "hi" ? "hi" : "en",
    };
  }, [activeTaskContext, context, pathname, progress.wins, progress.mistakes, lang]);

  // A quest keeps one thread across the quest page, the studio and the floating
  // panel, so the learner can continue the same conversation.
  useEffect(() => {
    if (!open || !context?.questCode) return;
    zeoOpenWorkspace(`quest:${context.questCode}`, { title: context.questTitle ? `Quest ${context.questCode} · ${context.questTitle}`.slice(0, 60) : `Quest ${context.questCode}` });
  }, [open, context?.questCode, context?.questTitle]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    loadAiStatus().then((data) => {
      if (live) setStatus(data);
    });
    return () => {
      live = false;
    };
  }, [open]);

  useEffect(() => {
    setInput(zeoGetDraft(snapshot.activeId));
    setImage(null);
  }, [snapshot.activeId]);

  // Load the saved window geometry once. First visit: place it bottom-right.
  useEffect(() => {
    const saved = readPrefs();
    const view = viewportSize();
    const w = Math.min(saved.w, Math.max(MIN_SIZE.w, view.w - MARGIN * 2));
    const h = Math.min(saved.h, Math.max(MIN_SIZE.h, view.h - MARGIN * 2));
    const spot =
      saved.x !== null && saved.y !== null
        ? clampWindow(saved.x, saved.y, w, h)
        : clampWindow(view.w - w - 24, view.h - h - 24, w, h);
    setPrefs({ ...saved, w, h, ...spot });
    setLoaded(true);
  }, []);

  // On a phone the chat is a full height sheet, not a floating window.
  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const sync = () => setSmall(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  // Keep the window inside the viewport when the browser is resized.
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      setPrefs((current) => {
        const view = viewportSize();
        const w = Math.min(current.w, Math.max(MIN_SIZE.w, view.w - MARGIN * 2));
        const h = Math.min(current.h, Math.max(MIN_SIZE.h, view.h - MARGIN * 2));
        const spot =
          current.x !== null && current.y !== null
            ? clampWindow(current.x, current.y, w, h)
            : clampWindow(view.w - w - 24, view.h - h - 24, w, h);
        return { ...current, w, h, ...spot };
      });
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, [open]);

  const scrollToBottom = useCallback((smooth = false) => {
    const element = scroller.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    stick.current = true;
    setUnseen(0);
  }, []);

  // Follow new content only while the reader is near the bottom.
  useEffect(() => {
    if (!open) return;
    const element = scroller.current;
    if (!element) return;
    if (stick.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages.length, snapshot.activeId, open]);

  useEffect(() => {
    const last = messages[messages.length - 1];
    const length = last?.content.length ?? 0;
    if (last?.role === "assistant" && length !== lastStreamLength.current) {
      lastStreamLength.current = length;
      const element = scroller.current;
      if (element && stick.current) {
        element.scrollTop = element.scrollHeight;
      } else {
        setUnseen((value) => (value > 0 ? value : 1));
      }
    }
  }, [messages]);

  useEffect(() => {
    if (!open) return;
    setUnseen(0);
    setShowJump(false);
    lastStreamLength.current = 0;
    const element = scroller.current;
    if (!element) return;
    const saved = snapshot.activeId ? savedScroll.current[snapshot.activeId] : undefined;
    element.scrollTop = saved ?? element.scrollHeight;
    stick.current = saved === undefined || element.scrollHeight - saved - element.clientHeight < 120;
  }, [open, snapshot.activeId]);

  const onScroll = () => {
    const element = scroller.current;
    if (!element) return;
    const near = element.scrollHeight - element.scrollTop - element.clientHeight < 90;
    stick.current = near;
    setShowJump((current) => (current === !near ? current : !near));
    if (near) setUnseen(0);
    if (snapshot.activeId) savedScroll.current[snapshot.activeId] = element.scrollTop;
  };

  useEffect(() => {
    const element = composer.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(180, Math.max(48, element.scrollHeight))}px`;
  }, [input]);

  useEffect(() => {
    if (!snapshot.activeId) return;
    const timer = setTimeout(() => zeoSetDraft(snapshot.activeId, input), 250);
    return () => clearTimeout(timer);
  }, [input, snapshot.activeId]);

  useEffect(() => {
    if (busy || !autoSpeak) return;
    const last = [...messages].reverse().find((message) => message.role === "assistant" && message.content);
    if (last && !last.error) void speakMessage(last);
    // `speakMessage` is stable enough for this completion trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  const submit = (text: string, options: { task?: "chat" | "hint"; hintLevel?: number } = {}) => {
    const question = text.trim();
    if ((!question && !image) || busy) return;
    stick.current = true;
    setUnseen(0);
    void zeoSend(question, pageContext, { image, ...options });
    setInput("");
    setImage(null);
    if (snapshot.activeId) zeoSetDraft(snapshot.activeId, "");
  };

  const ask = (prompt: string) => submit(prompt);

  const speakMessage = async (message: ZeoMessage) => {
    const text = message.content.slice(0, 4000);
    if (!text) return;
    setSpeaking(message.id);
    try {
      const response = await fetch("/api/ai/voice", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: text.slice(0, 1100) }),
      });
      if (response.ok) {
        const blob = await response.blob();
        const audio = new Audio(URL.createObjectURL(blob));
        audio.onended = () => setSpeaking(null);
        audio.onerror = () => setSpeaking(null);
        await audio.play();
        return;
      }
    } catch {
      /* fall through to the browser voice */
    }
    if (!("speechSynthesis" in window)) {
      setSpeaking(null);
      toast("This browser cannot read text aloud.", "warn");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = snapshot.language === "te" ? "te-IN" : snapshot.language === "hi" ? "hi-IN" : "en-US";
    utterance.onend = () => setSpeaking(null);
    window.speechSynthesis.speak(utterance);
  };

  const copy = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(null), 1600);
      toast(`${label} copied.`, "ok");
    } catch {
      toast("The browser blocked the clipboard.", "warn");
    }
  };

  const listen = () => {
    const globalWindow = window as unknown as {
      webkitSpeechRecognition?: new () => SpeechEngine;
      SpeechRecognition?: new () => SpeechEngine;
    };
    const Engine = globalWindow.SpeechRecognition ?? globalWindow.webkitSpeechRecognition;
    if (!Engine) {
      toast("Speech input is not available in this browser. Type your question instead.", "warn");
      return;
    }
    const engine = new Engine();
    engine.lang = snapshot.language === "te" ? "te-IN" : snapshot.language === "hi" ? "hi-IN" : "en-US";
    engine.interimResults = false;
    engine.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript ?? "";
      setInput((current) => (current ? `${current} ${text}` : text));
    };
    engine.onerror = () => toast("Speech input stopped. Check the microphone permission.", "warn");
    engine.onend = () => setVoiceNote(null);
    engine.start();
    setVoiceNote("Listening…");
  };

  const attach = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast("Attach an image. Document reading is not connected yet.", "warn");
      return;
    }
    if (file.size > 900_000) {
      toast("Keep the image under about 900 KB so the request stays fast.", "warn");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImage(String(reader.result));
    reader.readAsDataURL(file);
  };

  const patchPrefs = (patch: Partial<WindowPrefs>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      writePrefs(next);
      return next;
    });
  };

  // Keyboard and reset controls for the vertical chat size.
  const resizeHeightTo = (value: number) => {
    setPrefs((current) => {
      const view = viewportSize();
      const maxH = Math.max(MIN_SIZE.h, view.h - (current.y ?? MARGIN) - MARGIN);
      const next = { ...current, h: Math.max(MIN_SIZE.h, Math.min(value, maxH)), minimized: false };
      writePrefs(next);
      return next;
    });
  };
  const resetSize = () => patchPrefs({ w: DEFAULT_PREFS.w, h: DEFAULT_PREFS.h, wide: false, minimized: false });
  const onHeightKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 48 : 24;
    if (event.key === "ArrowDown") resizeHeightTo(prefs.h + step);
    else if (event.key === "ArrowUp") resizeHeightTo(prefs.h - step);
    else if (event.key === "Home" || event.key === "Enter") resizeHeightTo(DEFAULT_PREFS.h);
    else if (event.key === "End") resizeHeightTo(100000);
    else return;
    event.preventDefault();
  };

  // Move the window with the arrow keys when the header has focus.
  const nudge = (dx: number, dy: number) => {
    setPrefs((current) => {
      if (current.x === null || current.y === null) return current;
      const next = { ...current, ...clampWindow(current.x + dx, current.y + dy, current.w, current.h) };
      writePrefs(next);
      return next;
    });
  };

  // Drag the window by its header. Buttons in the header keep working.
  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (small || fullscreen || prefs.x === null || prefs.y === null) return;
    if ((event.target as HTMLElement).closest("button, a, input, select, textarea, label")) return;
    event.preventDefault();
    const offsetX = event.clientX - prefs.x;
    const offsetY = event.clientY - prefs.y;
    setMoving(true);
    let latest = prefs;
    const onMove = (move: PointerEvent) => {
      latest = { ...latest, ...clampWindow(move.clientX - offsetX, move.clientY - offsetY, latest.w, latest.h) };
      setPrefs(latest);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setMoving(false);
      writePrefs(latest);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Resize from the left edge, right edge, bottom edge or the bottom-right corner.
  const startResize = (edge: "left" | "right" | "bottom" | "corner") => (event: ReactPointerEvent<HTMLDivElement>) => {
    if (small && edge !== "bottom") return;
    if (!small && (prefs.x === null || prefs.y === null)) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const base = prefs;
    const view = viewportSize();
    let latest = base;
    const onMove = (move: PointerEvent) => {
      const dx = move.clientX - startX;
      const dy = move.clientY - startY;
      let w = base.w;
      let h = base.h;
      if (edge === "left") {
        w = Math.max(MIN_SIZE.w, Math.min(base.w - dx, (base.x ?? 0) + base.w - MARGIN));
      } else if (edge === "right" || edge === "corner") {
        w = Math.max(MIN_SIZE.w, Math.min(base.w + dx, view.w - (base.x ?? 0) - MARGIN));
      }
      if (edge === "bottom" || edge === "corner") {
        h = Math.max(MIN_SIZE.h, Math.min(base.h + dy, view.h - (small ? 0 : base.y ?? 0) - MARGIN));
      }
      latest = {
        ...latest,
        w,
        h,
        x: edge === "left" ? (base.x ?? 0) + base.w - w : latest.x,
      };
      setPrefs(latest);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      writePrefs(latest);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Escape shrinks fullscreen first, then closes the floating window.
  useEffect(() => {
    if (!open || mode !== "panel") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (fullscreen) setFullscreen(false);
      else onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, mode, fullscreen, onClose]);

  const filteredHistory = useMemo(() => {
    const query = search.trim().toLowerCase();
    const visible = snapshot.conversations.filter((item) => (showArchived ? true : !item.archived));
    const matched = query
      ? visible.filter(
          (item) =>
            item.title.toLowerCase().includes(query) ||
            (item.folder ?? "").toLowerCase().includes(query) ||
            item.messages.some((message) => message.content.toLowerCase().includes(query)),
        )
      : visible;
    return [...matched].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }, [snapshot.conversations, search, showArchived]);

  const exportConversation = () => {
    if (!conversation) return;
    const text = zeoExportConversation(conversation.id);
    if (!text.trim()) return;
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${conversation.title.replace(/[^a-z0-9]+/gi, "-").slice(0, 40) || "zeo-conversation"}.md`;
    link.click();
    URL.revokeObjectURL(url);
    toast("Conversation exported as Markdown.", "ok");
  };

  if (!open) return null;

  const live = status?.anyConfigured ?? false;
  const statusText = status ? (live ? "Live model" : "Local guide") : "Checking connection";
  // The floating window uses its saved place and size. On a phone, and in
  // fullscreen, the stylesheet places it instead.
  const floating = mode === "panel" && !fullscreen && !small && loaded && prefs.x !== null && prefs.y !== null;
  const wideWidth = Math.max(prefs.w, Math.min(980, viewportSize().w - MARGIN * 2));
  const windowStyle: CSSProperties | undefined = floating
    ? {
        left: `${prefs.x}px`,
        top: `${prefs.y}px`,
        right: "auto",
        bottom: "auto",
        width: `${prefs.wide ? wideWidth : prefs.w}px`,
        height: `${prefs.minimized ? HEADER_HEIGHT : prefs.h}px`,
      }
    : mode === "panel" && small && !fullscreen && loaded
      ? { height: `${prefs.minimized ? HEADER_HEIGHT : prefs.h}px` }
      : undefined;
  const wrapperClass =
    mode === "page"
      ? "zeo-chat-page"
      : `zeo-chat-panel${fullscreen ? " fullscreen" : ""}${prefs.wide ? " zeo-wide" : ""}${prefs.minimized ? " minimized" : ""}${
          moving ? " moving" : ""
        }${small ? " zeo-small" : ""}`;

  return (
    <section
      className={wrapperClass}
      style={windowStyle}
      role="dialog"
      aria-modal={mode === "panel" && fullscreen}
      aria-label="Professor Zora chat"
    >
      {mode === "panel" && !fullscreen && !prefs.minimized ? (
        <>
          {!small ? (
            <>
              <div className="zeo-resize zeo-resize-left" onPointerDown={startResize("left")} aria-hidden="true" />
              <div className="zeo-resize zeo-resize-right" onPointerDown={startResize("right")} aria-hidden="true" />
              <div className="zeo-resize zeo-resize-corner" onPointerDown={startResize("corner")} aria-hidden="true" />
            </>
          ) : null}
          <div
            className="zeo-resize zeo-resize-bottom"
            onPointerDown={startResize("bottom")}
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize Professor Zora chat height. Drag, or use the arrow keys."
            aria-valuenow={prefs.h}
            aria-valuemin={MIN_SIZE.h}
            tabIndex={0}
            onKeyDown={onHeightKey}
          >
            <span className="zeo-resize-grip" aria-hidden="true" />
          </div>
        </>
      ) : null}

      <header
        className="zeo-chat-header zeo-drag"
        onPointerDown={startDrag}
        tabIndex={mode === "panel" && !small && !fullscreen ? 0 : -1}
        aria-label={mode === "panel" ? "Professor Zora window. Drag to move, or use the arrow keys." : undefined}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 48 : 16;
          if (event.key === "ArrowLeft") nudge(-step, 0);
          else if (event.key === "ArrowRight") nudge(step, 0);
          else if (event.key === "ArrowUp") nudge(0, -step);
          else if (event.key === "ArrowDown") nudge(0, step);
          else return;
          event.preventDefault();
        }}
      >
          <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#0b5f79] bg-[#072839]">
            {busy ? (
              <span className="absolute inset-0 animate-ping rounded-xl border border-cyan/40" aria-hidden="true" />
            ) : null}
            <ShadowChibi size={34} state={busy ? "busy" : "idle"} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="title-3 text-ink">Professor Zora</p>
              <span className="zeo-status inline-flex items-center gap-1 text-[11px] text-mint">
                <span className={`h-1.5 w-1.5 rounded-full ${busy ? "animate-pulse bg-gold" : live ? "bg-mint" : "bg-dim"}`} />
                {busy ? "Writing" : statusText}
              </span>
            </div>
            <p className="zeo-subtitle truncate text-xs text-dim">
              Mentor · {conversation?.title ?? "New conversation"}
              {status?.zeo?.budget ? ` · ${Math.round(status.zeo.budget.tokens / 1000)}k tokens today` : ""}
            </p>
          </div>

          <div className="flex items-center gap-0.5">
            <IconButton label="New conversation" onClick={() => zeoNewConversation()}>
              <Plus size={16} aria-hidden="true" />
            </IconButton>
            <IconButton
              label="Conversation history"
              pressed={historyOpen}
              onClick={() => setHistoryOpen((value) => !value)}
            >
              <ClockCounterClockwise size={16} aria-hidden="true" />
            </IconButton>
            <IconButton
              label={autoSpeak ? "Voice replies on" : "Voice replies off"}
              pressed={autoSpeak}
              onClick={() => {
                setAutoSpeak((value) => !value);
                toast(autoSpeak ? "Voice replies off." : "Professor Zora will read each finished answer aloud.", "info");
              }}
            >
              <SpeakerHigh size={16} aria-hidden="true" />
            </IconButton>
            <IconButton label="Language and settings" pressed={menuOpen} onClick={() => setMenuOpen((value) => !value)}>
              <Translate size={16} aria-hidden="true" />
            </IconButton>
            {mode === "panel" ? (
              <>
                <IconButton label="Reset chat size" onClick={resetSize}>
                  <ArrowClockwise size={16} aria-hidden="true" />
                </IconButton>
                <IconButton
                  label={prefs.wide ? "Narrow chat" : "Expand chat"}
                  pressed={prefs.wide}
                  onClick={() => patchPrefs({ wide: !prefs.wide })}
                >
                  {prefs.wide ? <CornersIn size={16} aria-hidden="true" /> : <CornersOut size={16} aria-hidden="true" />}
                </IconButton>
                <IconButton
                  label={prefs.minimized ? "Restore chat" : "Minimize chat"}
                  pressed={prefs.minimized}
                  onClick={() => patchPrefs({ minimized: !prefs.minimized })}
                >
                  <Minus size={16} aria-hidden="true" />
                </IconButton>
                <IconButton
                  label={fullscreen ? "Leave fullscreen" : "Maximize chat"}
                  onClick={() => setFullscreen((value) => !value)}
                >
                  {fullscreen ? <CornersIn size={16} aria-hidden="true" /> : <CornersOut size={16} aria-hidden="true" />}
                </IconButton>
                <IconButton label="Close Professor Zora" onClick={() => onClose?.()}>
                  <X size={16} aria-hidden="true" />
                </IconButton>
              </>
            ) : (
              <Link
                href="/account"
                aria-label="Professor Zora settings"
                className="grid h-9 w-9 place-items-center rounded-lg text-dim hover:bg-panel hover:text-ink"
              >
                <GearSix size={16} aria-hidden="true" />
              </Link>
            )}
          </div>
        </header>

        {menuOpen ? (
          <div className="flex flex-wrap items-center gap-2 border-b border-[#26344d] bg-[#0b1424] px-4 py-2">
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <Translate size={13} aria-hidden="true" /> Reply language
              <select
                value={snapshot.language}
                onChange={(event) => zeoSetLanguage(event.target.value)}
                className="rounded border border-line bg-panel px-2 py-1 text-xs text-ink"
              >
                {AI_LANGUAGES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5 rounded border border-line px-2 py-1 text-xs text-muted">
              <input
                type="checkbox"
                checked={snapshot.localOnly}
                onChange={(event) => zeoSetLocalOnly(event.target.checked)}
                className="accent-[#00bfff]"
              />
              Local model only
            </label>
            <label className="flex items-center gap-1.5 text-xs text-muted">
              Answer length
              <select
                value={snapshot.mode}
                onChange={(event) => {
                  zeoSetMode(event.target.value as "quick" | "normal" | "detailed" | "deep");
                  toast(`New answers use ${event.target.value} mode.`, "info");
                }}
                className="rounded border border-line bg-panel px-2 py-1 text-xs text-ink"
              >
                <option value="quick">Quick</option>
                <option value="normal">Normal</option>
                <option value="detailed">Detailed</option>
                <option value="deep">Deep learning</option>
              </select>
            </label>
            <button
              type="button"
              onClick={exportConversation}
              className="rounded border border-line px-2 py-1 text-xs text-muted hover:text-ink"
            >
              Export chat
            </button>
            <button
              type="button"
              onClick={() => {
                setSyncing(true);
                void zeoPullAccount()
                  .then((result) => {
                    toast(
                      result.skipped
                        ? "Sign in to keep conversations on your account. They stay saved on this device."
                        : `Account sync: ${result.added} added, ${result.updated} updated.`,
                      result.skipped ? "info" : "ok",
                    );
                  })
                  .finally(() => setSyncing(false));
              }}
              disabled={syncing}
              className="rounded border border-line px-2 py-1 text-xs text-muted hover:text-ink disabled:opacity-60"
            >
              {syncing ? "Syncing…" : "Sync account"}
            </button>
            <Link href="/settings/memory" className="text-xs text-cyan underline underline-offset-2">
              Memory
            </Link>
            <Link href="/settings/performance" className="text-xs text-cyan underline underline-offset-2">
              Performance
            </Link>
            <Link href="/help" className="text-xs text-cyan underline underline-offset-2">
              Limits and privacy
            </Link>
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1">
          {historyOpen ? (
            <aside className="flex w-full max-w-[260px] shrink-0 flex-col border-r border-[#26344d] bg-[#0a1120]">
              <div className="border-b border-[#26344d] p-2">
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search conversations"
                  aria-label="Search conversations"
                  className="w-full rounded border border-line bg-panel px-2 py-1.5 text-xs text-ink outline-none focus:border-cyan"
                />
                <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-dim">
                  <input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} className="h-3 w-3 accent-[#2bd4e8]" />
                  Show archived
                </label>
                {zeoFolders().length > 0 ? (
                  <p className="mt-1 text-[10px] text-dim">Folders: {zeoFolders().join(", ")}</p>
                ) : null}
              </div>
              <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1.5">
                {filteredHistory.map((item) => (
                  <li key={item.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        zeoSelectConversation(item.id);
                        setHistoryOpen(false);
                      }}
                      className={`min-w-0 flex-1 truncate rounded px-2 py-1.5 text-left text-xs ${
                        item.id === snapshot.activeId ? "bg-panel text-ink" : "text-muted hover:bg-panel/60"
                      }`}
                    >
                      {item.pinned ? "★ " : ""}{item.title}
                      <span className="block text-[10px] text-dim">
                        {item.messages.length} messages{item.folder ? ` · ${item.folder}` : ""}{item.archived ? " · archived" : ""}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => zeoPinConversation(item.id, !item.pinned)}
                      aria-label={item.pinned ? `Unpin ${item.title}` : `Pin ${item.title}`}
                      aria-pressed={Boolean(item.pinned)}
                      className={`rounded p-1 ${item.pinned ? "text-gold" : "text-dim hover:text-ink"}`}
                    >
                      <BookmarkSimple size={12} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => zeoArchiveConversation(item.id, !item.archived)}
                      aria-label={item.archived ? `Restore ${item.title}` : `Archive ${item.title}`}
                      className="rounded p-1 text-dim hover:text-ink"
                    >
                      <ClockCounterClockwise size={12} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => zeoDeleteConversation(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="rounded p-1 text-dim hover:text-[#ff9a9a]"
                    >
                      <Trash size={12} aria-hidden="true" />
                    </button>
                  </li>
                ))}
                {filteredHistory.length === 0 ? <li className="px-2 py-1 text-xs text-dim">No match.</li> : null}
              </ul>
              <button
                type="button"
                onClick={() => {
                  zeoNewConversation();
                  setHistoryOpen(false);
                }}
                className="m-2 rounded-lg border border-line px-2 py-1.5 text-xs text-cyan hover:bg-panel"
              >
                + New conversation
              </button>
            </aside>
          ) : null}

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="relative min-h-0 flex-1">
            <div ref={scroller} onScroll={onScroll} className="zeo-chat-messages scrollbar-slim h-full">
              {messages.length === 0 ? (
                <div className="mx-auto max-w-[560px] py-4">
                  <div className="mb-4 flex items-center gap-3">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl border border-[#0b5f79] bg-[#072839]">
                      <ShadowChibi size={42} />
                    </span>
                    <div>
                      <p className="heading-6 text-ink">How can I help you learn?</p>
                      <p className="text-sm text-muted">I explain concepts, errors and tradeoffs. I give hints, not finished graded answers.</p>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {[
                      "Explain how a hash map works in simple words",
                      "Why is my loop slow?",
                      "Explain this error in my code",
                      "What is the time complexity of binary search?",
                    ].map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => ask(suggestion)}
                        className="rounded-xl border border-line bg-[#101a2e] px-3 py-2.5 text-left text-sm text-muted transition-colors hover:border-[#33507f] hover:text-ink"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                  <p className="mt-4 text-xs text-dim">
                    Your progress is used only to pick a level of explanation. Keys stay on the server.
                  </p>
                </div>
              ) : (
                messages.map((message) => {
                  const streaming = snapshot.streamingId === message.id;
                  const isUser = message.role === "user";
                  return (
                    <article key={message.id} className={`zeo-message flex gap-3 ${isUser ? "justify-end" : ""}`}>
                      {!isUser ? (
                        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#0b5f79] bg-[#072839]">
                          <Sparkle size={14} className="text-cyan" weight="fill" aria-hidden="true" />
                        </span>
                      ) : null}
                      <div className={`min-w-0 ${isUser ? "max-w-[85%]" : "flex-1"}`}>
                        <div
                          className={
                            isUser
                              ? "rounded-2xl rounded-br-md border border-[#22375c] bg-[#152542] px-4 py-3 text-[16px] leading-[1.7] whitespace-pre-wrap break-words text-ink"
                              : "text-ink"
                          }
                        >
                          {isUser ? (
                            message.content
                          ) : streaming || message.stopped ? (
                            <p className="whitespace-pre-wrap break-words">
                              {message.content}
                              {streaming ? <span className="ml-0.5 inline-block h-4 w-2 animate-pulse bg-cyan align-middle" /> : null}
                            </p>
                          ) : message.error ? (
                            <div className="rounded-xl border border-[#6b5620] bg-[#221b07] px-4 py-3 text-[#f1d9a3]">
                              <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
                                <Warning size={15} aria-hidden="true" /> Professor Zora could not finish this answer
                              </p>
                              <p className="whitespace-pre-wrap break-words">{message.content}</p>
                              <button
                                type="button"
                                onClick={() => zeoRegenerate(pageContext)}
                                className="mt-2 rounded-lg border border-[#6b5620] px-2.5 py-1 text-xs font-semibold text-gold hover:bg-[#2a2208]"
                              >
                                Retry
                              </button>
                            </div>
                          ) : (
                            <Markdown text={message.content} />
                          )}
                        </div>

                        {!isUser && message.truncated && !streaming ? (
                          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-[#6b5620] bg-[#221b07] px-3 py-2 text-xs text-[#f1d9a3]">
                            <Warning size={13} aria-hidden="true" />
                            This answer reached the output limit, so the end may be missing.
                            <button
                              type="button"
                              onClick={() => zeoContinue(pageContext)}
                              className="rounded border border-[#6b5620] px-2 py-0.5 font-semibold text-gold hover:bg-[#2a2208]"
                            >
                              Finish this answer
                            </button>
                          </div>
                        ) : null}

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-dim">
                          {!isUser ? (
                            <>
                              {message.provider ? <span>{message.provider}</span> : null}
                              {message.cached ? <span className="text-mint">cached</span> : null}
                              {message.guarded ? <span className="text-gold">hint safe</span> : null}
                              <span>{new Date(message.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                            </>
                          ) : null}
                        </div>

                        {!isUser && message.content && !streaming ? (
                          <div className="mt-2 flex flex-wrap items-center gap-1">
                            <Action
                              label={copied === message.id ? "Copied" : "Copy"}
                              onClick={() => void copy(message.id, message.content, "Answer")}
                            >
                              {copied === message.id ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                            </Action>
                            {firstCodeBlock(message.content) ? (
                              <Action
                                label="Copy code"
                                onClick={() => void copy(`${message.id}-code`, firstCodeBlock(message.content) ?? "", "Code")}
                              >
                                <Copy size={12} aria-hidden="true" /> code
                              </Action>
                            ) : null}
                            <Action
                              label={speaking === message.id ? "Stop reading" : "Read aloud"}
                              onClick={() => {
                                if (speaking === message.id) {
                                  window.speechSynthesis?.cancel();
                                  setSpeaking(null);
                                } else {
                                  void speakMessage(message);
                                }
                              }}
                            >
                              <SpeakerHigh size={12} aria-hidden="true" />
                            </Action>
                            <Action label="Regenerate" onClick={() => zeoRegenerate(pageContext)}>
                              <ArrowClockwise size={12} aria-hidden="true" />
                            </Action>
                            <Action label="Continue" onClick={() => zeoContinue(pageContext)}>
                              <ChatsCircle size={12} aria-hidden="true" /> finish
                            </Action>
                            <Action
                              label="Save to notes"
                              onClick={() => {
                                const ok = zeoSaveNote(conversation?.title ?? "Professor Zora note", message.content);
                                toast(ok ? "Saved to notes on this device." : "Notes could not be saved.", ok ? "ok" : "warn");
                              }}
                            >
                              <NotePencil size={12} aria-hidden="true" /> notes
                            </Action>
                            <Action
                              label="Bookmark"
                              onClick={() => {
                                const ok = zeoBookmark(conversation?.title ?? "Professor Zora answer", message.content);
                                toast(ok ? "Bookmarked." : "The bookmark was not saved.", ok ? "ok" : "warn");
                              }}
                            >
                              <BookmarkSimple size={12} aria-hidden="true" />
                            </Action>
                            <Action label="Helpful" onClick={() => toast("Thanks. This answer is marked helpful.", "ok")}>
                              <ThumbsUp size={12} aria-hidden="true" />
                            </Action>
                            <Action
                              label="Report incorrect information"
                              onClick={() => toast("Report noted on this device. Check the answer against official docs.", "warn")}
                            >
                              <ThumbsDown size={12} aria-hidden="true" />
                            </Action>
                            {ACTIONS.map((action) => (
                              <Action
                                key={action.id}
                                label={action.label}
                                onClick={() => ask(`${action.prompt ?? action.label}\n\nPrevious answer:\n${message.content.slice(0, 1200)}`)}
                              >
                                {action.label}
                              </Action>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </article>
                  );
                })
              )}
              {busy ? (
                <p className="mb-3 flex items-center gap-2 text-xs text-dim" aria-live="polite">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan" /> Professor Zora is writing…
                </p>
              ) : null}
            </div>

            {showJump || unseen > 0 ? (
              <button
                type="button"
                onClick={() => scrollToBottom(true)}
                className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#0b5f79] bg-[#072839] px-3 py-1.5 text-xs font-semibold text-cyan shadow-lg"
              >
                <ArrowDown size={13} aria-hidden="true" />
                {unseen > 0 ? "New reply" : "Jump to latest"}
              </button>
            ) : null}
            </div>

            <div className="zeo-chat-composer zeo-composer-safe">
              {image ? (
                <div className="mb-2 flex items-center gap-2 rounded-lg border border-line bg-panel px-2 py-1.5">
                  <ImageSquare size={14} className="text-cyan" aria-hidden="true" />
                  <span className="flex-1 text-xs text-muted">Image ready for a vision model.</span>
                  <button type="button" onClick={() => setImage(null)} aria-label="Remove image" className="text-dim hover:text-ink">
                    <X size={13} aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              <div className="flex items-end gap-2">
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={listen}
                    aria-label="Speak your question"
                    className="grid h-8 w-8 place-items-center rounded-lg border border-line text-dim hover:text-ink"
                  >
                    <Microphone size={15} aria-hidden="true" />
                  </button>
                  <label
                    className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg border border-line text-dim hover:text-ink"
                    aria-label="Attach a screenshot"
                  >
                    <ImageSquare size={15} aria-hidden="true" />
                    <input type="file" accept="image/*" className="sr-only" onChange={(event) => attach(event.target.files?.[0])} />
                  </label>
                </div>
                <label htmlFor="zeo-composer" className="sr-only">
                  Message Professor Zora
                </label>
                <textarea
                  id="zeo-composer"
                  ref={composer}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      submit(input);
                    }
                  }}
                  onFocus={() => {
                    if (stick.current) setTimeout(() => scrollToBottom(), 50);
                  }}
                  placeholder="Ask Professor Zora anything about code, errors or concepts…"
                  className="min-h-[48px] flex-1 rounded-xl border border-line bg-panel px-3 py-3 text-ink outline-none placeholder:text-dim focus:border-cyan"
                />
                {busy ? (
                  <button
                    type="button"
                    onClick={() => zeoStop()}
                    className="flex h-11 items-center gap-1.5 rounded-xl border border-[#6a2530] bg-[#2a0d12] px-3 text-sm font-semibold text-[#ffb3b3]"
                    aria-label="Stop generating"
                  >
                    <Stop size={14} aria-hidden="true" /> Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => submit(input)}
                    disabled={!input.trim() && !image}
                    className="grid h-11 w-11 place-items-center rounded-xl bg-electric text-void disabled:bg-[#1b3450] disabled:text-[#6f8099]"
                    aria-label="Send message"
                  >
                    <PaperPlaneRight size={18} weight="fill" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-dim">
                <span className="inline-flex items-center gap-1.5">
                  <ProviderBadge status={status} />
                  {voiceNote ? <span className="text-gold">{voiceNote}</span> : null}
                  {snapshot.localOnly ? <span>Local only</span> : null}
                </span>
                <span className="hidden sm:inline">
                  Enter sends · Shift+Enter adds a line ·{" "}
                  <Link href="/help" className="underline underline-offset-2 hover:text-muted">
                    limits
                  </Link>
                </span>
              </div>
            </div>
          </div>
        </div>
    </section>
  );
}

function IconButton({
  label,
  onClick,
  pressed,
  children,
}: {
  label: string;
  onClick: () => void;
  pressed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`grid h-9 w-9 place-items-center rounded-lg border border-transparent transition-colors hover:border-line hover:bg-panel ${
        pressed ? "text-cyan" : "text-dim hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function Action({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className="inline-flex items-center gap-1 rounded-md border border-transparent px-1.5 py-1 text-[11px] text-dim transition-colors hover:border-line hover:text-ink"
    >
      {children}
    </button>
  );
}

export function ZeoLauncher({ onOpen }: { onOpen: () => void }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const movedRef = useRef(false);
  const suppressClickRef = useRef(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("zora.zeo.pos");
      if (!raw) return;
      const parsed = JSON.parse(raw) as { x?: number; y?: number };
      if (typeof parsed.x === "number" && typeof parsed.y === "number") {
        setPos({
          x: Math.min(Math.max(4, parsed.x), Math.max(4, window.innerWidth - 130)),
          y: Math.min(Math.max(4, parsed.y), Math.max(4, window.innerHeight - 130)),
        });
      }
    } catch {
      /* default bottom-right position */
    }
  }, []);

  const savePos = (next: { x: number; y: number }) => {
    setPos(next);
    try {
      window.localStorage.setItem("zora.zeo.pos", JSON.stringify(next));
    } catch {
      /* position still applies for this visit */
    }
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = { startX: event.clientX, startY: event.clientY, originX: rect.left, originY: rect.top };
    movedRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!movedRef.current && Math.hypot(dx, dy) < 5) return;
    movedRef.current = true;
    const width = buttonRef.current?.offsetWidth ?? 108;
    const height = buttonRef.current?.offsetHeight ?? 108;
    setPos({
      x: Math.min(Math.max(4, drag.originX + dx), Math.max(4, window.innerWidth - width - 4)),
      y: Math.min(Math.max(4, drag.originY + dy), Math.max(4, window.innerHeight - height - 4)),
    });
  };

  const onPointerUp = () => {
    if (dragRef.current && movedRef.current) {
      suppressClickRef.current = true;
      if (pos) savePos(pos);
    }
    dragRef.current = null;
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={() => {
        if (suppressClickRef.current) {
          suppressClickRef.current = false;
          return;
        }
        onOpen();
      }}
      aria-label="Open Professor Zora, the AI mentor"
      title="Ask Zora (Ctrl+J). Drag to move."
      className="zeo-launcher group fixed z-40 flex touch-none items-end gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#45E8F2]"
      style={pos ? { left: pos.x, top: pos.y, right: "auto", bottom: "auto" } : { right: 16, bottom: 16 }}
    >
      <span className="mb-9 rounded-2xl rounded-br-md border border-[#E4CEFF]/60 bg-[#D9B8FF] px-3.5 py-2 text-sm font-extrabold text-[#1B1428] shadow-[0_10px_28px_-12px_rgba(187,134,252,0.9)] transition-transform duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        Ask Zora
      </span>
      <img
        src={ZORA_ASSETS.professorZora.webp}
        alt=""
        width={112}
        height={112}
        draggable={false}
        className="h-[96px] w-[96px] select-none object-contain drop-shadow-[0_14px_26px_rgba(0,0,0,0.55)] transition-transform duration-200 group-hover:-translate-y-1 sm:h-[112px] sm:w-[112px]"
      />
    </button>
  );
}
