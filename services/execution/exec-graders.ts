/**
 * Server-side verified grading for curriculum v2 tasks.
 *
 * Contract:
 *  - Language tasks: the learner program reads one test input line from
 *    standard input and prints the expected output.
 *  - Practical labs: read the two comma-separated feature inputs from standard
 *    input and print the feature result. The check covers the feature rule;
 *    full project evidence is still reviewed separately.
 *  - SQL / PL-SQL / T-SQL query tasks: the learner SQL runs against fresh
 *    in-memory fixtures for Dataset A, B and C. Dialect-specific procedure
 *    tasks stay unavailable until their native database runner is configured.
 *  - HTML / CSS tasks with an authored browser spec: the markup or stylesheet
 *    is rendered in headless Chromium and checked with real DOM and computed
 *    style assertions.
 *
 * Runtime adapters:
 *  - When EXECUTION_API_URL is set, all runnable code tracks use the isolated
 *    Piston-compatible service. EXECUTION_API_KEY is optional.
 *  - Without it, Python, JavaScript and TypeScript use a local temporary
 *    process for development. Production should set EXECUTION_API_URL.
 *  - Infrastructure failures return "unavailable": no XP loss, no failed
 *    check, and the draft stays intact.
 */
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createSource } from "@/services/execution/private-file";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { GradeResult, GradeRow } from "@/packages/curriculum/v2/grading";
import tracksJson from "../../packages/curriculum/v2/data/tracks.json";
import labsJson from "../../packages/curriculum/v2/data/labs.json";
import { HIDDEN_CODE_CASES } from "@/services/execution/hidden";
import { labHiddenCases } from "@/services/execution/lab-rules";
import { WEB_SPECS } from "@/services/execution/web-specs";
import { gradeTsNativeTask } from "@/services/execution/ts-native";
import { gradeRebuiltTask, hasRebuiltSpec, runSqlRebuiltPreview, runTsRebuiltPreview } from "@/services/execution/rebuilt/grader";
import { getGradingBrowser } from "@/services/execution/rebuilt/browser";
import { gradeNativeTask, hasNativeSpec } from "@/services/execution/native/grader";
import { ConcurrencyGate, getBreaker, sleep as backoffSleep, withRetry } from "@/backend/platform/resilience";
import { assertSafeSqlQuery } from "@/services/execution/sql-safety";

/**
 * Load a Node-only package at run time. The specifier name is passed as a
 * variable so the Cloudflare Workers bundle does not embed Playwright or
 * PGlite (they cannot run there and would exceed the worker size limit).
 */
async function loadNodeOnlyModule<T>(name: string): Promise<T | null> {
  try {
    const dynamicImport = new Function("specifier", "return import(specifier);") as (specifier: string) => Promise<T>;
    return await dynamicImport(name);
  } catch {
    return null;
  }
}

type CheckRecord = { input: string; expected: string | number };
type TaskRecord = {
  id: string;
  n: number;
  kind?: string;
  question?: string;
  checks: CheckRecord[];
};
type TrackRecord = {
  id: string;
  fixtures?: {
    schema: string[];
    teams: (string | number)[][];
    worklog: Record<string, (string | number | null)[][]>;
  };
  tasks: TaskRecord[];
};
type LabRecord = {
  id: string;
  n: number;
  featureId: string;
  featureCases: CheckRecord[];
};

const TRACKS = tracksJson as unknown as TrackRecord[];
const LABS = labsJson as unknown as LabRecord[];
const TRACK_TASKS: Record<string, TaskRecord[]> = {};
const TRACK_BY_ID: Record<string, TrackRecord> = {};
for (const track of TRACKS) {
  TRACK_TASKS[track.id] = track.tasks;
  TRACK_BY_ID[track.id] = track;
}
const LAB_BY_ID: Record<string, LabRecord> = {};
for (const lab of LABS) LAB_BY_ID[lab.id] = lab;

function findTask(taskId: string): TaskRecord | null {
  const match = /^([A-Z]+)-(\d{3})$/.exec(taskId);
  if (!match) return null;
  const list = TRACK_TASKS[match[1]];
  if (!list) return null;
  return list.find((task) => task.id === taskId) ?? null;
}

export const MAX_SOURCE = 40000;
const RUN_TIMEOUT_MS = 5000;
const SQL_TIMEOUT_MS = 6000;
const MAX_OUTPUT = 64000;

type RunResult = {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  infra?: boolean;
  compileError?: string;
  runError?: string;
  runner?: string;
};

type LocalAdapter = { kind: "local"; cmd: string; file: string };
type RemoteAdapter = { kind: "remote"; language: string; file: string };
type PaizaAdapter = { kind: "paiza"; language: string };
type Adapter = LocalAdapter | RemoteAdapter | PaizaAdapter;

class InfraError extends Error {}

const PISTON: Record<string, { language: string; file: string }> = {
  PY: { language: "python", file: "main.py" },
  JS: { language: "javascript", file: "main.js" },
  TS: { language: "typescript", file: "main.ts" },
  C: { language: "c", file: "main.c" },
  CPP: { language: "cpp", file: "main.cpp" },
  JAVA: { language: "java", file: "Main.java" },
  PHP: { language: "php", file: "main.php" },
  CS: { language: "csharp", file: "Program.cs" },
  RB: { language: "ruby", file: "main.rb" },
  GO: { language: "go", file: "main.go" },
  RS: { language: "rust", file: "main.rs" },
  KT: { language: "kotlin", file: "Main.kt" },
};

/** Paiza.IO isolated runner. Used when no self-hosted Piston URL is set. */
const PAIZA: Record<string, string> = {
  PY: "python3",
  JS: "javascript",
  TS: "typescript",
  C: "c",
  CPP: "cpp",
  JAVA: "java",
  PHP: "php",
  CS: "csharp",
  RB: "ruby",
  GO: "go",
  RS: "rust",
  KT: "kotlin",
};

const NOT_RUNNABLE: Record<string, string> = {
  HTML: "This HTML task does not have an authored browser check yet. Check Answer stays off until its DOM spec is added.",
  CSS: "This CSS task does not have an authored browser check yet. Check Answer stays off until its computed-style spec is added.",
  SQL: "This SQL task needs a PostgreSQL procedure runner. That runner is not connected yet.",
  PLS: "This PL/SQL task needs an Oracle database runner. That runner is not connected yet.",
  TSQL: "This T-SQL task needs a SQL Server runner. That runner is not connected yet.",
};

function hasCommand(cmd: string): boolean {
  if (!cmd) return false;
  try {
    const result = spawnSync(cmd, ["--version"], { timeout: 4000, windowsHide: true, stdio: "ignore" });
    return !result.error && result.status !== null;
  } catch {
    // Workers and other sandboxes do not allow child processes. Fall back to the remote runner.
    return false;
  }
}

function pickCommand(candidates: (string | undefined)[], file: string): LocalAdapter | null {
  for (const cmd of candidates) {
    if (cmd && hasCommand(cmd)) return { kind: "local", cmd, file };
  }
  return null;
}

