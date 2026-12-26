import { NextResponse } from "next/server";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";
import { currentSession } from "@/backend/auth/session";
import { supplementForLevel } from "@/packages/curriculum/supplement-data";
import { SUPPLEMENT_KEYS } from "@/packages/curriculum/supplement-keys";
import { lessonForLevel } from "@/packages/curriculum/lessons/index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Event = {
  id?: string;
  kind?: string;
  payload?: { level?: number; score?: number; total?: number; correct?: number; answers?: Record<string, string>; at?: string };
  createdAt?: string;
};

type Verified = { id: string; level: number; correct: number; total: number; allCorrect: boolean };

const LETTERS = "ABCDEFGH";

/** Checks offline quiz choices against the private keys. Keys never leave the server. */
function scoreOfflineQuiz(level: number, answers: ReadonlyMap<string, string>): { correct: number; total: number } | null {
  const supplement = supplementForLevel(level);
  if (supplement) {
    const quiz = supplement.quiz;
    const choice = answers.get(quiz.quizId);
    if (typeof choice !== "string" || !quiz.options.some((option) => option.id === choice)) return null;
    const key = SUPPLEMENT_KEYS[supplement.lessonId];
    if (!key) return null;
    return { correct: key.answerId === choice ? 1 : 0, total: 1 };
  }
  const lesson = lessonForLevel(level);
  if (!lesson || lesson.mcq.length === 0) return null;
  let correct = 0;
  for (let index = 0; index < lesson.mcq.length; index += 1) {
    const quizId = `level-${level}-q${index + 1}`;
    const choice = answers.get(quizId);
    if (choice === undefined) continue;
    if (!lesson.mcq[index].options.some((_, optionIndex) => (LETTERS[optionIndex] ?? String(optionIndex)) === choice)) return null;
    if ((LETTERS[lesson.mcq[index].answer] ?? String(lesson.mcq[index].answer)) === choice) correct += 1;
  }
  if (!lesson.mcq.some((_, index) => answers.has(`level-${level}-q${index + 1}`))) return null;
  return { correct, total: lesson.mcq.length };
}

/**
 * Accepts queued offline changes and verifies quiz choices on the server.
 * Offline results are claims until this check passes. The reply tells the
 * client which queued quiz answers are correct so credit is granted once.
 */
export async function POST(request: Request) {
  const limit = await rateLimit(clientKey(request, "offline-sync"), 12, 60_000);
  if (!limit.ok) {
    return NextResponse.json({ error: "rate_limited", message: "Too many synchronisations. Try again shortly." }, { status: 429 });
  }
  let body: { events?: Event[] };
  try {
    body = (await request.json()) as { events?: Event[] };
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const events = Array.isArray(body?.events) ? body.events.slice(0, 100) : [];
  const user = await currentSession();
  const accepted: Event[] = [];
  const rejected: { id: string; reason: string }[] = [];
  const verified: Verified[] = [];

  for (const event of events) {
    if (!event || typeof event !== "object" || Array.isArray(event)) continue;
    const id = typeof event.id === "string" && event.id.length <= 256 ? event.id.trim() : "";
    if (!id) continue;
    if (event.kind !== "lesson" && event.kind !== "quiz" && event.kind !== "note") {
      rejected.push({ id, reason: "unknown kind" });
      continue;
    }
    if (event.kind === "lesson" && (!Number.isSafeInteger(event.payload?.level) || (event.payload?.level ?? 0) < 1)) {
      rejected.push({ id, reason: "invalid level" });
      continue;
    }
    if (event.kind === "quiz") {
      const level = event.payload?.level;
      const answers = event.payload?.answers;
      if (typeof level !== "number" || !Number.isSafeInteger(level) || level < 1 || !answers || typeof answers !== "object" || Array.isArray(answers)) {
        rejected.push({ id, reason: "invalid quiz payload" });
        continue;
      }
      const clean = new Map<string, string>();
      for (const [quizId, choice] of Object.entries(answers).slice(0, 20)) {
        if (typeof choice === "string" && quizId.length <= 80 && choice.length <= 8) clean.set(quizId, choice);
      }
      const result = scoreOfflineQuiz(level, clean);
      if (!result) {
        rejected.push({ id, reason: "quiz answer could not be verified" });
        continue;
      }
      verified.push({ id, level, correct: result.correct, total: result.total, allCorrect: result.correct === result.total && result.total > 0 });
      accepted.push({ id, kind: "quiz", payload: { level, correct: result.correct, total: result.total } });
      continue;
    }
    // Never echo client-provided scores or completion flags on non-quiz events.
    if (event.kind === "lesson") accepted.push({ id, kind: "lesson", payload: { level: event.payload?.level } });
    else accepted.push({ id, kind: "note" });
  }

  return NextResponse.json(
    { accepted, rejected, verified, account: user?.id ?? null, note: "Offline quiz answers are verified here. Credit is granted only for verified answers." },
    { headers: { "cache-control": "no-store" } },
  );
}
