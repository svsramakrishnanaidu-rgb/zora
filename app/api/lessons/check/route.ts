import { NextResponse } from "next/server";
import { currentSession } from "@/backend/auth/session";
import { SUPPLEMENT_KEYS } from "@/packages/curriculum/supplement-keys";

/**
 * Checks one practice quiz choice. The answer key stays on the server and is
 * never sent to the browser; only the explanation comes back.
 */
export async function POST(request: Request) {
  const user = await currentSession().catch(() => null);
  if (!user) return NextResponse.json({ error: "unauthorized", message: "Sign in to continue." }, { status: 401 });
  let body: { lessonId?: unknown; choiceId?: unknown };
  try {
    body = (await request.json()) as { lessonId?: unknown; choiceId?: unknown };
  } catch {
    return NextResponse.json({ error: "Send a JSON body." }, { status: 400 });
  }
  const lessonId = typeof body.lessonId === "string" ? body.lessonId : "";
  const choiceId = typeof body.choiceId === "string" ? body.choiceId : "";
  if (!lessonId || !choiceId) {
    return NextResponse.json({ error: "lessonId and choiceId are required." }, { status: 400 });
  }
  const key = SUPPLEMENT_KEYS[lessonId];
  if (!key) return NextResponse.json({ error: "That lesson has no practice quiz." }, { status: 404 });
  return NextResponse.json({ correct: key.answerId === choiceId, rationale: key.rationale });
}