function localAdapterFor(track: string): LocalAdapter | null {
  if (track === "PY") return pickCommand(["python", "python3"], "main.py");
  if (track === "JS") return pickCommand(["node", process.env.ZORA_BUN || process.env.FREEBUFF_BUN, "bun"], "main.js");
  if (track === "TS") return null;
  return null;
}

/**
 * Chooses the execution adapter:
 *  1. EXECUTION_API_URL -> self-hosted Piston-compatible service.
 *  2. EXECUTION_PROVIDER=local -> local Python/JS/TS only.
 *  3. Local Python/JS/TS when installed (fast, no network).
 *  4. Paiza.IO only when explicitly configured with EXECUTION_PROVIDER=paiza.
 */
function adapterFor(track: string): { adapter: Adapter | null; reason?: string } {
  const provider = (process.env.EXECUTION_PROVIDER ?? "").toLowerCase();
  const remote = PISTON[track];
  if (remote && process.env.EXECUTION_API_URL) {
    return { adapter: { kind: "remote", ...remote } };
  }
  if (provider === "local") {
    const local = localAdapterFor(track);
    if (local) return { adapter: local };
  }
  if (provider !== "none") {
    const local = localAdapterFor(track);
    if (local) return { adapter: local };
  }
  if (provider !== "none" && PAIZA[track]) {
    return { adapter: { kind: "paiza", language: PAIZA[track] } };
  }
  if (remote) {
    return {
      adapter: null,
      reason: `The ${track} runner needs EXECUTION_API_URL (an isolated code service). It is not configured.`,
    };
  }
  return { adapter: null, reason: "No grading adapter exists for this track." };
}

function killTree(child: ChildProcessWithoutNullStreams) {
  if (child.pid === undefined) return;
  try {
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    } else {
      child.kill("SIGKILL");
    }
  } catch {
    try {
      child.kill("SIGKILL");
    } catch {
      /* already gone */
    }
  }
}

// Bound concurrent local compiler/Node processes. Without this, a burst of
// grading requests can starve the CPU and make simple programs hit the timeout.
// The gate also bounds the waiting line and rejects new work when it is full,
// so load shedding happens early instead of growing memory without limit.
const LOCAL_JOB_LIMIT = Math.max(
  2,
  Math.min(16, Number(process.env.ZORA_LOCAL_JOB_LIMIT ?? (process.platform === "win32" ? 6 : 8)) || 6),
);
const LOCAL_JOB_QUEUE_MAX = Math.max(
  0,
  Math.min(5000, Number(process.env.ZORA_LOCAL_QUEUE_MAX ?? 64) || 64),
);
const localJobGate = new ConcurrencyGate("local-execution", LOCAL_JOB_LIMIT, LOCAL_JOB_QUEUE_MAX);
const pistonBreaker = getBreaker("execution:piston", { failureThreshold: 3, cooldownMs: 8_000, successThreshold: 1 });
const paizaBreaker = getBreaker("execution:paiza", { failureThreshold: 3, cooldownMs: 15_000, successThreshold: 1 });

async function runLocal(adapter: LocalAdapter, code: string, stdin: string): Promise<RunResult> {
  try {
    return await localJobGate.run(() => runLocalProcess(adapter, code, stdin));
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("gate_saturated")) {
      throw new InfraError("The code runner is busy. Press Check Answer to retry in a moment.");
    }
    throw error;
  }
}

async function runLocalProcess(adapter: LocalAdapter, code: string, stdin: string): Promise<RunResult> {
  const dir = mkdtempSync(join(tmpdir(), "zora-grade-"));
  const file = join(dir, adapter.file);
  try {
    await createSource(dir, adapter.file, code);
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
  return new Promise<RunResult>((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    const child = spawn(adapter.cmd, [file], {
      cwd: dir,
      windowsHide: true,
      env: {
        PATH: process.env.PATH ?? "",
        SystemRoot: process.env.SystemRoot ?? "",
        TEMP: dir,
        TMP: dir,
        HOME: dir,
        PYTHONIOENCODING: "utf-8",
        PYTHONDONTWRITEBYTECODE: "1",
        NODE_OPTIONS: "",
        NODE_ENV: process.env.NODE_ENV ?? "production",
      },
      stdio: ["pipe", "pipe", "pipe"],
    }) as ChildProcessWithoutNullStreams;

    const finish = (result: RunResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      rmSync(dir, { recursive: true, force: true });
      resolve(result);
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
      finish({ stdout, stderr, exitCode: null, timedOut: true });
    }, RUN_TIMEOUT_MS);

    child.on("error", () => {
      finish({ stdout: "", stderr: "", exitCode: null, timedOut: false, infra: true });
    });
    child.stdout?.on("data", (chunk: Buffer) => {
      if (stdout.length < MAX_OUTPUT) stdout += chunk.toString("utf8");
      else killTree(child);
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderr.length < MAX_OUTPUT) stderr += chunk.toString("utf8");
    });
    child.on("close", (code) => {
      if (timedOut) return;
      finish({
        stdout,
        stderr,
        exitCode: code,
        timedOut: false,
        runError: code && code !== 0 ? stderr : "",
        runner: adapter.cmd,
      });
    });
    child.stdin?.on("error", () => {
      /* program closed stdin early: not an infrastructure failure */
    });
    child.stdin?.end(stdin);
  });
}

