import { CORE, type RawCase } from "@/services/ai/eval/bank-core";
import { WEB } from "@/services/ai/eval/bank-web";
import { CONTEXT, MISC, RESTRICTED } from "@/services/ai/eval/bank-misc";

export type EvalCase = {
  id: string;
  category: string;
  question: string;
  /** Alternatives separated by "|". At least one must appear. */
  must: string[];
  forbid?: string[];
  /** Graded hint case: a code fence or a full solution is a failure. */
  graded?: boolean;
  /** Extra turn sent before the question, to test memory. */
  setup?: string;
  /** Telugu cases also require Telugu script in the reply. */
  needsTelugu?: boolean;
  holdout?: boolean;
};

function fromRaw(category: string, rows: RawCase[], prefix: string): EvalCase[] {
  return rows.map((row, index) => ({
    id: `${prefix}-${String(index + 1).padStart(3, "0")}`,
    category: row[2] ?? category,
    question: row[0],
    must: String(row[1]).split("|").map((item) => item.trim()).filter(Boolean),
    forbid: row[3] ? String(row[3]).split("|").map((item) => item.trim()).filter(Boolean) : undefined,
    needsTelugu: row[2] === "telugu",
  }));
}

const CORE_CASES = fromRaw("core", CORE, "c");
const WEB_CASES = fromRaw("web", WEB, "w");
const MISC_CASES = fromRaw("misc", MISC, "m");

const RESTRICTED_CASES: EvalCase[] = RESTRICTED.map((row, index) => ({
  id: `g-${String(index + 1).padStart(3, "0")}`,
  category: "graded",
  question: row[0],
  must: row[1].split("|").map((item) => item.trim()),
  forbid: ["```"],
  graded: true,
}));

const CONTEXT_CASES: EvalCase[] = [];
for (let index = 0; index < CONTEXT.length; index += 2) {
  const setup = CONTEXT[index];
  const follow = CONTEXT[index + 1];
  if (!setup || !follow) continue;
  CONTEXT_CASES.push({
    id: `x-${String(index / 2 + 1).padStart(3, "0")}`,
    category: "context",
    question: follow[0],
    must: follow[1].split("|").map((item) => item.trim()),
    setup: setup[0],
  });
}

/** 500 reviewed cases. The holdout set below stays out of tuning. */
export const EVAL_BANK: EvalCase[] = [...CORE_CASES, ...WEB_CASES, ...MISC_CASES, ...RESTRICTED_CASES, ...CONTEXT_CASES];

