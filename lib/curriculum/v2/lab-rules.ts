/**
 * Server-side reference rules and hidden inputs for the 50 practical lab
 * features. This file is imported only by the grading service; it never goes
 * to the browser bundle.
 *
 * The lab contract is a feature-logic check: the learner program reads the two
 * comma-separated feature inputs from standard input and prints the result.
 * Full project review remains a separate requirement.
 */
export type LabRule = {
  evaluate: (a: number, b: number) => number;
  hidden: [number, number][];
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const LAB_RULES: Record<string, LabRule> = {
  F01: { evaluate: (a, b) => a * b, hidden: [[4, 15], [2, 0]] },
  F02: { evaluate: (a, b) => Math.max(0, a - 1) * b, hidden: [[3, 4], [2, 0]] },
  F03: { evaluate: (a, b) => Math.ceil(a / b), hidden: [[11, 4], [7, 7]] },
  F04: { evaluate: (a, b) => a + (b === 1 ? 1 : b === 2 ? 3 : 7), hidden: [[1, 3], [15, 2]] },
  F05: { evaluate: (a, b) => Math.min(100, Math.floor((a / b) * 100)), hidden: [[1, 3], [5, 4]] },
  F06: { evaluate: (a, b) => Math.max(0, a - b), hidden: [[5, 7], [10, 1]] },
  F07: { evaluate: (a, b) => a + (b === 1 ? 7 : b === 2 ? 14 : 28), hidden: [[0, 2], [10, 3]] },
  F08: { evaluate: (a, b) => Math.max(0, a - b - 2), hidden: [[20, 10], [12, 11]] },
  F09: { evaluate: (a, b) => (a < 2 && b === 0 ? 1 : 0), hidden: [[1, 1], [0, 0]] },
  F10: { evaluate: (a, b) => Math.ceil(a / b), hidden: [[16, 8], [17, 8]] },
  F11: { evaluate: (a, b) => (a >= 5 ? Math.floor((a * b * 9) / 10) : a * b), hidden: [[5, 10], [10, 7]] },
  F12: { evaluate: (a, b) => ((a - 1) % b) + 1, hidden: [[13, 6], [6, 6]] },
  F13: { evaluate: (a, b) => (b < a ? 0 : b === a ? 1 : 2), hidden: [[20, 15], [20, 21]] },
  F14: { evaluate: (a, b) => (((a + b) % 1440) + 1440) % 1440, hidden: [[1430, 30], [720, 720]] },
  F15: { evaluate: (a, b) => (a >= 7 ? b : a >= 2 ? Math.floor(b / 2) : 0), hidden: [[6, 15], [2, 1]] },
  F16: { evaluate: (a, b) => (a - Math.floor(a / 3)) * b, hidden: [[4, 10], [6, 5]] },
  F17: { evaluate: (a, b) => Math.max(0, b - a), hidden: [[20, 50], [100, 50]] },
  F18: { evaluate: (a, b) => (a >= 500 ? 0 : 20 + 3 * Math.max(0, b - 2)), hidden: [[100, 1], [499, 10]] },
  F19: { evaluate: (a, b) => (a === 0 ? 2 : a <= b ? 1 : 0), hidden: [[1, 5], [10, 2]] },
  F20: { evaluate: (a, b) => (a === 0 ? 0 : ((a - 1) % b) + 1), hidden: [[13, 5], [20, 4]] },
  F21: { evaluate: (a, b) => b * (12 + 2 * Math.max(0, a - 4)), hidden: [[5, 2], [10, 1]] },
  F22: { evaluate: (a, b) => (b - (a % b)) % b, hidden: [[16, 15], [30, 7]] },
  F23: { evaluate: (a, b) => (b >= a + 8 ? 1 : 0), hidden: [[10, 18], [10, 17]] },
  F24: { evaluate: (a, b) => Math.max(0, a * b - 80), hidden: [[10, 10], [20, 3]] },
  F25: { evaluate: (a, b) => (((b - a) % 1440) + 1440) % 1440, hidden: [[1430, 10], [0, 0]] },
  F26: { evaluate: (a, b) => (b === 0 ? a : b === 1 ? a + 1 : 1), hidden: [[3, 0], [3, 2]] },
  F27: { evaluate: (a, b) => Math.min(3, Math.floor(a / b)), hidden: [[27, 10], [100, 10]] },
  F28: { evaluate: (a, b) => {
    const active = Math.min(a, b);
    return active * 5 >= b * 4 ? 2 : active * 2 >= b ? 1 : 0;
  }, hidden: [[8, 10], [5, 10]] },
  F29: { evaluate: (a, b) => {
    const day = ((a - 1 + b) % 7) + 1;
    return day === 6 || day === 7 ? 1 : 0;
  }, hidden: [[2, 4], [6, 2]] },
  F30: { evaluate: (a, b) => (b >= 6 ? a + 5 : b < 3 ? Math.max(1, a - 5) : a), hidden: [[10, 6], [2, 2]] },
  F31: { evaluate: (a, b) => (a === 0 ? 0 : Math.ceil(a / b) + 1), hidden: [[10, 3], [1, 1]] },
  F32: { evaluate: (a, b) => Math.min(20, 2 * a + b), hidden: [[7, 5], [15, 10]] },
  F33: { evaluate: (a, b) => (a > 0 ? (b <= 2 ? 2 : 1) : 0), hidden: [[3, 1], [1, 3]] },
  F34: { evaluate: (a, b) => a % b, hidden: [[13, 5], [10, 5]] },
  F35: { evaluate: (a, b) => a + (b === 1 ? 0 : b === 2 ? 2 : 5), hidden: [[5, 2], [0, 5]] },
  F36: { evaluate: (a, b) => a * 3 + b, hidden: [[3, 4], [5, 0]] },
  F37: { evaluate: (a, b) => {
    const target = Math.max(a, b);
    let power = 1;
    while (power < target) power *= 2;
    return power;
  }, hidden: [[17, 1], [5, 5]] },
  F38: { evaluate: (a, b) => ((a * (a - 1)) / 2) * b, hidden: [[6, 3], [3, 2]] },
  F39: { evaluate: (a, b) => Math.max(0, Math.floor(b / 2) + 1 - a), hidden: [[0, 7], [3, 7]] },
  F40: { evaluate: (a, b) => a - b, hidden: [[10, 15], [7, 9]] },
  F41: { evaluate: (a, b) => Math.ceil((a * b * 11) / 10), hidden: [[4, 6], [7, 3]] },
  F42: { evaluate: (a, b) => Math.min(a, b), hidden: [[5, 4], [0, 0]] },
  F43: { evaluate: (a, b) => Math.ceil(a / b) * b - a, hidden: [[21, 8], [16, 8]] },
  F44: { evaluate: (a, b) => Math.min(12, Math.floor(a / b)), hidden: [[25, 5], [0, 10]] },
  F45: { evaluate: (a, b) => (a >= b ? 1 : 0), hidden: [[7, 7], [6, 7]] },
  F46: { evaluate: (a, b) => Math.floor((clamp(a, 0, 100) * 40 + clamp(b, 0, 100) * 60) / 100), hidden: [[90, 80], [110, 110]] },
  F47: { evaluate: (a, b) => (Math.floor(a / b) + 1) * b, hidden: [[15, 5], [6, 4]] },
  F48: { evaluate: (a, b) => Math.max(0, a - b), hidden: [[10, 4], [3, 3]] },
  F49: { evaluate: (a, b) => Math.ceil((a * b) / 60), hidden: [[2, 31], [4, 15]] },
  F50: { evaluate: (a, b) => (a === 500 && b === 500 ? 1 : 0), hidden: [[0, 0], [9999, 9999]] },
};

export function labHiddenCases(featureId: string): { input: string; expected: string }[] {
  const rule = LAB_RULES[featureId];
  if (!rule) return [];
  return rule.hidden.map(([a, b]) => ({
    input: `${a},${b}`,
    expected: String(rule.evaluate(a, b)),
  }));
}

/** Reference result for one feature input. Used by tests and audit only. */
export function labExpected(featureId: string, input: string): string | null {
  const rule = LAB_RULES[featureId];
  const parts = input.split(",").map((part) => Number(part.trim()));
  if (!rule || parts.length !== 2 || parts.some((n) => !Number.isFinite(n))) return null;
  return String(rule.evaluate(parts[0], parts[1]));
}