async function runRemote(adapter: RemoteAdapter, code: string, stdin: string): Promise<RunResult> {
  const base = process.env.EXECUTION_API_URL;
  if (!base) throw new InfraError("EXECUTION_API_URL is not configured.");
  const endpoint = new URL(base);
  const local = endpoint.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname);
  if ((!local && endpoint.protocol !== "https:") || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new InfraError("Use a trusted HTTPS execution endpoint or a local runner.");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (process.env.EXECUTION_API_KEY) headers.authorization = `Bearer ${process.env.EXECUTION_API_KEY}`;
    const response = await withRetry(
      () =>
        pistonBreaker.execute(() =>
          fetch(`${base.replace(/\/$/, "")}/execute`, {
            redirect: "error",
            method: "POST",
            headers,
            signal: controller.signal,
            body: JSON.stringify({
              language: adapter.language,
              version: "*",
              files: [{ name: adapter.file, content: code }],
              stdin,
              run_timeout: 3000,
              compile_timeout: 8000,
              memory_limit: 256000000,
            }),
          }),
        ),
      {
        attempts: 2,
        baseDelayMs: 200,
        maxDelayMs: 1000,
        retryOn: (error) => !(error instanceof Error && error.name === "AbortError") && !(error instanceof Error && error.message.startsWith("circuit_open")),
      },
    );
    if (!response.ok) throw new InfraError(`The code service answered with status ${response.status}.`);
    const data = (await response.json()) as {
      compile?: { stdout?: string; stderr?: string; code?: number };
      run?: { stdout?: string; stderr?: string; code?: number | null; signal?: string | null };
    };
    const compileFailed = Boolean(data.compile && ((data.compile.code ?? 0) !== 0 || (data.compile.stderr ?? "").trim().length > 0));
    const compile = data.compile;
    if (compileFailed && data.run === undefined) {
      const compileError = [compile?.stderr ?? "", compile?.stdout ?? ""].filter(Boolean).join("\n");
      return {
        stdout: "",
        stderr: compileError,
        exitCode: compile?.code ?? 1,
        timedOut: false,
        compileError,
        runner: "piston",
      };
    }
    const signal = data.run?.signal ?? null;
    const timedOut = signal === "SIGKILL" || signal === "SIGTERM";
    let stdout = data.run?.stdout ?? "";
    let stderr = data.run?.stderr ?? "";
    if (compileFailed) stderr = [compile?.stderr ?? "", stderr].filter(Boolean).join("\n");
    if (stdout.length > MAX_OUTPUT) stdout = stdout.slice(0, MAX_OUTPUT);
    if (stderr.length > MAX_OUTPUT) stderr = stderr.slice(0, MAX_OUTPUT);
    return {
      stdout,
      stderr,
      exitCode: compileFailed ? (compile?.code ?? 1) : (data.run?.code ?? null),
      timedOut,
      compileError: compileFailed ? (compile?.stderr ?? compile?.stdout ?? "") : "",
      runError: data.run?.stderr ?? "",
      runner: "piston",
    };
  } catch (error) {
    if (error instanceof InfraError) throw error;
    const aborted = error instanceof Error && error.name === "AbortError";
    throw new InfraError(aborted ? "The code service did not answer in time." : "The code service could not be reached.");
  } finally {
    clearTimeout(timer);
  }
}

async function runPaiza(adapter: PaizaAdapter, code: string, stdin: string): Promise<RunResult> {
  const base = "https://api.paiza.io";
  const key = process.env.PAIZA_API_KEY || "guest";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  try {
    const create = await paizaBreaker.execute(() =>
      fetch(`${base}/runners/create`, {
        redirect: "error",
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ source_code: code, language: adapter.language, input: stdin, api_key: key }),
      }),
    );
    if (!create.ok) throw new InfraError(`The code service answered with status ${create.status}.`);
    const created = (await create.json()) as { id?: string; status?: string; error?: string; message?: string };
    if (!created.id) throw new InfraError(created.message || created.error || "The code service did not accept the job.");
    const jobId: string = created.id;
    let status = created.status ?? "running";
    // Cloudflare Workers caps subrequests per request. Poll less often and
    // keep the loop bounded so five graded cases stay under that cap.
    for (let i = 0; i < 30 && status !== "completed"; i += 1) {
      await sleep([300,500,800][Math.min(i,2)]);
      const poll = await withRetry(
        () =>
          paizaBreaker.execute(() =>
            fetch(`${base}/runners/get_status?id=${encodeURIComponent(jobId)}&api_key=${encodeURIComponent(key)}`, {
              redirect: "error",
              signal: controller.signal,
            }),
          ),
        {
          attempts: 2,
          baseDelayMs: 200,
          maxDelayMs: 800,
          retryOn: (error) => !(error instanceof Error && error.name === "AbortError") && !(error instanceof Error && error.message.startsWith("circuit_open")),
        },
      );
      if (!poll.ok) throw new InfraError(`The code service answered with status ${poll.status}.`);
      const state = (await poll.json()) as { status?: string };
      status = state.status ?? "running";
    }
    if (status !== "completed") {
      return { stdout: "", stderr: "", exitCode: null, timedOut: true, runner: "paiza" };
    }
    const detailsResponse = await withRetry(
      () =>
        paizaBreaker.execute(() =>
          fetch(`${base}/runners/get_details?id=${encodeURIComponent(jobId)}&api_key=${encodeURIComponent(key)}`, {
            redirect: "error",
            signal: controller.signal,
          }),
        ),
      {
        attempts: 2,
        baseDelayMs: 200,
        maxDelayMs: 800,
        retryOn: (error) => !(error instanceof Error && error.name === "AbortError") && !(error instanceof Error && error.message.startsWith("circuit_open")),
      },
    );
    if (!detailsResponse.ok) throw new InfraError(`The code service answered with status ${detailsResponse.status}.`);
    const details = (await detailsResponse.json()) as {
      result?: string;
      stdout?: string;
      stderr?: string;
      exit_code?: string | number | null;
      build_result?: string | null;
      build_stdout?: string;
      build_stderr?: string;
      build_exit_code?: string | number | null;
      time?: string;
      memory?: string;
    };
    const buildFailed = Boolean(
      (details.build_result && details.build_result !== "success") ||
        (details.build_exit_code !== undefined && details.build_exit_code !== null && String(details.build_exit_code) !== "0"),
    );
    const compileError = [details.build_stderr ?? "", details.build_stdout ?? ""].filter((x) => x.trim()).join("\n");
    const runError = (details.stderr ?? "").trim();
    const timedOut = /timeout/i.test(details.result ?? "") || /timeout/i.test(details.stderr ?? "");
    const exitCode = details.exit_code !== undefined && details.exit_code !== null ? Number(details.exit_code) : buildFailed ? 1 : 0;
    let stdout = details.stdout ?? "";
    let stderr = buildFailed ? compileError || runError : runError;
    if (stdout.length > MAX_OUTPUT) stdout = stdout.slice(0, MAX_OUTPUT);
    if (stderr.length > MAX_OUTPUT) stderr = stderr.slice(0, MAX_OUTPUT);
    return {
      stdout,
      stderr,
      exitCode: buildFailed ? 1 : Number.isFinite(exitCode) ? exitCode : 0,
      timedOut,
      compileError: buildFailed ? compileError : "",
      runError: buildFailed ? "" : runError,
      runner: "paiza",
    };
  } catch (error) {
    if (error instanceof InfraError) throw error;
    const aborted = error instanceof Error && error.name === "AbortError";
    throw new InfraError(aborted ? "The code service did not answer in time." : "The code service could not be reached.");
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* Output comparison                                                   */
/* ------------------------------------------------------------------ */

function normalizeOutput(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .trim();
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number" && Number.isNaN(a) && Number.isNaN(b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => deepEqual(item, b[i]));
  }
  if (typeof a === "object") {
    const ra = a as Record<string, unknown>;
    const rb = b as Record<string, unknown>;
    const keys = Object.keys(ra);
    if (keys.length !== Object.keys(rb).length) return false;
    return keys.every((key) => deepEqual(ra[key], rb[key]));
  }
  return false;
}

export function outputsMatch(actualRaw: string, expectedRaw: string): boolean {
  const actual = normalizeOutput(actualRaw);
  const expected = normalizeOutput(expectedRaw);
  if (actual === expected) return true;
  if (/^(true|false)$/i.test(expected) && actual.toLowerCase() === expected.toLowerCase()) return true;
  const tryJson = (value: string) => {
    try {
      return { ok: true, value: JSON.parse(value) as unknown };
    } catch {
      return { ok: false, value: null as unknown };
    }
  };
  if ((expected.startsWith("[") || expected.startsWith("{")) && (actual.startsWith("[") || actual.startsWith("{"))) {
    const ja = tryJson(actual);
    const je = tryJson(expected);
    if (ja.ok && je.ok) return deepEqual(ja.value, je.value);
  }
  return false;
}

