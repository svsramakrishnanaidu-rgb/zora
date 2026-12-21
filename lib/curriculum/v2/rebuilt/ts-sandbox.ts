/**
 * Isolated execution for learner TypeScript/JavaScript.
 *
 * One fresh QuickJS runtime handles one submission. It has no filesystem,
 * process, network or host bindings. Expected values and hidden tests stay in
 * the host process; only the current call arguments enter the runtime, one
 * case at a time. The exported module loads once per submission so tasks with
 * a legitimate module-level cache (for example a fetch cache) keep their
 * state across that submission's cases, while different submissions or
 * learners always get independent runtimes. The runtime enforces a memory
 * quota, a stack limit, a wall-clock deadline and a 64 KB result limit.
 */
export type SandboxCase = { args: unknown[]; expected?: unknown; preview?: boolean };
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

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number" && Number.isNaN(a) && Number.isNaN(b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => deepEqual(item, b[index]));
  }
  if (typeof a === "object") {
    const ra = a as Record<string, unknown>;
    const rb = b as Record<string, unknown>;
    const keys = Object.keys(ra);
    if (keys.length !== Object.keys(rb).length) return false;
    return keys.every((key) => Object.prototype.hasOwnProperty.call(rb, key) && deepEqual(ra[key], rb[key]));
  }
  return false;
}

/** Loads the learner module once. No expected value or hidden input exists here. */
function buildBootstrap(compiledJs: string, exportName: string): string {
  const name = JSON.stringify(exportName);
  return `(function () {
  var module = { exports: {} };
  var exports = module.exports;
  (function (module, exports) {
${compiledJs}
  })(module, exports);
  var fn = module.exports && (module.exports[${name}] || (module.exports.default && module.exports.default[${name}]));
  if (typeof fn !== "function") {
    return JSON.stringify({ status: "missing", error: "export '" + ${name} + "' is missing or not a function" });
  }
  Object.defineProperty(globalThis, "__zoraLearnerFn", {
    value: fn,
    writable: false,
    configurable: false
  });
  return JSON.stringify({ status: "ready" });
})()`;
}

/** Calls the loaded function with ONE case's arguments. */
function buildCall(args: unknown[]): string {
  return `(function () {
  return (async function () {
    var fn = globalThis.__zoraLearnerFn;
    try {
      var actual = await fn.apply(null, ${JSON.stringify(args ?? [])});
      var json;
      var fallback;
      try {
        if (typeof actual === "number" && !isFinite(actual)) {
          json = null;
          fallback = String(actual);
        } else {
          json = JSON.stringify(actual);
          if (json === undefined) fallback = String(actual);
        }
      } catch (e) {
        json = null;
        try { fallback = String(actual); } catch (err) { fallback = "undefined"; }
      }
      return JSON.stringify({
        status: "ok",
        json: json === undefined ? null : json,
        fallback: fallback === undefined ? null : fallback
      });
    } catch (e) {
      var msg;
      try { msg = e && e.message ? e.message : String(e); } catch (err) { msg = "Runtime error"; }
      return JSON.stringify({ status: "error", error: msg });
    }
  })();
})()`;
}

type Settled =
  | { kind: "value"; text: string }
  | { kind: "timeout" }
  | { kind: "limit"; error: string }
  | { kind: "error"; error: string };

function classifyMessage(message: string, interrupted: boolean): "timeout" | "limit" | "runtime" {
  if (interrupted || /interrupt/i.test(message)) return "timeout";
  if (/out of memory|memory limit/i.test(message)) return "limit";
  return "runtime";
}

function memoryMessage(): string {
  return "The program used more memory than the 64 MB limit.";
}

function timeoutMessage(timeoutMs: number): string {
  return `No result in ${Math.max(1, Math.round(timeoutMs / 1000))} s. Check for an infinite loop.`;
}

