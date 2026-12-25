/**
 * Server-side compiler grader for the 20 TypeScript "native" tasks (TS-041 to
 * TS-060). These tasks teach types: the learner writes a small typed module,
 * not a standard-input program.
 *
 * Grading uses the real TypeScript compiler:
 *  - "value" checks run the learner expression with the configured runner.
 *  - "allowed" checks compile the learner code plus a probe call. The compiler
 *    must report no diagnostic.
 *  - "compile" checks compile the learner code plus a bad call (or a mutated
 *    union for TS-060). The compiler must report a diagnostic.
 * If the learner code itself does not compile, the task fails.
 *
 * This module is server-side only. Probe text stays on the server.
 */
import type { GradeResult, GradeRow } from "@/packages/curriculum/v2/grading";

export type NativeRunResult = {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  infra?: boolean;
};

type NativeCheckSpec =
  | { kind: "value"; expr: string }
  | { kind: "allowed"; probe: string }
  | { kind: "compile"; probe: string; mutate?: (source: string) => string };

export const TS_NATIVE_SPECS: Record<string, NativeCheckSpec[]> = {
  "TS-041": [
    { kind: "value", expr: "triple(4)" },
    { kind: "value", expr: "triple(0)" },
    { kind: "compile", probe: 'triple("4");' },
  ],
  "TS-042": [
    { kind: "value", expr: 'seat({seat:"A"})' },
    { kind: "value", expr: "seat({})" },
    { kind: "compile", probe: "seat({seat:0});" },
  ],
  "TS-043": [
    { kind: "compile", probe: 'const __t: Ticket = {id:1,title:"x"}; __t.id = 2;' },
    { kind: "allowed", probe: 'const __t: Ticket = {id:1,title:"x"}; __t.title = "y";' },
    { kind: "allowed", probe: 'const __t: Ticket = {id:1,title:"x"}; const __id: number = __t.id;' },
  ],
  "TS-044": [
    { kind: "value", expr: "display(7)" },
    { kind: "value", expr: 'display("A")' },
    { kind: "compile", probe: "display(true);" },
  ],
  "TS-045": [
    { kind: "value", expr: 'display("held")' },
    { kind: "value", expr: 'display("paid")' },
    { kind: "compile", probe: 'display("lost");' },
  ],
  "TS-046": [
    { kind: "allowed", probe: 'const __i: Item = [2,"A"];' },
    { kind: "compile", probe: 'const __i: Item = ["A",2];' },
    { kind: "compile", probe: "const __i: Item = [2];" },
  ],
  "TS-047": [
    { kind: "value", expr: 'read(" A ")' },
    { kind: "value", expr: "read(42)" },
    { kind: "value", expr: "read(null)" },
  ],
  "TS-048": [
    { kind: "value", expr: "read({ok:true,id:2})" },
    { kind: "value", expr: 'read({ok:false,reason:"full"})' },
    { kind: "compile", probe: "read({ok:true});" },
  ],
  "TS-049": [
    { kind: "value", expr: "first([5,6])" },
    { kind: "value", expr: 'first(["X"])' },
    { kind: "value", expr: "first([])" },
  ],
  "TS-050": [
    { kind: "value", expr: 'choose([1,"2",3])' },
    { kind: "value", expr: "choose([false])" },
    { kind: "value", expr: "choose([])" },
  ],
  "TS-051": [
    { kind: "value", expr: 'get({id:3,seat:"A"},"id")' },
    { kind: "value", expr: 'get({id:3,seat:"A"},"seat")' },
    { kind: "compile", probe: 'get({id:3,seat:"A"},"price");' },
  ],
  "TS-052": [
    { kind: "allowed", probe: 'const __e = edit({id:1,name:"a",seat:"b"},{name:"c"});' },
    { kind: "allowed", probe: 'edit({id:1,name:"a",seat:"b"},{});' },
    { kind: "compile", probe: 'edit({id:1,name:"a",seat:"b"},{id:2});' },
  ],
  "TS-053": [
    { kind: "allowed", probe: 'const __p: PublicTicket = {id:1,state:"held"}; const __pid = __p.id;' },
    { kind: "allowed", probe: 'const __p: PublicTicket = {id:1,state:"paid"}; const __ps = __p.state;' },
    { kind: "compile", probe: 'const __p: PublicTicket = {id:1,state:"held"}; __p.notes;' },
  ],
  "TS-054": [
    { kind: "allowed", probe: 'const __c: Create = {name:"A"};' },
    { kind: "compile", probe: "const __c: Create = {};" },
    { kind: "compile", probe: 'const __c: Create = {name:"A",id:1};' },
  ],
  "TS-055": [
    { kind: "allowed", probe: 'const __ok: Record<"balcony"|"circle",number> = prices;' },
    { kind: "compile", probe: "const __bad: typeof prices = {balcony:1};" },
    { kind: "compile", probe: 'const __bad2: typeof prices = {balcony:"5",circle:3};' },
  ],
  "TS-056": [
    { kind: "value", expr: "label(2)" },
    { kind: "value", expr: "label([1,3])" },
    { kind: "compile", probe: "label(false);" },
  ],
  "TS-057": [
    { kind: "value", expr: "double({ok:true,value:4})" },
    { kind: "value", expr: 'double({ok:false,error:"full"})' },
    { kind: "value", expr: "double({ok:true,value:0})" },
  ],
  "TS-058": [
    { kind: "value", expr: 'valid({id:2})?"valid":"invalid"' },
    { kind: "value", expr: 'valid({id:"2"})?"valid":"invalid"' },
    { kind: "value", expr: 'valid(null)?"valid":"invalid"' },
  ],
  "TS-059": [
    { kind: "value", expr: '(async()=>{const t=await load(7);return t?"ticket "+t.id:"null"})()' },
    { kind: "value", expr: '(async()=>{const t=await load(8);return t?"ticket "+t.id:"null"})()' },
    { kind: "compile", probe: 'load("7");' },
  ],
  "TS-060": [
    { kind: "value", expr: 'change({type:"hold"})' },
    { kind: "value", expr: 'change({type:"pay"})' },
    {
      kind: "compile",
      probe: "",
      mutate: (source) =>
        source.replace(
          /\{\s*type\s*:\s*["']pay["']\s*\}/,
          '{type:"pay"}|{type:"cancel"}',
        ),
    },
  ],
};

type TypeScriptModule = typeof import("typescript");

const COMPILER_OPTIONS = {
  strict: true,
  noEmit: true,
  target: 9, // ES2022
  module: 99, // ESNext
  moduleResolution: 100, // Bundler
  lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
  skipLibCheck: true,
  allowJs: false,
};

function normalizeDiagnostics(
  ts: TypeScriptModule,
  source: string,
  filePath: string,
): string[] {
  const options = { ...COMPILER_OPTIONS, noImplicitReturns: true } as import("typescript").CompilerOptions;
  const host = ts.createCompilerHost(options);
  const originalGetSourceFile = host.getSourceFile.bind(host);
  const originalFileExists = host.fileExists.bind(host);
  const originalReadFile = host.readFile.bind(host);
  host.getSourceFile = (fileName, languageVersion, onError, shouldCreateNewSourceFile) => {
    if (fileName === filePath) {
      return ts.createSourceFile(filePath, source, languageVersion, true, ts.ScriptKind.TS);
    }
    return originalGetSourceFile(fileName, languageVersion, onError, shouldCreateNewSourceFile);
  };
  host.fileExists = (fileName) => fileName === filePath || originalFileExists(fileName);
  host.readFile = (fileName) => (fileName === filePath ? source : originalReadFile(fileName));
  host.writeFile = () => undefined;
  const program = ts.createProgram([filePath], options, host);
  const diagnostics = ts.getPreEmitDiagnostics(program);
  return diagnostics
    .filter((diagnostic) => diagnostic.file?.fileName === filePath)
    .map((diagnostic) => {
      const text = ts.flattenDiagnosticMessageText(diagnostic.messageText, " ");
      return `${text} (TS${diagnostic.code})`;
    });
}

function expectedPass(actual: unknown, expected: string): boolean {
  if (expected === "undefined") return actual === null || actual === undefined;
  if (expected.length >= 2 && expected.startsWith('"') && expected.endsWith('"')) {
    try {
      if (actual === JSON.parse(expected)) return true;
    } catch {
      /* not a JSON string literal */
    }
  }
  if (typeof actual === "string") return actual === expected;
  if (actual === null || actual === undefined) return false;
  if (Array.isArray(actual)) {
    return JSON.stringify(actual) === expected || `[${actual.join(",")}]` === expected;
  }
  return String(actual) === expected;
}

function shown(actual: unknown): string {
  if (actual === null || actual === undefined) return "undefined";
  if (typeof actual === "string") return actual;
  return JSON.stringify(actual);
}

export async function gradeTsNativeTask(
  taskId: string,
  code: string,
  checks: { input: string; expected: string | number }[],
  run: (source: string) => Promise<NativeRunResult>,
): Promise<GradeResult> {
  const specs = TS_NATIVE_SPECS[taskId];
  if (!specs) {
    return {
      status: "unavailable",
      results: [],
      message: "This TypeScript task has no compiler spec yet, so Check Answer stays off.",
    };
  }
  if (specs.length !== checks.length) {
    return {
      status: "unavailable",
      results: [],
      message: "The compiler spec does not match the task checks, so nothing was graded.",
    };
  }

  let ts: TypeScriptModule;
  try {
    ts = await import("typescript");
  } catch {
    return {
      status: "unavailable",
      results: [],
      message: "The TypeScript compiler is not available on this server. Your draft is kept.",
    };
  }

  const filePath = "learner.ts";
  const ownDiagnostics = normalizeDiagnostics(ts, code, filePath);
  if (ownDiagnostics.length > 0) {
    return {
      status: "failed",
      results: specs.map((_, i) => ({
        label: `Test ${i + 1} · ${JSON.stringify(String(checks[i].input))}`,
        pass: false,
        expected: String(checks[i].expected),
        actual: `TypeScript compile error: ${ownDiagnostics[0]}`,
      })),
      message: "Your TypeScript does not compile yet. Read the first compiler error and try again.",
    };
  }

  const rows: GradeRow[] = new Array(specs.length);
  const valueChecks: { index: number; expr: string }[] = [];

  for (let i = 0; i < specs.length; i += 1) {
    const spec = specs[i];
    const check = checks[i];
    const label = `Test ${i + 1} · ${JSON.stringify(String(check.input))}`;
    if (spec.kind === "value") {
      valueChecks.push({ index: i, expr: spec.expr });
      continue;
    }
    if (spec.kind === "allowed") {
      const diagnostics = normalizeDiagnostics(ts, `${code}\n${spec.probe}\n`, filePath);
      rows[i] = {
        label,
        pass: diagnostics.length === 0,
        expected: String(check.expected),
        actual: diagnostics.length === 0 ? "compiled" : `Compile error: ${diagnostics[0]}`,
      };
      continue;
    }
    const source = spec.mutate ? `${spec.mutate(code)}\n${spec.probe}\n` : `${code}\n${spec.probe}\n`;
    const diagnostics = normalizeDiagnostics(ts, source, filePath);
    rows[i] = {
      label,
      pass: diagnostics.length > 0,
      expected: "compile error",
      actual: diagnostics.length > 0 ? `compile error: ${diagnostics[0]}` : "compiled without error",
    };
  }

  if (valueChecks.length > 0) {
    const lines = valueChecks.map((item) => `__values.push(await (${item.expr}));`).join("\n");
    const harness = `${code}\n;(async()=>{\nconst __values: unknown[] = [];\n${lines}\nconsole.log("__ZORA_TS__" + JSON.stringify(__values));\n})().catch((e)=>{console.error(String(e));process.exit(1)});\n`;
    const result = await run(harness);
    if (result.infra) {
      return {
        status: "unavailable",
        results: [],
        message: "The TypeScript runner could not start. Your draft is kept and no failure was counted.",
      };
    }
    let values: unknown[] | null = null;
    const marked = result.stdout
      .split(/\r?\n/)
      .reverse()
      .find((line) => line.startsWith("__ZORA_TS__"));
    if (result.exitCode === 0 && !result.timedOut && marked) {
      try {
        values = JSON.parse(marked.slice("__ZORA_TS__".length)) as unknown[];
      } catch {
        values = null;
      }
    }
    for (let j = 0; j < valueChecks.length; j += 1) {
      const { index, expr } = valueChecks[j];
      const check = checks[index];
      const label = `Test ${index + 1} · ${JSON.stringify(String(check.input))}`;
      if (!values) {
        const detail = result.timedOut
          ? "No result in time. The program may loop forever."
          : result.exitCode !== 0
            ? `Runtime error: ${result.stderr.split(/\r?\n/).find((line) => line.trim()) ?? `exited with code ${result.exitCode}`}`
            : "The checker could not read the function result.";
        rows[index] = { label, pass: false, expected: String(check.expected), actual: detail };
        continue;
      }
      const actual = values[j];
      rows[index] = {
        label,
        pass: expectedPass(actual, String(check.expected)),
        expected: String(check.expected),
        actual: shown(actual),
      };
    }
  }

  const resultRows = rows.filter(Boolean);
  if (resultRows.length !== checks.length || resultRows.some((row) => row.pass === undefined)) {
    return { status: "unavailable", results: [], message: "Not all compiler checks ran, so nothing was graded." };
  }
  const passed = resultRows.every((row) => row.pass);
  return {
    status: passed ? "passed" : "failed",
    results: resultRows,
    message: passed
      ? "Task Completed Successfully. All compiler and type checks passed."
      : "Some compiler or type checks failed. Read the first failure and try again.",
  };
}