function firstLine(text: string, max = 160): string {
  const line = text.split(/\r?\n/).find((item) => item.trim().length > 0) ?? "";
  const trimmed = line.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max)}...` : trimmed;
}

function unavailable(message: string): GradeResult {
  return { status: "unavailable", results: [], message };
}

function hiddenRow(index: number, pass: boolean): GradeRow {
  return {
    label: `Hidden test ${index + 1}`,
    pass,
    expected: pass ? undefined : "hidden case",
    actual: pass ? undefined : "not matched",
  };
}

/* ------------------------------------------------------------------ */
/* Standard-input program tasks (languages and labs)                   */
/* ------------------------------------------------------------------ */

type CaseRunner = (input: string) => Promise<RunResult>;

function programRunner(adapter: Adapter, code: string): CaseRunner {
  if (adapter.kind === "local") return (input) => runLocal(adapter, code, input);
  if (adapter.kind === "paiza") return (input) => runPaiza(adapter, code, input);
  return (input) => runRemote(adapter, code, input);
}

async function runProgramCheck(
  execute: CaseRunner,
  check: CheckRecord,
): Promise<{ pass: boolean; expected: string; actual: string } | { infra: string }> {
  const expected = String(check.expected);
  const stdin = `${String(check.input)}\n`;
  let run: RunResult | null = null;
  let lastInfra: string | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      run = await execute(stdin);
      lastInfra = null;
      break;
    } catch (error) {
      if (error instanceof InfraError) {
        lastInfra = `Grading service problem: ${error.message} Your draft is kept and no failure was counted. Press Check Answer to retry.`;
        if (attempt === 0) {
          await backoffSleep(150 + Math.random() * 250);
          continue;
        }
        return { infra: lastInfra };
      }
      return { infra: "The grader could not finish because of a system error. Your draft is kept. Press Check Answer to retry." };
    }
  }
  if (!run) {
    return { infra: lastInfra ?? "The grader could not finish because of a system error. Your draft is kept. Press Check Answer to retry." };
  }
  if (run.infra) {
    return { infra: "The language runtime could not start. Your draft is kept and no failure was counted. Press Check Answer to retry." };
  }
  const actual = normalizeOutput(run.stdout);
  if (run.timedOut) {
    return {
      pass: false,
      expected,
      actual: `No result in ${Math.round(RUN_TIMEOUT_MS / 1000)} s. The program may loop forever.`,
    };
  }
  if (run.exitCode !== 0) {
    const detail = firstLine(run.stderr) || `exited with code ${run.exitCode ?? "?"}`;
    return {
      pass: false,
      expected,
      actual: actual
        ? `${actual} (then the program stopped: ${detail})`
        : `Runtime or compile error: ${detail}`,
    };
  }
  return {
    pass: outputsMatch(actual, expected),
    expected,
    actual: actual.length > 240 ? `${actual.slice(0, 240)}...` : actual || "(no output)",
  };
}

async function gradeProgramTask(
  checks: CheckRecord[],
  hidden: CheckRecord[],
  execute: CaseRunner,
): Promise<GradeResult> {
  const all = [...checks, ...hidden];
  const outcomes: Array<{ pass: boolean; expected: string; actual: string } | { infra: string } | null> = new Array(all.length).fill(null);
  // Two cases at a time keeps total latency low without exhausting the
  // sandbox concurrency or the Workers subrequest budget.
  for (let start = 0; start < all.length; start += 2) {
    const batch = all.slice(start, start + 2);
    const results = await Promise.all(batch.map((check) => runProgramCheck(execute, check)));
    for (let j = 0; j < results.length; j += 1) outcomes[start + j] = results[j];
  }
  const rows: GradeRow[] = [];
  for (let i = 0; i < checks.length; i += 1) {
    const result = outcomes[i];
    if (!result || "infra" in result) return unavailable(result && "infra" in result ? result.infra : "The grader could not run a test case.");
    rows.push({
      label: `Test ${i + 1} · input ${JSON.stringify(String(checks[i].input))}`,
      pass: result.pass,
      expected: result.expected,
      actual: result.actual,
    });
  }
  for (let i = 0; i < hidden.length; i += 1) {
    const result = outcomes[checks.length + i];
    if (!result || "infra" in result) return unavailable(result && "infra" in result ? result.infra : "The grader could not run a hidden case.");
    rows.push(hiddenRow(i, result.pass));
  }
  if (rows.length === 0) return unavailable("No test cases ran, so the task cannot pass.");
  const passed = rows.every((row) => row.pass);
  const publicRows = rows.slice(0, checks.length);
  const hiddenRows = rows.slice(checks.length);
  const publicPass = publicRows.length > 0 && publicRows.every((row) => row.pass);
  const hiddenFail = hiddenRows.length > 0 && hiddenRows.every((row) => !row.pass);
  return {
    status: passed ? "passed" : "failed",
    results: rows,
    message: passed
      ? "Task Completed Successfully. All test cases passed."
      : publicPass && hiddenFail
        ? "All public examples pass, but hidden cases fail. Your code may be hardcoded to the sample inputs. Solve the general rule."
        : "Some test cases failed. Read the first failure, fix one thing and try again.",
  };
}

/* ------------------------------------------------------------------ */
/* Practical lab feature grader                                        */
/* ------------------------------------------------------------------ */

async function gradeLab(taskId: string, code: string): Promise<GradeResult> {
  const lab = LAB_BY_ID[taskId];
  if (!lab) return unavailable("This lab could not be found, so nothing was graded.");
  const checks = lab.featureCases ?? [];
  if (checks.length === 0) return unavailable("This lab has no feature cases to run.");
  const { adapter, reason } = adapterFor("JS");
  if (!adapter) {
    return unavailable(`${reason ?? "The JavaScript runner is not available."} Your draft is kept and no XP is lost.`);
  }
  const hidden = labHiddenCases(lab.featureId);
  return gradeProgramTask(checks, hidden, programRunner(adapter, code));
}

/* ------------------------------------------------------------------ */
/* SQL / PL-SQL / T-SQL query grader                                   */
/* ------------------------------------------------------------------ */

function sqlLiteral(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sqlCell(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
}

function formatSqlRows(fields: string[], rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "[]";
  const lines = rows.map((row) => fields.map((field) => sqlCell(row[field])).join("/"));
  return `[${lines.join(", ")}]`;
}

/**
 * Older saved TypeScript drafts sometimes contain an extra `require`
 * declaration that conflicts with the runtime/prelude (TS2300). Remove only
 * duplicate declarations; learner logic stays intact.
 */
function sanitizeTypeScript(code: string): string {
  let out = code;
  const declareLine = /^\s*declare\s+(?:const|let|var|function)\s+require\b[^\n]*\n?/gm;
  const hasRuntimeDecl = /^\s*(?:const|let|var)\s+require\b/m.test(out);
  if (hasRuntimeDecl) out = out.replace(declareLine, "");
  let seenRuntime = false;
  out = out
    .split("\n")
    .filter((line) => {
      if (/^\s*(?:const|let|var)\s+require\b/.test(line)) {
        if (seenRuntime) return false;
        seenRuntime = true;
      }
      return true;
    })
    .join("\n");
  return out;
}

/** Small compatibility shim so common Oracle/SQL Server spellings parse in PostgreSQL. */
function normalizeSqlForEngine(code: string, track: string): string {
  let sql = code.trim();
  if (track === "PLS") {
    sql = sql.replace(/\bNVL\s*\(/gi, "COALESCE(");
    sql = sql.replace(/\bSYSDATE\b/gi, "CURRENT_DATE");
  }
  if (track === "TSQL") {
    sql = sql.replace(/\bISNULL\s*\(/gi, "COALESCE(");
  }
  return sql;
}

type RemoteSqlOutcome =
  | { ok: true; fields: string[]; rows: Record<string, unknown>[] }
  | { ok: false; error: string };

class SqlRollback extends Error {}

/**
 * Runs one learner query on an isolated PostgreSQL server in a temporary
 * schema. The transaction always rolls back, so no learner code can change
 * stored data. This path is used on hosts where PGlite cannot start, such as
 * Cloudflare Workers, when SQL_GRADING_DATABASE_URL is configured.
 */
async function runRemoteSqlQuery(
  databaseUrl: string,
  track: TrackRecord,
  dataset: string,
  sql: string,
): Promise<RemoteSqlOutcome> {
  const fixtures = track.fixtures;
  if (!fixtures) return { ok: false, error: "This track has no database fixtures." };
  const data = fixtures.worklog[dataset];
  if (!data) return { ok: false, error: `Unknown fixture dataset "${dataset}".` };
  let postgres: typeof import("postgres").default;
  try {
    const pgModule = await import("postgres");
    postgres = pgModule.default;
  } catch {
    return { ok: false, error: "The remote PostgreSQL driver (postgres) is not installed on this server." };
  }
  const client = postgres(databaseUrl, {
    max: 1,
    connect_timeout: 10,
    idle_timeout: 5,
    prepare: false,
  });
  const schema = `zora_grade_${crypto.randomUUID().replace(/-/g, "")}`;
  let outcome: RemoteSqlOutcome = { ok: false, error: "The SQL query did not finish." };
  try {
    await client.begin(async (tx) => {
      await tx.unsafe(`CREATE SCHEMA "${schema}"`);
      await tx.unsafe(`SET LOCAL search_path TO "${schema}"`);
      await tx.unsafe(`SET LOCAL statement_timeout = ${SQL_TIMEOUT_MS}`);
      for (const table of fixtures.schema) {
        await tx.unsafe(`CREATE TABLE ${table};`);
      }
      const teams = fixtures.teams.map((row) => `(${row.map(sqlLiteral).join(",")})`).join(",");
      const worklog = data.map((row) => `(${row.map(sqlLiteral).join(",")})`).join(",");
      await tx.unsafe(`INSERT INTO teams (team, label) VALUES ${teams};`);
      if (worklog) await tx.unsafe(`INSERT INTO worklog (id, who, team, pts) VALUES ${worklog};`);
      assertSafeSqlQuery(sql);
      const result = await tx.unsafe(sql);
      const rows = Array.from(result as unknown as Record<string, unknown>[]);
      const columns = (result as unknown as { columns?: { name?: string }[] }).columns;
      let fields = columns?.map((column) => column.name ?? "").filter(Boolean) ?? [];
      if (fields.length === 0) fields = Object.keys(rows[0] ?? {});
      outcome = { ok: true, fields, rows };
      throw new SqlRollback();
    });
  } catch (error) {
    if (!(error instanceof SqlRollback)) {
      outcome = { ok: false, error: firstLine(error instanceof Error ? error.message : String(error)) };
    }
  } finally {
    await client.end({ timeout: 3 }).catch(() => undefined);
  }
  return outcome;
}

async function gradeSqlRemote(
  task: TaskRecord,
  track: TrackRecord,
  trackId: string,
  code: string,
  databaseUrl: string,
): Promise<GradeResult> {
  const rows: GradeRow[] = [];
  let firstFields: string[] = [];
  for (let i = 0; i < task.checks.length; i += 1) {
    const check = task.checks[i];
    const dataset = /^Dataset ([ABC])$/i.exec(String(check.input))?.[1]?.toUpperCase() ?? "";
    const outcome = await runRemoteSqlQuery(databaseUrl, track, dataset, normalizeSqlForEngine(code, trackId));
    const expected = String(check.expected);
    if (!outcome.ok) {
      rows.push({
        label: `Test ${i + 1} · ${String(check.input)}`,
        pass: false,
        expected,
        actual: `SQL error: ${outcome.error}`,
      });
      continue;
    }
    if (i === 0) firstFields = outcome.fields;
    const actual = formatSqlRows(outcome.fields, outcome.rows);
    rows.push({
      label: `Test ${i + 1} · ${String(check.input)}`,
      pass: outputsMatch(actual, expected),
      expected,
      actual: actual.length > 240 ? `${actual.slice(0, 240)}...` : actual,
    });
  }
  const alias = /\balias\s+([a-z_][a-z0-9_]*)/i.exec(task.question ?? "")?.[1];
  if (alias) {
    const actualName = firstFields[0] ?? "(no column)";
    rows.push({
      label: "Result heading",
      pass: actualName.toLowerCase() === alias.toLowerCase(),
      expected: alias,
      actual: actualName,
    });
  }
  if (rows.length === 0) return unavailable("No SQL test cases ran, so the task cannot pass.");
  const passed = rows.every((row) => row.pass);
  return {
    status: passed ? "passed" : "failed",
    results: rows,
    message: passed
      ? "Task Completed Successfully. All test cases passed."
      : "Some test cases failed. Read the first failure, fix one thing and try again.",
  };
}

async function gradeSqlTask(taskId: string, code: string): Promise<GradeResult> {
  const trackId = taskId.split("-")[0];
  const task = findTask(taskId);
  if (!task) return unavailable("This task could not be found, so nothing was graded.");
  const track = TRACK_BY_ID[trackId];
  if (!track?.fixtures) return unavailable("This track has no database fixtures.");
  if (task.kind !== "query" || !task.checks.every((check) => /^Dataset [ABC]$/i.test(String(check.input)))) {
    const dialect = trackId === "PLS" ? "Oracle" : trackId === "TSQL" ? "SQL Server" : "PostgreSQL procedure";
    return unavailable(
      `${taskId} is a ${dialect} routine task. A ${dialect} database runner is not connected, so Check Answer stays off. Your draft is kept.`,
    );
  }
  const remoteUrl = process.env.SQL_GRADING_DATABASE_URL;
  if (remoteUrl) return gradeSqlRemote(task, track, trackId, code, remoteUrl);

  let pgliteModule: typeof import("@electric-sql/pglite");
  try {
    pgliteModule = await import("@electric-sql/pglite");
  } catch {
    return unavailable("The PostgreSQL runner (PGlite) is not installed on this server. Check Answer stays off.");
  }
  const PGliteCtor = pgliteModule.PGlite;

  const db = new PGliteCtor({ dataDir: "memory://" });
  try {
    await db.waitReady;
    const rows: GradeRow[] = [];
    let firstFields: string[] = [];
    for (let i = 0; i < task.checks.length; i += 1) {
      const check = task.checks[i];
      const dataset = /^Dataset ([ABC])$/i.exec(String(check.input))?.[1]?.toUpperCase() ?? "";
      const data = track.fixtures.worklog[dataset];
      if (!data) {
        return unavailable(`Unknown fixture dataset "${String(check.input)}".`);
      }
      const create = track.fixtures.schema.map((table) => `CREATE TABLE ${table};`).join("\n");
      const teams = track.fixtures.teams.map((row) => `(${row.map(sqlLiteral).join(",")})`).join(",");
      const worklog = data.map((row) => `(${row.map(sqlLiteral).join(",")})`).join(",");
      await db.exec(`
        DROP SCHEMA IF EXISTS public CASCADE;
        CREATE SCHEMA public;
        SET statement_timeout = 3000;
        ${create}
        INSERT INTO teams (team, label) VALUES ${teams};
        ${worklog ? `INSERT INTO worklog (id, who, team, pts) VALUES ${worklog};` : ""}
      `);

      let timedOut = false;
      const timeout = new Promise<never>((_, reject) => {
        setTimeout(() => {
          timedOut = true;
          reject(new Error("query timed out"));
        }, SQL_TIMEOUT_MS);
      });
      timeout.catch(() => undefined);
      try {
        const sql = normalizeSqlForEngine(code, trackId);
        assertSafeSqlQuery(sql);
        const result = await Promise.race([db.query<Record<string, unknown>>(sql), timeout]);
        const fields = result.fields.map((field) => field.name);
        if (i === 0) firstFields = fields;
        const actual = formatSqlRows(fields, result.rows);
        const expected = String(check.expected);
        rows.push({
          label: `Test ${i + 1} · ${String(check.input)}`,
          pass: outputsMatch(actual, expected),
          expected,
          actual: actual.length > 240 ? `${actual.slice(0, 240)}...` : actual,
        });
      } catch (error) {
        const detail = timedOut ? `No result in ${Math.round(SQL_TIMEOUT_MS / 1000)} s.` : firstLine(error instanceof Error ? error.message : String(error));
        rows.push({
          label: `Test ${i + 1} · ${String(check.input)}`,
          pass: false,
          expected: String(check.expected),
          actual: `SQL error: ${detail}`,
        });
      }
    }

    // Some tasks also require a specific output column name.
    const alias = /\balias\s+([a-z_][a-z0-9_]*)/i.exec(task.question ?? "")?.[1];
    if (alias) {
      const actualName = firstFields[0] ?? "(no column)";
      rows.push({
        label: "Result heading",
        pass: actualName.toLowerCase() === alias.toLowerCase(),
        expected: alias,
        actual: actualName,
      });
    }

    if (rows.length === 0) return unavailable("No SQL test cases ran, so the task cannot pass.");
    const passed = rows.every((row) => row.pass);
    return {
      status: passed ? "passed" : "failed",
      results: rows,
      message: passed
        ? "Task Completed Successfully. All test cases passed."
        : "Some test cases failed. Read the first failure, fix one thing and try again.",
    };
  } catch {
    return unavailable("The SQL runner could not start. Your draft is kept and no failure was counted. Press Check Answer to retry.");
  } finally {
    await db.close().catch(() => undefined);
  }
}

/* ------------------------------------------------------------------ */
/* HTML and CSS browser grader                                         */
/* ------------------------------------------------------------------ */

async function gradeWebTask(taskId: string, code: string): Promise<GradeResult> {
  const spec = WEB_SPECS[taskId];
  const track = taskId.split("-")[0];
  if (!spec) {
    return unavailable(
      `${NOT_RUNNABLE[track] ?? "This task has no browser spec."} Your draft is kept and no XP is lost.`,
    );
  }

  const browser = await getGradingBrowser().catch(() => null);
  if (!browser) {
    return unavailable("Browser grading needs Chromium on this server. It is not available here. Your draft is kept.");
  }

  let context: import("playwright-core").BrowserContext | null = null;
  try {
    context = await browser.newContext({
      viewport: { width: 800, height: 600 },
      javaScriptEnabled: false,
      serviceWorkers: "block",
    });
    await context.route("**/*", (route) => route.abort());
    const page = await context.newPage();

    if (spec.kind === "html") {
      // Scripts are disabled in the browser context. Markup and title checks
      // need no execution.
      await page.setContent(code, { waitUntil: "load" });
    } else {
      const safeCss = code.replace(/<\/style/gi, "<\\/style");
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>${safeCss}</style></head><body>${spec.markup ?? ""}</body></html>`;
      await page.setContent(html, { waitUntil: "load" });
    }

    const rows: GradeRow[] = [];
    let hiddenIndex = 0;
    for (let i = 0; i < spec.checks.length; i += 1) {
      const check = spec.checks[i];
      let outcome: { pass: boolean; actual: string };
      try {
        outcome = await check.run(page);
      } catch (error) {
        outcome = { pass: false, actual: `Check error: ${firstLine(error instanceof Error ? error.message : String(error))}` };
      }
      if (check.hidden) {
        rows.push(hiddenRow(hiddenIndex, outcome.pass));
        hiddenIndex += 1;
      } else {
        rows.push({
          label: `Test ${i + 1 - hiddenIndex} · ${check.label}`,
          pass: outcome.pass,
          expected: check.expected,
          actual: outcome.actual,
        });
      }
    }
    if (rows.length === 0) return unavailable("No browser checks ran, so the task cannot pass.");
    const passed = rows.every((row) => row.pass);
    return {
      status: passed ? "passed" : "failed",
      results: rows,
      message: passed
        ? "Task Completed Successfully. All browser checks passed."
        : "Some browser checks failed. Read the first failure, fix one thing and try again.",
    };
  } catch {
    return unavailable("The browser grader could not start. Your draft is kept and no failure was counted. Press Check Answer to retry.");
  } finally {
    await context?.close().catch(() => undefined);
  }
}

