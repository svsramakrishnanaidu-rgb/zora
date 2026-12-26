/**
 * Server-side runtime grader for the native language-feature tasks
 * (JS/PHP/CS/RB/GO 041..060). Each task has a server-only spec with structured
 * cases and hidden cases. Learner code runs in an isolated process (or a
 * sandboxed browser page for DOM tasks) and the harness checks real return
 * values and behaviour. Source text is never compared with a reference.
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { GradeResult, GradeRow } from "@/packages/curriculum/v2/grading";
import type { NativeCase, NativeSpec } from "@/services/execution/native/specs-js";
import { JS_NATIVE_SPECS } from "@/services/execution/native/specs-js";
import { JS_HARNESS } from "@/services/execution/native/harness-js";
import { PHP_NATIVE_SPECS } from "@/services/execution/native/specs-php";
import { PHP_HARNESS } from "@/services/execution/native/harness-php";
import { RB_NATIVE_SPECS } from "@/services/execution/native/specs-rb";
import { RB_HARNESS } from "@/services/execution/native/harness-rb";
import { GO_NATIVE_SPECS } from "@/services/execution/native/specs-go";
import { goHarness } from "@/services/execution/native/harness-go";
import { CS_NATIVE_SPECS } from "@/services/execution/native/specs-cs";
import { csHarness, LEARNER_MARKER } from "@/services/execution/native/harness-cs";

export type { NativeCase, NativeSpec };

let specs: Record<string, NativeSpec> = { ...JS_NATIVE_SPECS, ...PHP_NATIVE_SPECS, ...RB_NATIVE_SPECS, ...GO_NATIVE_SPECS, ...CS_NATIVE_SPECS };

function toolRoot(rel: string): string | null {
  const full = join(process.cwd(), rel);
  try {
    const { existsSync } = require("node:fs") as typeof import("node:fs");
    return existsSync(full) ? full : null;
  } catch {
    return null;
  }
}

/** Registers additional language specs (PHP, C#, Ruby, Go). */
export function registerNativeSpecs(extra: Record<string, NativeSpec>) {
  specs = { ...specs, ...extra };
}

export function hasNativeSpec(taskId: string): boolean {
  return Boolean(specs[taskId]);
}

export function getNativeSpec(taskId: string): NativeSpec | null {
  return specs[taskId] ?? null;
}

export function allNativeSpecs(): Record<string, NativeSpec> {
  return specs;
}

const TIMEOUT_MS = 15000;
type CaseRun = { pass: boolean; actual: string; error?: string };

function unavailable(message: string): GradeResult {
  return { status: "unavailable", results: [], message };
}

function short(text: string, max = 200): string {
  const lines = text.split(/\r?\n/).filter((item) => item.trim().length > 0 && !/^# /.test(item.trim()));
  const line = lines.slice(0, 3).join(" | ") ?? "";
  return line.length > max ? `${line.slice(0, max)}...` : line;
}

function runProcess(cmd: string, args: string[], cwd: string, input: string, timeout = TIMEOUT_MS, extraEnv?: Record<string, string>): Promise<{ ok: true; stdout: string; stderr: string; exitCode: number | null } | { ok: false; infra: boolean; error: string }> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    try {
      mkdirSync(join(cwd, "_tmp"), { recursive: true });
    } catch {
      /* cwd exists for normal runs */
    }
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(cmd, args, {
        cwd,
        windowsHide: true,
        env: { PATH: process.env.PATH ?? "", SystemRoot: process.env.SystemRoot ?? "C:\\Windows", SystemDrive: process.env.SystemDrive ?? "C:", TEMP: join(cwd, "_tmp"), TMP: join(cwd, "_tmp"), HOME: cwd, USERPROFILE: cwd, APPDATA: join(cwd, "_appdata"), LOCALAPPDATA: join(cwd, "_localappdata"), ProgramData: process.env.ProgramData ?? "C:\\ProgramData", ProgramFiles: process.env.ProgramFiles ?? "C:\\Program Files", ComSpec: process.env.ComSpec ?? "C:\\Windows\\System32\\cmd.exe", NODE_ENV: "production", DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_NOLOGO: "1", DOTNET_SKIP_FIRST_TIME_EXPERIENCE: "1", ...(extraEnv ?? {}) },
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (error) {
      resolve({ ok: false, infra: true, error: error instanceof Error ? error.message : String(error) });
      return;
    }
    const finish = (value: { ok: true; stdout: string; stderr: string; exitCode: number | null } | { ok: false; infra: boolean; error: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        /* already gone */
      }
      finish({ ok: false, infra: false, error: `No result in ${Math.round(timeout / 1000)} s. Check for an infinite loop or extra input.` });
    }, timeout);
    child.on("error", (error: NodeJS.ErrnoException) => {
      finish({ ok: false, infra: error.code === "ENOENT", error: error.message });
    });
    child.stdout?.on("data", (chunk: Buffer) => {
      if (stdout.length < 400000) stdout += chunk.toString("utf8");
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderr.length < 40000) stderr += chunk.toString("utf8");
    });
    child.stdin?.on("error", () => undefined);
    child.stdin?.end(input);
    child.on("close", (exitCode) => finish({ ok: true, stdout, stderr, exitCode }));
  });
}

