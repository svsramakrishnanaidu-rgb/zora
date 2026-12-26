import type { CssCheck, HtmlCheck, JsTest, TestResult } from "@/packages/shared/types";

export type JsRun = {
  results: { value: string; error: string | null; ms: number }[];
  logs: string[];
  error: string | null;
  ms: number;
};

const BOOTSTRAP = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<script>
(function () {
  var send = function (message) {
    parent.postMessage(Object.assign({ zoraSandbox: true }, message), "*");
  };
  var logs = [];
  var format = function (value) {
    if (typeof value === "string") return value;
    if (value === undefined) return "undefined";
    if (typeof value === "number" || typeof value === "boolean" || value === null) return String(value);
    try { return JSON.stringify(value); } catch (error) { return String(value); }
  };
  var realLog = console.log;
  console.log = function () {
    var args = Array.prototype.slice.call(arguments);
    logs.push(args.map(format).join(" "));
    if (logs.length > 200) logs.shift();
  };
  window.onerror = function (message) {
    send({ type: "error", message: String(message) });
    return true;
  };
  window.addEventListener("message", function (event) {
    var data = event.data || {};
    if (!data.zoraRun) return;
    logs = [];
    var results = [];
    var started = performance.now();
    try {
      if (!data.entry) {
        new Function(data.code)();
        send({ type: "done", results: [], logs: logs, error: null, ms: Math.round(performance.now() - started) });
        return;
      }
      var wrapped = data.code + "\\n;return typeof " + data.entry + " === 'function' ? " + data.entry + " : undefined;";
      var factory = new Function(wrapped);
      var fn = factory();
      if (typeof fn !== "function") {
        send({ type: "done", results: [], logs: logs, error: "No function named " + data.entry + " was found. Keep the function name." });
        return;
      }
      for (var i = 0; i < data.tests.length; i += 1) {
        var args = data.tests[i];
        var one = performance.now();
        var actual;
        var failure = null;
        try { actual = fn.apply(null, args); }
        catch (error) { failure = String((error && error.message) || error); }
        var serialized;
        try {
          serialized = JSON.stringify(actual, function (key, value) {
            if (typeof value === "undefined") return "__zora_undefined__";
            if (typeof value === "number" && !isFinite(value)) return "__zora_number__" + String(value);
            return value;
          });
        } catch (error) { serialized = null; }
        results.push({
          value: serialized === undefined ? "__zora_undefined__" : serialized,
          error: failure,
          ms: Math.round((performance.now() - one) * 100) / 100
        });
      }
      send({ type: "done", results: results, logs: logs, error: null, ms: Math.round(performance.now() - started) });
    } catch (error) {
      send({ type: "done", results: [], logs: logs, error: String((error && error.message) || error), ms: Math.round(performance.now() - started) });
    }
  });
  send({ type: "ready" });
})();
</script></body></html>`;

function createSandbox(): Promise<HTMLIFrameElement> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.style.cssText = "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none";
    frame.src = "/runner-frame.html?mode=js";
    let done = false;
    const timer = window.setTimeout(() => {
      if (done) return;
      done = true;
      frame.remove();
      reject(new Error("The code sandbox did not start."));
    }, 8000);
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { zoraSandbox?: boolean; type?: string };
      if (event.source !== frame.contentWindow || !data || !data.zoraSandbox) return;
      if (data.type === "ready" && !done) {
        done = true;
        window.clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        resolve(frame);
      }
    };
    window.addEventListener("message", onMessage);
    document.body.appendChild(frame);
  });
}

type SandboxReply = {
  type: "done";
  results: { value: string; error: string | null; ms: number }[];
  logs: string[];
  error: string | null;
  ms?: number;
};

export async function runInSandbox(
  code: string,
  entry: string | null,
  tests: unknown[][],
  timeoutMs = 2000,
  signal?: AbortSignal,
): Promise<JsRun> {
  const frame = await createSandbox();
  return new Promise<JsRun>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      stop();
      reject(new Error("timeout"));
    }, timeoutMs);

    const onMessage = (event: MessageEvent) => {
      const data = event.data as SandboxReply & { zoraSandbox?: boolean };
      if (event.source !== frame.contentWindow || !data || !data.zoraSandbox || data.type !== "done") return;
      if (settled) return;
      settled = true;
      stop();
      resolve({ results: data.results ?? [], logs: data.logs ?? [], error: data.error ?? null, ms: data.ms ?? 0 });
    };

    function stop() {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      signal?.removeEventListener("abort", onAbort);
      frame.remove();
    }

    function onAbort() {
      if (settled) return;
      settled = true;
      stop();
      reject(new Error("cancelled"));
    }

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener("abort", onAbort);
    }

    window.addEventListener("message", onMessage);
    frame.contentWindow?.postMessage({ zoraRun: true, code, entry, tests }, "*");
  });
}

/** Stable JSON so object key order never decides a pass or fail. */
function plain(value: unknown): string {
  if (typeof value === "undefined") return "__zora_undefined__";
  if (typeof value === "number" && !isFinite(value)) return `__zora_number__${value}`;
  if (Array.isArray(value)) return `[${value.map(plain).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${plain(record[key])}`)
      .join(",")}}`;
  }
  const json = JSON.stringify(value);
  return json === undefined ? "__zora_undefined__" : json;
}

