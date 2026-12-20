/**
 * Client side of verified grading.
 *
 * Check Answer sends the task id and the current code snapshot to the server
 * route /api/curriculum/check. The server runs the code against the task test
 * cases and returns the result. No pass or fail is ever decided in the browser.
 */
export type GradeRow = {
  label: string;
  pass: boolean;
  expected?: string;
  actual?: string;
};

export type GradeResult = {
  status: "passed" | "failed" | "unavailable";
  results: GradeRow[];
  message: string;
};

export type GraderInput = {
  taskId: string;
  code: string;
  language: string;
};

/** Tracks with an executable standard-input test contract. */
export const RUNTIME_TRACKS = ["PY", "JS", "TS", "C", "CPP", "JAVA", "PHP", "CS", "RB", "GO", "RS", "KT"] as const;

export function trackHasRuntime(taskId: string): boolean {
  if (taskId.startsWith("LAB-")) return false;
  const track = taskId.split("-")[0];
  return (RUNTIME_TRACKS as readonly string[]).includes(track);
}

/**
 * Shows the input contract note in the task UI. This is a contract hint only;
 * the real result always comes from the server route.
 */
export function hasGrader(taskId: string): boolean {
  if (taskId.startsWith("LAB-")) return true;
  const track = taskId.split("-")[0];
  if (track === "HTML" || track === "CSS") return true;
  if (track === "SQL") return true;
  if (track === "PLS" || track === "TSQL") return false;
  return trackHasRuntime(taskId);
}

function unavailable(message: string): GradeResult {
  return { status: "unavailable", results: [], message };
}

export async function gradeTask(input: GraderInput): Promise<GradeResult> {
  try {
    const response = await fetch("/api/curriculum/check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ taskId: input.taskId, code: input.code }),
    });
    const data = (await response.json()) as Partial<GradeResult> | null;
    if (!data || typeof data.status !== "string" || !Array.isArray(data.results)) {
      return unavailable("The grading service gave an unexpected reply. Your draft is kept. Press Check Answer to retry.");
    }
    return {
      status: data.status as GradeResult["status"],
      results: data.results,
      message: typeof data.message === "string" ? data.message : "",
    };
  } catch {
    return unavailable("The grading service could not be reached. Your draft is kept and no failure was counted. Press Check Answer to retry.");
  }
}
