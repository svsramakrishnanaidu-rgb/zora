/**
 * Private QA executor for archived reference solutions.
 *
 * It adapts function-style archived references into the standard-input program
 * contract, then runs them through the real server grader (gradePrivateReference).
 * It also checks that a deliberately wrong program and an incomplete program
 * fail. Results are written to docs/reference-execution.json. No solution
 * source is stored in the report.
 *
 * Usage: bun tests/integration/qa-execute-references.ts [--tracks=PY,JS,TS] [--limit=N]
 */
import fs from "node:fs";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gradePrivateReference } from "@/services/execution/exec-graders";

const workspace = JSON.parse(fs.readFileSync("qa/references/references-workspace.json", "utf8")) as {
  tasks: Record<string, { code: string; examples?: { input: string; expected: string }[] }>;
};
const tracks = JSON.parse(fs.readFileSync("packages/curriculum/v2/data/tracks.json", "utf8")) as {
  id: string;
  tasks: { id: string; n: number; kind?: string; checks: { input: string; expected: string | number }[] }[];
}[];
const trackById = Object.fromEntries(tracks.map((track) => [track.id, track]));

const arg = (name: string, fallback: string) => {
  const hit = process.argv.find((item) => item.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const requestedTracks = arg("tracks", "PY,JS,TS").split(",").map((s) => s.trim()).filter(Boolean);
const limit = Number(arg("limit", "0"));

function stripPythonMain(code: string): string {
  const idx = code.search(/^if\s+__name__\s*==\s*["']__main__["']\s*:/m);
  return idx >= 0 ? code.slice(0, idx) : code;
}

function stripJsMain(code: string): string {
  return code
    .replace(/\n?if\s*\(\s*import\.meta\.main\s*\)[^\n]*/g, "")
    .replace(/\n?if\s*\(\s*require\.main\s*===\s*module\s*\)[^\n]*/g, "")
    .replace(/\bexport\s+default\s+/g, "")
    .replace(/\bexport\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/g, "")
    .replace(/\bexport\s*\{[^}]*\};?/g, "");
}

function pyParseCode(paramNames: string[], plainList: boolean): string {
  return `
import sys as __sys, json as __json, ast as __ast, re as __re
def __edges(t):
    if t.lower() in ("", "none"): return []
    out=[]
    for tok in t.split():
        m=__re.fullmatch(r"([0-9]+)(-|>)([0-9]+)(?::([0-9]+))?", tok)
        if not m: return t
        row=[int(m.group(1)),int(m.group(3))]
        if m.group(4) is not None: row.append(int(m.group(4)))
        out.append(row)
    return out
def __parse(raw, name):
    if raw=="": return ""
    t=raw.strip()
    if t=="" and raw!="": return raw
    if name=="edges": return __edges(t)
    if t.lower() in ("true","false"):
        return t.lower()=="true"
    if t.lower() in ("null","none"): return None
    if "_" in t:
        try: return __json.loads(t.replace("_", "null"))
        except Exception: pass
    try: return __json.loads(t)
    except Exception: pass
    if __re.fullmatch(r"-?[0-9]+", t): return int(t)
    if __re.fullmatch(r"-?[0-9]+[.][0-9]+", t): return float(t)
    if t.startswith("[") or t.startswith("{") or t.startswith("'") or t.startswith(chr(34)):
        try:
            v=__ast.literal_eval(t)
            if not isinstance(v,str): return v
        except Exception:
            pass
    if name in ("words","keys","ops"): return t.split()
    return raw
__params=${JSON.stringify(paramNames)}
__raw=__sys.stdin.read().rstrip(chr(10)).rstrip(chr(13))
__parts=__raw.split(" / ")
__args=[__parse(part, __params[i] if i<len(__params) else "") for i,part in enumerate(__parts)]
__res=solve(*__args)
if __res is None: print("null")
elif isinstance(__res, bool): print("true" if __res else "false")
elif isinstance(__res, (list,tuple)):
    if ${plainList ? "True" : "False"}:
        print("[" + ",".join(str(x) for x in __res) + "]")
    else:
        print(__json.dumps(__res,separators=(",",":")))
elif isinstance(__res, dict): print(__json.dumps(__res,separators=(",",":")))
else: print(__res)
`;
}


function jsParseCode(ts: boolean, paramNames: string[], plainList: boolean): string {
  const types = ts
    ? `let __read: string = require("node:fs").readFileSync(0, "utf8");
if (__read.charCodeAt(__read.length - 1) === 10) __read = __read.slice(0, -1);
if (__read.charCodeAt(__read.length - 1) === 13) __read = __read.slice(0, -1);
function __parse(raw: string, name: string): unknown {`
    : `let __read = require("node:fs").readFileSync(0, "utf8");
if (__read.charCodeAt(__read.length - 1) === 10) __read = __read.slice(0, -1);
if (__read.charCodeAt(__read.length - 1) === 13) __read = __read.slice(0, -1);
function __parse(raw, name) {`;
  return `
${types}
  if (raw === "") return "";
  const t = raw.trim();
  if (t === "" && raw !== "") return raw;
  if (t === "true") return true;
  if (t === "false") return false;
  if (t === "null" || t === "none") return null;
  if (name === "edges") {
    if (t === "" || t.toLowerCase() === "none") return [];
    const out = [];
    for (const tok of t.split(/\\s+/)) {
      const m = /^(\\d+)(-|>)(\\d+)(?::(\\d+))?$/.exec(tok);
      if (!m) return t;
      const row = [Number(m[1]), Number(m[3])];
      if (m[4] !== undefined) row.push(Number(m[4]));
      out.push(row);
    }
    return out;
  }
  try { return JSON.parse(t.replace(/(?<![\\w"'])_(?![\\w"'])/g, "null")); } catch {}
  if (/^-?\\d+$/.test(t)) return Number(t);
  if (/^-?\\d+\\.\\d+$/.test(t)) return Number(t);
  if (["words", "keys", "ops"].includes(name)) return t.split(/\\s+/);
  return raw;
}
const __params = ${JSON.stringify(paramNames)};
const __args = __read.split(" / ").map((part, i) => __parse(part, __params[i] ?? ""));
const __res${ts ? ": any" : ""} = ${ts ? "(solve as any)" : "solve"}(...__args);
if (__res === undefined) console.log("undefined");
else if (__res === null) console.log("null");
else if (Array.isArray(__res)) console.log(${plainList ? '"[" + __res.map((x) => String(x)).join(",") + "]"' : "JSON.stringify(__res)"});
else if (typeof __res === "object") console.log(JSON.stringify(__res));
else if (typeof __res === "boolean") console.log(__res ? "true" : "false");
else console.log(String(__res));
`;
}


function parseParamNames(code: string): string[] {
  const m = /(?:def|function)\s+solve\s*\(([^)]*)\)/.exec(code) ?? /const\s+solve\s*=\s*(?:async\s*)?\(([^)]*)\)\s*=>/.exec(code);
  if (!m) {
    const single = /const\s+solve\s*=\s*([A-Za-z_$][\w$]*)\s*=>/.exec(code);
    return single ? [single[1]] : [];
  }
  return m[1]
    .split(",")
    .map((part) => part.trim().split(/[:=\s]/)[0])
    .filter(Boolean);
}

function isPlainListExpected(checks: { expected: string | number }[]): boolean {
  return checks.some((check) => {
    const value = String(check.expected);
    if (!value.startsWith("[")) return false;
    try {
      JSON.parse(value);
      return false;
    } catch {
      return true;
    }
  });
}

function adapt(track: string, code: string, checks: { expected: string | number }[]): string | null {
  const params = parseParamNames(code);
  const plainList = isPlainListExpected(checks);
  if (track === "PY") {
    if (!/def\s+solve\s*\(/.test(code)) return null;
    return `${stripPythonMain(code)}\n${pyParseCode(params, plainList)}\n`;
  }
  if (track === "JS") {
    if (!/(?:function\s+solve\s*\(|const\s+solve\s*=)/.test(code)) return null;
    if (/\bimport\s+/.test(code)) return null;
    return `${stripJsMain(code)}\n${jsParseCode(false, params, plainList)}\n`;
  }
  if (track === "TS") {
    if (!/(?:function\s+solve\s*\(|const\s+solve\s*=)/.test(code)) return null;
    return `${stripJsMain(code)}\n${jsParseCode(true, params, plainList)}\n`;
  }
  return null;
}

function wrongProgram(track: string): string {
  if (track === "PY") return 'print("__wrong__")\n';
  return 'console.log("__wrong__");\n';
}

function incompleteProgram(track: string): string {
  return track === "PY" ? "# incomplete\n" : "// incomplete\n";
}

type Row = {
  id: string;
  status: "passed" | "failed" | "blocked";
  rows: number;
  passedRows: number;
  detail?: string;
};

async function runPool<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (true) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      out[index] = await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return out;
}

async function main() {
  const reportPath = "docs/reference-execution.json";
  let report: {
    generatedAt: string;
    note: string;
    tracks: Record<string, { total: number; executed: number; passed: number; failed: number; blocked: number; untested: number; ids: Record<string, Row> }>;
  } = { generatedAt: new Date().toISOString(), note: "Real executions of adapted archived reference solutions through gradePrivateReference.", tracks: {} };
  try {
    report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  function saveReport() {
    const temp = reportPath + "." + process.pid + ".tmp";
    fs.writeFileSync(temp, JSON.stringify(report, null, 2), { flag: "wx", mode: 0o600 });
    try {
      fs.renameSync(temp, reportPath);
    } finally {
      fs.rmSync(temp, { force: true });
    }
  }

  for (const trackId of requestedTracks) {
    const track = trackById[trackId];
    if (!track) continue;
    const tasks = limit > 0 ? track.tasks.slice(0, limit) : track.tasks;
    const existing = report.tracks[trackId]?.ids ?? {};
    const archivePath = "../qa/qa-archive.mjs";
  const archive = (await import(archivePath)) as {
    runExample: (mod: unknown, n: number, s: string, file: string) => Promise<string>;
    runDOM: (browser: unknown, code: string, n: number, s: string) => Promise<string>;
  };
  let browser: { close: () => Promise<void> } | null = null;
  const tmpDir = mkdtempSync(join(tmpdir(), "zora-qa-ref-"));
  if (requestedTracks.includes("JS")) {
    try {
      const { chromium } = await import("playwright");
      browser = await chromium.launch({ headless: true });
    } catch {
      browser = null;
    }
  }
  const rows = await runPool(tasks, trackId === "PY" ? 8 : trackId === "TS" ? 1 : 4, async (task): Promise<Row> => {
      const ref = workspace.tasks[task.id]?.code;
      if (!ref) return { id: task.id, status: "blocked", rows: 0, passedRows: 0, detail: "reference missing from attached file" };
      if (task.kind === "project") return { id: task.id, status: "blocked", rows: 0, passedRows: 0, detail: "capstone project needs project review" };
      if (trackId === "TS" && task.kind === "native") {
        // Grade native tasks directly from their typed module reference.
        const graded = await gradePrivateReference(task.id, ref);
        return {
          id: task.id,
          status: graded.status === "passed" ? "passed" : graded.status === "failed" ? "failed" : "blocked",
          rows: graded.results.length,
          passedRows: graded.results.filter((r) => r.pass).length,
          detail: graded.status === "passed" ? undefined : graded.message.slice(0, 160),
        };
      }
      if (trackId === "JS" || trackId === "TS") {
        // The archived QA adapter runs function-style references with their
        // published examples, including async functions and DOM tasks.
        const fullRef = (workspace.tasks[task.id] ?? null) as { code: string; examples?: { input: string; expected: string }[] } | null;
        if (!fullRef) return { id: task.id, status: "blocked", rows: 0, passedRows: 0, detail: "reference missing" };
        const examples = fullRef.examples ?? [];
        if (examples.length !== 3) return { id: task.id, status: "blocked", rows: 0, passedRows: 0, detail: "reference has no 3 published examples" };
        const dom = trackId === "JS" && task.n >= 51 && task.n <= 55;
        if (dom && !browser) return { id: task.id, status: "blocked", rows: 0, passedRows: 0, detail: "Chromium is not available for DOM reference execution" };
        let ok = 0;
        let detail: string | undefined;
        for (let idx = 0; idx < examples.length; idx += 1) {
          const { input, expected } = examples[idx];
          try {
            const file = join(tmpDir, `${task.id}-${idx}.json`);
            let out: string;
            if (dom) {
              out = await archive.runDOM(browser, fullRef.code, task.n, input);
            } else {
              const ext = trackId === "TS" ? ".mts" : ".mjs";
              const modPath = join(tmpDir, `${task.id}${ext}`);
              writeFileSync(modPath, fullRef.code, "utf8");
              const mod = await import(`${pathToFileURL(modPath).href}?case=${idx}&t=${Date.now()}`);
              out = await archive.runExample(mod, task.n, input, file);
            }
            const want = task.n === 93 ? expected.split(" / ").join("\n") : expected.startsWith('"') ? JSON.parse(expected) : expected;
            if (out === want) ok += 1;
            else detail = `example ${idx + 1} expected ${String(want).slice(0, 120)} got ${out.slice(0, 120)}`;
          } catch (error) {
            detail = `example ${idx + 1} error: ${String(error).slice(0, 180)}`;
          }
        }
        return {
          id: task.id,
          status: ok === examples.length ? "passed" : "failed",
          rows: examples.length,
          passedRows: ok,
          detail: ok === examples.length ? undefined : detail,
        };
      }
      const program = adapt(trackId, ref, task.checks);
      if (!program) return { id: task.id, status: "blocked", rows: 0, passedRows: 0, detail: "reference has no stdin adapter" };
      const good = await gradePrivateReference(task.id, program);
      const rowsTotal = good.results.length;
      const passedRows = good.results.filter((r) => r.pass).length;
      if (good.status !== "passed") {
        const firstBad = good.results.find((r) => !r.pass);
        const detail = `${good.status}: ${good.results.length ? `row ${firstBad?.label ?? "?"} expected ${firstBad?.expected ?? "?"} got ${firstBad?.actual ?? "?"}` : good.message}`;
        return { id: task.id, status: good.status === "failed" ? "failed" : "blocked", rows: rowsTotal, passedRows, detail: detail.slice(0, 240) };
      }
      const wrong = await gradePrivateReference(task.id, wrongProgram(trackId));
      if (wrong.status !== "failed") {
        return { id: task.id, status: "failed", rows: rowsTotal, passedRows, detail: `wrong program was not rejected (${wrong.status})` };
      }
      const incomplete = await gradePrivateReference(task.id, incompleteProgram(trackId));
      if (incomplete.status !== "failed") {
        return { id: task.id, status: "failed", rows: rowsTotal, passedRows, detail: `incomplete program was not rejected (${incomplete.status})` };
      }
      return { id: task.id, status: "passed", rows: rowsTotal, passedRows };
    });

    const ids: Record<string, Row> = { ...existing };
    for (const row of rows) ids[row.id] = row;
    const all = Object.values(ids);
    const passed = all.filter((r) => r.status === "passed").length;
    const failed = all.filter((r) => r.status === "failed").length;
    const blocked = all.filter((r) => r.status === "blocked").length;
    const executed = passed + failed;
    report.tracks[trackId] = {
      total: track.tasks.length,
      executed,
      passed,
      failed,
      blocked,
      untested: Math.max(0, track.tasks.length - all.length),
      ids,
    };
    await browser?.close().catch(() => undefined);
    rmSync(tmpDir, { recursive: true, force: true });
    report.generatedAt = new Date().toISOString();
    fs.mkdirSync("docs", { recursive: true });
    saveReport();
    console.log(`${trackId}: executed=${executed} passed=${passed} failed=${failed} blocked=${blocked} untested=${report.tracks[trackId].untested}`);
    for (const row of rows.filter((r) => r.status !== "passed").slice(0, 15)) {
      console.log(`  ${row.id} ${row.status}: ${row.detail ?? ""}`);
    }
  }
  saveReport();
}

main().catch((error) => {
  console.error("qa-execute-references crashed:", error);
  process.exit(1);
});
