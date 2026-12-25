"use client";

import { LESSONS, lessonForLevel } from "@/packages/curriculum/lessons/index";
import { SUPPLEMENT_LESSONS, supplementForLevel } from "@/packages/curriculum/supplement-data";
import { idbAll, idbDelete, idbGet, idbPut } from "@/frontend/lib/offline/idb";

/** Quiz shown offline. Answer keys stay on the server and are checked on sync. */
export type OfflineQuestion = { quizId: string; question: string; options: { id: string; text: string }[] };
export type OfflineQuestionResult = { quizId: string; choiceId: string; correct: boolean; rationale?: string };

export const PACK_SCHEMA = 2;

export type LessonPack = {
  schema: number;
  id: string;
  owner: string;
  level: number;
  title: string;
  slug: string;
  path: string;
  language: string;
  intro: string;
  prereqs: string[];
  objectives: string[];
  beginner: string;
  technical: string;
  realWorld: string[];
  syntax: string;
  syntaxLanguage: string;
  principles: string[];
  dryRun: { step: string; state: string }[];
  timeComplexity: { value: string; note: string };
  spaceComplexity: { value: string; note: string };
  mistakes: string[];
  edgeCases: string[];
  mcq: OfflineQuestion[];
  predict: { code: string; options: string[]; answer: number; explain: string }[];
  downloadedAt: string;
  sizeKb: number;
};

export type QueuedEvent = {
  id: string;
  kind: "lesson" | "quiz" | "note";
  payload: { level?: number; score?: number; total?: number; answers?: Record<string, string>; at: string; noteId?: string };
  createdAt: string;
  syncedAt?: string;
};

export type VerifiedQuiz = { id: string; level: number; correct: number; total: number; allCorrect: boolean };
export type SyncResult = { accepted: QueuedEvent[]; rejected: { id: string; reason: string }[]; verified?: VerifiedQuiz[] };

const MAX_PACK_KB = 400;
const LETTERS = "ABCDEFGH";

export function ownerKey(value?: string | null): string {
  return (value ?? "guest").trim().toLowerCase().slice(0, 80) || "guest";
}

/** Builds a pack from the reviewed curriculum. No network and no AI involved. */
function supplementPack(level: number, owner: string): LessonPack | null {
  const lesson = supplementForLevel(level);
  if (!lesson) return null;
  const tests = lesson.challenge.tests;
  const examples = lesson.walkthrough?.examples ?? tests;
  const pack: LessonPack = {
    schema: PACK_SCHEMA,
    id: `level-${level}`,
    owner,
    level,
    title: lesson.title,
    slug: lesson.lessonId,
    path: "supplement",
    language: lesson.challenge.type === "javascript" ? "JavaScript" : lesson.module,
    intro: lesson.beginnerView || lesson.concept,
    prereqs: lesson.prereqs.map((id) => `Level ${id}`),
    objectives: [lesson.challenge.instructions],
    beginner: lesson.beginnerView || lesson.concept,
    technical: lesson.walkthrough ? `${lesson.workedExample}\n\n${lesson.walkthrough.heading}: ${lesson.walkthrough.explanation}` : lesson.workedExample,
    realWorld: [],
    syntax: lesson.walkthrough?.javascript ?? lesson.challenge.starterCode ?? "",
    syntaxLanguage: "javascript",
    principles: [],
    dryRun: examples.map((example, index) => ({
      step: `Example ${index + 1}: input ${JSON.stringify(example.args)}`,
      state: `→ ${JSON.stringify(example.expected)}`,
    })),
    timeComplexity: { value: "Depends on your solution", note: "Count the steps your own solution takes and compare it with the lesson goal." },
    spaceComplexity: { value: "Depends on your solution", note: "Count the extra memory your own solution allocates." },
    mistakes: lesson.commonMistakes,
    edgeCases: tests.map((test) => `Input ${JSON.stringify(test.args)} → ${JSON.stringify(test.expected)}`),
    mcq: [
      {
        quizId: lesson.quiz.quizId,
        question: lesson.quiz.question,
        options: lesson.quiz.options.map((option) => ({ id: option.id, text: option.text })),
      },
    ],
    predict: [],
    downloadedAt: new Date().toISOString(),
    sizeKb: 0,
  };
  const sizeKb = Math.round(new TextEncoder().encode(JSON.stringify(pack)).length / 1024);
  return { ...pack, sizeKb: Math.min(MAX_PACK_KB, Math.max(1, sizeKb)) };
}

export function buildPack(level: number, owner: string): LessonPack | null {
  const lesson = lessonForLevel(level);
  if (!lesson) return supplementPack(level, owner);
  const pack: LessonPack = {
    schema: PACK_SCHEMA,
    id: `level-${level}`,
    owner,
    level,
    title: lesson.title,
    slug: lesson.slug,
    path: lesson.path,
    language: lesson.language,
    intro: lesson.intro,
    prereqs: lesson.prereqs,
    objectives: lesson.objectives,
    beginner: lesson.beginner,
    technical: lesson.technical,
    realWorld: lesson.realWorld,
    syntax: lesson.syntax,
    syntaxLanguage: lesson.syntaxLanguage,
    principles: lesson.principles,
    dryRun: lesson.dryRun,
    timeComplexity: lesson.timeComplexity,
    spaceComplexity: lesson.spaceComplexity,
    mistakes: lesson.mistakes,
    edgeCases: lesson.edgeCases,
    mcq: lesson.mcq.map((item, index) => ({
      quizId: `level-${level}-q${index + 1}`,
      question: item.question,
      options: item.options.map((text, optionIndex) => ({ id: LETTERS[optionIndex] ?? String(optionIndex), text })),
    })),
    predict: lesson.predict,
    downloadedAt: new Date().toISOString(),
    sizeKb: 0,
  };
  const sizeKb = Math.round(new TextEncoder().encode(JSON.stringify(pack)).length / 1024);
  return { ...pack, sizeKb: Math.min(MAX_PACK_KB, Math.max(1, sizeKb)) };
}

