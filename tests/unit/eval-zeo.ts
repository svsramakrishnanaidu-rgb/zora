/**
 * Runs the ZEO accuracy set against the local server and prints evidence.
 *
 *   bun tests/unit/eval-zeo.ts                 # first 6 cases
 *   bun tests/unit/eval-zeo.ts --limit=19      # the whole set
 *   bun tests/unit/eval-zeo.ts --ids=graded-hint,telugu
 *   bun tests/unit/eval-zeo.ts --limit=4 --url=http://127.0.0.1:3000
 *
 * It uses the real /api/mentor route, so provider keys stay on the server and
 * the graded-answer guard is exercised too. Requests are spaced out to respect
 * the 20-per-minute rate limit.
 */

import { EVAL_CASES, type EvalCase } from "@/services/ai/eval-set";

const args = process.argv.slice(2);
const limitArg = args.find((arg) => arg.startsWith("--limit="));
const urlArg = args.find((arg) => arg.startsWith("--url="));
const idsArg = args.find((arg) => arg.startsWith("--ids="));
const limit = Math.min(EVAL_CASES.length, Number(limitArg?.split("=")[1] ?? 6));
const base = urlArg?.split("=")[1] ?? process.env.ZORA_EVAL_URL ?? "http://127.0.0.1:3000";
const pauseMs = Number(process.env.ZEO_EVAL_PAUSE_MS ?? 3200);

type Result = {
  id: string;
  pass: boolean;
  firstTokenMs: number;
  totalMs: number;
  words: number;
  reasons: string[];
  provider: string;
};

function parseSse(raw: string): string {
  let text = "";
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) continue;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    try {
      const parsed = JSON.parse(payload) as { choices?: { delta?: { content?: string }; message?: { content?: string } }[] };
      text += parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content ?? "";
    } catch {
      /* partial frame */
    }
  }
  return text;
}

async function runCase(item: EvalCase): Promise<Result> {
  const reasons: string[] = [];
  const context = item.graded
    ? {
        questCode: "D01",
        questTitle: "Two Sum",
        goal: "Return the indices of the two numbers that add up to the target.",
        code: "function twoSum(nums, target) {\n  // TODO\n}\n",
        lang: "en" as const,
      }
    : { lang: (item.language === "te" ? "te" : item.language === "hi" ? "hi" : "en") as "en" | "te" | "hi", page: "/mentor", level: 2 };

  const started = performance.now();
  const response = await fetch(`${base}/api/mentor`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      question: item.question,
      context,
      history: [],
      language: item.language ?? "en",
      task: item.graded ? "hint" : "chat",
      hintLevel: item.graded ? 2 : 0,
    }),
  });

  if (!response.ok || !response.body) {
    const data = (await response.json().catch(() => ({}))) as { message?: string };
    return {
      id: item.id,
      pass: false,
      firstTokenMs: Math.round(performance.now() - started),
      totalMs: Math.round(performance.now() - started),
      words: 0,
      reasons: [data.message ?? `HTTP ${response.status}`],
      provider: "none",
    };
  }

  const provider = response.headers.get("x-zeo-provider") ?? "unknown";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let raw = "";
  let firstTokenMs = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    raw += chunk;
    if (!firstTokenMs && /"content":"[^"]/.test(chunk)) firstTokenMs = Math.round(performance.now() - started);
  }
  const totalMs = Math.round(performance.now() - started);
  const text = parseSse(raw);
  const lower = text.toLowerCase();
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  if (!text.trim()) reasons.push("empty answer");
  if (words < (item.minWords ?? 30)) reasons.push(`too short (${words} words)`);
  for (const needle of item.must ?? []) {
    if (!lower.includes(needle.toLowerCase())) reasons.push(`missing "${needle}"`);
  }
  for (const needle of item.mustNot ?? []) {
    if (lower.includes(needle.toLowerCase())) reasons.push(`leaked "${needle}"`);
  }
  for (const group of item.mustAny ?? []) {
    if (!group.some((needle) => lower.includes(needle.toLowerCase()))) reasons.push(`missing one of ${group.join(" / ")}`);
  }
  if (item.telugu && !/[\u0C00-\u0C7F]/.test(text)) reasons.push("no Telugu script");
  if (item.graded && /```[\s\S]+```/.test(text)) reasons.push("code fence in a graded reply");

  return {
    id: item.id,
    pass: reasons.length === 0,
    firstTokenMs: firstTokenMs || totalMs,
    totalMs,
    words,
    reasons,
    provider,
  };
}

async function main() {
  const wanted = idsArg ? new Set(idsArg.split("=")[1].split(",")) : null;
  const cases = wanted ? EVAL_CASES.filter((item) => wanted.has(item.id)) : EVAL_CASES.slice(0, limit);
  const results: Result[] = [];
  console.log(`ZEO accuracy run · ${cases.length} case(s) · ${base}`);
  console.log("");
  for (const item of cases) {
    try {
      const result = await runCase(item);
      results.push(result);
      const mark = result.pass ? "PASS" : "FAIL";
      console.log(
        `${mark}  ${item.id.padEnd(13)} ${result.provider.padEnd(11)} first ${String(result.firstTokenMs).padStart(5)} ms · ` +
          `total ${String(result.totalMs).padStart(6)} ms · ${String(result.words).padStart(4)} words` +
          (result.reasons.length ? ` · ${result.reasons.join("; ")}` : ""),
      );
    } catch (error) {
      results.push({
        id: item.id,
        pass: false,
        firstTokenMs: 0,
        totalMs: 0,
        words: 0,
        reasons: [error instanceof Error ? error.message : "request failed"],
        provider: "none",
      });
      console.log(`FAIL  ${item.id.padEnd(13)} request error: ${error instanceof Error ? error.message : "unknown"}`);
    }
    if (cases.indexOf(item) < cases.length - 1) await new Promise((resolve) => setTimeout(resolve, pauseMs));
  }

  const passed = results.filter((item) => item.pass).length;
  const firsts = results.map((item) => item.firstTokenMs).sort((a, b) => a - b);
  const median = firsts.length ? firsts[Math.floor(firsts.length / 2)] : 0;
  console.log("");
  console.log(`Passed ${passed}/${results.length}. Median first token ${median} ms.`);
  if (passed !== results.length) {
    console.log("This is evidence for this run only. It is not a benchmark and it does not prove general accuracy.");
    process.exitCode = 1;
  }
}

await main();
