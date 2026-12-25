import type { MistakeKind, Quest, TestResult } from "@/packages/shared/types";

export const MISTAKE_KINDS: { id: MistakeKind; label: string; advice: string }[] = [
  { id: "syntax", label: "Syntax", advice: "Read the parser message, then check the exact line and the bracket before it." },
  { id: "runtime", label: "Runtime", advice: "Print the value just before the failing line. Guard the empty case." },
  { id: "logic", label: "Logic", advice: "Trace the smallest failing input by hand and compare each step." },
  { id: "boundary", label: "Boundary", advice: "Test empty input, one item and the largest allowed value." },
  { id: "recursion", label: "Recursion", advice: "Write the base case first, then check that every call gets smaller." },
  { id: "algorithm", label: "Algorithm", advice: "State the invariants before the loop and check they hold at the end." },
  { id: "sql", label: "Database query", advice: "Check the join condition, the filter column and NULL handling." },
  { id: "api", label: "Backend API", advice: "Check the status code, the owner filter and the request body." },
  { id: "frontend", label: "Frontend", advice: "Check the rendered element, then the computed style, not your intent." },
  { id: "unknown", label: "Other", advice: "Run the smallest case and read the first reported difference." },
];

const BOUNDARY_HINTS = ["[]", "empty", "0,", "null", "one", "max", "999", "1000", "-1"];

export function classifyMistake(input: {
  quest: Quest;
  error?: string | null;
  results: TestResult[];
}): { kind: MistakeKind; detail: string } {
  const { quest, error, results } = input;
  const message = error ?? "";
  const failing = results.find((item) => !item.pass);

  if (/SyntaxError|Unexpected token|expected/i.test(message)) {
    return { kind: "syntax", detail: message.slice(0, 240) };
  }
  if (/ReferenceError|TypeError|RangeError|not a function|undefined is not/i.test(message)) {
    return { kind: "runtime", detail: message.slice(0, 240) };
  }
  if (quest.lang === "sql") {
    return { kind: "sql", detail: failing ? `${failing.label}: ${failing.actual}` : message.slice(0, 240) };
  }
  if (quest.path === "fullstack") {
    return {
      kind: quest.world >= 5 ? "api" : "frontend",
      detail: failing ? `${failing.label} expected ${failing.expected}` : message.slice(0, 240),
    };
  }
  if (quest.title.en.toLowerCase().includes("recurs") || quest.title.en.toLowerCase().includes("branch")) {
    return { kind: "recursion", detail: failing?.label ?? "Recursive call failed a case." };
  }
  if (failing && BOUNDARY_HINTS.some((hint) => failing.input.includes(hint))) {
    return { kind: "boundary", detail: `${failing.input} → got ${failing.actual}, expected ${failing.expected}` };
  }
  if (failing) {
    return { kind: "logic", detail: `${failing.input} → got ${failing.actual}, expected ${failing.expected}` };
  }
  return { kind: "algorithm", detail: message.slice(0, 240) || "A check did not pass." };
}

export function kindLabel(kind: MistakeKind): string {
  return MISTAKE_KINDS.find((item) => item.id === kind)?.label ?? "Other";
}

export function kindAdvice(kind: MistakeKind): string {
  return MISTAKE_KINDS.find((item) => item.id === kind)?.advice ?? "";
}
