"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type {
  AvatarConfig,
  CodeLang,
  Flashcard,
  LearnerPrefs,
  Lang,
  LessonCompletion,
  LearningMode,
  Mistake,
  MistakeKind,
  Note,
  Onboarding,
  RpgState,
  Progress,
  Settings,
  Win,
} from "@/lib/types";
import { gradeReview, newReview } from "@/lib/intelligence/revision";
import { rankFor } from "@/lib/worlds";
import { QUESTS } from "@/lib/quests";
import { rpgLevel, xpForLevel } from "@/lib/rpg";
import { DEFAULT_PROFILE_CONFIG, normalizeProfileConfig, type ProfileConfig } from "@/lib/profile-config";
import { WorldHuntersPresenceProvider } from "./world-hunters/PresenceProvider";
import {
  applyCheckOutcome,
  awardCompletion,
  defaultV2,
  levelInfo,
  mergeV2,
  normalizeV2,
  pauseAttempt,
  recordFailedCheck,
  refundHint,
  resumeAttempt,
  setDraft,
  settleAttempt,
  startAttempt,
  useHint as applyHint,
  type AwardResult,
  type CheckOutcome,
  type CheckStatus,
  type FailureResult,
  type HintResult,
  type V2State,
} from "@/lib/curriculum/v2/engine";

const KEY = "zora.progress.v1";
const LEVEL_XP = 250;

export const ACHIEVEMENTS = [
  { id: "first-win", name: "First spark", detail: "Win your first quest.", icon: "spark" },
  { id: "boss-1", name: "Guardian down", detail: "Defeat a world boss.", icon: "shield" },
  { id: "world-1", name: "Valley cleared", detail: "Finish every quest in a world.", icon: "map" },
  { id: "both-paths", name: "Two roads", detail: "Win a quest on both paths.", icon: "split" },
  { id: "level-3", name: "Rising hunter", detail: "Reach level 3.", icon: "flame" },
  { id: "streak-3", name: "Three days", detail: "Learn three days in a row.", icon: "calendar" },
  { id: "independent-10", name: "Own solutions", detail: "Win ten quests without a hint.", icon: "brain" },
  { id: "track-dsa", name: "DSA hunter", detail: "Finish the DSA track.", icon: "tree" },
  { id: "track-fs", name: "Architect", detail: "Finish the Full Stack track.", icon: "layers" },
];

export function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function defaultProgress(): Progress {
  return {
    version: 1,
    name: "Hunter",
    path: null,
    onboarding: {
      done: false,
      goal: "both",
      mode: "ultimate",
      language: "javascript",
      developerClass: "explorer",
      assessment: { score: 0, total: 0, at: "" },
      startedAt: "",
    },
    createdAt: new Date().toISOString(),
    wins: {},
    drafts: {},
    reflections: {},
    attempts: {},
    hints: {},
    timeSpentSec: 0,
    streakCount: 0,
    streakDay: null,
    achievements: [],
    lessonsDone: {},
    lessonsCompleted: {},
    mistakes: [],
    reviews: {},
    plans: {},
    focus: [],
    notes: [],
    flashcards: [],
    prefs: { recommendations: true, persistHistory: true, voice: true, analytics: true },
    rpg: {
      avatar: { skin: 0, hair: 0, hairColor: 0, eyes: 0, outfit: 0, accessory: 0, aura: 0 },
      title: null,
      playerClass: null,
      cosmetics: [],
      equipped: [],
      boss: {},
      story: { seen: [], skipped: false },
      arena: { survivalBest: 0, timeAttackBest: 0, reverseBest: 0 },
      companion: null,
      serverXp: 0,
      claimed: [],
    },
    settings: {
      lang: "en",
      theme: "dark",
      reducedMotion: false,
      highContrast: false,
      editorFontSize: 14,
      gradeLanguage: "javascript",
    },
    aiConsent: false,
    v2: defaultV2(),
  };
}

function load(): Progress | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Progress;
    if (parsed.version !== 1) return null;
    return {
      ...defaultProgress(),
      ...parsed,
      reflections: parsed.reflections ?? {},
      onboarding: { ...defaultProgress().onboarding, ...(parsed.onboarding ?? {}) },
      mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
      reviews: parsed.reviews ?? {},
      plans: parsed.plans ?? {},
      focus: Array.isArray(parsed.focus) ? parsed.focus : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
      prefs: { ...defaultProgress().prefs, ...(parsed.prefs ?? {}) },
      rpg: {
        ...defaultProgress().rpg,
        ...(parsed.rpg ?? {}),
        avatar: { ...defaultProgress().rpg.avatar, ...(parsed.rpg?.avatar ?? {}) },
        story: { ...defaultProgress().rpg.story, ...(parsed.rpg?.story ?? {}) },
        arena: { ...defaultProgress().rpg.arena, ...(parsed.rpg?.arena ?? {}) },
      },
      lessonsCompleted: parsed.lessonsCompleted ?? {},
      settings: { ...defaultProgress().settings, ...parsed.settings },
      v2: normalizeV2(parsed.v2),
    };
  } catch {
    return null;
  }
}

function earliestByAt<T extends string | { at: string }>(a: Record<string, T>, b: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = { ...a };
  const at = (value: T) => (typeof value === "string" ? value : value.at);
  for (const [key, item] of Object.entries(b ?? {})) {
    const old = out[key];
    out[key] = old ? (at(old) <= at(item) ? old : item) : item;
  }
  return out;
}