/* ------------------------------------------------------------------ */
/* Run endpoint helpers (no grading, no XP)                            */
/* ------------------------------------------------------------------ */

export type TaskRunResult = {
  ok: boolean;
  stdout: string;
  stderr: string;
  compileError: string;
  runError: string;
  exitCode: number | null;
  timedOut: boolean;
  ms: number;
  runner: string;
  message?: string;
  executedInput?: string;
  inputSource?: "custom" | "first-sample";
  actual?: string;
  validationError?: string;
};

/** Runs one task snapshot with standard input. It never awards XP. */
export async function runTaskCode(taskId: string, code: string, stdin?: string): Promise<TaskRunResult> {
  const started = Date.now();
  const isLab = taskId.startsWith("LAB-");
  const track = isLab ? "JS" : taskId.split("-")[0];
  const task = isLab ? null : findTask(taskId);
  const lab = isLab ? LAB_BY_ID[taskId] : null;
  const firstInput = task?.checks?.[0]?.input ?? lab?.featureCases?.[0]?.input ?? "";
  const input = stdin !== undefined ? stdin : `${String(firstInput)}\n`;
  const source = track === "TS" ? sanitizeTypeScript(code) : code;
  if (track === "TS" && hasRebuiltSpec(taskId)) {
    const preview = await runTsRebuiltPreview(taskId, code, stdin);
    if (preview) {
      return {
        ok: preview.ok,
        stdout: preview.stdout,
        stderr: preview.stderr,
        compileError: preview.compileError ?? "",
        runError: preview.runError ?? "",
        exitCode: preview.ok ? 0 : preview.validationError ? 400 : 1,
        timedOut: preview.timedOut,
        ms: preview.ms,
        runner: "typescript-rebuilt",
        executedInput: preview.executedInput,
        inputSource: preview.inputSource,
        actual: preview.actual,
        validationError: preview.validationError,
        message:
          preview.message ??
          (preview.timedOut ? `No result in ${Math.round(RUN_TIMEOUT_MS / 1000)} s. The program may loop forever.` : undefined),
      };
    }
  }
  const { adapter, reason } = adapterFor(track);
  if (!adapter) {
    return {
      ok: false,
      stdout: "",
      stderr: "",
      compileError: "",
      runError: "",
      exitCode: null,
      timedOut: false,
      ms: Date.now() - started,
      runner: "none",
      message: `${reason ?? "The runner for this language is not available."} Your draft is kept.`,
    };
  }
  try {
    const run =
      adapter.kind === "local"
        ? await runLocal(adapter, source, input)
        : adapter.kind === "paiza"
          ? await runPaiza(adapter, source, input)
          : await runRemote(adapter, source, input);
    const ok = !run.infra && !run.timedOut && run.exitCode === 0;
    return {
      ok,
      stdout: run.stdout,
      stderr: run.stderr,
      compileError: run.compileError ?? "",
      runError: run.runError ?? (run.exitCode && run.exitCode !== 0 ? run.stderr : ""),
      exitCode: run.exitCode,
      timedOut: run.timedOut,
      ms: Date.now() - started,
      runner: run.runner ?? adapter.kind,
      message: run.infra
        ? "The language runtime could not start. Your draft is kept."
        : run.timedOut
          ? `No result in ${Math.round(RUN_TIMEOUT_MS / 1000)} s. The program may loop forever.`
          : undefined,
    };
  } catch (error) {
    const detail = error instanceof InfraError ? error.message : "The code service could not be reached.";
    return {
      ok: false,
      stdout: "",
      stderr: "",
      compileError: "",
      runError: "",
      exitCode: null,
      timedOut: false,
      ms: Date.now() - started,
      runner: adapter.kind,
      message: `Run service problem: ${detail} Your draft is kept.`,
    };
  }
}

