"use client";

import { useEffect, useState } from "react";
import { Code, Database, Eye, Play, Terminal, Warning } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import dynamic from "next/dynamic";
import { HtmlPreview } from "@/frontend/components/HtmlPreview";

// CodeMirror arrives only after the page shell is on screen.
const CodeEditor = dynamic(() => import("@/frontend/components/CodeEditor").then((mod) => mod.CodeEditor), {
  ssr: false,
  loading: () => <div className="min-h-[320px] animate-pulse rounded-xl border border-line bg-abyss" aria-busy="true" aria-label="Loading the editor" />,
});
import { checkSql, runInSandbox, runPython, runRemote } from "@/frontend/lib/runner";

type Mode =
  | "javascript"
  | "typescript"
  | "python"
  | "sql"
  | "html"
  | "java"
  | "cpp"
  | "php"
  | "cs"
  | "ruby"
  | "go"
  | "rust"
  | "kotlin";

const REMOTE_MODES: Mode[] = ["typescript", "java", "cpp", "php", "cs", "ruby", "go", "rust", "kotlin"];
const FILENAMES: Partial<Record<Mode, string>> = {
  javascript: "main.js",
  typescript: "main.ts",
  python: "main.py",
  sql: "query.sql",
  html: "index.html",
  java: "Main.java",
  cpp: "main.cpp",
  php: "main.php",
  cs: "Program.cs",
  ruby: "main.rb",
  go: "main.go",
  rust: "main.rs",
  kotlin: "Main.kt",
};

const STARTERS: Record<Mode, string> = {
  typescript: `// TypeScript runs through the isolated code service.\nconst rewards: number[] = [50, 75, 100];\nconst total = rewards.reduce((sum, value) => sum + value, 0);\nconsole.log("Total XP: " + total);\n`,
  php: `<?php\n$total = 50 + 75 + 100;\necho "Total XP: " . $total . PHP_EOL;\n`,
  cs: `using System;\nclass Program {\n  static void Main() {\n    Console.WriteLine("Total XP: " + (50 + 75 + 100));\n  }\n}\n`,
  ruby: `puts "Total XP: #{50 + 75 + 100}"\n`,
  go: `package main\nimport "fmt"\nfunc main() { fmt.Println("Total XP:", 50+75+100) }\n`,
  rust: `fn main() { println!("Total XP: {}", 50 + 75 + 100); }\n`,
  kotlin: `fun main() { println("Total XP: " + (50 + 75 + 100)) }\n`,
  javascript: `// Runs in an isolated frame. console.log shows here.
const rewards = [50, 75, 100];
const total = rewards.reduce((sum, value) => sum + value, 0);
console.log("Total XP:", total);
`,
  python: `# Python runs in your browser through Pyodide.
# The first run downloads the engine, so it takes a moment.
names = ["Asha", "Bilal", "Chen"]
for name in names:
    print(f"Hunter {name} is ready")
`,
  sql: `-- Tables: players(id, name, xp)
-- Try a query:
SELECT name, xp FROM players WHERE xp > 0 ORDER BY xp DESC;
`,
  java: `public class Main {
  public static void main(String[] args) {
    int[] rewards = {50, 75, 100};
    int total = 0;
    for (int value : rewards) total += value;
    System.out.println("Total XP: " + total);
  }
}
`,
  cpp: `#include <iostream>
#include <vector>

int main() {
  std::vector<int> rewards = {50, 75, 100};
  int total = 0;
  for (int value : rewards) total += value;
  std::cout << "Total XP: " << total << std::endl;
  return 0;
}
`,
  html: `<!-- A full page in a sandboxed frame. CSS and JS are allowed. -->
<style>
  body { font-family: system-ui, sans-serif; margin: 24px; color: #111; }
  .card { border: 1px solid #d8d8e8; border-radius: 12px; padding: 16px; max-width: 420px; }
  h1 { font-size: 22px; margin: 0 0 8px; }
  li { margin: 4px 0; }
</style>
<div class="card">
  <h1>Quest board</h1>
  <ul>
    <li>Explore arrays</li>
    <li>Build my first page</li>
  </ul>
</div>
`,
};

