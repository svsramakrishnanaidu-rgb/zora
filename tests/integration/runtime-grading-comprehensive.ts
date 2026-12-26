import fs from "node:fs";
import { gradePrivateReference } from "@/services/execution/exec-graders";
import { HIDDEN_CODE_CASES } from "@/services/execution/hidden";

type FullRef = {
  code: string;
  title: string;
};

type FullReferences = {
  tasks: Record<string, FullRef>;
};

type TaskResult = {
  id: string;
  track: string;
  referenceStatus: string;
  wrongStatus: string;
  referencePassed: boolean;
  wrongFailed: boolean;
  hiddenCases: number;
  error?: string;
};

const refs = JSON.parse(fs.readFileSync("qa/references/full-references.json", "utf8")) as FullReferences;
const tracks = JSON.parse(fs.readFileSync("packages/curriculum/v2/data/tracks.json", "utf8")) as { id: string; tasks: { id: string }[] }[];
const activeIds = new Set(tracks.flatMap((track) => track.tasks.map((task) => task.id)));

// Only run tracks with a local runtime in this environment.
const localTracks = new Set(["PY", "JS", "TS", "SQL"]);

const progressPath = "docs/runtime-grading-progress.json";
const resultsPath = "docs/runtime-grading-results.json";
const failuresPath = "docs/grading-failures.json";

let progress: { completed: string[] } = { completed: [] };
if (fs.existsSync(progressPath)) {
  try {
    progress = JSON.parse(fs.readFileSync(progressPath, "utf8"));
  } catch {
    progress = { completed: [] };
  }
}
const completed = new Set(progress.completed ?? []);

const existingResults: TaskResult[] = fs.existsSync(resultsPath)
  ? JSON.parse(fs.readFileSync(resultsPath, "utf8")).tasks ?? []
  : [];
const resultsById = new Map(existingResults.map((item) => [item.id, item]));

const ids = Object.keys(refs.tasks)
  .filter((id) => activeIds.has(id))
  .filter((id) => localTracks.has(id.split("-")[0]))
  .sort();

const failures: { id: string; issue: string; detail: string }[] = [];

async function main() {
  for (const id of ids) {
    if (completed.has(id)) continue;
    const track = id.split("-")[0];
    const ref = refs.tasks[id];
    let result: TaskResult;
    try {
      const good = await gradePrivateReference(id, ref.code);
      const wrongCode =
        track === "SQL" ? "SELECT 0;" : 'console.log("wrong");\n';
      const bad = await gradePrivateReference(id, wrongCode);
      result = {
        id,
        track,
        referenceStatus: good.status,
        wrongStatus: bad.status,
        referencePassed: good.status === "passed",
        wrongFailed: bad.status === "failed" || bad.status === "unavailable",
        hiddenCases: (HIDDEN_CODE_CASES[id] ?? []).length,
      };
      if (!result.referencePassed) {
        failures.push({ id, issue: "reference solution did not pass", detail: JSON.stringify(good).slice(0, 500) });
      }
      if (!result.wrongFailed) {
        failures.push({ id, issue: "wrong solution was not rejected", detail: JSON.stringify(bad).slice(0, 500) });
      }
    } catch (error) {
      result = {
        id,
        track,
        referenceStatus: "error",
        wrongStatus: "error",
        referencePassed: false,
        wrongFailed: false,
        hiddenCases: (HIDDEN_CODE_CASES[id] ?? []).length,
        error: String(error),
      };
      failures.push({ id, issue: "grader threw", detail: String(error) });
    }
    resultsById.set(id, result);
    completed.add(id);
    fs.writeFileSync(progressPath, JSON.stringify({ completed: [...completed] }, null, 2));
    fs.writeFileSync(
      resultsPath,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          totalTasks: ids.length,
          completedTasks: completed.size,
          tasks: [...resultsById.values()].sort((a, b) => a.id.localeCompare(b.id)),
        },
        null,
        2,
      ),
    );
    if (completed.size % 25 === 0) {
      console.log(`runtime grading: ${completed.size}/${ids.length}`);
    }
  }

  const allResults = [...resultsById.values()];
  const failedTasks = allResults.filter((item) => !item.referencePassed || !item.wrongFailed);
  fs.writeFileSync(failuresPath, JSON.stringify({ generatedAt: new Date().toISOString(), failures: [...failures, ...failedTasks.map((item) => ({ id: item.id, issue: "runtime grading mismatch", detail: JSON.stringify(item) }))] }, null, 2));
  console.log(`runtime-grading-comprehensive: ${completed.size}/${ids.length} tasks, ${failedTasks.length} mismatches`);
  if (failedTasks.length > 0) process.exit(1);
}

main().catch((error) => {
  console.error("runtime-grading-comprehensive crashed:", error);
  process.exit(1);
});