function parseResults(stdout: string, expectedCount: number): { ok: true; values: CaseRun[] } | { ok: false; error: string } {
  const line = stdout.trim().split(/\r?\n/).reverse().find((item) => item.includes("__ZORA_NATIVE__"));
  if (!line) return { ok: false, error: "The harness returned no result." };
  try {
    const marker = "__ZORA_NATIVE__";
    const parsed = JSON.parse(line.slice(line.indexOf(marker) + marker.length)) as { ok: boolean; value?: string; error?: string }[];
    if (!Array.isArray(parsed) || parsed.length !== expectedCount) return { ok: false, error: "The harness returned an unexpected result." };
    return {
      ok: true,
      values: parsed.map((item) =>
        item.ok
          ? { pass: false, actual: String(item.value ?? "") }
          : { pass: false, actual: `Runtime error: ${item.error ?? "unknown error"}`, error: item.error },
      ),
    };
  } catch {
    return { ok: false, error: "The harness returned unreadable output." };
  }
}

async function runJsNode(code: string, spec: NativeSpec): Promise<{ results: CaseRun[] } | { infra: string } | { error: string }> {
  const bun = process.env.FREEBUFF_BUN || "bun";
  const dir = mkdtempSync(join(tmpdir(), "zora-native-js-"));
  try {
    writeFileSync(join(dir, "learner.mjs"), code, { encoding: "utf8", flag: "wx", mode: 0o600 });
    writeFileSync(join(dir, "harness.mjs"), JS_HARNESS, { encoding: "utf8", flag: "wx", mode: 0o600 });
    const all = [...spec.cases, ...spec.hidden];
    const result = await runProcess(bun, [join(dir, "harness.mjs"), spec.op], dir, JSON.stringify(all));
    if (!result.ok) return result.infra ? { infra: "The JavaScript runtime could not start." } : { error: result.error };
    if (result.exitCode !== 0) return { error: short(result.stderr) || `The program exited with code ${result.exitCode ?? "?"}.` };
    const parsed = parseResults(result.stdout, all.length);
    if (!parsed.ok) return { error: short(result.stderr) || parsed.error };
    return { results: parsed.values };
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* temp cleanup is best effort */
    }
  }
}

