import { after, NextResponse } from "next/server";
import { MAX_SOURCE, gradeCodeTask } from "@/services/execution/exec-graders";
import { currentSession } from "@/backend/auth/session";
import { dbConfigured } from "@/backend/db/index";
import { recordAccountPass } from "@/backend/progress/server";
import { syncHunterToDirectory } from "@/backend/world-hunters/server";
import { scheduleHunterSync } from "@/services/worker/jobs/schedule";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";
import { flagDatabaseManipulation, flagPayloadManipulation, observeVerifiedPass } from "@/backend/moderation/guard";
import { looksLikeSqlInjection } from "@/backend/moderation/rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Server-side Check Answer endpoint. Learner code is graded here, never in the
 * browser, so a learner cannot claim a pass by editing client code.
 * Suspended accounts and payload manipulation attempts are refused here.
 */
function unavailable(status: number, message: string, error?: string) {
  return NextResponse.json(
    { status: "unavailable", results: [], message, ...(error ? { error } : {}) },
    { status, headers: { "cache-control": "no-store" } },
  );
}

const SUSPENDED_MESSAGE = "Your account is suspended. Open the account standing page to appeal.";

export async function POST(request: Request) {
  const limit = await rateLimit(clientKey(request, "curriculum-check"), 120, 60_000);
  if (!limit.ok) return unavailable(429, "Too many checks in one minute. Wait a moment and press Check Answer again.");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_SOURCE * 2 + 8000) {
    return unavailable(413, "The code is too long to grade. Keep it below 40,000 characters.");
  }
  let body: { taskId?: unknown; code?: unknown } & Record<string, unknown>;
  try {
    body = (await request.json()) as { taskId?: unknown; code?: unknown } & Record<string, unknown>;
  } catch {
    return unavailable(400, "Bad request. Your draft is kept. Press Check Answer to retry.");
  }
  const taskId = typeof body.taskId === "string" ? body.taskId : "";
  const code = typeof body.code === "string" ? body.code : "";

  const user = await currentSession().catch(() => null);
  if (!user) return unavailable(401, "Sign in to check answers.", "unauthorized");
  if (looksLikeSqlInjection(taskId)) {
    await flagDatabaseManipulation({ userId: user.id, request, path: "/api/curriculum/check", field: "taskId", value: taskId }).catch(() => null);
  }
  const manipulation = await flagPayloadManipulation({ userId: user.id, request, path: "/api/curriculum/check", body }).catch(() => null);
  if (manipulation?.recorded) {
    return unavailable(400, "Extra fields are not accepted on a check request. Nothing was graded.", "unexpected_fields");
  }
  if (user.moderationStatus === "suspended") return unavailable(403, SUSPENDED_MESSAGE, "account_suspended");

  if (!/^(?:LAB|[A-Z]{1,4})-\d{3}$/.test(taskId)) {
    return unavailable(400, "Unknown task id. Nothing was graded.", "bad_task_id");
  }
  if (code.length > MAX_SOURCE) {
    return NextResponse.json(
      { status: "failed", results: [], message: "The code is too long to grade. Keep it below 40,000 characters." },
      { headers: { "cache-control": "no-store" } },
    );
  }
  const started = Date.now();
  try {
    const result = await gradeCodeTask(taskId, code);
    const gradeMs = Date.now() - started;
    // A verified pass is stored on the account immediately. A failure updates
    // the local state and syncs through /api/progress, so it is counted once.
    if (result.status === "passed" && dbConfigured() && user) {
      try {
        const state = await recordAccountPass(user.id, taskId, new Date().toISOString());
        // Anti-cheat observation is best effort and never delays the reward.
        await observeVerifiedPass({ userId: user.id, request, taskId, ms: gradeMs, path: "/api/curriculum/check" }).catch(() => []);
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
      } catch (error) {
        if (error instanceof Error && /account_suspended/.test(error.message)) {
          return unavailable(403, SUSPENDED_MESSAGE, "account_suspended");
        }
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
