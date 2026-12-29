import { NextResponse } from "next/server";
import { MAX_SOURCE, runSqlTask, runTaskCode } from "@/services/execution/exec-graders";
import { getLab, getTrackTask } from "@/backend/curriculum/server";
import { currentSession } from "@/backend/auth/session";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_STDIN = 4000;

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}

/**
 * Run endpoint for the learning workspace. It executes the current snapshot
 * with standard input and returns output, compile errors and runtime errors.
 * It never grades and never awards XP.
 */
export async function POST(request: Request) {
  const user = await currentSession().catch(() => null);
  if (!user) return reply({ ok: false, error: "unauthorized", message: "Sign in to run code." }, 401);
  const limit = await rateLimit(clientKey(request, "curriculum-run"), 120, 60_000);
  if (!limit.ok) return reply({ ok: false, message: "Too many runs in one minute. Wait a moment." }, 429);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_SOURCE * 2 + 8000) {
    return reply({ ok: false, message: "The code is too long to run. Keep it below 40,000 characters." }, 413);
  }
  let body: { taskId?: unknown; code?: unknown; stdin?: unknown };
  try {
    body = (await request.json()) as { taskId?: unknown; code?: unknown; stdin?: unknown };
  } catch {
    return reply({ ok: false, message: "Bad request. Your draft is kept." }, 400);
  }
  const taskId = typeof body.taskId === "string" ? body.taskId : "";
  const code = typeof body.code === "string" ? body.code : "";
  const stdin = typeof body.stdin === "string" ? body.stdin.slice(0, MAX_STDIN) : undefined;
  if (!/^(?:LAB|[A-Z]{1,4})-\d{3}$/.test(taskId)) {
    return reply({ ok: false, message: "Unknown task id." }, 400);
  }
  if (code.length > MAX_SOURCE) {
    return reply({ ok: false, message: "The code is too long to run. Keep it below 40,000 characters." }, 400);
  }
  if (!code.trim()) {
    return reply({ ok: false, message: "Write some code before you run." }, 400);
  }

  if (taskId.startsWith("LAB-")) {
    const n = Number(taskId.slice(4));
    if (!getLab(n)) return reply({ ok: false, message: "This lab could not be found." }, 404);
    const result = await runTaskCode(taskId, code, stdin);
    return reply({ ...result, kind: "program" });
  }

  const track = taskId.split("-")[0];
  const n = Number(taskId.slice(track.length + 1));
  if (!getTrackTask(track, n)) return reply({ ok: false, message: "This task could not be found." }, 404);

  if (track === "HTML" || track === "CSS") {
    return reply({
      ok: true,
      kind: "preview",
      stdout: "Preview updated. Check Answer validates the DOM and computed styles.",
      stderr: "",
      compileError: "",
      runError: "",
      exitCode: 0,
      timedOut: false,
      ms: 0,
      runner: "browser-preview",
    });
  }

  if (track === "SQL") {
    const result = await runSqlTask(taskId, code, stdin);
    return reply({ ...result, kind: "sql", runner: "pglite" });
  }

  const result = await runTaskCode(taskId, code, stdin);
  if (result.validationError) {
    return reply({ ...result, kind: "program" }, 400);
  }
  return reply({ ...result, kind: "program" });
}