export function gradeJs(quest: { tests: JsTest[] }, run: JsRun): { results: TestResult[]; pass: boolean } {
  const results: TestResult[] = quest.tests.map((test, index) => {
    const actual = run.results[index];
    const expected = plain(test.expected);
    let value = actual ? actual.value : "";
    if (actual && !actual.error) {
      try {
        value = plain(JSON.parse(actual.value));
      } catch {
        value = actual.value;
      }
    }
    const pass = Boolean(actual) && !actual.error && value === expected;
    const friendlyActual =
      value === "__zora_undefined__"
        ? "Your function calculated a value but returned nothing. What will the caller receive?"
        : value === "__zora_number__NaN" || value === "__zora_number__Infinity" || value === "__zora_number__-Infinity"
          ? "The result is not a finite number. Check the values you add, divide or convert."
          : value;
    return {
      index,
      hidden: Boolean(test.hidden),
      label: test.label ?? `solve(${test.args.map((a) => JSON.stringify(a)).join(", ")})`,
      input: test.args.map((a) => JSON.stringify(a)).join(", "),
      expected: expected === "__zora_undefined__" ? "no value (undefined)" : expected,
      actual: actual ? (actual.error ? `Error: ${explainError(actual.error)}` : friendlyActual) : "No result",
      pass,
    };
  });
  return { results, pass: results.every((r) => r.pass) && results.length > 0 };
}

export function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Console output comparison keeps line breaks, so two lines never match one line. */
export function normalizeConsoleOutput(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .join("\n")
    .trim();
}

/** Turns raw JavaScript errors into a sentence a beginner can act on. */
export function explainError(message: string): string {
  if (/is not defined/.test(message)) return "A name is used before it is defined. Check the spelling and the scope.";
  if (/is not a function/.test(message)) return "That value is not a function. Check the name you call and its brackets.";
  if (/Cannot read propert/.test(message)) return "A value is missing before a property is read. Check the object for that case.";
  if (/Maximum call stack/.test(message)) return "The function calls itself too many times. Check the base case.";
  if (/Unexpected/.test(message) || /SyntaxError/.test(message)) return "The code has a syntax error. Check brackets, quotes and commas near the reported line.";
  return message;
}