/**
 * Runs free-form Playground code with the normal isolated adapters. It never
 * applies task contracts, tests, grading or XP rules, so the same runtime is
 * reused without changing Learn grading.
 */
export async function runPlaygroundCode(track: string, code: string, stdin = ""): Promise<TaskRunResult> {
  const started = Date.now();
  const { adapter, reason } = adapterFor(track);
  if (!adapter) {
    return {
      ok: false,
      stdout: "",
      stderr: "",
      compileError: "",
      runError: "",
      exitCode: null,
      timedOut: false,
      ms: Date.now() - started,
      runner: "none",
      message: `${reason ?? "The runner for this language is not available."} Your draft is kept.`,
    };
  }
  try {
    const run =
      adapter.kind === "local"
        ? await runLocal(adapter, code, stdin)
        : adapter.kind === "paiza"
          ? await runPaiza(adapter, code, stdin)
          : await runRemote(adapter, code, stdin);
    const ok = !run.infra && !run.timedOut && run.exitCode === 0;
    return {
      ok,
      stdout: run.stdout,
      stderr: run.stderr,
      compileError: run.compileError ?? "",
      runError: run.runError ?? (run.exitCode && run.exitCode !== 0 ? run.stderr : ""),
      exitCode: run.exitCode,
      timedOut: run.timedOut,
      ms: Date.now() - started,
      runner: run.runner ?? adapter.kind,
      message: run.infra
        ? "The language runtime could not start. Your draft is kept."
        : run.timedOut
          ? `No result in ${Math.round(RUN_TIMEOUT_MS / 1000)} s. The program may loop forever.`
          : undefined,
    };
  } catch (error) {
    const detail = error instanceof InfraError ? error.message : "The code service could not be reached.";
    return {
      ok: false,
      stdout: "",
      stderr: "",
      compileError: "",
      runError: "",
      exitCode: null,
      timedOut: false,
      ms: Date.now() - started,
      runner: adapter.kind,
      message: `Run service problem: ${detail} Your draft is kept.`,
    };
  }
}

