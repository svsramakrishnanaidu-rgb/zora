import type { NativeSpec } from "@/services/execution/native/specs-js";

export const CS_NATIVE_SPECS: Record<string, NativeSpec> = {
  "CS-041": {
    lang: "cs",
    op: "CS-041",
    cases: [
      { input: "9", args: [9], expected: "1" },
      { input: "4", args: [4], expected: "0" },
      { input: "0", args: [0], expected: "0" },
    ],
    hidden: [
      { args: [13], expected: "1" },
      { args: [7], expected: "3" },
    ],
  },
  "CS-042": {
    lang: "cs",
    op: "CS-042",
    cases: [
      { input: '"12"', args: ["12"], expected: "12" },
      { input: '"0"', args: ["0"], expected: "invalid" },
      { input: '"x"', args: ["x"], expected: "invalid" },
    ],
    hidden: [
      { args: ["99"], expected: "99" },
      { args: ["-3"], expected: "invalid" },
    ],
  },
  "CS-043": {
    lang: "cs",
    op: "CS-043",
    cases: [
      { input: "null", args: [null], expected: "5" },
      { input: "0", args: [0], expected: "0" },
      { input: "3", args: [3], expected: "3" },
    ],
    hidden: [
      { args: [8], expected: "8" },
      { args: [null], expected: "5" },
    ],
  },
  "CS-044": {
    lang: "cs",
    op: "CS-044",
    cases: [
      { input: "5", args: [5], expected: "S005" },
      { input: "23", args: [23], expected: "S023" },
      { input: "1234", args: [1234], expected: "S1234" },
    ],
    hidden: [
      { args: [7], expected: "S007" },
      { args: [100], expected: "S100" },
    ],
  },
  "CS-045": {
    lang: "cs",
    op: "CS-045",
    cases: [
      { input: "0", args: [0], expected: "clear" },
      { input: "7", args: [7], expected: "remind" },
      { input: "8", args: [8], expected: "hold" },
    ],
    hidden: [
      { args: [1], expected: "remind" },
      { args: [15], expected: "hold" },
    ],
  },
  "CS-046": {
    lang: "cs",
    op: "CS-046",
    cases: [
      { input: "9 / 4", args: [9, 4], expected: "[2,1]" },
      { input: "8 / 4", args: [8, 4], expected: "[2,0]" },
      { input: "0 / 2", args: [0, 2], expected: "[0,0]" },
    ],
    hidden: [
      { args: [11, 4], expected: "[2,3]" },
      { args: [6, 3], expected: "[2,0]" },
    ],
  },
  "CS-047": {
    lang: "cs",
    op: "CS-047",
    cases: [
      { input: "2 to 5", args: [2, 5], expected: "[2,5]" },
      { input: "3 to 0", args: [3, 0], expected: "[3,0]" },
      { input: "1 to 1", args: [1, 1], expected: "[1,1]" },
    ],
    hidden: [
      { args: [4, 9], expected: "[4,9]" },
      { args: [0, 2], expected: "[0,2]" },
    ],
  },
  "CS-048": {
    lang: "cs",
    op: "CS-048",
    cases: [
      { input: "[2,1,2] / 2", args: [[2, 1, 2], 2], expected: "[1,2]" },
      { input: "[1] / 2", args: [[1], 2], expected: "[1]" },
      { input: "[] / 1", args: [[], 1], expected: "[]" },
    ],
    hidden: [
      { args: [[3, 4, 3], 3], expected: "[4,3]" },
      { args: [[5, 5], 5], expected: "[5]" },
    ],
  },
  "CS-049": {
    lang: "cs",
    op: "CS-049",
    cases: [
      { input: "1", args: [1], expected: "Atlas" },
      { input: "2", args: [2], expected: "Comet" },
      { input: "0", args: [0], expected: "missing" },
    ],
    hidden: [
      { args: [3], expected: "missing" },
      { args: [1], expected: "Atlas" },
    ],
  },
  "CS-050": {
    lang: "cs",
    op: "CS-050",
    cases: [
      { input: "1 2 1", args: [[1, 2, 1]], expected: "1" },
      { input: "4 4 4", args: [[4, 4, 4]], expected: "2" },
      { input: "empty", args: [[]], expected: "0" },
    ],
    hidden: [
      { args: [[1, 1, 2, 2]], expected: "2" },
      { args: [[7]], expected: "0" },
    ],
  },
  "CS-051": {
    lang: "cs",
    op: "CS-051",
    cases: [
      { input: "[0,3,1]", args: [[0, 3, 1]], expected: "[6,2]" },
      { input: "[-1]", args: [[-1]], expected: "[]" },
      { input: "[]", args: [[]], expected: "[]" },
    ],
    hidden: [
      { args: [[2, 2]], expected: "[4,4]" },
      { args: [[0]], expected: "[]" },
    ],
  },
  "CS-052": {
    lang: "cs",
    op: "CS-052",
    cases: [
      { input: "B A B", args: [["B", "A", "B"]], expected: "[1,2]" },
      { input: "A A", args: [["A", "A"]], expected: "[2]" },
      { input: "empty", args: [[]], expected: "[]" },
    ],
    hidden: [
      { args: [["C", "C", "A"]], expected: "[1,2]" },
      { args: [["X"]], expected: "[1]" },
    ],
  },
  "CS-053": {
    lang: "cs",
    op: "CS-053",
    cases: [
      { input: "[1] add 2", args: [[1], 2], expected: "[1,2]" },
      { input: "[0] add 0", args: [[0], 0], expected: "[]" },
      { input: "[] add 4", args: [[], 4], expected: "[4]" },
    ],
    hidden: [
      { args: [[-1, 2], 3], expected: "[2,3]" },
      { args: [[], 0], expected: "[]" },
    ],
  },
  "CS-054": {
    lang: "cs",
    op: "CS-054",
    cases: [
      { input: "[1,2] / 9", args: ["int", [1, 2], 9], expected: "2" },
      { input: "[] / 9", args: ["int", [], 9], expected: "9" },
      { input: "[A] / X", args: ["str", ["A"], "X"], expected: "A" },
    ],
    hidden: [
      { args: ["str", ["P", "Q"], "Z"], expected: "Q" },
      { args: ["str", [], "Z"], expected: "Z" },
    ],
  },
  "CS-055": {
    lang: "cs",
    op: "CS-055",
    cases: [
      { input: "real [A,B]", args: ["real", ["A", "B"]], expected: "2" },
      { input: "empty adapter", args: ["empty", []], expected: "0" },
      { input: "real []", args: ["real", []], expected: "0" },
    ],
    hidden: [
      { args: ["real", ["A", "B", "C"]], expected: "3" },
      { args: ["empty", ["A"]], expected: "0" },
    ],
  },
  "CS-056": {
    lang: "cs",
    op: "CS-056",
    cases: [
      { input: "stock 2 calls 3", args: [2, 3], expected: "2" },
      { input: "stock 0 calls 1", args: [0, 1], expected: "0" },
      { input: "stock 3 calls 1", args: [3, 1], expected: "1" },
    ],
    hidden: [
      { args: [1, 4], expected: "1" },
      { args: [4, 2], expected: "2" },
    ],
  },
  "CS-057": {
    lang: "cs",
    op: "CS-057",
    cases: [
      { input: "normal", args: ["normal"], expected: "closed" },
      { input: "early return", args: ["early"], expected: "closed" },
      { input: "caught exception", args: ["error"], expected: "closed" },
    ],
    hidden: [
      { args: ["early"], expected: "closed" },
      { args: ["error"], expected: "closed" },
    ],
  },
  "CS-058": {
    lang: "cs",
    op: "CS-058",
    cases: [
      { input: "1", args: [1], expected: "Atlas" },
      { input: "2", args: [2], expected: "Comet" },
      { input: "3", args: [3], expected: "missing" },
    ],
    hidden: [
      { args: [4], expected: "missing" },
      { args: [1], expected: "Atlas" },
    ],
  },
  "CS-059": {
    lang: "cs",
    op: "CS-059",
    cases: [
      { input: "3 steps cancel before 2", args: ["cancel", 3, 1], expected: "1" },
      { input: "2 steps no cancel", args: ["none", 2, 0], expected: "2" },
      { input: "pre-canceled", args: ["pre", 3, 0], expected: "0" },
    ],
    hidden: [
      { args: ["cancel", 3, 0], expected: "0" },
      { args: ["cancel", 4, 2], expected: "2" },
      { args: ["none", 0, 0], expected: "0" },
    ],
  },
  "CS-060": {
    lang: "cs",
    op: "CS-060",
    cases: [
      { input: "1 Atlas", args: ["roundtrip", 1, "Atlas"], expected: "1 Atlas" },
      { input: "2 Comet", args: ["roundtrip", 2, "Comet"], expected: "2 Comet" },
      { input: "broken JSON", args: ["read", "{broken"], expected: "handled error" },
    ],
    hidden: [
      { args: ["roundtrip", 3, "Pen"], expected: "3 Pen" },
      { args: ["read", '{"Id":4,"Title":"Bag"}'], expected: "4 Bag" },
    ],
  },
};