async function settlePromise(
  ctx: QuickJSContext,
  runtime: QuickJSRuntime,
  handle: QuickJSHandle,
  deadline: number,
  timeoutMs: number,
  isInterrupted: () => boolean,
): Promise<Settled> {
  let state = ctx.getPromiseState(handle);
  let guard = 0;
  while (state.type === "pending" && Date.now() <= deadline && guard < 200000) {
    guard += 1;
    const jobs = runtime.executePendingJobs();
    const ran = typeof jobs.value === "number" ? jobs.value : 0;
    if (jobs.error) {
      const message = dumpError(ctx, jobs.error);
      jobs.error.dispose?.();
      jobs.dispose?.();
      const kind = classifyMessage(message, isInterrupted());
      if (kind === "timeout") return { kind: "timeout" };
      if (kind === "limit") return { kind: "limit", error: memoryMessage() };
      return { kind: "error", error: message };
    }
    jobs.dispose?.();
    state = ctx.getPromiseState(handle);
    if (state.type === "pending" && ran === 0) break;
  }
  if (state.type === "pending") {
    if (isInterrupted() || Date.now() > deadline) return { kind: "timeout" };
    return { kind: "error", error: "The test harness did not finish." };
  }
  if (state.type === "rejected") {
    const message = dumpError(ctx, state.error);
    state.error?.dispose?.();
    const kind = classifyMessage(message, isInterrupted());
    if (kind === "timeout") return { kind: "timeout" };
    if (kind === "limit") return { kind: "limit", error: memoryMessage() };
    return { kind: "error", error: message };
  }
  if (!state.value) return { kind: "error", error: "The test harness returned no value." };
  const text = ctx.getString(state.value);
  state.value.dispose?.();
  if (Buffer.byteLength(text, "utf8") > OUTPUT_LIMIT_BYTES) {
    return { kind: "limit", error: "The output is larger than 64 KB." };
  }
  return { kind: "value", text };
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
  let interrupted = false;
  const deadline = Date.now() + timeoutMs;
  try {
    runtime = quickjs.newRuntime();
    runtime.setMemoryLimit(MEMORY_LIMIT_BYTES);
    runtime.setMaxStackSize(STACK_LIMIT_BYTES);
    runtime.setInterruptHandler(() => {
      if (Date.now() > deadline) {
        interrupted = true;
        return true;
      }
      return false;
    });
    context = runtime.newContext();

    const boot = context.evalCode(buildBootstrap(compiledJs, exportName), "learner.js");
    if (boot.error) {
      const message = dumpError(context, boot.error);
      boot.error.dispose?.();
      const kind = classifyMessage(message, interrupted);
      if (kind === "timeout") return { ok: false, kind: "timeout", error: timeoutMessage(timeoutMs) };
      if (kind === "limit") return { ok: false, kind: "limit", error: memoryMessage() };
      return { ok: false, kind: "runtime", error: message };
    }
    if (!boot.value) return { ok: false, kind: "runtime", error: "The runtime returned no module." };
    const bootText = context.getString(boot.value);
    boot.value.dispose?.();
    let bootPayload: { status?: string; error?: string };
    try {
      bootPayload = JSON.parse(bootText) as typeof bootPayload;
    } catch {
      return { ok: false, kind: "runtime", error: "The runtime returned an unexpected module result." };
    }
    if (bootPayload.status === "missing") {
      const message = String(bootPayload.error ?? `export '${exportName}' is missing or not a function`);
      return {
        ok: true,
        results: cases.map(() => ({ pass: false, actual: message, error: "missing" })),
      };
    }
    if (bootPayload.status !== "ready") {
      return { ok: false, kind: "runtime", error: "The runtime returned an unexpected module result." };
    }

    const results: SandboxCaseResult[] = [];
    for (const item of cases) {
      if (Date.now() > deadline) return { ok: false, kind: "timeout", error: timeoutMessage(timeoutMs) };
      const evaluated = context.evalCode(buildCall(item.args), "case.js");
      if (evaluated.error) {
        const message = dumpError(context, evaluated.error);
        evaluated.error.dispose?.();
        const kind = classifyMessage(message, interrupted);
        if (kind === "timeout") return { ok: false, kind: "timeout", error: timeoutMessage(timeoutMs) };
        if (kind === "limit") return { ok: false, kind: "limit", error: memoryMessage() };
        return { ok: false, kind: "runtime", error: message };
      }
      if (!evaluated.value) return { ok: false, kind: "runtime", error: "The runtime returned no result." };
      const settled = await settlePromise(context, runtime, evaluated.value, deadline, timeoutMs, () => interrupted);
      evaluated.value.dispose?.();
      if (settled.kind === "timeout") return { ok: false, kind: "timeout", error: timeoutMessage(timeoutMs) };
      if (settled.kind === "limit") return { ok: false, kind: "limit", error: settled.error };
      if (settled.kind === "error") return { ok: false, kind: "runtime", error: settled.error };

      let payload: { status?: string; json?: string | null; fallback?: string | null; error?: string };
      try {
        payload = JSON.parse(settled.text) as typeof payload;
      } catch {
        return { ok: false, kind: "runtime", error: "The test harness returned an unexpected result." };
      }
      if (payload.status === "missing") {
        results.push({ pass: false, actual: String(payload.error ?? `export '${exportName}' is missing or not a function`), error: "missing" });
        continue;
      }
      if (payload.status === "error") {
        results.push({ pass: false, actual: `Runtime error: ${String(payload.error ?? "Runtime error")}`, error: "runtime" });
        continue;
      }
      if (payload.status !== "ok") {
        return { ok: false, kind: "runtime", error: "The test harness returned an unexpected result." };
      }
      let value: unknown;
      let actual: string;
      if (typeof payload.json === "string") {
        try {
          value = JSON.parse(payload.json) as unknown;
          actual = payload.json;
        } catch {
          value = payload.json;
          actual = payload.json;
        }
      } else {
        value = payload.fallback ?? "undefined";
        actual = payload.fallback ?? "undefined";
      }
      results.push({ pass: item.preview ? true : deepEqual(value, item.expected), actual });
    }
    return { ok: true, results };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const kind = classifyMessage(message, interrupted);
    if (kind === "timeout") return { ok: false, kind: "timeout", error: timeoutMessage(timeoutMs) };
    if (kind === "limit") return { ok: false, kind: "limit", error: memoryMessage() };
    return { ok: false, kind: "runtime", error: message };
  } finally {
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