function maxByKey(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { ...a };
  for (const [key, value] of Object.entries(b ?? {})) out[key] = Math.max(out[key] ?? 0, value ?? 0);
  return out;
}

/**
 * Joins two copies of the same learner progress without losing work.
 * Rewards and completions are unioned and deduplicated by quest or level id,
 * so a win in one tab is kept when another tab saves. Maps never shrink.
 */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const base = defaultProgress();
  const wins: Progress["wins"] = { ...(a.wins ?? {}) };
  for (const [id, win] of Object.entries(b.wins ?? {})) {
    const old = wins[id];
    wins[id] = old
      ? { ...old, xp: Math.max(old.xp, win.xp), at: old.at && win.at ? (old.at < win.at ? old.at : win.at) : old.at || win.at }
      : win;
  }
  const mistakeMap = new Map<string, Mistake>();
  for (const item of [...(a.mistakes ?? []), ...(b.mistakes ?? [])]) {
    const old = mistakeMap.get(item.id);
    mistakeMap.set(item.id, old ? { ...old, resolved: old.resolved || item.resolved } : item);
  }
  const notes = new Map<string, Note>();
  for (const item of [...(a.notes ?? []), ...(b.notes ?? [])]) notes.set(item.id, item);
  const flashcards = new Map<string, Flashcard>();
  for (const item of [...(a.flashcards ?? []), ...(b.flashcards ?? [])]) flashcards.set(item.id, item);
  const rpgA = { ...base.rpg, ...(a.rpg ?? {}) };
  const rpgB = { ...base.rpg, ...(b.rpg ?? {}) };
  return {
    ...base,
    ...a,
    ...b,
    onboarding: { ...base.onboarding, ...(a.onboarding ?? {}), ...(b.onboarding ?? {}) },
    prefs: { ...base.prefs, ...(a.prefs ?? {}), ...(b.prefs ?? {}) },
    settings: { ...base.settings, ...(a.settings ?? {}), ...(b.settings ?? {}) },
    wins,
    lessonsDone: earliestByAt(a.lessonsDone ?? {}, b.lessonsDone ?? {}),
    lessonsCompleted: earliestByAt(a.lessonsCompleted ?? {}, b.lessonsCompleted ?? {}),
    attempts: maxByKey(a.attempts ?? {}, b.attempts ?? {}),
    hints: maxByKey(a.hints ?? {}, b.hints ?? {}),
    drafts: { ...(a.drafts ?? {}), ...(b.drafts ?? {}) },
    reflections: { ...(a.reflections ?? {}), ...(b.reflections ?? {}) },
    reviews: { ...(a.reviews ?? {}), ...(b.reviews ?? {}) },
    plans: { ...(a.plans ?? {}), ...(b.plans ?? {}) },
    achievements: [...new Set([...(a.achievements ?? []), ...(b.achievements ?? [])])],
    mistakes: [...mistakeMap.values()].sort((x, y) => y.at.localeCompare(x.at)).slice(0, 200),
    notes: [...notes.values()].slice(0, 100),
    flashcards: [...flashcards.values()].slice(-200),
    timeSpentSec: Math.max(a.timeSpentSec ?? 0, b.timeSpentSec ?? 0),
    v2: mergeV2(normalizeV2(a.v2), normalizeV2(b.v2)),
    rpg: {
      ...rpgA,
      ...rpgB,
      avatar: { ...base.rpg.avatar, ...(rpgA.avatar ?? {}), ...(rpgB.avatar ?? {}) },
      story: {
        seen: [...new Set([...(rpgA.story?.seen ?? []), ...(rpgB.story?.seen ?? [])])],
        skipped: Boolean(rpgA.story?.skipped || rpgB.story?.skipped),
      },
      arena: { ...rpgA.arena, ...rpgB.arena },
      boss: maxByKey(rpgA.boss ?? {}, rpgB.boss ?? {}),
      claimed: [...new Set([...(rpgA.claimed ?? []), ...(rpgB.claimed ?? [])])],
      serverXp: Math.max(rpgA.serverXp ?? 0, rpgB.serverXp ?? 0),
    },
  };
}

/** Studied, completed and mastered are separate states. */
export function levelStatus(p: Progress, level: number): "none" | "studied" | "completed" | "mastered" {
  const done = p.lessonsCompleted?.[String(level)];
  if (done) return done.mastered ? "mastered" : "completed";
  return p.lessonsDone[String(level)] ? "studied" : "none";
}

export function pathXp(p: Progress, path: "dsa" | "fullstack"): number {
  return QUESTS.filter((q) => q.path === path && p.wins[q.id]).reduce((sum, q) => sum + p.wins[q.id].xp, 0);
}

export function totalXp(p: Progress): number {
  return pathXp(p, "dsa") + pathXp(p, "fullstack");
}

/** One level rule for every page. Uses the shared XP table in lib/rpg. */
export function pathLevel(xp: number): number {
  return rpgLevel(xp);
}

export function levelProgress(xp: number): { level: number; into: number; need: number; pct: number } {
  const level = rpgLevel(xp);
  if (level >= 100) return { level: 100, into: LEVEL_XP, need: LEVEL_XP, pct: 100 };
  const base = xpForLevel(level);
  const into = Math.max(0, xp - base);
  return { level, into, need: LEVEL_XP, pct: Math.round((into / LEVEL_XP) * 100) };
}

