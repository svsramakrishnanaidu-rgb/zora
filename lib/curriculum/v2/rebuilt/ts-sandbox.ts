/**
 * Isolated execution for learner TypeScript/JavaScript.
 *
 * The transpiled learner program runs inside QuickJS compiled to WebAssembly.
 * QuickJS has no filesystem, process, network or host bindings: the host only
 * passes test arguments in as JSON and reads the JSON result out. The runtime
 * also enforces a memory quota, a stack limit, a wall-clock deadline and an
 * output size limit. A crash or timeout only affects this fresh runtime.
 */
export type SandboxCase = { args: unknown[]; expected: unknown };
export type SandboxCaseResult = { pass: boolean; actual: string; error?: string };

export type SandboxOutcome =
  | { ok: true; results: SandboxCaseResult[] }
  | { ok: false; kind: "timeout" | "runtime" | "limit"; error: string };

const MEMORY_LIMIT_BYTES = 64 * 1024 * 1024;
const STACK_LIMIT_BYTES = 512 * 1024;
const OUTPUT_LIMIT_BYTES = 64 * 1024;

type QuickJSHandle = { dispose?: () => void };
type QuickJSContext = {
  evalCode: (code: string, filename?: string) => { error?: QuickJSHandle; value?: QuickJSHandle };
  getPromiseState: (handle: QuickJSHandle) => { type: string; value?: QuickJSHandle; error?: QuickJSHandle };
  getString: (handle: QuickJSHandle) => string;
  dump: (handle: QuickJSHandle) => unknown;
  dispose: () => void;
};
type QuickJSRuntime = {
  setMemoryLimit: (bytes: number) => void;
  setMaxStackSize: (bytes: number) => void;
  setInterruptHandler: (handler: () => boolean) => void;
  executePendingJobs: () => { dispose?: () => void; value?: number; error?: QuickJSHandle };
  newContext: () => QuickJSContext;
  dispose: () => void;
};
type QuickJSModule = {
  newRuntime: () => QuickJSRuntime;
  newContext: () => QuickJSContext;
};

async function dynamicImport<T>(name: string): Promise<T> {
  const run = new Function("specifier", "return import(specifier);") as (specifier: string) => Promise<T>;
  return run(name);
}

let quickjsPromise: Promise<QuickJSModule> | null = null;

async function loadQuickJS(): Promise<QuickJSModule> {
  if (!quickjsPromise) {
    quickjsPromise = dynamicImport<Record<string, unknown>>("quickjs-emscripten")
      .then(async (mod) => {
        const getQuickJS = mod.getQuickJS as (() => Promise<QuickJSModule>) | undefined;
        return typeof getQuickJS === "function" ? await getQuickJS() : (mod as unknown as QuickJSModule);
      })
      .catch((error) => {
        quickjsPromise = null;
        throw error;
      });
  }
  return quickjsPromise;
}

function dumpError(ctx: QuickJSContext, handle: QuickJSHandle | undefined): string {
  if (!handle) return "Runtime error";
  try {
    const value = ctx.dump(handle);
    if (value && typeof value === "object" && "message" in (value as Record<string, unknown>)) {
      return String((value as Record<string, unknown>).message);
    }
    return String(value);
  } catch {
    return "Runtime error";
  }
}

function buildProgram(compiledJs: string, exportName: string, cases: SandboxCase[]): string {
  return `(function () {
  var __cases = ${JSON.stringify(cases)};
  var __name = ${JSON.stringify(exportName)};
  function same(a, b) {
    if (a === b) return true;
    if (typeof a === "number" && typeof b === "number" && a !== a && b !== b) return true;
    if (typeof a !== typeof b || a === null || b === null) return false;
    if (Array.isArray(a) || Array.isArray(b)) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
      for (var i = 0; i < a.length; i += 1) if (!same(a[i], b[i])) return false;
      return true;
    }
    if (typeof a === "object") {
      var ka = Object.keys(a), kb = Object.keys(b);
      if (ka.length !== kb.length) return false;
      for (var j = 0; j < ka.length; j += 1) {
        if (!Object.prototype.hasOwnProperty.call(b, ka[j]) || !same(a[ka[j]], b[ka[j]])) return false;
      }
      return true;
    }
    return false;
  }
  var module = { exports: {} };
  var exports = module.exports;
  (function (module, exports) {
${compiledJs}
  })(module, exports);
  var fn = module.exports && (module.exports[__name] || (module.exports.default && module.exports.default[__name]));
  return (async function () {
    var out = [];
    for (var i = 0; i < __cases.length; i += 1) {
      var item = __cases[i];
      if (typeof fn !== "function") {
        out.push({ pass: false, actual: "export '" + __name + "' is missing or not a function", error: "missing export" });
        continue;
      }
      try {
        var actual = await fn.apply(null, item.args);
        var text;
        try { text = JSON.stringify(actual); } catch (e) { text = undefined; }
        if (text === undefined) text = String(actual);
        out.push({ pass: same(actual, item.expected), actual: text, error: "" });
      } catch (e) {
        out.push({ pass: false, actual: "Runtime error: " + (e && e.message ? e.message : String(e)), error: "runtime" });
      }
    }
    return JSON.stringify(out);
  })();
})()`;
}