export function checkMarkup(html: string, checks: HtmlCheck[]): { results: TestResult[]; pass: boolean } {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const results: TestResult[] = checks.map((check, index) => {
    const nodes = Array.from(doc.querySelectorAll(check.selector));
    const parts: string[] = [];
    let pass = nodes.length > 0;
    if (check.absent) {
      pass = nodes.length === 0;
      parts.push(`${check.selector} must be absent`);
    }
    if (check.count !== undefined) {
      pass = pass && nodes.length === check.count;
      parts.push(`${check.count} item(s)`);
    }
    if (check.text !== undefined) {
      const text = normalizeText(nodes.map((n) => n.textContent ?? "").join(" "));
      pass = pass && text === normalizeText(check.text);
      parts.push(`text "${check.text}"`);
    }
    if (check.texts) {
      const texts = nodes.map((n) => normalizeText(n.textContent ?? ""));
      pass = pass && check.texts.every((value, i) => texts[i] === value);
      parts.push(`items ${check.texts.map((v) => `"${v}"`).join(", ")}`);
    }
    if (check.attr) {
      const [name, value] = check.attr;
      if (value === "*") {
        pass = pass && nodes.some((n) => n.hasAttribute(name));
        parts.push(`${name} attribute`);
      } else {
        pass = pass && nodes.some((n) => n.getAttribute(name) === value);
        parts.push(`${name}="${value}"`);
      }
    }
    const actualParts: string[] = [];
    actualParts.push(nodes.length === 0 ? "no matching element" : `${nodes.length} matching element(s)`);
    if (nodes.length > 0) {
      const first = nodes[0];
      actualParts.push(`text: "${normalizeText(first.textContent ?? "").slice(0, 60)}"`);
      if (check.attr) {
        const [name] = check.attr;
        actualParts.push(`${name}: ${first.hasAttribute(name) ? `"${first.getAttribute(name)}"` : "missing"}`);
      }
    }
    return {
      index,
      hidden: false,
      label: check.selector,
      input: check.selector,
      expected: parts.join(", "),
      actual: actualParts.join(", "),
      pass,
    };
  });
  return { results, pass: results.every((r) => r.pass) && results.length > 0 };
}

const STYLE_BASE = `html,body{margin:0;padding:0}body{width:500px}`;