export function questUnlocked(p: Progress, id: string): boolean {
  const quest = QUESTS.find((q) => q.id === id);
  if (!quest) return false;
  if (quest.index === 1) return true;
  const prev = QUESTS.find((q) => q.path === quest.path && q.world === quest.world && q.index === quest.index - 1);
  return Boolean(prev && p.wins[prev.id]);
}

export function nextQuest(p: Progress, path: "dsa" | "fullstack") {
  const list = QUESTS.filter((q) => q.path === path).sort((a, b) => a.world - b.world || a.index - b.index);
  const next = list.find((q) => !p.wins[q.id] && questUnlocked(p, q.id));
  if (next) return next;
  return list.find((q) => !p.wins[q.id] && questUnlocked(p, q.id)) ?? list.find((q) => !p.wins[q.id]) ?? list[0];
}

type Ctx = {
  progress: Progress;
  ready: boolean;
  setPath: (path: Progress["path"]) => void;
  setLearningMode: (mode: LearningMode) => void;
  markLevelDone: (level: number) => void;
  unmarkLevelDone: (level: number) => void;
  completeLevel: (
    level: number,
    evidence: { testsPassed: number; testsTotal: number; quizCorrect: boolean; firstTry?: boolean },
  ) => boolean;
  recordMistake: (input: { questId: string; kind: MistakeKind; detail: string }) => void;
  resolveMistake: (id: string) => void;
  gradeReviewFor: (questId: string, ok: boolean) => void;
  setPlan: (day: string, patch: { objective?: string; targetWins?: number; done?: boolean }) => void;
  addFocus: (minutes: number) => void;
  addNote: (input: { title: string; body: string }) => void;
  deleteNote: (id: string) => void;
  addFlashcard: (input: { front: string; back: string }) => void;
  reviewFlashcard: (id: string, remembered: boolean) => void;
  deleteFlashcard: (id: string) => void;
  setPrefs: (patch: Partial<LearnerPrefs>) => void;
  patchRpg: (patch: Partial<RpgState>) => void;
  setAvatar: (patch: Partial<AvatarConfig>) => void;
  clearLearningHistory: () => void;
  completeOnboarding: (data: {
    name: string;
    goal: Onboarding["goal"];
    mode: LearningMode;
    language: CodeLang;
    developerClass: Onboarding["developerClass"];
    score: number;
    total: number;
  }) => void;
  setSettings: (patch: Partial<Settings>) => void;
  setName: (name: string) => void;
  setConsent: (v: boolean) => void;
  saveDraft: (id: string, code: string) => void;
  /** New curriculum actions (2,000-exercise path). */
  v2SetGoal: (goal: "website" | "explore") => void;
  v2SetActiveTrack: (track: string | null) => void;
  v2SetLastTask: (taskId: string | null, track?: string | null) => void;
  v2SaveDraft: (taskId: string, code: string) => void;
  v2Award: (taskId: string, at?: string) => AwardResult;
  v2UseHint: (taskId: string, hintNumber?: number) => HintResult;
  v2RefundHint: (taskId: string, hintNumber: number) => { refunded: number };
  v2RecordFailure: (taskId: string) => FailureResult;
  /** Applies one Check Answer result: pass opens the next step, fail stays. */
  v2ApplyCheckOutcome: (taskId: string, status: CheckStatus) => CheckOutcome;
  v2StartAttempt: (taskId: string, minutes: number) => void;
  v2PauseAttempt: (taskId: string) => void;
  accountSync: "idle" | "enabled" | "disabled";
  v2ResumeAttempt: (taskId: string) => void;
  v2SettleAttempt: (taskId: string) => { charged: number; frozen: boolean };
  v2RecordDungeonAttempt: (input: { evidence: string; passed: boolean; failed: string[] }) => void;
  /** Account profile appearance: avatar, banner, crop and overlay settings. */
  appearance: ProfileConfig;
  appearanceUserId: string | null;
  saveAppearance: (config: ProfileConfig, options?: { signal?: AbortSignal }) => Promise<{ ok: boolean; localOnly?: boolean; message?: string; timedOut?: boolean }>;
  saveReflection: (id: string, text: string) => void;
  countAttempt: (id: string) => number;
  useHint: (id: string) => void;
  award: (id: string) => { firstWin: boolean; xp: number };
  reset: () => void;
  addTime: (sec: number) => void;
  lang: Lang;
  prefs: LearnerPrefs;
};