async function runJsDom(code: string, spec: NativeSpec): Promise<{ results: CaseRun[] } | { infra: string } | { error: string }> {
  let playwright: typeof import("playwright");
  try {
    playwright = await import("playwright");
  } catch {
    return { infra: "Browser grading needs Playwright Chromium on this server." };
  }
  let ts: typeof import("typescript");
  try {
    ts = await import("typescript");
  } catch {
    return { infra: "The TypeScript compiler is not available." };
  }
  let browser: import("playwright").Browser | null = null;
  try {
    try {
      browser = await playwright.chromium.launch({ headless: true });
    } catch {
      browser = await playwright.chromium.launch({ channel: "chrome", headless: true });
    }
    const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
    await context.route("**/*", (route) => route.abort());
    const page = await context.newPage();
    const js = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    const wrapped = `(function(){var exports={};var module={exports:exports};${js};window.__learner=exports;})();`;
    const all = [...spec.cases, ...spec.hidden];
    const values: CaseRun[] = [];
    for (const item of all) {
      await page.setContent("<!doctype html><html><body></body></html>");
      await page.addScriptTag({ content: wrapped });
      const outcome = await page.evaluate(
        ({ op, args }) => {
          const L = (window as unknown as { __learner: Record<string, (...a: unknown[]) => unknown> }).__learner ?? {};
          const need = (name: string) => {
            if (typeof L[name] !== "function") throw new Error(`export '${name}' is missing or not a function`);
            return L[name];
          };
          const fmtArr = (value: unknown) => "[" + Array.from(value as unknown[]).map((x) => (x !== null && typeof x === "object" ? JSON.stringify(x) : String(x))).join(",") + "]";
          try {
            if (op === "JS-051") {
              const label = String(args[0] ?? "");
              const heading = document.createElement("h1");
              heading.textContent = "seed";
              need("solve")(heading, label);
              if (label === "") return { ok: true, value: heading.textContent === "" ? "blank heading" : `text: ${heading.textContent}` };
              if (label.includes("<")) return { ok: true, value: heading.children.length === 0 && heading.textContent === label ? "literal tags visible" : "tags parsed as HTML" };
              return { ok: true, value: heading.textContent === label ? label : `text: ${heading.textContent}` };
            }
            if (op === "JS-052") {
              const template = document.createElement("template");
              template.innerHTML = "<li></li>";
              const list = document.createElement("ul");
              document.body.append(list);
              need("solve")(template, list, args[0]);
              return { ok: true, value: `${list.children.length} rows` };
            }
            if (op === "JS-053") {
              const button = document.createElement("button");
              document.body.append(button);
              const calls = need("solve")(button, args[0]);
              return { ok: true, value: String(calls) };
            }
            if (op === "JS-054") {
              document.body.innerHTML = '<ul id="list"><li><button id="A">A</button></li><li><button id="B"><span id="icon-b">B</span></button></li><li id="gap">Gap</li></ul>';
              const list = document.getElementById("list") as HTMLElement;
              let reported = "none";
              need("solve")(list, (value: string) => { reported = value; });
              const target = args[0] === "button A" ? document.getElementById("A") : args[0] === "button B" ? document.getElementById("B") : args[0] === "icon in B" ? document.getElementById("icon-b") : document.getElementById("gap");
              (target as HTMLElement).click();
              return { ok: true, value: reported };
            }
            if (op === "JS-055") {
              const chosen = args[0] as string[];
              const form = document.createElement("form");
              for (const topic of ["A", "B"]) {
                const label = document.createElement("label");
                label.innerHTML = `<input type="checkbox" name="topic" value="${topic}">${topic}`;
                const box = label.querySelector("input") as HTMLInputElement;
                box.checked = chosen.includes(topic);
                form.append(label);
              }
              document.body.append(form);
              const values = need("solve")(form);
              return { ok: true, value: fmtArr(values) };
            }
            return { ok: false, value: "This task has no browser harness case." };
          } catch (error) {
            return { ok: false, value: `Runtime error: ${error instanceof Error ? error.message : String(error)}` };
          }
        },
        { op: spec.op, args: item.args },
      );
      values.push({ pass: false, actual: outcome.value });
    }
    await context.close();
    return { results: values };
  } catch {
    return { error: "The browser could not run the page checks." };
  } finally {
    await browser?.close().catch(() => undefined);
  }
}