function cssDoc(css: string, markup: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${STYLE_BASE}</style><style>${css}</style></head><body>${markup}</body></html>`;
}

export const STYLE_MARKUP = `<article><h2>Rank up</h2><p>The gate is open.</p></article>`;

export function checkStyles(css: string, checks: CssCheck[]): Promise<{ results: TestResult[]; pass: boolean }> {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-same-origin");
    frame.style.cssText = "position:fixed;left:-9999px;top:0;width:520px;height:300px;opacity:0;pointer-events:none";
    frame.srcdoc = cssDoc(css, STYLE_MARKUP);
    const timer = window.setTimeout(() => finish([], false), 4000);

    const finish = (results: TestResult[], pass: boolean) => {
      window.clearTimeout(timer);
      frame.remove();
      resolve({ results, pass });
    };

    frame.onload = () => {
      const win = frame.contentWindow;
      const doc = frame.contentDocument;
      if (!win || !doc) {
        finish([], false);
        return;
      }
      const results: TestResult[] = checks.map((check, index) => {
        const el = doc.querySelector(check.selector);
        if (!el) {
          return {
            index,
            hidden: false,
            label: `${check.selector} ${check.prop}`,
            input: check.selector,
            expected: check.accept.join(" or "),
            actual: "element not found",
            pass: false,
          };
        }
        const computed = win.getComputedStyle(el);
        let value = "";
        if (check.prop === "grid-tracks") {
          const tracks = computed.gridTemplateColumns.trim();
          value = tracks && tracks !== "none" ? String(tracks.split(/\s+/).length) : "0";
        } else if (check.prop === "width-ratio") {
          const parent = el.parentElement;
          const parentWidth = parent ? parent.getBoundingClientRect().width : 0;
          value = parentWidth > 0 ? (el.getBoundingClientRect().width / parentWidth).toFixed(2) : "0";
        } else {
          value = computed.getPropertyValue(check.prop).trim();
        }
        return {
          index,
          hidden: false,
          label: `${check.selector} ${check.prop}`,
          input: check.selector,
          expected: check.accept.join(" or "),
          actual: value || "not set",
          pass: check.accept.includes(value),
        };
      });
      finish(results, results.every((r) => r.pass) && results.length > 0);
    };
    document.body.appendChild(frame);
  });
}

/* ---------- Extra languages ---------- */

export async function runPython(code: string, tests: unknown[][], entry = "solve"): Promise<JsRun> {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.style.cssText = "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0";
  const pyodideUrl = "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.js";
  const bootstrap = `<!doctype html><html><body>
  <script src="${pyodideUrl}"><\/script>
  <script>
    var send = function (m) { parent.postMessage(Object.assign({ pySandbox: true }, m), "*"); };
    var py = null;
    var started = false;
    var logs = [];
    function boot() {
      if (started) return;
      started = true;
      loadPyodide({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/" })
        .then(function (engine) {
          py = engine;
          py.setStdout({ batched: function (line) { logs.push(line); } });
          py.setStderr({ batched: function (line) { logs.push(line); } });
          send({ type: "ready" });
        })
        .catch(function () { send({ type: "fatal", error: "Python engine failed to load. Check your internet connection." }); });
    }
    if (typeof loadPyodide === "function") boot();
    else window.addEventListener("load", boot);
    window.addEventListener("message", function (event) {
      var d = event.data || {}; if (!d.pyRun || !py) return;
      try {
        var payload = JSON.stringify({ code: String(d.code ?? ""), entry: d.entry, args: d.tests || [] });
        var harness =
          "import json, io, sys, traceback\\n" +
          "__d = json.loads(" + JSON.stringify(payload) + ")\\n" +
          "__logs = []\\n" +
          "__results = []\\n" +
          "__error = None\\n" +
          "__buf = io.StringIO()\\n" +
          "__old = sys.stdout\\n" +
          "sys.stdout = __buf\\n" +
          "try:\\n" +
          "    exec(compile(__d['code'], '<quest>', 'exec'), globals())\\n" +
          "    for __args in __d['args']:\\n" +
          "        try:\\n" +
          "            __value = globals()[__d['entry']](*__args)\\n" +
          "            try:\\n" +
          "                __encoded = json.dumps(__value)\\n" +
          "            except Exception:\\n" +
          "                __encoded = json.dumps(str(__value))\\n" +
          "            __results.append({'value': __encoded, 'error': None, 'ms': 0})\\n" +
          "        except Exception as __exc:\\n" +
          "            __results.append({'value': '', 'error': str(__exc), 'ms': 0})\\n" +
          "except Exception:\\n" +
          "    __error = traceback.format_exc().strip().splitlines()[-1]\\n" +
          "finally:\\n" +
          "    sys.stdout = __old\\n" +
          "__logs = __buf.getvalue().splitlines()\\n" +
          "json.dumps({'logs': __logs, 'results': __results, 'error': __error})";
        var parsed = JSON.parse(py.runPython(harness));
        send({ type: "done", results: parsed.results, logs: parsed.logs, error: parsed.error });
      } catch (error) {
        var message = String((error && error.message) || error).replace(/^.*Error: /, "");
        send({ type: "done", results: [], logs: [], error: message });
      }
    });
  <\/script></body></html>`;
  frame.src = "/runner-frame.html?mode=py";
  document.body.appendChild(frame);
  return new Promise<JsRun>((resolve, reject) => {
    let ready = false;
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error(ready ? "Python code took too long." : "Python engine took too long to start."));
    }, 90000);
    const cleanup = () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      frame.remove();
    };
    const onMessage = (event: MessageEvent) => {
      const data = event.data as {
        pySandbox?: boolean;
        type?: string;
        error?: string;
        results?: JsRun["results"];
        logs?: string[];
      };
      if (event.source !== frame.contentWindow || !data || !data.pySandbox) return;
      if (data.type === "ready") {
        ready = true;
        frame.contentWindow?.postMessage({ pyRun: true, code, entry, tests }, "*");
      }
      if (data.type === "fatal") {
        cleanup();
        reject(new Error(data.error ?? "Python engine failed."));
      }
      if (data.type === "done") {
        cleanup();
        resolve({ results: data.results ?? [], logs: data.logs ?? [], error: data.error ?? null, ms: 0 });
      }
    };
    window.addEventListener("message", onMessage);
  });
}

export async function runRemote(
  language: "java" | "cpp" | "php" | "cs" | "ruby" | "go" | "rust" | "kotlin" | "typescript",
  code: string,
  stdin = "",
): Promise<JsRun> {
  const response = await fetch("/api/execute", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ language, code, stdin }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    stdout?: string;
    compileError?: string;
    runError?: string;
    exitCode?: number | null;
    timedOut?: boolean;
    elapsedMs?: number;
    message?: string;
    error?: string;
  };
  if (!response.ok) throw new Error(data.message ?? "The code service is not connected.");
  const logs = (data.stdout ?? "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line, index, all) => line.length > 0 || index < all.length - 1);
  const problems = [data.compileError, data.runError].filter((value): value is string => Boolean(value && value.trim()));
  const error = problems.length > 0
    ? problems.join("\n")
    : data.timedOut
      ? "The program timed out."
      : data.exitCode && data.exitCode !== 0
        ? `Program exited with code ${data.exitCode}.`
        : null;
  return {
    results: [],
    logs: logs.length > 0 ? logs : error ? [] : ["Program finished with no output."],
    error,
    ms: data.elapsedMs ?? 0,
  };
}

export async function checkSql(code: string): Promise<JsRun> {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.style.cssText = "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0";
  const bootstrap = `<!doctype html><html><body>
  <script src="https://cdn.jsdelivr.net/npm/sql.js@1.12.0/dist/sql-wasm.js"><\/script>
  <script>
    var send = function (m) { parent.postMessage(Object.assign({ sqlSandbox: true }, m), "*"); };
    var engine = null;
    var started = false;
    function boot() {
      if (started) return;
      started = true;
      initSqlJs({ locateFile: function (f) { return "https://cdn.jsdelivr.net/npm/sql.js@1.12.0/dist/" + f; } })
        .then(function (SQL) { engine = SQL; send({ type: "ready" }); })
        .catch(function () { send({ type: "fatal", error: "The SQL engine could not load. Check your connection." }); });
    }
    if (typeof initSqlJs === "function") boot();
    else window.addEventListener("load", boot);
    window.addEventListener("message", function (event) {
      var d = event.data || {}; if (!d.sqlRun || !engine) return;
      try {
        var db = new engine.Database();
        db.run("CREATE TABLE players (id INTEGER PRIMARY KEY, name TEXT, xp INTEGER);");
        db.run("INSERT INTO players VALUES (1,'Asha',320),(2,'Bilal',150),(3,'Chen',0);");
        var res = db.exec(d.code)[0];
        send({ type: "done", result: res ? { columns: res.columns, values: res.values } : null, error: null });
      } catch (error) {
        send({ type: "done", result: null, error: String((error && error.message) || error) });
      }
    });
  <\/script></body></html>`;
  frame.src = "/runner-frame.html?mode=sql";
  document.body.appendChild(frame);
  return new Promise<JsRun>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("SQL engine timed out."));
    }, 45000);
    const cleanup = () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      frame.remove();
    };
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { sqlSandbox?: boolean; type?: string; error?: string; result?: unknown };
      if (event.source !== frame.contentWindow || !data || !data.sqlSandbox) return;
      if (data.type === "ready") {
        frame.contentWindow?.postMessage({ sqlRun: true, code }, "*");
      }
      if (data.type === "fatal") {
        cleanup();
        reject(new Error(data.error ?? "SQL engine failed."));
      }
      if (data.type === "done") {
        cleanup();
        const result = data.result as { columns: string[]; values: unknown[][] } | null;
        const value = result ? JSON.stringify(Object.fromEntries(result.columns.map((c, i) => [c, result.values.map((row) => row[i])]))) : "null";
        resolve({ results: [{ value, error: data.error ?? null, ms: 0 }], logs: [], error: data.error ?? null, ms: 0 });
      }
    };
    window.addEventListener("message", onMessage);
  });
}