const ProgressContext = createContext<Ctx | null>(null);

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const [progress, setProgressState] = useState<Progress>(() => defaultProgress());
  const [ready, setReady] = useState(false);
  const [accountSync, setAccountSync] = useState<"idle" | "enabled" | "disabled">("idle");
  const [appearance, setAppearance] = useState<ProfileConfig>(DEFAULT_PROFILE_CONFIG);
  const [appearanceUserId, setAppearanceUserId] = useState<string | null>(null);
  const appearanceRef = useRef(appearance);
  appearanceRef.current = appearance;
  const hunterRef = useRef<{ level: number; rank: string } | null>(null);
  const [hunterSettled, setHunterSettled] = useState(false);
  const timeRef = useRef(0);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSynced = useRef("");
  const progressRef = useRef(progress);
  progressRef.current = progress;

  /**
   * Every change first merges the saved copy from other tabs, then applies the
   * change, then saves once. A stale tab can no longer erase a newer win.
   */
  const setProgress = useCallback((action: Progress | ((prev: Progress) => Progress)) => {
    setProgressState((prev) => {
      const stored = load();
      const base = stored ? mergeProgress(stored, prev) : prev;
      const next = typeof action === "function" ? (action as (p: Progress) => Progress)(base) : action;
      try {
        window.localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* Storage can be full or blocked; the tab keeps working. */
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const stored = load();
    if (stored) setProgressState(stored);
    setReady(true);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== KEY || !event.newValue) return;
      const incoming = load();
      if (!incoming) return;
      setProgressState((prev) => mergeProgress(prev, incoming));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [setProgress]);

  /* Account sync: pull the server copy once, then push merged changes. */
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    fetch("/api/progress", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { signedIn?: boolean; v2?: unknown } | null) => {
        if (!alive) return;
        if (data?.signedIn) {
          if (data.v2) {
            setProgress((p) => ({ ...p, v2: mergeV2(normalizeV2(p.v2), normalizeV2(data.v2)) }));
          }
          setAccountSync("enabled");
        } else {
          setAccountSync("disabled");
        }
      })
      .catch(() => {
        if (alive) setAccountSync("disabled");
      });
    return () => {
      alive = false;
    };
  }, [ready, setProgress]);

  useEffect(() => {
    if (!ready || accountSync !== "enabled") return;
    const payload = JSON.stringify(progress.v2);
    if (payload === lastSynced.current) return;
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(async () => {
      try {
        const response = await fetch("/api/progress", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ v2: progressRef.current.v2 }),
        });
        if (!response.ok) return;
        const data = (await response.json()) as { signedIn?: boolean; v2?: unknown };
        if (data.signedIn === false) {
          setAccountSync("disabled");
          return;
        }
        if (!data.v2) return;
        const remote = normalizeV2(data.v2);
        const before = JSON.stringify(progressRef.current.v2);
        lastSynced.current = before;
        const merged = mergeV2(progressRef.current.v2, remote);
        if (JSON.stringify(merged) !== before) {
          lastSynced.current = JSON.stringify(merged);
          setProgress((p) => ({ ...p, v2: mergeV2(p.v2, merged) }));
        }
      } catch {
        /* Offline: local progress stays the source of truth. */
      }
    }, 900);
    return () => {
      if (syncTimer.current) clearTimeout(syncTimer.current);
    };
  }, [ready, accountSync, progress.v2, setProgress]);

  /* Profile appearance: load from the account, with a local fallback for guests. */
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    fetch("/api/profile/customization", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { signedIn?: boolean; userId?: string | null; config?: unknown } | null) => {
        if (!alive || !data) return;
        if (data.signedIn) {
          setAppearance(normalizeProfileConfig(data.config));
          setAppearanceUserId(data.userId ?? null);
        } else {
          setAppearanceUserId(null);
          try {
            const raw = window.localStorage.getItem("zora.appearance");
            if (raw) setAppearance(normalizeProfileConfig(JSON.parse(raw)));
          } catch {
            /* keep default appearance */
          }
        }
      })
      .catch(() => {
        /* offline: default or local appearance stays */
      });
    return () => {
      alive = false;
    };
  }, [ready, accountSync]);

  /* Let the initial account/local merge settle before watching for real level changes. */
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => setHunterSettled(true), 1400);
    return () => window.clearTimeout(timer);
  }, [ready]);

  /* Emit a UI event when a verified change raises the Hunter level or rank. */
  useEffect(() => {
    if (!ready) return;
    const info = levelInfo(progress.v2);
    const current = { level: info.level, rank: info.rank };
    const previous = hunterRef.current;
    hunterRef.current = current;
    if (!hunterSettled || !previous) return;
    if (current.level > previous.level || current.rank !== previous.rank) {
      window.dispatchEvent(
        new CustomEvent("zora:hunter-up", {
          detail: { previousLevel: previous.level, previousRank: previous.rank, level: current.level, rank: current.rank },
        }),
      );
    }
  }, [ready, hunterSettled, progress.v2]);

  useEffect(() => {
    const mode = progress.settings.reducedMotion ? "reduced" : "normal";
    document.documentElement.dataset.motion = mode;
    document.documentElement.dataset.contrast = progress.settings.highContrast ? "high" : "normal";
    document.documentElement.dataset.theme = progress.settings.theme ?? "dark";
    document.documentElement.lang = progress.settings.lang;
  }, [progress.settings]);

  useEffect(() => {
    if (!ready) return;
    const id = window.setInterval(() => {
      timeRef.current += 15;
      if (timeRef.current >= 60) {
        const add = timeRef.current;
        timeRef.current = 0;
        setProgress((p) => ({ ...p, timeSpentSec: p.timeSpentSec + add }));
      }
    }, 15000);
    return () => window.clearInterval(id);
  }, [ready]);

  const setPath = useCallback((path: Progress["path"]) => {
    setProgress((p) => ({ ...p, path }));
  }, []);

  const setLearningMode = useCallback((mode: LearningMode) => {
    setProgress((p) => ({ ...p, onboarding: { ...p.onboarding, mode } }));
  }, []);

  const recordMistake = useCallback<Ctx["recordMistake"]>(({ questId, kind, detail }) => {
    setProgress((p) => {
      const recent = p.mistakes.find(
        (item) => item.questId === questId && item.detail === detail && Date.now() - new Date(item.at).getTime() < 10 * 60_000,
      );
      if (recent) return p;
      const mistake: Mistake = {
        id: `mk${Date.now()}`,
        at: new Date().toISOString(),
        questId,
        kind,
        detail: detail.slice(0, 300),
        resolved: false,
      };
      return { ...p, mistakes: [mistake, ...p.mistakes].slice(0, 200) };
    });
  }, []);

  const resolveMistake = useCallback((id: string) => {
    setProgress((p) => ({ ...p, mistakes: p.mistakes.map((item) => (item.id === id ? { ...item, resolved: true } : item)) }));
  }, []);

  const gradeReviewFor = useCallback((questId: string, ok: boolean) => {
    setProgress((p) => {
      const existing = p.reviews[questId] ?? newReview(questId);
      return { ...p, reviews: { ...p.reviews, [questId]: gradeReview(existing, ok) } };
    });
  }, []);

  const setPlan = useCallback<Ctx["setPlan"]>((day, patch) => {
    setProgress((p) => ({
      ...p,
      plans: {
        ...p.plans,
        [day]: {
          objective: p.plans[day]?.objective ?? "One focused quest",
          targetWins: p.plans[day]?.targetWins ?? 1,
          done: p.plans[day]?.done ?? false,
          ...patch,
        },
      },
    }));
  }, []);

  const addFocus = useCallback((minutes: number) => {
    setProgress((p) => ({
      ...p,
      focus: [...p.focus, { at: new Date().toISOString(), minutes }].slice(-120),
      timeSpentSec: p.timeSpentSec + minutes * 60,
    }));
  }, []);

  const addNote = useCallback<Ctx["addNote"]>(({ title, body }) => {
    setProgress((p) => ({
      ...p,
      notes: [{ id: `n${Date.now()}`, title: title.slice(0, 80) || "Note", body: body.slice(0, 4000), at: new Date().toISOString() }, ...p.notes].slice(0, 100),
    }));
  }, []);

  const deleteNote = useCallback((id: string) => {
    setProgress((p) => ({ ...p, notes: p.notes.filter((note) => note.id !== id) }));
  }, []);

  const addFlashcard = useCallback<Ctx["addFlashcard"]>(({ front, back }) => {
    const card: Flashcard = {
      id: `fc${Date.now()}`,
      front: front.slice(0, 200),
      back: back.slice(0, 600),
      at: new Date().toISOString(),
      box: 0,
      dueAt: new Date(Date.now() + 86_400_000).toISOString(),
    };
    setProgress((p) => ({ ...p, flashcards: [...p.flashcards, card].slice(-200) }));
  }, []);

  const reviewFlashcard = useCallback((id: string, remembered: boolean) => {
    const intervals = [1, 3, 7, 14, 30];
    setProgress((p) => ({
      ...p,
      flashcards: p.flashcards.map((card) => {
        if (card.id !== id) return card;
        const box = remembered ? Math.min(intervals.length - 1, card.box + 1) : 0;
        return { ...card, box, dueAt: new Date(Date.now() + intervals[box] * 86_400_000).toISOString() };
      }),
    }));
  }, []);

  const deleteFlashcard = useCallback((id: string) => {
    setProgress((p) => ({ ...p, flashcards: p.flashcards.filter((card) => card.id !== id) }));
  }, []);

  const setPrefs = useCallback((patch: Partial<LearnerPrefs>) => {
    setProgress((p) => ({ ...p, prefs: { ...p.prefs, ...patch } }));
  }, []);

  const patchRpg = useCallback((patch: Partial<RpgState>) => {
    setProgress((p) => ({ ...p, rpg: { ...p.rpg, ...patch } }));
  }, []);

  const setAvatar = useCallback((patch: Partial<AvatarConfig>) => {
    setProgress((p) => ({ ...p, rpg: { ...p.rpg, avatar: { ...p.rpg.avatar, ...patch } } }));
  }, []);

  const clearLearningHistory = useCallback(() => {
    setProgress((p) => ({ ...p, mistakes: [], reviews: {}, focus: [], plans: {} }));
  }, []);

  const markLevelDone = useCallback((level: number) => {
    setProgress((p) => ({ ...p, lessonsDone: { ...p.lessonsDone, [String(level)]: new Date().toISOString() } }));
  }, []);

  const unmarkLevelDone = useCallback((level: number) => {
    setProgress((p) => {
      const lessonsDone = { ...p.lessonsDone };
      delete lessonsDone[String(level)];
      return { ...p, lessonsDone };
    });
  }, [setProgress]);

  const completeLevel = useCallback<Ctx["completeLevel"]>((level, evidence) => {
    const key = String(level);
    if (progressRef.current.lessonsCompleted?.[key]) return false;
    if (load()?.lessonsCompleted?.[key]) return false;
    const firstTry = Boolean(evidence.firstTry);
    const entry: LessonCompletion = {
      at: new Date().toISOString(),
      testsPassed: Math.max(0, Math.min(evidence.testsPassed, evidence.testsTotal)),
      testsTotal: Math.max(0, evidence.testsTotal),
      quizCorrect: evidence.quizCorrect,
      firstTry,
      mastered: firstTry && evidence.quizCorrect,
    };
    setProgress((p) => {
      if (p.lessonsCompleted?.[key]) return p;
      return { ...p, lessonsCompleted: { ...(p.lessonsCompleted ?? {}), [key]: entry } };
    });
    return true;
  }, [setProgress]);

  const completeOnboarding = useCallback<Ctx["completeOnboarding"]>((data) => {
    setProgress((p) => ({
      ...p,
      name: data.name.slice(0, 24) || "Hunter",
      path: data.goal === "both" ? "dual" : data.goal,
      onboarding: {
        done: true,
        goal: data.goal,
        mode: data.mode,
        language: data.language,
        developerClass: data.developerClass,
        assessment: { score: data.score, total: data.total, at: new Date().toISOString() },
        startedAt: p.onboarding.startedAt || new Date().toISOString(),
      },
      settings: { ...p.settings, gradeLanguage: data.language },
    }));
  }, []);

  const setSettings = useCallback((patch: Partial<Settings>) => {
    setProgress((p) => ({ ...p, settings: { ...p.settings, ...patch } }));
  }, []);

  const setName = useCallback((name: string) => {
    setProgress((p) => ({ ...p, name: name.slice(0, 24) || "Hunter" }));
  }, []);

  const setConsent = useCallback((aiConsent: boolean) => {
    setProgress((p) => ({ ...p, aiConsent }));
  }, []);

  const saveDraft = useCallback((id: string, code: string) => {
    setProgress((p) => ({ ...p, drafts: { ...p.drafts, [id]: code } }));
  }, []);

  /* ---- New curriculum actions. Engine rules stay in lib/curriculum/v2/engine. ---- */
  const v2SetGoal = useCallback((goal: "website" | "explore") => {
    setProgress((p) => ({ ...p, v2: { ...p.v2, goal, onboardingDone: true } }));
  }, [setProgress]);

  const v2SetActiveTrack = useCallback((track: string | null) => {
    setProgress((p) => ({ ...p, v2: { ...p.v2, activeTrack: track } }));
  }, [setProgress]);

  const v2SetLastTask = useCallback((taskId: string | null, track?: string | null) => {
    setProgress((p) => ({
      ...p,
      v2: { ...p.v2, lastTask: taskId, activeTrack: track !== undefined ? track : p.v2.activeTrack },
    }));
  }, [setProgress]);

  const v2SaveDraft = useCallback((taskId: string, code: string) => {
    setProgress((p) => ({ ...p, v2: setDraft(p.v2, taskId, code) }));
  }, [setProgress]);

  const v2Award = useCallback<(taskId: string, at?: string) => AwardResult>((taskId, at) => {
    const optimistic = awardCompletion(progressRef.current.v2, taskId, at);
    setProgress((p) => {
      const applied = awardCompletion(p.v2, taskId, at);
      return applied.firstWin ? { ...p, v2: applied.state } : p;
    });
    return optimistic;
  }, [setProgress]);

  const v2UseHint = useCallback<(taskId: string, hintNumber?: number) => HintResult>((taskId, hintNumber) => {
    const optimistic = applyHint(progressRef.current.v2, taskId, undefined, hintNumber);
    if (!optimistic.ok) return optimistic;
    setProgress((p) => {
      const applied = applyHint(p.v2, taskId, undefined, hintNumber);
      return applied.ok ? { ...p, v2: applied.state } : p;
    });
    return optimistic;
  }, [setProgress]);

  const v2RefundHint = useCallback<(taskId: string, hintNumber: number) => { refunded: number }>((taskId, hintNumber) => {
    const optimistic = refundHint(progressRef.current.v2, taskId, hintNumber);
    if (optimistic.refunded <= 0) return { refunded: 0 };
    setProgress((p) => {
      const applied = refundHint(p.v2, taskId, hintNumber);
      return applied.refunded > 0 ? { ...p, v2: applied.state } : p;
    });
    return { refunded: optimistic.refunded };
  }, [setProgress]);

  const v2RecordFailure = useCallback<(taskId: string) => FailureResult>((taskId) => {
    const optimistic = recordFailedCheck(progressRef.current.v2, taskId);
    setProgress((p) => ({ ...p, v2: recordFailedCheck(p.v2, taskId).state }));
    return optimistic;
  }, [setProgress]);

  const v2ApplyCheckOutcome = useCallback<(taskId: string, status: CheckStatus) => CheckOutcome>((taskId, status) => {
    if (status === "unavailable") {
      return { state: progressRef.current.v2, advanced: false, nextUnlocked: false, award: null, failure: null };
    }
    const at = new Date().toISOString();
    const optimistic = applyCheckOutcome(progressRef.current.v2, taskId, status, at);
    setProgress((p) => {
      const applied = applyCheckOutcome(p.v2, taskId, status, at);
      if (status === "passed") return applied.advanced ? { ...p, v2: applied.state } : p;
      return { ...p, v2: applied.state };
    });
    return optimistic;
  }, [setProgress]);

  const v2StartAttempt = useCallback((taskId: string, minutes: number) => {
    const now = Date.now();
    setProgress((p) => ({ ...p, v2: startAttempt(p.v2, taskId, minutes, now) }));
  }, [setProgress]);

  const v2PauseAttempt = useCallback((taskId: string) => {
    const now = Date.now();
    setProgress((p) => ({ ...p, v2: pauseAttempt(p.v2, taskId, now) }));
  }, [setProgress]);

  const v2ResumeAttempt = useCallback((taskId: string) => {
    const now = Date.now();
    setProgress((p) => ({ ...p, v2: resumeAttempt(p.v2, taskId, now) }));
  }, [setProgress]);

  const v2SettleAttempt = useCallback<(taskId: string) => { charged: number; frozen: boolean }>((taskId) => {
    const now = Date.now();
    const optimistic = settleAttempt(progressRef.current.v2, taskId, now);
    setProgress((p) => ({ ...p, v2: settleAttempt(p.v2, taskId, now).state }));
    return { charged: optimistic.charged, frozen: optimistic.frozen };
  }, [setProgress]);

  const v2RecordDungeonAttempt = useCallback((input: { evidence: string; passed: boolean; failed: string[] }) => {
    const at = new Date().toISOString();
    setProgress((p) => ({
      ...p,
      v2: {
        ...p.v2,
        finalDungeon: {
          ...p.v2.finalDungeon,
          attempts: [...p.v2.finalDungeon.attempts, { at, evidence: input.evidence.slice(0, 4000), passed: input.passed, failed: input.failed }],
          passedAt: input.passed ? p.v2.finalDungeon.passedAt ?? at : p.v2.finalDungeon.passedAt,
        },
      },
    }));
  }, [setProgress]);

  const saveAppearance = useCallback<Ctx["saveAppearance"]>(async (config, options) => {
    const previous = appearanceRef.current;
    const normalized = normalizeProfileConfig(config);
    setAppearance(normalized);
    try {
      window.localStorage.setItem("zora.appearance", JSON.stringify(normalized));
    } catch {
      /* storage may be blocked */
    }
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10_000);
    const signal =
      options?.signal && typeof AbortSignal.any === "function"
        ? AbortSignal.any([options.signal, controller.signal])
        : controller.signal;
    if (options?.signal) {
      options.signal.addEventListener("abort", () => controller.abort(), { once: true });
    }
    try {
      const response = await fetch("/api/profile/customization", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(normalized),
        signal,
      });
      window.clearTimeout(timeoutId);
      const data = (await response.json().catch(() => ({}))) as { config?: unknown; userId?: string; message?: string };
      if (response.ok) {
        if (data.config) setAppearance(normalizeProfileConfig(data.config));
        if (data.userId) setAppearanceUserId(data.userId);
        return { ok: true };
      }
      if (response.status === 401) {
        return { ok: true, localOnly: true, message: "Saved on this device. Sign in to sync across devices." };
      }
      setAppearance(previous);
      return { ok: false, message: data.message ?? "Customization could not be saved. Your previous profile is kept." };
    } catch (cause) {
      window.clearTimeout(timeoutId);
      if (cause instanceof Error && cause.name === "AbortError") {
        // Reconcile uncertain result before reporting failure.
        try {
          const reconcileController = new AbortController();
          const reconcileTimeout = window.setTimeout(() => reconcileController.abort(), 5_000);
          const check = await fetch("/api/profile/customization", { cache: "no-store", signal: reconcileController.signal });
          window.clearTimeout(reconcileTimeout);
          if (check.ok) {
            const data = (await check.json()) as { config?: unknown; userId?: string };
            if (data.config && JSON.stringify(normalizeProfileConfig(data.config)) === JSON.stringify(normalized)) {
              setAppearance(normalizeProfileConfig(data.config));
              if (data.userId) setAppearanceUserId(data.userId);
              return { ok: true, timedOut: true };
            }
          }
        } catch {
          /* fall through */
        }
        setAppearance(previous);
        return { ok: false, message: "Request timed out. Check your connection and retry.", timedOut: true };
      }
      setAppearance(previous);
      return { ok: false, message: "The server could not be reached. Your previous profile is kept." };
    }
  }, []);

  const saveReflection = useCallback((id: string, text: string) => {
    setProgress((p) => ({ ...p, reflections: { ...p.reflections, [id]: text.slice(0, 600) } }));
  }, []);

  const countAttempt = useCallback((id: string) => {
    let next = 1;
    setProgress((p) => {
      next = (p.attempts[id] ?? 0) + 1;
      return { ...p, attempts: { ...p.attempts, [id]: next } };
    });
    return next;
  }, []);

  const useHint = useCallback((id: string) => {
    setProgress((p) => ({ ...p, hints: { ...p.hints, [id]: (p.hints[id] ?? 0) + 1 } }));
  }, []);

  const award = useCallback((id: string) => {
    const quest = QUESTS.find((q) => q.id === id);
    let result = { firstWin: false, xp: 0 };
    if (!quest) return result;
    setProgress((p) => {
      if (p.wins[id]) {
        result = { firstWin: false, xp: 0 };
        return p;
      }
      const win: Win = {
        at: new Date().toISOString(),
        xp: quest.xp,
        attempts: (p.attempts[id] ?? 0) + 1,
        hints: p.hints[id] ?? 0,
        independent: (p.hints[id] ?? 0) === 0,
      };
      const wins = { ...p.wins, [id]: win };
      const today = todayKey();
      let streakCount = p.streakCount;
      if (p.streakDay !== today) {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        streakCount = p.streakDay === todayKey(yesterday) ? p.streakCount + 1 : 1;
      }
      const nextP: Progress = {
        ...p,
        wins,
        streakCount,
        streakDay: today,
        reviews: p.reviews[id] ? p.reviews : { ...p.reviews, [id]: newReview(id) },
      };
      const unlocked = evaluateAchievements(nextP);
      result = { firstWin: true, xp: quest.xp };
      return { ...nextP, achievements: unlocked };
    });
    return result;
  }, []);

  const reset = useCallback(() => {
    const fresh = defaultProgress();
    setProgress(fresh);
    if (typeof window !== "undefined") window.localStorage.removeItem(KEY);
    window.localStorage.setItem(KEY, JSON.stringify(fresh));
  }, [setProgress]);

  const addTime = useCallback((sec: number) => {
    setProgress((p) => ({ ...p, timeSpentSec: p.timeSpentSec + sec }));
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      progress,
      ready,
      setPath,
      setLearningMode,
      markLevelDone,
      unmarkLevelDone,
      completeLevel,
      recordMistake,
      resolveMistake,
      gradeReviewFor,
      setPlan,
      addFocus,
      addNote,
      deleteNote,
      addFlashcard,
      reviewFlashcard,
      deleteFlashcard,
      setPrefs,
      patchRpg,
      setAvatar,
      clearLearningHistory,
      completeOnboarding,
      setSettings,
      setName,
      setConsent,
      saveDraft,
      v2SetGoal,
      v2SetActiveTrack,
      v2SetLastTask,
      v2SaveDraft,
      v2Award,
      v2UseHint,
      v2RefundHint,
      v2RecordFailure,
      v2ApplyCheckOutcome,
      v2StartAttempt,
      v2PauseAttempt,
      accountSync,
      v2ResumeAttempt,
      v2SettleAttempt,
      v2RecordDungeonAttempt,
      appearance,
      appearanceUserId,
      saveAppearance,
      saveReflection,
      countAttempt,
      useHint,
      award,
      reset,
      addTime,
      lang: progress.settings.lang,
      prefs: progress.prefs,
    }),
    [progress, ready, setPath, setLearningMode, markLevelDone, unmarkLevelDone, completeLevel, recordMistake, resolveMistake, gradeReviewFor, setPlan, addFocus, addNote, deleteNote, addFlashcard, reviewFlashcard, deleteFlashcard, setPrefs, patchRpg, setAvatar, clearLearningHistory, completeOnboarding, setSettings, setName, setConsent, saveDraft, v2SetGoal, v2SetActiveTrack, v2SetLastTask, v2SaveDraft, v2Award, v2UseHint, v2RecordFailure, v2ApplyCheckOutcome, v2StartAttempt, v2PauseAttempt, v2ResumeAttempt, v2SettleAttempt, v2RecordDungeonAttempt, appearance, appearanceUserId, saveAppearance, saveReflection, countAttempt, useHint, award, reset, addTime, accountSync],
  );

  return (
    <ProgressContext.Provider value={value}>
      <WorldHuntersPresenceProvider enabled={accountSync === "enabled"}>{children}</WorldHuntersPresenceProvider>
    </ProgressContext.Provider>
  );
}