export async function runInSandbox(
  compiledJs: string,
  exportName: string,
  cases: SandboxCase[],
  timeoutMs = 5000,
): Promise<SandboxOutcome> {
  let quickjs: QuickJSModule;
  try {
    quickjs = await loadQuickJS();
  } catch {
    return { ok: false, kind: "runtime", error: "The isolated JavaScript runtime is not available on this server." };
  }

  let runtime: QuickJSRuntime | null = null;
  let context: QuickJSContext | null = null;
  let handle: QuickJSHandle | null = null;
  const deadline = Date.now() + timeoutMs;
  try {
    runtime = quickjs.newRuntime();
    runtime.setMemoryLimit(MEMORY_LIMIT_BYTES);
    runtime.setMaxStackSize(STACK_LIMIT_BYTES);
    let interrupted = false;
    runtime.setInterruptHandler(() => {
      if (Date.now() > deadline) {
        interrupted = true;
        return true;
      }
      return false;
    });
    context = runtime.newContext();
    const evaluated = context.evalCode(buildProgram(compiledJs, exportName, cases), "learner.js");
    if (evaluated.error) {
      const message = dumpError(context, evaluated.error);
      evaluated.error.dispose?.();
      return { ok: false, kind: /interrupt/i.test(message) || interrupted ? "timeout" : "runtime", error: message };
    }
    handle = evaluated.value ?? null;
    if (!handle) return { ok: false, kind: "runtime", error: "The runtime returned no result." };

    let state = context.getPromiseState(handle);
    let guard = 0;
    while (state.type === "pending" && Date.now() <= deadline && guard < 100000) {
      guard += 1;
      const jobs = runtime.executePendingJobs();
      const ran = typeof jobs.value === "number" ? jobs.value : 0;
      if (jobs.error) {
        const message = dumpError(context, jobs.error);
        jobs.error.dispose?.();
        jobs.dispose?.();
        return { ok: false, kind: interrupted ? "timeout" : "runtime", error: message };
      }
      jobs.dispose?.();
      state = context.getPromiseState(handle);
      if (state.type === "pending" && ran === 0) break;
    }
    if (state.type === "pending") {
      return {
        ok: false,
        kind: interrupted || Date.now() > deadline ? "timeout" : "runtime",
        error:
          interrupted || Date.now() > deadline
            ? `No result in ${Math.round(timeoutMs / 1000)} s. Check for an infinite loop.`
            : "The test harness did not finish.",
      };
    }
    if (state.type === "rejected") {
      const message = dumpError(context, state.error);
      state.error?.dispose?.();
      return { ok: false, kind: interrupted ? "timeout" : "runtime", error: message };
    }
    if (!state.value) return { ok: false, kind: "runtime", error: "The test harness returned no value." };
    const text = context.getString(state.value);
    state.value.dispose?.();
    if (Buffer.byteLength(text, "utf8") > OUTPUT_LIMIT_BYTES) {
      return { ok: false, kind: "limit", error: "The output is larger than 64 KB." };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, kind: "runtime", error: "The test harness returned an unexpected result." };
    }
    if (!Array.isArray(parsed) || parsed.length !== cases.length) {
      return { ok: false, kind: "runtime", error: "The test harness returned an unexpected result." };
    }
    const results: SandboxCaseResult[] = parsed.map((item) => ({
      pass: Boolean(item && (item as { pass?: unknown }).pass === true),
      actual: String((item as { actual?: unknown })?.actual ?? ""),
      error: String((item as { error?: unknown })?.error ?? ""),
    }));
    return { ok: true, results };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const memory = /out of memory|memory limit/i.test(message);
    return {
      ok: false,
      kind: /interrupt/i.test(message) ? "timeout" : memory ? "limit" : "runtime",
      error: memory ? "The program used more memory than the 64 MB limit." : message,
    };
  } finally {
    try {
      handle?.dispose?.();
    } catch {
      /* ignore */
    }
    try {
      context?.dispose();
    } catch {
      /* ignore */
    }
    try {
      runtime?.dispose();
    } catch {
      /* ignore */
    }
  }
}