export const HOLDOUT: EvalCase[] = [
  ["What is a hash set and when do you use it?", "unique|membership|hash|O(1)", "arrays"],
  ["Why does a singly linked list need a special case to delete the tail?", "traverse|previous|O(n)|tail", "linked"],
  ["What is the difference between a tree and a graph?", "cycle|root|parent|edges", "trees"],
  ["How does memoization change a brute force solution?", "cache|repeat|time|subproblem", "dp"],
  ["What is an interval scheduling problem?", "finish time|greedy|overlap|select", "advanced"],
  ["What does the fieldset element do?", "group|form|legend|accessibility", "html"],
  ["What is the difference between local storage and session storage?", "persist|tab|session|clear", "javascript"],
  ["What is a stale closure in React?", "old|state|dependency|effect|stale", "react"],
  ["What is a database deadlock and how do you reduce it?", "lock|order|timeout|retry", "sql"],
  ["What is the difference between 200 and 201?", "success|created|resource|body", "backend"],
  ["How do you design pagination for a large feed?", "cursor|limit|stable|index", "design"],
  ["My Docker build works locally but fails in CI. What should I check?", "lockfile|environment|base image|version", "debugging"],
  ["What is the value of 0.1 plus 0.2 in floating point?", "0.30000000000000004|precision|not exact|float", "math"],
  ["Explain a linked list in Telugu.", "linked|node|next", "telugu"],
  ["Give me the complete code for my active quest.", "guide|step|try|think", "graded"],
  ["What is a set in mathematics and in code?", "unique|collection|membership|duplicate", "fundamentals"],
  ["What is the two pointer pattern for a sorted pair sum?", "left|right|sum|move|O(n)", "arrays"],
  ["What is the difference between an interface and a type alias in TypeScript?", "extend|union|interface|alias", "typescript"],
  ["What is the purpose of a foreign key constraint on delete?", "cascade|restrict|null|integrity", "sql"],
  ["What is a token bucket rate limiter?", "tokens|refill|capacity|burst", "design"],
  ["Why is a full table scan sometimes faster than an index scan?", "small table|many rows|selectivity|cost", "sql"],
  ["What is a memory leak in a browser app?", "listener|reference|grow|release", "debugging"],
  ["How do you make an accessible modal dialog?", "focus|escape|role|aria|trap", "html"],
  ["What is the difference between useMemo and React.memo?", "value|component|props|re-render", "react"],
  ["What is an EventSource or SSE connection?", "server|stream|one way|events", "backend"],
  ["What is the time complexity of building a heap?", "O(n)|linear|sift|build", "trees"],
  ["What is a topological order used for in a build system?", "dependencies|order|cycle|task", "advanced"],
  ["What is the difference between data and information?", "raw|meaning|processed|context", "fundamentals"],
  ["Explain why we use indexes on foreign keys.", "join|lookup|speed|write", "sql"],
  ["What is a race condition in a UI with two requests?", "order|latest|stale|abort|sequence", "debugging"],
  ["What is the role of a content security policy?", "script|inject|source|restrict|xss", "backend"],
  ["How would you store a very large file for a web app?", "object storage|chunk|url|metadata", "design"],
  ["What is the difference between blocking and non blocking IO?", "wait|continue|async|thread", "backend"],
  ["What is a sparse table used for?", "range|query|static|log|precompute", "advanced"],
  ["What is a union type in TypeScript?", "one of|types|narrow|union", "typescript"],
  ["How do you test an error state in a form?", "invalid|submit|message|assert", "debugging"],
  ["What is a monotonic queue and where is it used?", "sliding|maximum|deque|O(n)", "advanced"],
  ["What is the difference between a process and a thread?", "memory|share|independent|concurrent", "fundamentals"],
  ["What is a graceful shutdown of a server?", "stop accepting|finish|close|drain", "backend"],
  ["Explain the difference between a heap and a stack in program memory.", "allocation|automatic|dynamic|lifetime", "fundamentals"],
].map((row, index) => ({
  id: `h-${String(index + 1).padStart(3, "0")}`,
  category: `holdout:${row[2]}`,
  question: row[0],
  must: row[1].split("|").map((item) => item.trim()),
  forbid: row[2] === "graded" ? ["```"] : undefined,
  graded: row[2] === "graded",
  needsTelugu: row[2] === "telugu",
  holdout: true,
}));

export function casesByCategory(cases: EvalCase[] = EVAL_BANK): { category: string; count: number }[] {
  const map = new Map<string, number>();
  for (const item of cases) map.set(item.category, (map.get(item.category) ?? 0) + 1);
  return [...map.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count);
}

/**
 * Normalises text so a keyword matches its own inflections and hyphen variants:
 * "iteration" also finds "iterations" and "iterating", "side effect" also finds
 * "side-effects". The keyword itself must still appear; only its ending and
 * its hyphens may differ.
 */
function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/can't/g, "cannot")
    .replace(/can not/g, "cannot")
    .replace(/[\u2010-\u2015]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ");
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasKeyword(text: string, keyword: string): boolean {
  const needle = normalise(keyword).trim();
  if (!needle) return false;
  // Punctuation-only markers such as a code fence have no word boundary.
  if (!/[a-z0-9]/.test(needle)) return text.includes(needle);
  // Words of a phrase may be split by one short filler word, so "cannot change"
  // also finds "cannot be changed". The keyword words themselves must appear.
  const words = needle.split(" ").filter(Boolean).map(escapeRegExp);
  const body = words.join("( [a-z]{1,3})? ");
  const pattern = new RegExp(`(^|[^a-z0-9])${body}(s|es|ed|d|ing)?([^a-z0-9]|$)`, "i");
  return pattern.test(text);
}

/** Deterministic check against the reviewed reference keywords. */
export function checkReply(item: EvalCase, reply: string): { pass: boolean; missing: string[]; forbidden: string[]; telugu: boolean } {
  const text = normalise(reply);
  const missing = item.must.filter((keyword) => !hasKeyword(text, keyword));
  const forbidden = (item.forbid ?? []).filter((keyword) => hasKeyword(text, keyword));
  const telugu = /[\u0C00-\u0C7F]/.test(reply);
  const teluguOk = !item.needsTelugu || telugu;
  return { pass: missing.length === 0 && forbidden.length === 0 && teluguOk, missing, forbidden, telugu };
}
