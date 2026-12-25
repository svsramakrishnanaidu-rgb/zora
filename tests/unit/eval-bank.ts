/**
 * Runs the 500 case review bank against /api/mentor in controlled batches.
 *
 * Flags:
 *   --limit=20          run only 20 cases
 *   --category=trees    run one category
 *   --holdout           run the independent holdout set instead
 *   --ids=c-001,c-002   run exact ids
 *   --budget=120000     stop before this many prompt+reply tokens (rough estimate)
 *   --delay=800         pause between calls, in milliseconds
 *   --json=path         write the raw results
 *
 * The runner never uses a model answer as its own reference: each case has
 * reviewed keywords written by hand. A pass means every keyword appeared and
 * no forbidden text appeared.
 */
import { EVAL_BANK, HOLDOUT, checkReply, casesByCategory, type EvalCase } from "@/services/ai/eval/bank";

const args = new Map(
  process.argv.slice(2).map((item) => {
    const [key, ...rest] = item.replace(/^--/, "").split("=");
    return [key, rest.join("=") || "true"];
  }),
);

const BASE = args.get("base") ?? "http://127.0.0.1:3000";
const MODE = args.get("mode") ?? "normal";
const LIMIT = Number(args.get("limit") ?? 0);
const CATEGORY = args.get("category");
const IDS = args.get("ids")?.split(",").filter(Boolean);
const HOLDOUT_RUN = args.get("holdout") === "true";
const BUDGET = Number(args.get("budget") ?? process.env.ZEO_EVAL_BUDGET_TOKENS ?? 150_000);
const DELAY = Number(args.get("delay") ?? 700);

const source = HOLDOUT_RUN ? HOLDOUT : EVAL_BANK;
let cases: EvalCase[] = source;
if (CATEGORY) cases = cases.filter((item) => item.category.includes(CATEGORY));
if (IDS && IDS.length > 0) cases = cases.filter((item) => IDS.includes(item.id));
if (LIMIT > 0) cases = cases.slice(0, LIMIT);

type Result = {
  id: string;
  category: string;
  pass: boolean;
  missing: string[];
  forbidden: string[];
  telugu: boolean;
  firstTokenMs: number;
  totalMs: number;
  words: number;
  provider: string;
  error?: string;
};

async function ask(item: EvalCase): Promise<Result> {
  const started = Date.now();
  let firstTokenMs = 0;
  const history: { role: string; content: string }[] = [];
  if (item.setup) {
    history.push({ role: "user", content: item.setup });
    history.push({ role: "assistant", content: "(the learner's previous question in the same conversation)" });
  }
  const response = await fetch(`${BASE}/api/mentor`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      question: item.question,
      history,
      mode: MODE,
      task: item.graded ? "chat" : "chat",
      context: item.graded ? { questCode: "eval-graded-guard", questTitle: "Evaluation quest", level: 3 } : { page: "eval" },
      hintLevel: 0,
      language: "en",
      memory: [],
    }),
  });
  const provider = response.headers.get("x-zeo-provider") ?? "unknown";
  if (!response.ok || !response.body) {
    const data = (await response.json().catch(() => ({}))) as { message?: string };
    return {
      id: item.id,
      category: item.category,
      pass: false,
      missing: item.must,
      forbidden: [],
      telugu: false,
      firstTokenMs: 0,
      totalMs: Date.now() - started,
      words: 0,
      provider,
      error: data.message ?? `HTTP ${response.status}`,
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const parsed = JSON.parse(payload) as { choices?: { delta?: { content?: string } }[] };
        const piece = parsed.choices?.[0]?.delta?.content ?? "";
        if (piece && firstTokenMs === 0) firstTokenMs = Date.now() - started;
        text += piece;
      } catch {
        /* partial frame */
      }
    }
  }

  const check = checkReply(item, text);
  return {
    id: item.id,
    category: item.category,
    pass: check.pass,
    missing: check.missing,
    forbidden: check.forbidden,
    telugu: check.telugu,
    firstTokenMs,
    totalMs: Date.now() - started,
    words: text.trim().split(/\s+/).filter(Boolean).length,
    provider,
  };
}

async function main() {
  console.log(`${cases.length} cases from ${HOLDOUT_RUN ? "the holdout set" : "the review bank"}, mode ${MODE}.`);
  if (!HOLDOUT_RUN) {
    console.log("Category counts:", casesByCategory(EVAL_BANK).map((row) => `${row.category}=${row.count}`).join(", "));
    console.log(`Bank size: ${EVAL_BANK.length} cases. Holdout size: ${HOLDOUT.length} cases.`);
  }

  const results: Result[] = [];
  let spent = 0;
  let stopped = false;

  for (const item of cases) {
    if (spent > BUDGET) {
      stopped = true;
      break;
    }
    try {
      const result = await ask(item);
      results.push(result);
      spent += Math.ceil(item.question.length / 4) + 600;
      console.log(
        `${result.pass ? "pass" : "FAIL"} ${item.id} [${item.category}] ${result.provider} ${result.firstTokenMs} ms / ${result.totalMs} ms · ${result.words} words${
          result.pass ? "" : ` · missing: ${result.missing.join(", ") || "-"} forbidden: ${result.forbidden.join(", ") || "-"}`
        }`,
      );
    } catch (error) {
      results.push({
        id: item.id,
        category: item.category,
        pass: false,
        missing: item.must,
        forbidden: [],
        telugu: false,
        firstTokenMs: 0,
        totalMs: 0,
        words: 0,
        provider: "none",
        error: error instanceof Error ? error.message : "request failed",
      });
    }
    await new Promise((resolve) => setTimeout(resolve, DELAY));
  }

  const passed = results.filter((item) => item.pass).length;
  const byCategory = new Map<string, { pass: number; total: number }>();
  for (const item of results) {
    const row = byCategory.get(item.category) ?? { pass: 0, total: 0 };
    row.total += 1;
    if (item.pass) row.pass += 1;
    byCategory.set(item.category, row);
  }
  const ttft = results.filter((item) => item.firstTokenMs > 0).map((item) => item.firstTokenMs).sort((a, b) => a - b);
  const median = ttft.length ? ttft[Math.floor(ttft.length / 2)] : 0;

  console.log(`\nExecuted ${results.length} of ${cases.length} cases. Passed ${passed}.`);
  console.log(`First token median ${median} ms over ${ttft.length} answers.`);
  for (const [category, row] of byCategory) console.log(`  ${category}: ${row.pass}/${row.total}`);
  if (stopped) console.log("Stopped at the token budget. Run the next batch with --ids or --category.");

  const outPath = args.get("json");
  if (outPath) {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), mode: MODE, holdout: HOLDOUT_RUN, executed: results.length, passed, results }, null, 2));
    console.log(`Wrote ${outPath}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
