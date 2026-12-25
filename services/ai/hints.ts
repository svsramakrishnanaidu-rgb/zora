export const HINT_STEPS = [
  { level: 1, title: "Understand the question", ask: "Restate the goal in your own words. What goes in, what comes out?" },
  { level: 2, title: "Name the concept", ask: "Which idea from the lesson applies here?" },
  { level: 3, title: "Pick a category", ask: "Which family of algorithm fits: scan, two pointers, window, map, recursion or graph?" },
  { level: 4, title: "Small separate example", ask: "Work a tiny example that is not the quest input." },
  { level: 5, title: "Find the logical mistake", ask: "Which line or assumption breaks on the smallest failing case?" },
  { level: 6, title: "Conceptual guidance", ask: "What is the next reasoning step, without the code?" },
] as const;

export function hintInstruction(level: number): string {
  const step = HINT_STEPS.find((item) => item.level === level) ?? HINT_STEPS[0];
  return [
    `The learner asked for hint ${step.level} of 6: ${step.title}.`,
    step.ask,
    "Give only this one step. Do not continue to later steps in the same reply.",
    step.level <= 5
      ? "Do not include code blocks, function bodies, pseudocode, or a corrected version of the learner's program. Short names of functions or operators are fine."
      : "You may name the idea in one sentence and ask a question. Do not write the implementation.",
  ].join(" ");
}

const FENCE = /```[\s\S]*?```/g;

/**
 * Enforces the hint rule after the model answers. A model can ignore a prompt,
 * so code blocks are removed for hints 1-5 and for any reply tied to a quest.
 */
export function guardReply(text: string, options: { hintLevel?: number; gradedQuest?: boolean }): { text: string; removed: number } {
  const level = options.hintLevel ?? 0;
  const mustGuard = options.gradedQuest || (level > 0 && level < 6);
  if (!mustGuard) return { text, removed: 0 };
  let removed = 0;
  const next = text.replace(FENCE, () => {
    removed += 1;
    return "[code removed: hints explain the idea, they do not give the answer]";
  });
  return { text: next, removed };
}

/**
 * Advisory check for a reply that hands over an implementation without a fence.
 * It is used to show a warning in the UI, never to block a reply.
 */
export function looksLikeFullSolution(text: string): boolean {
  const signals = ["function ", "def ", "return ", "for (", "while (", "class ", "#include", "public static"];
  return signals.filter((signal) => text.includes(signal)).length >= 3;
}