const LABELS: { id: Mode; label: string; note: string }[] = [
  { id: "javascript", label: "JavaScript", note: "Sandboxed, 2.5 second limit" },
  { id: "python", label: "Python", note: "Pyodide engine, loaded once" },
  { id: "sql", label: "SQL", note: "Seeded practice tables" },
  { id: "html", label: "Web page", note: "HTML, CSS and JS preview" },
  { id: "typescript", label: "TypeScript", note: "Isolated code service" },
  { id: "java", label: "Java", note: "Isolated code service" },
  { id: "cpp", label: "C++", note: "Isolated code service" },
  { id: "php", label: "PHP", note: "Isolated code service" },
  { id: "cs", label: "C#", note: "Isolated code service" },
  { id: "ruby", label: "Ruby", note: "Isolated code service" },
  { id: "go", label: "Go", note: "Isolated code service" },
  { id: "rust", label: "Rust", note: "Isolated code service" },
  { id: "kotlin", label: "Kotlin", note: "Isolated code service" },
];

export default function LabPage() {
  const { progress, lang } = useProgress();
  const [mode, setMode] = useState<Mode>("javascript");
  const [code, setCode] = useState(STARTERS.javascript);
  const [output, setOutput] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<{ columns: string[]; values: unknown[][] } | null>(null);
  const [remoteReady, setRemoteReady] = useState<boolean | null>(null);
  const [stdin, setStdin] = useState("");
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/execute")
      .then((response) => response.json())
      .then((data: { configured?: boolean }) => setRemoteReady(Boolean(data.configured)))
      .catch(() => setRemoteReady(false));
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem(`zora.lab.${mode}`);
    setCode(saved ?? STARTERS[mode]);
    setOutput([]);
    setError(null);
    setRows(null);
  }, [mode]);

  useEffect(() => {
    const id = window.setTimeout(() => window.localStorage.setItem(`zora.lab.${mode}`, code), 500);
    return () => window.clearTimeout(id);
  }, [code, mode]);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setOutput([]);
    setRows(null);
    setElapsedMs(null);
    try {
      if (mode === "javascript") {
        const result = await runInSandbox(code, null, [], 2500);
        setOutput(result.logs.length ? result.logs : ["(no console output)"]);
        if (result.error) setError(result.error);
      } else if (mode === "python") {
        const result = await runPython(code, [], "solve");
        setOutput(result.logs.length ? result.logs : ["(no stdout output)"]);
        if (result.error) setError(result.error);
      } else if (REMOTE_MODES.includes(mode) || mode === "typescript") {
        const result = await runRemote(mode as "java" | "cpp" | "php" | "cs" | "ruby" | "go" | "rust" | "kotlin" | "typescript", code, stdin);
        setOutput(result.logs);
        setElapsedMs(result.ms);
        if (result.error) setError(result.error);
      } else if (mode === "sql") {
        const result = await checkSql(code);
        if (result.error) {
          setError(result.error);
        } else {
          try {
            const parsed = JSON.parse(result.results[0]?.value ?? "null") as Record<string, unknown[]> | null;
            if (!parsed) {
              setOutput(["Query returned no rows."]);
            } else {
              const columns = Object.keys(parsed);
              const length = Math.max(...columns.map((key) => parsed[key].length), 0);
              setRows({ columns, values: Array.from({ length }, (_, i) => columns.map((key) => parsed[key][i])) });
              setOutput([`${length} row(s), ${columns.length} column(s)`]);
            }
          } catch {
            setOutput([result.results[0]?.value ?? "No result"]);
          }
        }
      } else {
        setOutput(["Preview updated below."]);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell wide>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="caption-4 tracking-[0.14em] text-cyan uppercase">Playground</p>
          <h1 className="heading-4 mt-1">Run code outside the quests</h1>
          <p className="body-6 mt-1 max-w-[680px] text-muted">
            Practice freely. Nothing here gives XP or changes progress. Each language runs in its own isolated frame.
          </p>
        </div>
        <Badge tone="neutral">Draft saved on this device</Badge>
      </div>

      <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Playground language">
        {LABELS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={mode === item.id}
            onClick={() => setMode(item.id)}
            className={
              mode === item.id
                ? "rounded-lg border border-electric bg-[#072839] px-3 py-2 text-left text-sm font-semibold text-cyan"
                : "rounded-lg border border-line bg-panel px-3 py-2 text-left text-sm text-muted hover:text-ink"
            }
          >
            <span className="block">{item.label}</span>
            <span className="caption-5 block text-dim">{item.note}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-[1.1fr_1fr]">
        <Panel className="flex min-h-[440px] flex-col overflow-hidden p-0">
          <div className="flex items-center gap-2 border-b border-line-soft px-3 py-2">
            <Code size={14} className="text-cyan" aria-hidden="true" />
            <span className="caption-3">{FILENAMES[mode] ?? "main.txt"}</span>
            <div className="ml-auto flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setCode(STARTERS[mode])}>
                Reset
              </Button>
              <Button size="sm" onClick={run} disabled={busy || (REMOTE_MODES.includes(mode) && remoteReady !== true)}>
                <Play size={14} weight="fill" aria-hidden="true" /> {busy ? "Running…" : "Run code"}
              </Button>
            </div>
          </div>
          <div className="min-h-[340px] flex-1">
            <CodeEditor
              value={code}
              language={mode === "typescript" ? "typescript" : mode === "kotlin" || mode === "rust" || mode === "go" || mode === "ruby" || mode === "php" || mode === "cs" ? "javascript" : mode}
              fontSize={progress.settings.editorFontSize}
              onChange={setCode}
              onRunShortcut={run}
              ariaLabel={`${LABELS.find((item) => item.id === mode)?.label ?? mode} code editor`}
            />
          </div>
          {mode !== "html" && mode !== "sql" ? (
            <div className="border-t border-line-soft px-3 py-2">
              <label htmlFor="playground-stdin" className="caption-5 block text-dim">
                Standard input (optional)
              </label>
              <textarea
                id="playground-stdin"
                value={stdin}
                onChange={(event) => setStdin(event.target.value)}
                rows={2}
                spellCheck={false}
                placeholder="Type input for your program"
                className="mt-1 w-full resize-y rounded-lg border border-line bg-abyss px-2 py-1.5 font-mono text-xs text-ink outline-none focus:border-cyan"
              />
            </div>
          ) : null}
        </Panel>

        <div className="space-y-3">
          {mode === "html" ? (
            <Panel className="overflow-hidden p-0">
              <div className="flex items-center gap-2 border-b border-line-soft px-3 py-2">
                <Eye size={14} className="text-cyan" aria-hidden="true" />
                <span className="caption-3">Preview</span>
                <span className="caption-5 ml-auto text-dim">Sandboxed frame</span>
              </div>
              <HtmlPreview html={code} title="Playground preview" className="h-[420px] w-full bg-white" />
            </Panel>
          ) : (
            <Panel className="overflow-hidden p-0">
              <div className="flex items-center gap-2 border-b border-line-soft px-3 py-2">
                <Terminal size={14} className="text-cyan" aria-hidden="true" />
                <span className="caption-3">Output</span>
                {elapsedMs !== null ? <span className="caption-5 ml-auto font-mono text-dim">{elapsedMs} ms</span> : null}
              </div>
              <div className="scrollbar-slim h-[220px] overflow-y-auto bg-[#0a1120] p-3 font-mono text-xs">
                {error ? <p className="mb-2 whitespace-pre-wrap text-[#ff9a9a]">{error}</p> : null}
                {output.length === 0 && !error ? (
                  <p className="text-[#61708c]">Run the code to see real output.</p>
                ) : (
                  output.map((line, index) => (
                    <p key={index} className="whitespace-pre-wrap text-[#c8d6ec]">
                      <span className="mr-2 text-[#3f5375]">{String(index + 1).padStart(2, "0")}</span>
                      {line}
                    </p>
                  ))
                )}
              </div>
            </Panel>
          )}

          {rows ? (
            <Panel className="overflow-hidden p-0">
              <div className="flex items-center gap-2 border-b border-line-soft px-3 py-2">
                <Database size={14} className="text-cyan" aria-hidden="true" />
                <span className="caption-3">Rows</span>
              </div>
              <div className="scrollbar-slim max-h-[220px] overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-abyss text-dim">
                    <tr>
                      {rows.columns.map((column) => (
                        <th key={column} className="px-2 py-1.5 font-medium">{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.values.map((row, index) => (
                      <tr key={index} className="border-t border-line-soft">
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex} className="px-2 py-1.5 font-mono text-[#c8d6ec]">{String(cell)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          ) : null}

          <Panel className="p-3">
            <p className="caption-3 flex items-start gap-2 text-muted">
              <Warning size={14} className="mt-0.5 shrink-0 text-gold" aria-hidden="true" />
              {mode === "sql"
                ? "Practice tables are created for each run: players(id, name, xp). Queries do not touch any real database."
                : mode === "python"
                  ? "Python needs internet on the first run. If the engine cannot load, a clear message appears."
                  : REMOTE_MODES.includes(mode) || mode === "typescript"
                    ? remoteReady === true
                      ? "This code is sent to the code service, compiled and run in isolation. Compilation and run time are shown with the output."
                      : "This language is not available yet. The Run button stays off until the code service is ready."
                    : "This runs real code in a separate frame. Use it to try ideas, not to store work."}
            </p>
            <p className="caption-5 mt-2 text-dim">
              Interface language: {lang === "en" ? "English" : lang === "te" ? "Telugu" : "Hindi"}
            </p>
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