function evaluateAchievements(p: Progress): string[] {
  const set = new Set(p.achievements);
  const wins = Object.keys(p.wins);
  const dsaXp = pathXp(p, "dsa");
  const fsXp = pathXp(p, "fullstack");
  const level = Math.max(pathLevel(dsaXp), pathLevel(fsXp));

  if (wins.length >= 1) set.add("first-win");
  if (QUESTS.some((q) => q.boss && p.wins[q.id])) set.add("boss-1");
  if (dsaXp > 0 && fsXp > 0) set.add("both-paths");
  if (level >= 3) set.add("level-3");
  if (p.streakCount >= 3) set.add("streak-3");
  if (wins.filter((id) => p.wins[id].independent).length >= 10) set.add("independent-10");

  const completedWorld = (path: "dsa" | "fullstack", world: number) => {
    const list = QUESTS.filter((q) => q.path === path && q.world === world);
    return list.length > 0 && list.every((q) => p.wins[q.id]);
  };
  for (let w = 1; w <= 6; w += 1) if (completedWorld("dsa", w) || completedWorld("fullstack", w)) set.add("world-1");

  const trackDone = (path: "dsa" | "fullstack") => {
    const list = QUESTS.filter((q) => q.path === path);
    return list.length > 0 && list.every((q) => p.wins[q.id]);
  };
  if (trackDone("dsa")) set.add("track-dsa");
  if (trackDone("fullstack")) set.add("track-fs");

  return [...set];
}

export function useProgress(): Ctx {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error("useProgress must be used inside ProgressProvider");
  return ctx;
}

export function rankOf(xpDsa: number, xpFs: number): { name: string; short: string } {
  return rankFor(Math.max(pathLevel(xpDsa), pathLevel(xpFs)));
}

export function gradeLanguageOptions(): { id: CodeLang; label: string; ready: boolean }[] {
  return [
    { id: "javascript", label: "JavaScript", ready: true },
    { id: "html", label: "HTML", ready: true },
    { id: "css", label: "CSS", ready: true },
    { id: "python", label: "Python", ready: true },
    { id: "sql", label: "SQL", ready: true },
    { id: "typescript", label: "TypeScript", ready: true },
    { id: "java", label: "Java", ready: false },
    { id: "cpp", label: "C++", ready: false },
  ];
}