export type SqlRunResult = {
  ok: boolean;
  fields: string[];
  rows: Record<string, unknown>[];
  actual: string;
  error: string;
  ms: number;
  message?: string;
};

/** Runs one SQL query against the selected fixture dataset. No grading. */
export async function runSqlTask(taskId: string, code: string, input?: string): Promise<SqlRunResult> {
  const started = Date.now();
  const trackId = taskId.split("-")[0];
  const task = findTask(taskId);
  const track = TRACK_BY_ID[trackId];
  const empty = (error: string, message?: string): SqlRunResult => ({
    ok: false,
    fields: [],
    rows: [],
    actual: "",
    error,
    ms: Date.now() - started,
    message,
  });
  if (!task) return empty("", "This task could not be found.");
  if (hasRebuiltSpec(taskId)) {
    const preview = await runSqlRebuiltPreview(taskId, code);
    if (preview) {
      return {
        ok: preview.ok,
        fields: preview.fields,
        rows: preview.rows,
        actual: preview.actual,
        error: preview.error,
        ms: preview.ms,
        message: preview.ok ? undefined : preview.error,
      };
    }
  }
  if (!track?.fixtures) return empty("", "This track has no database fixtures.");
  if (task.kind !== "query" || !task.checks.every((check) => /^Dataset [ABC]$/i.test(String(check.input)))) {
    const dialect = trackId === "PLS" ? "Oracle" : trackId === "TSQL" ? "SQL Server" : "PostgreSQL procedure";
    return empty("", `${taskId} is a ${dialect} routine task. A ${dialect} database runner is not connected.`);
  }
  const requested = input && input.trim() ? input.trim() : String(task.checks[0]?.input ?? "Dataset A");
  const dataset = /^Dataset ([ABC])$/i.exec(requested)?.[1]?.toUpperCase() ?? "A";
  const data = track.fixtures.worklog[dataset];
  if (!data) return empty("", `Unknown fixture dataset "${requested}". Use Dataset A, B or C.`);
  const remoteUrl = process.env.SQL_GRADING_DATABASE_URL;
  if (remoteUrl) {
    const outcome = await runRemoteSqlQuery(remoteUrl, track, dataset, normalizeSqlForEngine(code, trackId));
    if (!outcome.ok) return empty(outcome.error);
    return {
      ok: true,
      fields: outcome.fields,
      rows: outcome.rows,
      actual: formatSqlRows(outcome.fields, outcome.rows),
      error: "",
      ms: Date.now() - started,
    };
  }
  let pgliteModule: typeof import("@electric-sql/pglite");
  try {
    pgliteModule = await import("@electric-sql/pglite");
  } catch {
    return empty("", "The PostgreSQL runner (PGlite) is not installed on this server.");
  }
  const PGliteCtor = pgliteModule.PGlite;
  const db = new PGliteCtor({ dataDir: "memory://" });
  try {
    await db.waitReady;
    const create = track.fixtures.schema.map((table) => `CREATE TABLE ${table};`).join("\n");
    const teams = track.fixtures.teams.map((row) => `(${row.map(sqlLiteral).join(",")})`).join(",");
    const worklog = data.map((row) => `(${row.map(sqlLiteral).join(",")})`).join(",");
    await db.exec(`
      DROP SCHEMA IF EXISTS public CASCADE;
      CREATE SCHEMA public;
      SET statement_timeout = 3000;
      ${create}
      INSERT INTO teams (team, label) VALUES ${teams};
      ${worklog ? `INSERT INTO worklog (id, who, team, pts) VALUES ${worklog};` : ""}
    `);
    const safeSql = normalizeSqlForEngine(code, trackId);
    assertSafeSqlQuery(safeSql);
    const result = await db.query<Record<string, unknown>>(safeSql);
    const fields = result.fields.map((field) => field.name);
    return {
      ok: true,
      fields,
      rows: result.rows,
      actual: formatSqlRows(fields, result.rows),
      error: "",
      ms: Date.now() - started,
    };
  } catch (error) {
    return empty(firstLine(error instanceof Error ? error.message : String(error)));
  } finally {
    await db.close().catch(() => undefined);
  }
}

