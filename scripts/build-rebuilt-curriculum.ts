/**
 * Builds the rebuilt 400-task curriculum (HTML, CSS, TypeScript, SQL).
 *
 * Inputs (authoring, server/QA only):
 *   qa/authoring/rebuilt/html/*.ts
 *   qa/authoring/rebuilt/css/*.ts
 *   qa/authoring/rebuilt/ts/*.ts
 *   qa/authoring/rebuilt/sql/*.ts
 *
 * Outputs:
 *   packages/curriculum/v2/data/tracks.json (public task data for the 4 tracks)
 *   services/execution/rebuilt/specs.json (server-only grader specs + hidden cases)
 *   qa/references/rebuilt-curriculum.json (private reference solutions)
 *   docs/rebuilt-curriculum-build.json (counts only, no solutions)
 *
 * SQL expected outputs are computed by executing each reference on five
 * independent PGlite datasets. No expected answer is written by hand.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { UNITS } from "@/qa/authoring/rebuilt/units";
import type {
  Assertion,
  CssTaskAuth,
  HtmlTaskAuth,
  SqlTaskAuth,
  SqlUnitAuth,
  TsTaskAuth,
} from "@/qa/authoring/rebuilt/types";

const root = process.cwd();
const rebuiltDir = path.join(root, "qa", "authoring", "rebuilt");

async function loadChunks<T>(folder: string): Promise<T[]> {
  const dir = path.join(rebuiltDir, folder);
  const files = fs.readdirSync(dir).filter((name) => name.endsWith(".ts")).sort();
  const out: T[] = [];
  for (const file of files) {
    const mod = (await import(pathToFileURL(path.join(dir, file)).href)) as { default: T[] };
    out.push(...mod.default);
  }
  return out;
}

async function loadSqlUnits(): Promise<SqlUnitAuth[]> {
  const dir = path.join(rebuiltDir, "sql");
  const files = fs.readdirSync(dir).filter((name) => name.endsWith(".ts")).sort();
  const out: SqlUnitAuth[] = [];
  for (const file of files) {
    const mod = (await import(pathToFileURL(path.join(dir, file)).href)) as { default: SqlUnitAuth };
    out.push(mod.default);
  }
  return out;
}

function formatValue(value: unknown): string {
  if (value === undefined) return "undefined";
  if (typeof value === "string") return value;
  if (value === null) return "null";
  return JSON.stringify(value);
}

function pad(n: number): string {
  return String(n).padStart(3, "0");
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

type WebCheckOut = {
  label: string;
  expected?: string;
  hidden?: boolean;
  kind: string;
  selector?: string;
  name?: string;
  prop?: string;
  index?: number;
  value?: string | number | string[];
  code?: string;
  viewport?: [number, number];
  media?: string;
};

function expandHtmlAssertion(a: Assertion, hidden: boolean): WebCheckOut {
  const kind = String(a[0]);
  if (kind === "custom") {
    return { label: String(a[1] ?? "Custom check"), expected: String(a[2]), code: String(a[3]), hidden, kind: "custom" };
  }
  return { hidden, kind, selector: String(a[1] ?? ""), name: String(a[2] ?? ""), value: a[2] as string | number | string[], label: `${kind} ${String(a[1] ?? "")}` };
}

function expandHtml(assertions: Assertion[]): WebCheckOut[] {
  return assertions.map((a, i) => {
    const hidden = i >= 3;
    const kind = String(a[0]);
    if (kind === "custom") return expandHtmlAssertion(a, hidden);
    const sel = String(a[1]);
    if (kind === "title") return { hidden, kind, value: String(a[1]), label: "Browser tab title" };
    if (kind === "text") return { hidden, kind, selector: sel, value: String(a[2]), label: `${sel} text` };
    if (kind === "texts") return { hidden, kind, selector: sel, value: a[2] as string[], label: `${sel} text list` };
    if (kind === "count") return { hidden, kind, selector: sel, value: Number(a[2]), label: `${sel} count` };
    if (kind === "attr") {
      const index = typeof a[4] === "number" ? a[4] : 0;
      return { hidden, kind, selector: sel, name: String(a[2]), value: String(a[3]), index, label: `${sel} ${String(a[2])}${index ? ` item ${index + 1}` : ""}` };
    }
    if (kind === "attrContains") return { hidden, kind, selector: sel, name: String(a[2]), value: String(a[3]), label: `${sel} ${String(a[2])} contains ${String(a[3])}` };
    if (kind === "exists") return { hidden, kind, selector: sel, label: `${sel} present` };
    if (kind === "absent") return { hidden, kind, selector: sel, label: `${sel} absent` };
    throw new Error(`Unknown HTML assertion kind: ${kind}`);
  });
}

function expandCss(assertions: Assertion[]): WebCheckOut[] {
  return assertions.map((a, i) => {
    const hidden = i >= 3;
    const kind = String(a[0]);
    if (kind === "prop") {
      const index = typeof a[4] === "number" ? a[4] : 0;
      return { hidden, kind, selector: String(a[1]), prop: String(a[2]), value: String(a[3]), index, label: `${String(a[1])} ${String(a[2])}${index ? ` item ${index + 1}` : ""}` };
    }
    if (kind === "propNot") {
      const index = typeof a[4] === "number" ? a[4] : 0;
      return {
        hidden,
        kind,
        selector: String(a[1]),
        prop: String(a[2]),
        value: String(a[3]),
        index,
        label: `${String(a[1])} ${String(a[2])}${index ? ` item ${index + 1}` : ""} is not ${String(a[3])}`,
        expected: `not ${String(a[3])}`,
      };
    }
    if (kind === "custom") {
      const out: WebCheckOut = {
        hidden,
        kind: "custom",
        label: String(a[1]),
        expected: String(a[2]),
        code: String(a[3]),
      };
      if (Array.isArray(a[4])) out.viewport = a[4] as [number, number];
      if (typeof a[5] === "string") out.media = a[5];
      return out;
    }
    throw new Error(`Unknown CSS assertion kind: ${kind}`);
  });
}

function webChecksToPublic(checks: WebCheckOut[]): { input: string; expected: string }[] {
  return checks
    .filter((c) => !c.hidden)
    .map((c) => ({
      input: c.label,
      expected:
        c.expected ??
        (c.kind === "exists"
          ? "present"
          : c.kind === "absent"
            ? "absent"
            : c.kind === "propNot"
              ? `not ${String(c.value)}`
              : Array.isArray(c.value)
                ? c.value.join(" | ")
                : String(c.value)),
    }));
}

function difficultyFor(n: number): { difficulty: string; minutes: number } {
  if (n <= 20) return { difficulty: "Beginner", minutes: 15 };
  if (n <= 40) return { difficulty: "Easy", minutes: 20 };
  if (n <= 60) return { difficulty: "Medium", minutes: 30 };
  if (n <= 80) return { difficulty: "Hard", minutes: 40 };
  return { difficulty: "Professional", minutes: 50 };
}

const HTML_STARTER = `<!-- Write your page here. -->\n<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <title>Page title</title>\n</head>\n<body>\n  <main>\n  </main>\n</body>\n</html>\n`;
const CSS_STARTER = `/* Write your styles here. */\n`;
const SQL_QUERY_STARTER = `-- Write your query here.\nSELECT 1 AS placeholder;\n`;
const SQL_SCRIPT_STARTER = `-- Write your SQL statements here.\nSELECT 1;\n`;

type SpecMap = Record<string, unknown>;
type RefMap = Record<string, { code: string; starter: string }>;

async function main() {
  const missing = ["html", "css", "ts", "sql"].filter((name) => !fs.existsSync(path.join(rebuiltDir, name)));
  if (missing.length) {
    throw new Error(`Restore the private authoring folders under qa/authoring/rebuilt before rebuilding: ${missing.join(", ")}.`);
  }
  const htmlTasks = await loadChunks<HtmlTaskAuth>("html");
  const cssTasks = await loadChunks<CssTaskAuth>("css");
  const tsTasks = await loadChunks<TsTaskAuth>("ts");
  const sqlUnits = (await loadSqlUnits()).sort((a, b) => a.unit - b.unit);

  const assertCount = (label: string, count: number, expected: number) => {
    if (count !== expected) throw new Error(`${label}: expected ${expected} items, found ${count}`);
  };
  assertCount("HTML tasks", htmlTasks.length, 100);
  assertCount("CSS tasks", cssTasks.length, 100);
  assertCount("TS tasks", tsTasks.length, 100);
  assertCount("SQL units", sqlUnits.length, 10);

  const specs: SpecMap = {};
  const refs: RefMap = {};
  const publicTasks: Record<string, Record<string, unknown>[]> = { HTML: [], CSS: [], TS: [], SQL: [] };
  const trackIds = ["HTML", "CSS", "TS", "SQL"] as const;

  const baseTask = (id: string, n: number, title: string) => {
    const meta = difficultyFor(n);
    return {
      id,
      n,
      unit: Math.floor((n - 1) / 10) + 1,
      page: n,
      minutes: meta.minutes,
      difficulty: meta.difficulty,
      title,
      curriculumVersion: 2,
      exerciseVersion: "2026.12-rebuild-1",
      xpReward: 10,
      freeHints: 3,
    };
  };

  /* ---------------- HTML ---------------- */
  htmlTasks.forEach((task, i) => {
    const n = i + 1;
    const id = `HTML-${pad(n)}`;
    if (task.assertions.length !== 5) throw new Error(`${id}: expected 5 assertions, found ${task.assertions.length}`);
    if (!/<!doctype/i.test(task.reference)) throw new Error(`${id}: reference must be a full document`);
    const checks = expandHtml(task.assertions);
    const publicChecks = webChecksToPublic(checks);
    if (publicChecks.length !== 3) throw new Error(`${id}: expected 3 public checks`);
    specs[id] = { kind: "web", language: "html", checks };
    refs[id] = { code: task.reference, starter: HTML_STARTER };
    publicTasks.HTML.push({
      ...baseTask(id, n, task.title),
      kind: "view",
      concept: task.concept,
      learningObjective: task.objective,
      example: `Public check "${publicChecks[0].input}" should give: ${publicChecks[0].expected}.`,
      question: task.question,
      hint: task.hint,
      starterCode: HTML_STARTER,
      expectedOutput: publicChecks.map((c) => `${c.input} -> ${c.expected}`).join("; "),
      checks: publicChecks,
    });
  });

  /* ---------------- CSS ---------------- */
  cssTasks.forEach((task, i) => {
    const n = i + 1;
    const id = `CSS-${pad(n)}`;
    if (task.assertions.length !== 5) throw new Error(`${id}: expected 5 assertions, found ${task.assertions.length}`);
    if (!task.markup.trim()) throw new Error(`${id}: markup fixture is required`);
    const checks = expandCss(task.assertions);
    const publicChecks = webChecksToPublic(checks);
    if (publicChecks.length !== 3) throw new Error(`${id}: expected 3 public checks`);
    specs[id] = { kind: "web", language: "css", markup: task.markup, checks };
    refs[id] = { code: task.reference, starter: CSS_STARTER };
    publicTasks.CSS.push({
      ...baseTask(id, n, task.title),
      kind: "view",
      concept: task.concept,
      learningObjective: task.objective,
      example: `Public check "${publicChecks[0].input}" should give: ${publicChecks[0].expected}.`,
      question: task.question,
      hint: task.hint,
      starterCode: CSS_STARTER,
      previewMarkup: task.markup,
      expectedOutput: publicChecks.map((c) => `${c.input} -> ${c.expected}`).join("; "),
      checks: publicChecks,
    });
  });

  /* ---------------- TypeScript ---------------- */
  tsTasks.forEach((task, i) => {
    const n = i + 1;
    const id = `TS-${pad(n)}`;
    if (task.cases.length !== 3) throw new Error(`${id}: expected 3 public cases, found ${task.cases.length}`);
    if (task.hidden.length !== 2) throw new Error(`${id}: expected 2 hidden cases, found ${task.hidden.length}`);
    const starter = `${task.signature} {\n  throw new Error("Not implemented");\n}\n`;
    const toSpecCase = ([args, expected]: [unknown[], unknown]) => ({ args, expected });
    const specCases = task.cases.map(toSpecCase);
    const hiddenCases = task.hidden.map(toSpecCase);
    specs[id] = {
      kind: "ts",
      exportName: task.exportName,
      ...(task.env ? { env: task.env } : {}),
      ...(task.fixture ? { fixture: task.fixture } : {}),
      cases: specCases,
      hidden: hiddenCases,
      ...(task.mustFail?.length ? { mustFail: task.mustFail } : {}),
      ...(task.mustPass?.length ? { mustPass: task.mustPass } : {}),
    };
    refs[id] = { code: task.reference, starter };
    const call = (args: unknown[]) => `${task.exportName}(${args.map((arg) => formatValue(arg)).join(", ")})`;
    const publicChecks = task.cases.map(([args, expected]) => ({ input: call(args), expected: formatValue(expected) }));
    publicTasks.TS.push({
      ...baseTask(id, n, task.title),
      kind: "code",
      concept: task.concept,
      learningObjective: task.objective,
      example: `${call(task.cases[0][0])} should return ${formatValue(task.cases[0][1])}.`,
      question: task.question,
      hint: task.hint,
      starterCode: starter,
      expectedOutput: task.cases.map(([args, expected]) => `${call(args)} -> ${formatValue(expected)}`).join("; "),
      checks: publicChecks,
    });
  });

  /* ---------------- SQL ---------------- */
  const db = new PGlite({ dataDir: "memory://" });
  await db.waitReady;
  const variants: [string, string][] = [["Dataset A", "A"], ["Dataset B", "B"], ["Dataset C", "C"], ["Dataset D", "D"], ["Dataset E", "E"]];

  function sqlLiteral(value: unknown): string {
    if (value === null || value === undefined) return "NULL";
    if (typeof value === "number") return String(value);
    return `'${String(value).replace(/'/g, "''")}'`;
  }
  function sqlCell(value: unknown): string {
    if (value === null || value === undefined) return "NULL";
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    if (typeof value === "boolean") return value ? "true" : "false";
    return String(value);
  }
  function formatSqlRows(fields: string[], rows: Record<string, unknown>[]): string {
    if (rows.length === 0) return "[]";
    return `[${rows.map((row) => fields.map((field) => sqlCell(row[field])).join("/")).join(", ")}]`;
  }

  let sqlIndex = 0;
  for (const unit of sqlUnits) {
    if (unit.tasks.length !== 10) throw new Error(`SQL unit ${unit.unit}: expected 10 tasks, found ${unit.tasks.length}`);
    for (const [unitIndex, task] of unit.tasks.entries()) {
      sqlIndex += 1;
      const n = (unit.unit - 1) * 10 + unitIndex + 1;
      const id = `SQL-${pad(n)}`;
      const mode = task.mode ?? "query";
      if (mode === "script" && !task.verify) throw new Error(`${id}: script task needs verify query`);
      const schemaStatements = unit.schema.map((s) => (s.trim().endsWith(";") ? s.trim() : `${s.trim()};`));
      const seeds: Record<string, string[]> = {};
      for (const v of [0, 1, 2, 3, 4]) seeds[["A", "B", "C", "D", "E"][v]] = unit.seed(v);
      const results: Record<string, string> = {};
      for (const [, key] of variants) {
        await db.exec("DROP SCHEMA IF EXISTS public CASCADE;\nCREATE SCHEMA public;\nSET statement_timeout = 8000;");
        await db.exec([...schemaStatements, ...seeds[key]].filter((s) => s.trim()).join("\n"));
        try {
          if (mode === "query") {
            const result = await db.query<Record<string, unknown>>(task.reference);
            results[key] = formatSqlRows(result.fields.map((f) => f.name), result.rows);
          } else {
            await db.exec(task.reference);
            const result = await db.query<Record<string, unknown>>(task.verify as string);
            results[key] = formatSqlRows(result.fields.map((f) => f.name), result.rows);
          }
        } catch (error) {
          throw new Error(`${id} Dataset ${key} reference failed: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      const starter = task.starter ?? (mode === "query" ? SQL_QUERY_STARTER : SQL_SCRIPT_STARTER);
      specs[id] = {
        kind: "sql",
        schema: schemaStatements,
        seeds,
        mode,
        ...(task.verify ? { verify: task.verify } : {}),
        ...(task.alias ? { alias: task.alias } : {}),
        cases: variants.slice(0, 3).map(([input, key]) => ({ input, expected: results[key] })),
        hidden: variants.slice(3).map(([input, key]) => ({ input, expected: results[key] })),
      };
      refs[id] = { code: task.reference, starter };
      const publicChecks = variants.slice(0, 3).map(([input, key]) => ({ input, expected: results[key] }));
      publicTasks.SQL.push({
        ...baseTask(id, n, task.title),
        kind: "query",
        concept: task.concept,
        learningObjective: task.objective,
        example: `On Dataset A the expected result is ${results.A}.`,
        question: task.question,
        hint: task.hint,
        starterCode: starter,
        expectedOutput: publicChecks.map((c) => `${c.input} -> ${c.expected}`).join("; "),
        checks: publicChecks,
        sqlMode: mode,
      });
    }
  }
  await db.close();

  if (sqlIndex !== 100) throw new Error(`SQL tasks: expected 100, found ${sqlIndex}`);

  /* ---------------- write tracks.json ---------------- */
  const tracksPath = path.join(root, "lib", "curriculum", "v2", "data", "tracks.json");
  const tracks = JSON.parse(fs.readFileSync(tracksPath, "utf8")) as Array<Record<string, unknown>>;
  for (const id of trackIds) {
    const track = tracks.find((t) => t.id === id);
    if (!track) throw new Error(`Track ${id} is missing from tracks.json`);
    track.units = UNITS[id];
    track.tasks = publicTasks[id];
    track.curriculumVersion = 2;
  }
  fs.writeFileSync(tracksPath, JSON.stringify(tracks, null, 2));

  const specsPath = path.join(root, "lib", "curriculum", "v2", "rebuilt", "specs.json");
  fs.writeFileSync(specsPath, JSON.stringify(specs, null, 2));

  const refsPath = path.join(root, "qa", "references", "rebuilt-curriculum.json");
  fs.writeFileSync(
    refsPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        curriculumVersion: 2,
        exerciseVersion: "2026.12-rebuild-1",
        count: Object.keys(refs).length,
        tasks: refs,
      },
      null,
      2,
    ),
  );

  const summary = {
    generatedAt: new Date().toISOString(),
    tracks: {
      HTML: htmlTasks.length,
      CSS: cssTasks.length,
      TS: tsTasks.length,
      SQL: sqlIndex,
    },
    publicTestCases: publicTasks.HTML.length * 3 + publicTasks.CSS.length * 3 + publicTasks.TS.length * 3 + sqlIndex * 3,
    hiddenTestCases: 400 * 2,
    specs: Object.keys(specs).length,
    references: Object.keys(refs).length,
    sqlDatasetsPerTask: 5,
  };
  fs.writeFileSync(path.join(root, "docs", "rebuilt-curriculum-build.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary));
  void sqlLiteral;
  void pad2;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
