import { after, NextResponse } from "next/server";
import { MAX_SOURCE, gradeCodeTask } from "@/services/execution/exec-graders";
import { currentSession } from "@/backend/auth/session";
import { dbConfigured } from "@/backend/db/index";
import { recordAccountPass } from "@/backend/progress/server";
import { syncHunterToDirectory } from "@/backend/world-hunters/server";
import { scheduleHunterSync } from "@/services/worker/jobs/schedule";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Server-side Check Answer endpoint. Learner code is graded here, never in the
 * browser, so a learner cannot claim a pass by editing client code.
 */
function unavailable(status: number, message: string) {
  return NextResponse.json({ status: "unavailable", results: [], message }, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  const limit = await rateLimit(clientKey(request, "curriculum-check"), 120, 60_000);
  if (!limit.ok) return unavailable(429, "Too many checks in one minute. Wait a moment and press Check Answer again.");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_SOURCE * 2 + 8000) {
    return unavailable(413, "The code is too long to grade. Keep it below 40,000 characters.");
  }
  let body: { taskId?: unknown; code?: unknown };
  try {
    body = (await request.json()) as { taskId?: unknown; code?: unknown };
  } catch {
    return NextResponse.json(
      { status: "unavailable", results: [], message: "Bad request. Your draft is kept. Press Check Answer to retry." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }
  const taskId = typeof body.taskId === "string" ? body.taskId : "";
  const code = typeof body.code === "string" ? body.code : "";
  if (!/^(?:LAB|[A-Z]{1,4})-\d{3}$/.test(taskId)) {
    return NextResponse.json(
      { status: "unavailable", results: [], message: "Unknown task id. Nothing was graded." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }
  if (code.length > MAX_SOURCE) {
    return NextResponse.json(
      { status: "failed", results: [], message: "The code is too long to grade. Keep it below 40,000 characters." },
      { headers: { "cache-control": "no-store" } },
    );
  }
  try {
    const result = await gradeCodeTask(taskId, code);
    // A verified pass is stored on the account immediately. A failure updates
    // the local state and syncs through /api/progress, so it is counted once.
    if (result.status === "passed" && dbConfigured()) {
      try {
        const user = await currentSession();
        if (user) {
          const state = await recordAccountPass(user.id, taskId, new Date().toISOString());
          // The directory mirror is not needed to grade or reward the task.
          const queued = await scheduleHunterSync(user.id, state ?? null).catch(() => false);
          if (!queued) {
            after(async () => {
              try {
                await syncHunterToDirectory(user.id, { state: state ?? undefined });
              } catch {
                // Best-effort mirror.
              }
            });
          }
        }
      } catch {
        /* account mirror is best effort; grading result is unchanged */
      }
    }
    return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json(
      { status: "unavailable", results: [], message: "The grader hit a system error. Your draft is kept. Press Check Answer to retry." },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
}