async function runCs(code: string, spec: NativeSpec): Promise<{ results: CaseRun[] } | { infra: string } | { error: string }> {
  const dotnet = process.env.ZORA_DOTNET_BIN || toolRoot(".tools/dotnet/dotnet.exe") || "dotnet";
  const workBase = join(process.cwd(), ".tools", "work");
  mkdirSync(workBase, { recursive: true });
  const dir = mkdtempSync(join(workBase, "cs-"));
  try {
    const csproj = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net8.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>disable</ImplicitUsings>
    <EnableDefaultCompileItems>false</EnableDefaultCompileItems>
    <TreatWarningsAsErrors>false</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup><Compile Include="Program.cs" /></ItemGroup>
</Project>
`;
    writeFileSync(join(dir, "zora.csproj"), csproj, { encoding: "utf8", flag: "wx", mode: 0o600 });
    const source = csHarness(spec.op).replace(LEARNER_MARKER, code);
    writeFileSync(join(dir, "Program.cs"), source, { encoding: "utf8", flag: "wx", mode: 0o600 });
    const env: Record<string, string> = {
      DOTNET_ROOT: toolRoot(".tools/dotnet") ?? "",
      DOTNET_CLI_HOME: join(dir, "_home"),
      NUGET_PACKAGES: toolRoot(".tools/nuget") ?? join(dir, "nuget"),
      DOTNET_CLI_UI_LANGUAGE: "en",
    };
    const build = await runProcess(dotnet, ["build", "zora.csproj", "-c", "Release", "-o", "out", "--nologo", "-v", "q"], dir, "", 90000, env);
    if (!build.ok) return build.infra ? { infra: "The .NET SDK could not start." } : { error: build.error };
    if (build.exitCode !== 0) return { error: short(`${build.stdout}\n${build.stderr}`) || "The C# program did not compile." };
    const all = [...spec.cases, ...spec.hidden];
    const run = await runProcess(dotnet, [join(dir, "out", "zora.dll"), spec.op], dir, JSON.stringify(all), 20000, env);
    if (!run.ok) return run.infra ? { infra: "The .NET runtime could not start." } : { error: run.error };
    if (run.exitCode !== 0) return { error: short(run.stderr) || short(run.stdout) || `The program exited with code ${run.exitCode ?? "?"}.` };
    const parsed = parseResults(run.stdout, all.length);
    if (!parsed.ok) return { error: short(run.stderr) || parsed.error };
    return { results: parsed.values };
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* temp cleanup is best effort */
    }
  }
}

async function runGo(code: string, spec: NativeSpec): Promise<{ results: CaseRun[] } | { infra: string } | { error: string }> {
  const go = process.env.ZORA_GO_BIN || toolRoot(".tools/go/bin/go.exe") || "go";
  const workBase = join(process.cwd(), ".tools", "work");
  mkdirSync(workBase, { recursive: true });
  const dir = mkdtempSync(join(workBase, "go-"));
  try {
    const learner = code.replace(/^\s*package\s+\w+/m, "package main");
    writeFileSync(join(dir, "learner.go"), learner, { encoding: "utf8", flag: "wx", mode: 0o600 });
    writeFileSync(join(dir, "harness.go"), goHarness(spec.op), { encoding: "utf8", flag: "wx", mode: 0o600 });
    writeFileSync(join(dir, "go.mod"), "module zora\n\ngo 1.23\n", { encoding: "utf8", flag: "wx", mode: 0o600 });
    const all = [...spec.cases, ...spec.hidden];
    const env: Record<string, string> = {
      GOCACHE: toolRoot(".tools/gocache") ?? join(dir, "gocache"),
      GOPATH: toolRoot(".tools/gopath") ?? join(dir, "gopath"),
      GOFLAGS: "-mod=mod",
      GOTOOLCHAIN: "local",
    };
    const result = await runProcess(go, ["run", ".", spec.op], dir, JSON.stringify(all), TIMEOUT_MS, env);
    if (!result.ok) return result.infra ? { infra: "The Go compiler could not start." } : { error: result.error };
    if (result.exitCode !== 0) return { error: short(result.stderr) || short(result.stdout) || `The program exited with code ${result.exitCode ?? "?"}.` };
    const parsed = parseResults(result.stdout, all.length);
    if (!parsed.ok) return { error: short(result.stderr) || parsed.error };
    return { results: parsed.values };
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* temp cleanup is best effort */
    }
  }
}

async function runRuby(code: string, spec: NativeSpec): Promise<{ results: CaseRun[] } | { infra: string } | { error: string }> {
  const ruby = process.env.ZORA_RUBY_BIN || toolRoot(".tools/ruby/bin/ruby.exe") || "ruby";
  const dir = mkdtempSync(join(tmpdir(), "zora-native-rb-"));
  try {
    writeFileSync(join(dir, "learner.rb"), code, { encoding: "utf8", flag: "wx", mode: 0o600 });
    writeFileSync(join(dir, "harness.rb"), RB_HARNESS, { encoding: "utf8", flag: "wx", mode: 0o600 });
    const all = [...spec.cases, ...spec.hidden];
    const result = await runProcess(ruby, [join(dir, "harness.rb"), spec.op], dir, JSON.stringify(all));
    if (!result.ok) return result.infra ? { infra: "The Ruby runtime could not start." } : { error: result.error };
    if (result.exitCode !== 0) return { error: short(result.stderr) || short(result.stdout) || `The program exited with code ${result.exitCode ?? "?"}.` };
    const parsed = parseResults(result.stdout, all.length);
    if (!parsed.ok) return { error: short(result.stderr) || parsed.error };
    return { results: parsed.values };
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* temp cleanup is best effort */
    }
  }
}

async function runPhp(code: string, spec: NativeSpec): Promise<{ results: CaseRun[] } | { infra: string } | { error: string }> {
  const php = process.env.ZORA_PHP_BIN || toolRoot(".tools/php/php.exe") || "php";
  const extDir = toolRoot(".tools/php/ext");
  const dir = mkdtempSync(join(tmpdir(), "zora-native-php-"));
  try {
    writeFileSync(join(dir, "learner.php"), code, { encoding: "utf8", flag: "wx", mode: 0o600 });
    writeFileSync(join(dir, "harness.php"), PHP_HARNESS, { encoding: "utf8", flag: "wx", mode: 0o600 });
    const all = [...spec.cases, ...spec.hidden];
    const args = ["-d", "display_errors=stderr", "-d", "log_errors=0", "-d", "html_errors=0"];
    if (extDir) args.push("-d", `extension_dir=${extDir}`, "-d", "extension=pdo_sqlite", "-d", "extension=sqlite3");
    args.push(join(dir, "harness.php"), spec.op);
    const result = await runProcess(php, args, dir, JSON.stringify(all));
    if (!result.ok) return result.infra ? { infra: "The PHP runtime could not start." } : { error: result.error };
    if (result.exitCode !== 0) return { error: short(result.stderr) || short(result.stdout) || `The program exited with code ${result.exitCode ?? "?"}.` };
    const parsed = parseResults(result.stdout, all.length);
    if (!parsed.ok) return { error: short(result.stderr) || parsed.error };
    return { results: parsed.values };
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* temp cleanup is best effort */
    }
  }
}

export async function gradeNativeTask(taskId: string, code: string): Promise<GradeResult> {
  const spec = specs[taskId];
  if (!spec) return unavailable("This task has no runtime harness spec, so nothing was graded.");
  const all = [...spec.cases, ...spec.hidden];
  let run: { results: CaseRun[] } | { infra: string } | { error: string };
  if (spec.lang === "php") run = await runPhp(code, spec);
  else if (spec.lang === "rb") run = await runRuby(code, spec);
  else if (spec.lang === "go") run = await runGo(code, spec);
  else if (spec.lang === "cs") run = await runCs(code, spec);
  else if (spec.lang === "js") run = spec.dom ? await runJsDom(code, spec) : await runJsNode(code, spec);
  else return unavailable(`${spec.lang} native grading is not wired yet.`);
  if ("infra" in run) return unavailable(`${run.infra} Your draft is kept and no failure was counted.`);
  if ("error" in run) {
    const rows: GradeRow[] = spec.cases.map((item, i) => ({
      label: `Test ${i + 1} · ${item.input ?? ""}`,
      pass: false,
      expected: item.expected,
      actual: run.error,
    }));
    return { status: "failed", results: rows, message: "The program did not finish the test cases. Read the error and try again." };
  }
  const rows: GradeRow[] = [];
  let hiddenIndex = 0;
  for (let i = 0; i < all.length; i += 1) {
    const item = all[i];
    const result = run.results[i];
    const pass = Boolean(result && !result.error && result.actual.trim() === item.expected.trim());
    if (i >= spec.cases.length) {
      rows.push({ label: `Hidden test ${hiddenIndex + 1}`, pass, expected: pass ? undefined : "hidden case", actual: pass ? undefined : "not matched" });
      hiddenIndex += 1;
    } else {
      rows.push({ label: `Test ${i + 1} · ${item.input ?? ""}`, pass, expected: item.expected, actual: result?.actual ?? "no result" });
    }
  }
  const passed = rows.every((row) => row.pass);
  return {
    status: passed ? "passed" : "failed",
    results: rows,
    message: passed ? "Task Completed Successfully. All behaviour checks passed." : "Some behaviour checks failed. Read the first failure and try again.",
  };
}

export type { NativeCase as NativeCaseType };
