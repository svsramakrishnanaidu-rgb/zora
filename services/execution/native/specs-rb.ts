import type { NativeSpec } from "@/services/execution/native/specs-js";

export const RB_NATIVE_SPECS: Record<string, NativeSpec> = {
  "RB-041": {
    lang: "rb",
    op: "RB-041",
    cases: [
      { input: ":name=A", args: [{ "s:name": "A" }], expected: "A" },
      { input: "string name=A", args: [{ name: "A" }], expected: "guest" },
      { input: "empty", args: [{}], expected: "guest" },
    ],
    hidden: [
      { args: [{ "s:name": "Ada" }], expected: "Ada" },
      { args: [{ name: "Ada" }], expected: "guest" },
    ],
  },
  "RB-042": {
    lang: "rb",
    op: "RB-042",
    cases: [
      { input: "0", args: [0], expected: "truthy" },
      { input: "nil", args: [null], expected: "falsey" },
      { input: "false", args: [false], expected: "falsey" },
    ],
    hidden: [
      { args: [""], expected: "truthy" },
      { args: [null], expected: "falsey" },
    ],
  },
  "RB-043": {
    lang: "rb",
    op: "RB-043",
    cases: [
      { input: "art", args: ["art"], expected: "ART" },
      { input: "nil", args: [null], expected: "nil" },
      { input: "empty text", args: [""], expected: "empty text" },
    ],
    hidden: [
      { args: ["loop"], expected: "LOOP" },
      { args: [null], expected: "nil" },
    ],
  },
  "RB-044": {
    lang: "rb",
    op: "RB-044",
    cases: [
      { input: "1", args: [1], expected: "W1" },
      { input: "0", args: [0], expected: "W0" },
      { input: "22", args: [22], expected: "W22" },
    ],
    hidden: [
      { args: [7], expected: "W7" },
      { args: [100], expected: "W100" },
    ],
  },
  "RB-045": {
    lang: "rb",
    op: "RB-045",
    cases: [
      { input: "4", args: [4], expected: "[1,2,3]" },
      { input: "2", args: [2], expected: "[1]" },
      { input: "1", args: [1], expected: "[]" },
    ],
    hidden: [
      { args: [5], expected: "[1,2,3,4]" },
      { args: [0], expected: "[]" },
    ],
  },
  "RB-046": {
    lang: "rb",
    op: "RB-046",
    cases: [
      { input: "A B C", args: [["A", "B", "C"]], expected: "[A,C]" },
      { input: "A", args: [["A"]], expected: "[A]" },
      { input: "empty", args: [[]], expected: "[]" },
    ],
    hidden: [
      { args: [["X", "Y", "Z", "W"]], expected: "[X,Z]" },
      { args: [[]], expected: "[]" },
    ],
  },
  "RB-047": {
    lang: "rb",
    op: "RB-047",
    cases: [
      { input: "ART CLAY", args: [["ART", "CLAY"]], expected: "[art,clay]" },
      { input: "MiX", args: [["MiX"]], expected: "[mix]" },
      { input: "empty", args: [[]], expected: "[]" },
    ],
    hidden: [
      { args: [["A", "B"]], expected: "[a,b]" },
      { args: [["Z"]], expected: "[z]" },
    ],
  },
  "RB-048": {
    lang: "rb",
    op: "RB-048",
    cases: [
      { input: "A B A", args: [["A", "B", "A"]], expected: "2" },
      { input: "B", args: [["B"]], expected: "0" },
      { input: "empty", args: [[]], expected: "0" },
    ],
    hidden: [
      { args: [["A", "A"]], expected: "2" },
      { args: [[]], expected: "0" },
    ],
  },
  "RB-049": {
    lang: "rb",
    op: "RB-049",
    cases: [
      { input: "Art Ash Clay", args: [["Art", "Ash", "Clay"]], expected: "2" },
      { input: "Go Go", args: [["Go", "Go"]], expected: "1" },
      { input: "empty", args: [[]], expected: "0" },
    ],
    hidden: [
      { args: [["A", "B", "C"]], expected: "3" },
      { args: [["Z"]], expected: "1" },
    ],
  },
  "RB-050": {
    lang: "rb",
    op: "RB-050",
    cases: [
      { input: "[1,0,-1]", args: [[1, 0, -1]], expected: "[1,2]" },
      { input: "[2,3]", args: [[2, 3]], expected: "[2,0]" },
      { input: "[]", args: [[]], expected: "[0,0]" },
    ],
    hidden: [
      { args: [[0, -1]], expected: "[0,2]" },
      { args: [[5]], expected: "[1,0]" },
    ],
  },
  "RB-051": {
    lang: "rb",
    op: "RB-051",
    cases: [
      { input: "fee 5", args: [5, null], expected: "5" },
      { input: "fee 5 count 2", args: [5, 2], expected: "10" },
      { input: "fee 0", args: [0, null], expected: "0" },
    ],
    hidden: [
      { args: [4, null], expected: "4" },
      { args: [3, 4], expected: "12" },
    ],
  },
  "RB-052": {
    lang: "rb",
    op: "RB-052",
    cases: [
      { input: "[0,3,2]", args: [[0, 3, 2]], expected: "[6,4]" },
      { input: "[1]", args: [[1]], expected: "[2]" },
      { input: "[]", args: [[]], expected: "[]" },
    ],
    hidden: [
      { args: [[4, 0, 1]], expected: "[8,2]" },
      { args: [[]], expected: "[]" },
    ],
  },
  "RB-053": {
    lang: "rb",
    op: "RB-053",
    cases: [
      { input: "[1,3,4]", args: [[1, 3, 4]], expected: "[3,4]" },
      { input: "[2]", args: [[2]], expected: "[]" },
      { input: "[]", args: [[]], expected: "[]" },
    ],
    hidden: [
      { args: [[3, 5]], expected: "[3,5]" },
      { args: [[0]], expected: "[]" },
    ],
  },
  "RB-054": {
    lang: "rb",
    op: "RB-054",
    cases: [
      { input: "2 seats 3 calls", args: [2, 3], expected: "0" },
      { input: "3 seats 1 call", args: [3, 1], expected: "2" },
      { input: "0 seats 0 calls", args: [0, 0], expected: "0" },
    ],
    hidden: [
      { args: [1, 4], expected: "0" },
      { args: [5, 2], expected: "3" },
    ],
  },
  "RB-055": {
    lang: "rb",
    op: "RB-055",
    cases: [
      { input: "class A Jo", args: ["A", "Jo"], expected: "Hi Jo" },
      { input: "class B Mia", args: ["B", "Mia"], expected: "Hi Mia" },
      { input: "class B Jo", args: ["B", "Jo"], expected: "Hi Jo" },
    ],
    hidden: [
      { args: ["A", "Mia"], expected: "Hi Mia" },
      { args: ["B", "Ty"], expected: "Hi Ty" },
    ],
  },
  "RB-056": {
    lang: "rb",
    op: "RB-056",
    cases: [
      { input: '"08"', args: ["08"], expected: "8" },
      { input: '"2x"', args: ["2x"], expected: "invalid" },
      { input: '"0"', args: ["0"], expected: "0" },
    ],
    hidden: [
      { args: ["17"], expected: "17" },
      { args: ["-3"], expected: "-3" },
      { args: ["x1"], expected: "invalid" },
    ],
  },
  "RB-057": {
    lang: "rb",
    op: "RB-057",
    cases: [
      { input: "valid", args: ["42"], expected: "closed" },
      { input: "parse failure", args: ["2x"], expected: "closed" },
      { input: "early return", args: ["7"], expected: "closed" },
    ],
    hidden: [
      { args: ["0"], expected: "closed" },
      { args: ["z"], expected: "closed" },
    ],
  },
  "RB-058": {
    lang: "rb",
    op: "RB-058",
    cases: [
      { input: "3", args: [3], expected: "[1,3,5]" },
      { input: "1", args: [1], expected: "[1]" },
      { input: "0", args: [0], expected: "[]" },
    ],
    hidden: [
      { args: [4], expected: "[1,3,5,7]" },
      { args: [2], expected: "[1,3]" },
    ],
  },
  "RB-059": {
    lang: "rb",
    op: "RB-059",
    cases: [
      { input: '{"seats":2}', args: ['{"seats":2}'], expected: "2" },
      { input: "{}", args: ["{}"], expected: "0" },
      { input: "broken", args: ["broken"], expected: "invalid" },
    ],
    hidden: [
      { args: ['{"seats":5}'], expected: "5" },
      { args: ['{"other":1}'], expected: "0" },
      { args: ["[1]"], expected: "invalid" },
    ],
  },
  "RB-060": {
    lang: "rb",
    op: "RB-060",
    cases: [
      { input: "A blank B", args: ["A\n\nB"], expected: "2" },
      { input: "blank", args: ["\n \n"], expected: "0" },
      { input: "empty file", args: [""], expected: "0" },
    ],
    hidden: [
      { args: ["A\nB\nC"], expected: "3" },
      { args: ["\n\n"], expected: "0" },
    ],
  },
};