/* ------------------------------------------------------------------ */
/* Public entry                                                        */
/* ------------------------------------------------------------------ */

export async function gradeCodeTask(taskId: string, code: string): Promise<GradeResult> {
  if (typeof code !== "string" || code.length > MAX_SOURCE) {
    return { status: "failed", results: [], message: "The code is too long to grade. Keep it below 40,000 characters." };
  }
  if (!code.trim()) {
    return { status: "failed", results: [], message: "Write some code before you check. Blank input is not a failed check." };
  }
  if (/^(PLS|TSQL)-/.test(taskId)) {
    return unavailable("This language track is archived. Your saved history and XP are kept, and this task is not active.");
  }
  if (taskId.startsWith("LAB-")) {
    if (!/^LAB-\d{3}$/.test(taskId)) return unavailable("This lab id is not valid.");
    return gradeLab(taskId, code);
  }
  if (hasRebuiltSpec(taskId)) {
    return gradeRebuiltTask(taskId, code);
  }
  if (hasNativeSpec(taskId)) {
    return gradeNativeTask(taskId, code);
  }

  const track = taskId.split("-")[0];
  const safeCode = track === "TS" ? sanitizeTypeScript(code) : code;
  if (track === "HTML" || track === "CSS") {
    return gradeWebTask(taskId, code);
  }
  if (track === "SQL" || track === "PLS" || track === "TSQL") {
    return gradeSqlTask(taskId, code);
  }

  const task = findTask(taskId);
  if (!task) return unavailable("This task could not be found, so nothing was graded.");
  if (task.kind === "project") {
    return unavailable(
      "This capstone project needs project evidence review. Submit evidence to /api/curriculum/evidence; Check Answer stays off until review is approved. Your draft is kept.",
    );
  }
  const checks = task.checks ?? [];
  if (checks.length === 0) return unavailable("This task has no test cases to run.");

  if (track === "TS" && task.kind === "native") {
    const { adapter, reason } = adapterFor(track);
    if (!adapter) {
      return unavailable(`${reason ?? "The runner for this language is not available."} Your draft is kept and no XP is lost.`);
    }
    const run = async (source: string): Promise<{ stdout: string; stderr: string; exitCode: number | null; timedOut: boolean; infra?: boolean }> => {
      try {
        const result =
          adapter.kind === "local"
            ? await runLocal(adapter, source, "\n")
            : adapter.kind === "paiza"
              ? await runPaiza(adapter, source, "\n")
              : await runRemote(adapter, source, "\n");
        return {
          stdout: result.stdout,
          stderr: result.stderr,
          exitCode: result.exitCode,
          timedOut: result.timedOut,
          infra: result.infra,
        };
      } catch {
        return { stdout: "", stderr: "", exitCode: null, timedOut: false, infra: true };
      }
    };
    return gradeTsNativeTask(taskId, safeCode, checks, run);
  }

  const { adapter, reason } = adapterFor(track);
  if (!adapter) {
    return unavailable(`${reason ?? "The runner for this language is not available."} Your draft is kept and no XP is lost.`);
  }

  const hidden = HIDDEN_CODE_CASES[taskId] ?? [];
  return gradeProgramTask(checks, hidden, programRunner(adapter, safeCode));
}

/** Private QA references must never fall back to hosted execution providers. */
export async function gradePrivateReference(taskId: string, code: string): Promise<GradeResult> {
  if (typeof code !== "string" || !code.trim() || code.length > MAX_SOURCE) {
    return { status: "failed", results: [], message: "Invalid reference source." };
  }
  const track = taskId.split("-")[0];
  if (track === "SQL" && process.env.SQL_GRADING_DATABASE_URL) {
    return unavailable("Unset SQL_GRADING_DATABASE_URL to run private SQL references locally.");
  }
  if (hasRebuiltSpec(taskId)) return gradeRebuiltTask(taskId, code);
  if (hasNativeSpec(taskId)) return gradeNativeTask(taskId, code);
  if (track === "HTML" || track === "CSS") return gradeWebTask(taskId, code);
  if (track === "SQL") return gradeSqlTask(taskId, code);
  const task = findTask(taskId);
  const local = localAdapterFor(track);
  if (!task?.checks?.length || task.kind === "project" || !local) {
    return unavailable("No local reference runner available for " + taskId);
  }
  return gradeProgramTask(task.checks, HIDDEN_CODE_CASES[taskId] ?? [], (input) => runLocal(local, code, input));
}
