import type { ZeoTask } from "@/services/ai/zeo";

/**
 * Dynamic output budget. The number comes from the task, the learner's chosen
 * mode, the question length and the measured provider limits. It is capped by
 * ZEO_MAX_OUTPUT_TOKENS so spending cannot grow without a limit.
 */

export type ResponseMode = "quick" | "normal" | "detailed" | "deep";

export const RESPONSE_MODES: { id: ResponseMode; label: string; summary: string; tokens: number }[] = [
  { id: "quick", label: "Quick", summary: "A short direct answer. Best for a definition or a small doubt.", tokens: 700 },
  { id: "normal", label: "Normal", summary: "A balanced answer with one example. This is the default.", tokens: 1600 },
  { id: "detailed", label: "Detailed", summary: "Full explanation, examples, dry run, complexity and common mistakes.", tokens: 3200 },
  { id: "deep", label: "Deep learning", summary: "Several learning angles, related topics and practice steps.", tokens: 4800 },
];

export function isMode(value: unknown): value is ResponseMode {
  return value === "quick" || value === "normal" || value === "detailed" || value === "deep";
}

export function modeBudget(mode: ResponseMode): number {
  return RESPONSE_MODES.find((item) => item.id === mode)?.tokens ?? 1600;
}

/** Words a learner asked for, for example "explain in 1000 words". */
export function requestedLength(question: string): number | null {
  const match = /(\d{2,5})\s*(?:words|word|wörter)/i.exec(question);
  if (!match) return null;
  const words = Number(match[1]);
  if (!Number.isFinite(words) || words < 20) return null;
  return Math.min(6000, words);
}

export type Budget = { maxTokens: number; mode: ResponseMode; reason: string };

export function computeBudget(input: {
  task: ZeoTask;
  mode?: ResponseMode | string;
  question: string;
  graded?: boolean;
  hintLevel?: number;
  hasCode?: boolean;
  providerCap?: number;
}): Budget {
  const hardCap = Number(process.env.ZEO_MAX_OUTPUT_TOKENS ?? 6000);
  const mode: ResponseMode = isMode(input.mode) ? input.mode : "normal";

  // Graded work and hints keep a small budget in every mode. This is a
  // teaching rule, not a performance trick.
  if (input.hintLevel && input.hintLevel > 0) return { maxTokens: 350, mode: "quick", reason: "graded hint" };
  if (input.graded) return { maxTokens: 600, mode: "quick", reason: "graded quest guidance" };
  if (input.task === "teach") return { maxTokens: 400, mode: "quick", reason: "feedback on a learner explanation" };
  if (input.task === "summary") return { maxTokens: 600, mode: "quick", reason: "summary task" };
  if (input.task === "complexity") return { maxTokens: 900, mode: "normal", reason: "complexity task" };
  if (input.task === "error") return { maxTokens: 1100, mode: "normal", reason: "error explanation" };

  let tokens = modeBudget(mode);
  let reason = `${mode} mode`;

  const words = requestedLength(input.question);
  if (words) {
    const asked = Math.ceil(words * 1.5) + 200;
    if (asked > tokens) {
      tokens = asked;
      reason = `learner asked for about ${words} words`;
    }
  }
  // A code heavy question needs room for complete listings.
  if (input.hasCode && tokens < 2000) {
    tokens += 400;
    reason += ", code context";
  }
  if (input.question.length > 900 && tokens < 3200) {
    tokens += 300;
    reason += ", long question";
  }

  const providerCap = input.providerCap ?? hardCap;
  const maxTokens = Math.max(300, Math.min(tokens, hardCap, providerCap));
  return { maxTokens, mode, reason };
}

/**
 * The models stop at maxTokens. This detects the usual end-of-answer text so
 * the UI can offer Continue instead of pretending the answer is complete.
 */
export function looksTruncated(text: string, finishReason?: string | null): boolean {
  if (finishReason === "length") return true;
  const body = text.trimEnd();
  if (body.length < 200) return false;
  if (/```/.test(body) && (body.match(/```/g)?.length ?? 0) % 2 === 1) return true;
  // An answer that stops on a connector or an unclosed sentence is likely cut.
  return /(?:[,;:]|and|or|the|with|because|therefore|\bfor example)\s*$/i.test(body);
}