export function packableLessons(): { level: number; title: string; path: string }[] {
  const rows: { level: number; title: string; path: string }[] = LESSONS.map((lesson) => ({ level: lesson.level, title: lesson.title, path: lesson.path }));
  for (const lesson of SUPPLEMENT_LESSONS) {
    if (!rows.some((row) => row.level === lesson.level)) rows.push({ level: lesson.level, title: lesson.title, path: "supplement" });
  }
  return rows.sort((a, b) => a.level - b.level);
}

/** Old cached packs are rebuilt from the new exporter. Their saved time and pending queue stay. */
async function refreshPack(pack: LessonPack, owner: string): Promise<LessonPack> {
  const fresh = buildPack(pack.level, owner);
  if (!fresh) return pack;
  const needsRefresh = pack.schema !== PACK_SCHEMA || (fresh.path === "supplement" && (pack.mcq?.length ?? 0) === 0);
  if (!needsRefresh) return pack;
  const upgraded: LessonPack = { ...fresh, downloadedAt: pack.downloadedAt || fresh.downloadedAt };
  await idbPut("lessons", upgraded);
  return upgraded;
}

export async function downloadLesson(level: number, owner: string): Promise<LessonPack> {
  const pack = buildPack(level, owner);
  if (!pack) throw new Error("That lesson is not published yet.");
  await idbPut("lessons", pack);
  return pack;
}

export async function offlineLessons(owner: string): Promise<LessonPack[]> {
  const all = await idbAll<LessonPack>("lessons");
  const mine = all.filter((pack) => pack.owner === owner).sort((a, b) => a.level - b.level);
  const out: LessonPack[] = [];
  for (const pack of mine) out.push(await refreshPack(pack, owner));
  return out;
}

export async function offlineLesson(level: number, owner: string): Promise<LessonPack | null> {
  const pack = await idbGet<LessonPack>("lessons", `level-${level}`);
  if (!pack || pack.owner !== owner) return null;
  return refreshPack(pack, owner);
}

export async function removeLesson(level: number, owner: string): Promise<void> {
  const pack = await idbGet<LessonPack>("lessons", `level-${level}`);
  if (!pack || pack.owner !== owner) return;
  await idbDelete("lessons", `level-${level}`);
}

export async function removeAllLessons(owner: string): Promise<number> {
  const packs = await offlineLessons(owner);
  for (const pack of packs) await idbDelete("lessons", pack.id);
  return packs.length;
}

/* ------------------------------------------------------------------ */
/* Pending change queue                                                */
/* ------------------------------------------------------------------ */

function uid(): string {
  return `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export async function enqueue(event: Omit<QueuedEvent, "id" | "createdAt">, owner: string): Promise<void> {
  const row: QueuedEvent & { owner: string } = {
    ...event,
    id: uid(),
    createdAt: new Date().toISOString(),
    owner,
  };
  await idbPut("queue", row);
}

export async function pendingEvents(owner: string): Promise<QueuedEvent[]> {
  const all = await idbAll<QueuedEvent & { owner?: string }>("queue");
  return all.filter((row) => row.owner === owner && !row.syncedAt);
}

export async function lastSync(owner: string): Promise<string | null> {
  const rows = await idbAll<{ key: string; value: string; owner?: string }>("meta");
  const row = rows.find((item) => item.key === `sync:${owner}`);
  return row?.value ?? null;
}

/**
 * Sends pending events in one batch. The server verifies each offline quiz
 * choice against its private key and returns the result. Credit is granted
 * only from that verified result. Repeated sync does not duplicate events.
 */
export async function syncNow(
  owner: string,
): Promise<{ sent: number; accepted: number; rejected: number; offline: boolean; verified: VerifiedQuiz[] }> {
  const pending = await pendingEvents(owner);
  if (pending.length === 0) {
    await idbPut("meta", { key: `sync:${owner}`, value: new Date().toISOString(), owner });
    return { sent: 0, accepted: 0, rejected: 0, offline: typeof navigator !== "undefined" && !navigator.onLine, verified: [] };
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { sent: 0, accepted: 0, rejected: 0, offline: true, verified: [] };
  }
  try {
    const response = await fetch("/api/offline/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ events: pending.map(({ id, kind, payload, createdAt }) => ({ id, kind, payload, createdAt })) }),
    });
    if (!response.ok) return { sent: pending.length, accepted: 0, rejected: 0, offline: false, verified: [] };
    const data = (await response.json()) as SyncResult;
    const now = new Date().toISOString();
    for (const event of data.accepted ?? []) {
      const row = pending.find((item) => item.id === event.id);
      if (row) await idbPut("queue", { ...row, syncedAt: now, owner });
    }
    await idbPut("meta", { key: `sync:${owner}`, value: now, owner });
    return {
      sent: pending.length,
      accepted: (data.accepted ?? []).length,
      rejected: (data.rejected ?? []).length,
      offline: false,
      verified: data.verified ?? [],
    };
  } catch {
    return { sent: pending.length, accepted: 0, rejected: 0, offline: true, verified: [] };
  }
}
